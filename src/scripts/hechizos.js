// Tres noticias bajo tres hechizos. Quien visita sigue la línea dorada (o pulsa el botón)
// y la foto reacciona: Lumos la enciende, Levioso la levanta y Reparo une sus pedazos.
// WebGL directo, sin librerías. Solo se dibuja lo que está en pantalla y en movimiento.

const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TAU = Math.PI * 2;
const limitar = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mezclar = (a, b, t) => a + (b - a) * t;
const suave = (t) => t * t * (3 - 2 * t);
const vaiven = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const frenar = (t) => 1 - Math.pow(1 - t, 3);

/* ---------- Matrices (columna mayor) ---------- */
const por = (a, b) => {
  const r = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let f = 0; f < 4; f++)
      r[c * 4 + f] = a[f] * b[c * 4] + a[4 + f] * b[c * 4 + 1] + a[8 + f] * b[c * 4 + 2] + a[12 + f] * b[c * 4 + 3];
  return r;
};
const mover = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const escalar = (x, y, z) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
const girarX = (a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
};
const girarY = (a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
};
const girarZ = (a) => {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
};
// En z = 0 la pantalla mide 2 de alto y 2 * aspecto de ancho
const CAMARA = 3.4;
const camara = (aspecto) => {
  const n = 0.1, l = 20;
  const p = new Float32Array([CAMARA / aspecto, 0, 0, 0, 0, CAMARA, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, (2 * l * n) / (n - l), 0]);
  return por(p, mover(0, 0, -CAMARA));
};

/* ---------- WebGL ---------- */
function programa(gl, vertices, puntos) {
  const p = gl.createProgram();
  for (const [tipo, texto] of [[gl.VERTEX_SHADER, vertices], [gl.FRAGMENT_SHADER, puntos]]) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, texto);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, a = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const n = gl.getActiveUniform(p, i).name;
    u[n] = gl.getUniformLocation(p, n);
  }
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) {
    const n = gl.getActiveAttrib(p, i).name;
    a[n] = gl.getAttribLocation(p, n);
  }
  return { p, u, a };
}

function malla(gl, prog, datos, partes, indices) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(datos), gl.STATIC_DRAW);
  const paso = partes.reduce((s, [, n]) => s + n, 0);
  let lugar = 0;
  for (const [nombre, n] of partes) {
    if (prog.a[nombre] !== undefined) {
      gl.enableVertexAttribArray(prog.a[nombre]);
      gl.vertexAttribPointer(prog.a[nombre], n, gl.FLOAT, false, paso * 4, lugar * 4);
    }
    lugar += n;
  }
  if (indices) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  }
  gl.bindVertexArray(null);
  return { vao, total: indices ? indices.length : datos.length / paso };
}

function textura(gl, imagen) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imagen);
  gl.generateMipmap(gl.TEXTURE_2D);
  const an = gl.getExtension("EXT_texture_filter_anisotropic");
  if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

/* ---------- Chispas de la varita ---------- */
const chispas = (() => {
  const lienzo = document.getElementById("chispas");
  const c = lienzo.getContext("2d");
  const sello = document.createElement("canvas");
  sello.width = sello.height = 32;
  const s = sello.getContext("2d");
  const g = s.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(255,250,235,1)");
  g.addColorStop(0.2, "rgba(255,214,120,.9)");
  g.addColorStop(0.5, "rgba(255,170,20,.25)");
  g.addColorStop(1, "rgba(255,170,20,0)");
  s.fillStyle = g;
  s.fillRect(0, 0, 32, 32);
  let vivas = [], limpio = true;
  const medir = () => {
    lienzo.width = innerWidth;
    lienzo.height = innerHeight;
  };
  addEventListener("resize", medir);
  medir();
  return {
    soltar(x, y, n = 2, fuerza = 40) {
      if (quieto) return;
      for (let i = 0; i < n && vivas.length < 240; i++) {
        const a = Math.random() * TAU, v = Math.random() * fuerza;
        vivas.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - fuerza * 0.25, t: 0, d: 0.5 + Math.random() * 0.9, r: 3 + Math.random() * 9 });
      }
      despertar();
    },
    pintar(dt) {
      if (!vivas.length && limpio) return false;
      c.clearRect(0, 0, lienzo.width, lienzo.height);
      c.globalCompositeOperation = "lighter";
      for (const p of vivas) {
        p.t += dt;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 46 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const v = 1 - p.t / p.d;
        if (v <= 0) continue;
        const r = p.r * (0.4 + 0.6 * v);
        c.globalAlpha = v;
        c.drawImage(sello, p.x - r, p.y - r, r * 2, r * 2);
      }
      c.globalAlpha = 1;
      vivas = vivas.filter((p) => p.t < p.d);
      limpio = !vivas.length;
      return !limpio;
    },
  };
})();

/* ---------- Un solo reloj para toda la página ---------- */
const escenas = [];
let cuadro = 0, antes = 0;
function despertar() {
  if (cuadro) return;
  antes = performance.now();
  cuadro = requestAnimationFrame(latido);
}
function latido(ahora) {
  const dt = limitar((ahora - antes) / 1000, 0.001, 0.05);
  antes = ahora;
  let sigue = chispas.pintar(dt);
  for (const e of escenas) {
    if (!e.lista || !e.visible) continue;
    if (e.hasta > ahora || e.sucia) {
      e.sucia = false;
      e.avanzarAnimaciones(ahora);
      e.paso(dt, ahora / 1000);
      e.dibujar(ahora / 1000);
      if (e.hasta > ahora) sigue = true;
    }
  }
  cuadro = sigue ? requestAnimationFrame(latido) : 0;
}

/* ---------- Lo común a las tres escenas ---------- */
const guardados = {
  leer() {
    try { return JSON.parse(sessionStorage.getItem("hechizos") || "[]"); } catch { return []; }
  },
  poner(nombre, si) {
    try {
      const l = this.leer().filter((n) => n !== nombre);
      sessionStorage.setItem("hechizos", JSON.stringify(si ? [...l, nombre] : l));
    } catch {}
  },
};

class Escena {
  constructor(el) {
    this.el = el;
    this.nombre = el.dataset.hechizo;
    this.marco = el.querySelector(".marco");
    this.img = el.querySelector("img");
    this.lienzo = el.querySelector("canvas");
    this.svg = el.querySelector(".trazo");
    this.luz = el.querySelector(".luz");
    this.punta = el.querySelector(".punta");
    this.boton = el.querySelector("button");
    this.aviso = el.querySelector(".aviso");
    this.pista = el.querySelector(".pista");
    this.p = 0; // 0 sin lanzar, 1 lanzado
    this.q = 0; // cuánto se ha seguido la línea
    this.lanzada = false;
    this.visible = false;
    this.lista = false;
    this.hasta = 0;
    this.sucia = true;
    this.raton = { x: 0.5, y: 0.5, dentro: false };
    this.animaciones = new Map();
    this.gl = this.lienzo.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!this.gl) return;
    escenas.push(this);
    // Pueden llegar varios avisos juntos: vale el último
    new IntersectionObserver((avisos) => {
      this.visible = avisos[avisos.length - 1].isIntersecting;
      if (this.visible) {
        this.preparar();
        this.mantener(1.5);
      }
    }, { rootMargin: "120px 0px" }).observe(this.marco);
    new IntersectionObserver((avisos, o) => {
      if (!avisos.some((e) => e.isIntersecting)) return;
      this.preparar();
      o.disconnect();
    }, { rootMargin: "900px 0px" }).observe(this.marco);
  }

  async preparar() {
    if (this.preparando) return;
    this.preparando = true;
    try {
      this.img.loading = "eager";
      await this.img.decode();
      await this.construir();
      this.tex = textura(this.gl, this.img);
      this.lista = true;
      if (guardados.leer().includes(this.nombre)) {
        this.p = 1;
        this.marcar(true, false);
      }
      new ResizeObserver(() => this.medir()).observe(this.marco);
      this.medir();
      this.escuchar();
      this.avanzarAnimaciones(performance.now());
      this.paso(0.016, performance.now() / 1000);
      this.dibujar(performance.now() / 1000);
      this.el.classList.add("lista");
      this.mantener(1.5);
    } catch (error) {
      console.warn("Hechizo sin WebGL:", error.message);
      this.lista = false;
    }
  }

  medir() {
    const { width: w, height: h } = this.marco.getBoundingClientRect();
    if (!w || !h) return;
    const d = Math.min(devicePixelRatio || 1, 1.5);
    this.w = w;
    this.h = h;
    this.aspecto = w / h;
    this.lienzo.width = Math.round(w * d);
    this.lienzo.height = Math.round(h * d);
    this.gl.viewport(0, 0, this.lienzo.width, this.lienzo.height);
    this.alMedir?.();
    const m = this.svg.getScreenCTM();
    this.svg.style.setProperty("--u", (1 / Math.hypot(m.a, m.b)).toFixed(4));
    const [x, y] = this.puntos()[0];
    this.punta.style.left = `${x}px`;
    this.punta.style.top = `${y}px`;
    this.sucia = true;
    despertar();
  }

  // Puntos de la línea en píxeles del marco
  puntos() {
    const m = this.svg.getScreenCTM(), r = this.marco.getBoundingClientRect();
    const largo = this.luz.getTotalLength(), n = 60;
    return Array.from({ length: n + 1 }, (_, i) => {
      const p = this.luz.getPointAtLength((largo * i) / n);
      return [m.a * p.x + m.c * p.y + m.e - r.left, m.b * p.x + m.d * p.y + m.f - r.top];
    });
  }

  mantener(segundos) {
    this.hasta = Math.max(this.hasta, performance.now() + segundos * 1000);
    despertar();
  }

  animar(nombre, hasta, segundos, curva = vaiven, alTerminar) {
    if (quieto) segundos = 0.001;
    this.animaciones.set(nombre, { de: this[nombre], hasta, inicio: performance.now(), ms: segundos * 1000, curva, alTerminar });
    this.mantener(segundos + 0.1);
  }

  avanzarAnimaciones(ahora) {
    for (const [nombre, a] of this.animaciones) {
      const t = limitar((ahora - a.inicio) / a.ms);
      this[nombre] = mezclar(a.de, a.hasta, a.curva(t));
      if (t === 1) {
        this.animaciones.delete(nombre);
        a.alTerminar?.();
      }
    }
    this.luz.style.strokeDashoffset = this.q > 0.004 ? 1 - this.q : 1.05;
  }

  marcar(si, avisar = true) {
    this.lanzada = si;
    this.el.classList.toggle("lanzado", si);
    this.boton.textContent = si ? this.boton.dataset.deshacer : this.boton.dataset.lanzar;
    this.pista.textContent = si ? this.pista.dataset.despues : this.pista.dataset.antes;
    if (avisar) this.aviso.textContent = si ? this.aviso.dataset.lanzado : "";
    guardados.poner(this.nombre, si);
  }

  conjurar() {
    if (this.lanzada) return;
    const r = this.marco.getBoundingClientRect(), pts = this.puntos();
    for (let i = 0; i < pts.length; i += 2) chispas.soltar(pts[i][0] + r.left, pts[i][1] + r.top, 2, 90);
    this.marcar(true);
    this.animar("q", 1, 0.2, frenar);
    this.animar("p", 1, this.duracion, vaiven, () => {
      this.q = 0;
      this.alLanzar?.();
    });
    this.mantener(this.duracion + 8);
  }

  deshacer(origen) {
    if (!this.lanzada || this.animaciones.has("p")) return;
    this.q = 0;
    this.alDeshacer?.(origen);
    this.marcar(false);
    this.animar("p", 0, this.vuelta ?? 1.4, this.curvaVuelta ?? vaiven);
    this.mantener(4);
  }

  // El botón dibuja la línea solo y luego lanza el hechizo
  lanzarSolo() {
    if (this.lanzada || this.animaciones.has("q")) return;
    if (quieto) return this.conjurar();
    this.el.classList.add("trazando");
    const r = () => this.marco.getBoundingClientRect(), pts = this.puntos();
    const seguir = () => {
      if (this.lanzada || !this.animaciones.has("q")) return;
      const [x, y] = pts[Math.round(this.q * (pts.length - 1))], b = r();
      chispas.soltar(x + b.left, y + b.top, 2, 45);
      requestAnimationFrame(seguir);
    };
    this.animar("q", 1, 1.1, suave, () => {
      this.el.classList.remove("trazando");
      this.conjurar();
    });
    requestAnimationFrame(seguir);
  }

  escuchar() {
    this.boton.addEventListener("click", () => (this.lanzada ? this.deshacer() : this.lanzarSolo()));

    // Dibujar: solo se captura el dedo si empieza en la punta, para no bloquear el scroll
    let traza = null;
    const tocar = (x, y) => {
      const { pts, r } = traza, margen = Math.max(38, r.width * 0.05);
      for (let i = Math.min(traza.k + 7, pts.length - 1); i > traza.k; i--)
        if (Math.hypot(pts[i][0] - x, pts[i][1] - y) < margen) {
          traza.k = i;
          break;
        }
    };
    this.punta.addEventListener("pointerdown", (ev) => {
      if (this.lanzada || this.animaciones.has("q") || !ev.isPrimary) return;
      ev.preventDefault();
      this.punta.setPointerCapture(ev.pointerId);
      traza = { pts: this.puntos(), r: this.marco.getBoundingClientRect(), k: 0, x: ev.clientX, y: ev.clientY };
      this.el.classList.add("trazando");
      this.mantener(3);
    });
    this.punta.addEventListener("pointermove", (ev) => {
      if (!traza) return;
      const r = this.marco.getBoundingClientRect();
      const lejos = Math.hypot(ev.clientX - traza.x, ev.clientY - traza.y), n = Math.ceil(lejos / 10);
      for (let i = 1; i <= n; i++) {
        const x = mezclar(traza.x, ev.clientX, i / n), y = mezclar(traza.y, ev.clientY, i / n);
        tocar(x - r.left, y - r.top);
        if (i % 2) chispas.soltar(x, y, 1, 34);
      }
      traza.x = ev.clientX;
      traza.y = ev.clientY;
      this.animar("q", traza.k / (traza.pts.length - 1), 0.12, frenar);
      this.mantener(3);
      if (traza.k >= traza.pts.length - 3) {
        traza = null;
        this.el.classList.remove("trazando");
        this.conjurar();
      }
    });
    const soltar = () => {
      if (!traza) return;
      traza = null;
      this.el.classList.remove("trazando");
      this.animar("q", 0, 0.7, suave);
    };
    this.punta.addEventListener("pointerup", soltar);
    this.punta.addEventListener("pointercancel", soltar);

    this.marco.addEventListener("pointermove", (ev) => {
      if (ev.pointerType === "touch" && !traza) return;
      const r = this.marco.getBoundingClientRect();
      this.raton.x = (ev.clientX - r.left) / r.width;
      this.raton.y = (ev.clientY - r.top) / r.height;
      this.raton.dentro = true;
      this.mantener(this.lanzada ? 6 : 2);
    });
    // Con el dedo no hay puntero: un toque señala y al rato todo vuelve a su sitio
    let vuelve;
    this.marco.addEventListener("click", (ev) => {
      if (ev.pointerType === "mouse" || !this.lanzada) return;
      const r = this.marco.getBoundingClientRect();
      Object.assign(this.raton, { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height, dentro: true });
      this.mantener(8);
      clearTimeout(vuelve);
      vuelve = setTimeout(() => (this.raton.dentro = false), 3500);
    });
    this.marco.addEventListener("pointerleave", (ev) => {
      if (ev.pointerType === "touch") return;
      this.raton.dentro = false;
      this.mantener(4);
    });
    this.alEscuchar?.();
  }
}

/* ---------- LUMOS: una luz que se mueve sobre la foto ---------- */
const VERTICE_PLANO = `
attribute vec2 aP; varying vec2 vUv;
void main(){ vUv = vec2(aP.x, 1. - aP.y) ; gl_Position = vec4(aP * 2. - 1., 0., 1.); }`;

const LUZ = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uFoto;
uniform vec4 uCorte;
uniform vec2 uLuz;
uniform float uFuerza, uRadio, uBase, uTiempo;
float gris(vec2 p){ return dot(texture2D(uFoto, p, 1.6).rgb, vec3(.3, .59, .11)); }
float azar(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
// Polvo suspendido: solo brilla cerca de la luz
float polvo(vec2 p, float n, float vel){
  p = p * n + vec2(uTiempo * vel * .3, uTiempo * vel);
  vec2 id = floor(p), f = fract(p) - .5;
  float r = azar(id);
  vec2 o = vec2(sin(uTiempo * .4 + r * 40.), cos(uTiempo * .33 + r * 70.)) * .28;
  return smoothstep(.05 + .05 * r, 0., length(f - o)) * step(.66, r);
}
void main(){
  vec2 q = uCorte.xy + vUv * uCorte.zw;
  vec3 c = texture2D(uFoto, q).rgb;
  vec2 e = vec2(3. / 1600., 3. / 900.);
  vec2 g = vec2(gris(q + vec2(e.x, 0.)) - gris(q - vec2(e.x, 0.)), gris(q + vec2(0., e.y)) - gris(q - vec2(0., e.y)));
  vec3 n = normalize(vec3(-g * 1.5, 1.));
  vec2 d = (uLuz - q) * vec2(1.7778, 1.);
  float lejos = length(d);
  vec3 dir = normalize(vec3(d, .2 + .12 * uRadio));
  float cae = 1. / (1. + pow(lejos / uRadio, 2.) * 3.2);
  float dif = max(dot(n, dir), 0.);
  float esp = pow(max(reflect(-dir, n).z, 0.), 18.) * dot(c, vec3(.33)) * .7;
  vec3 tono = mix(vec3(.80, .88, 1.), vec3(1., .88, .68), smoothstep(0., .55, lejos));
  vec3 col = c * uBase * vec3(.62, .74, 1.) + (c * dif * 1.9 + esp) * tono * cae * uFuerza;
  col = 1. - exp(-col * 1.55);
  float halo = exp(-lejos * 15.) * .26 + exp(-lejos * 70.) * .9;
  col += tono * halo * (.5 + .4 * min(uFuerza, 1.2));
  vec2 pp = q * vec2(1.7778, 1.);
  float motas = polvo(pp, 16., .05) + .7 * polvo(pp + 7.3, 26., .035);
  col += tono * motas * cae * cae * uFuerza * .5;
  gl_FragColor = vec4(min(col, 1.), 1.);
}`;

class Lumos extends Escena {
  duracion = 2.2;
  vuelta = 1.5;
  x = 0.44; y = 0.89; // luz, en coordenadas de la foto
  async construir() {
    const { gl } = this;
    this.prog = programa(gl, VERTICE_PLANO, LUZ);
    this.plano = malla(gl, this.prog, [0, 0, 1, 0, 0, 1, 1, 1], [["aP", 2]]);
  }
  alMedir() {
    // Recorte de la foto que deja dentro la varita y la cara
    const foto = 16 / 9, a = this.aspecto;
    let w = 1, h = 1;
    if (a < foto) w = a / foto;
    else h = foto / a;
    const x = limitar((a < 1 ? 0.485 : 0.45) - w / 2, 0, 1 - w), y = limitar(0.42 - h / 2, 0, 1 - h);
    this.corte = [x, y, w, h];
    this.svg.setAttribute("viewBox", `${x * 1600} ${y * 900} ${w * 1600} ${h * 900}`);
  }
  paso(dt, t) {
    const [x, y, w, h] = this.corte, varita = [0.2644, 0.13];
    let ox, oy;
    if (this.q > 0.004 && !this.lanzada) {
      const l = this.luz.getTotalLength(), p = this.luz.getPointAtLength(l * this.q);
      ox = p.x / 1600;
      oy = p.y / 900;
    } else if (this.raton.dentro && !this.animaciones.has("p")) {
      ox = x + this.raton.x * w;
      oy = y + this.raton.y * h;
    } else if (this.lanzada) {
      ox = varita[0] + Math.sin(t * 0.5) * 0.012;
      oy = varita[1] + Math.sin(t * 0.37) * 0.012;
    } else {
      ox = 0.4375;
      oy = 0.8889;
    }
    const k = 1 - Math.exp(-dt * (this.q > 0 && !this.lanzada ? 14 : 3.6));
    this.x += (ox - this.x) * k;
    this.y += (oy - this.y) * k;
  }
  dibujar(t) {
    const { gl, prog: { p, u } } = this;
    gl.useProgram(p);
    gl.bindVertexArray(this.plano.vao);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform4f(u.uCorte, ...this.corte);
    gl.uniform2f(u.uLuz, this.x, this.y);
    gl.uniform1f(u.uFuerza, mezclar(0.7 + this.q * 0.5, 1.55, this.p));
    gl.uniform1f(u.uRadio, mezclar(0.17 + this.q * 0.08, 1.15, this.p));
    gl.uniform1f(u.uBase, mezclar(0.2, 0.62, this.p));
    gl.uniform1f(u.uTiempo, quieto ? 0 : t % 1000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

/* ---------- LEVIOSO: una foto impresa que se levanta del suelo ---------- */
const VERTICE_PAPEL = `
attribute vec2 aUv; attribute float aZ;
uniform mat4 uVista, uModelo;
uniform vec2 uMedida; uniform float uCurva, uRelieve, uOnda, uTiempo, uSuelo, uReflejo;
varying vec2 vUv; varying float vLuz, vAlto;
void main(){
  vec2 c = aUv - .5;
  float onda = sin(c.x * 5. + uTiempo * 1.7) * .5 + sin(c.y * 4. - uTiempo * 1.3) * .5;
  float z = -uCurva * (c.x * c.x * 1.7 + c.y * c.y * .7) + onda * uOnda + aZ * uRelieve;
  vec3 p = vec3(c.x * uMedida.x, -c.y * uMedida.y, z);
  vec4 m = uModelo * vec4(p, 1.);
  vec3 n = normalize(vec3(uCurva * 3.4 * c.x - cos(c.x * 5. + uTiempo * 1.7) * 2.5 * uOnda, -uCurva * 1.4 * c.y, 1.));
  n = normalize(mat3(uModelo) * n);
  vLuz = max(dot(n, normalize(vec3(-.25, .55, .8))), 0.);
  if (uReflejo > .5) m.y = 2. * uSuelo - m.y;
  vAlto = abs(m.y - uSuelo);
  vUv = aUv;
  gl_Position = uVista * m;
}`;

const PAPEL = `
precision highp float;
varying vec2 vUv; varying float vLuz, vAlto;
uniform sampler2D uFoto; uniform vec2 uMedida; uniform float uReflejo, uBrillo, uBrasa;
void main(){
  vec2 b = min(vUv, 1. - vUv) * uMedida;
  float borde = min(b.x, b.y);
  float ancho = .017;
  vec3 foto = texture2D(uFoto, (vUv - .5) * (1. + 2. * ancho / uMedida) + .5, uReflejo * 3.4).rgb;
  float bisel = sin(clamp(borde / ancho, 0., 1.) * 3.1416);
  vec3 oro = mix(vec3(.16, .10, .04), vec3(.80, .58, .27), bisel * bisel * (.35 + .65 * vLuz));
  vec3 c = mix(oro, foto, smoothstep(ancho - .002, ancho + .001, borde));
  c *= mix(.3, 1.12, vLuz) * uBrillo;
  c += vec3(1., .68, .16) * exp(-borde * 26.) * uBrasa;
  float a = smoothstep(0., .004, borde);
  if (uReflejo > .5) {
    c = foto * 1.25;
    a = smoothstep(0., .09, borde) * .6 * exp(-vAlto * 1.5);
  }
  gl_FragColor = vec4(c * a, a);
}`;

class Levioso extends Escena {
  duracion = 2.4;
  vuelta = 1.7;
  mx = 0; my = 0; vx = 0; vy = 0; // desplazamiento con resorte
  brio = 1;
  async construir() {
    const { gl } = this;
    this.prog = programa(gl, VERTICE_PAPEL, PAPEL);
    const relieve = new Image();
    relieve.src = this.el.dataset.relieve;
    await relieve.decode();
    const NX = 64, NY = 36, c = document.createElement("canvas");
    c.width = NX + 1;
    c.height = NY + 1;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(relieve, 0, 0, NX + 1, NY + 1);
    const pix = x.getImageData(0, 0, NX + 1, NY + 1).data, datos = [], ind = [];
    for (let j = 0; j <= NY; j++)
      for (let i = 0; i <= NX; i++) {
        const orilla = suave(limitar(Math.min(i, NX - i, j, NY - j) / 9));
        datos.push(i / NX, j / NY, (pix[(j * (NX + 1) + i) * 4] / 255) * orilla);
        if (i < NX && j < NY) {
          const a = j * (NX + 1) + i;
          ind.push(a, a + NX + 1, a + 1, a + 1, a + NX + 1, a + NX + 2);
        }
      }
    this.papel = malla(gl, this.prog, datos, [["aUv", 2], ["aZ", 1]], ind);
  }
  alMedir() {
    const ancho = Math.min(2 * this.aspecto * 0.76, 2.3);
    this.medida = [ancho, (ancho * 9) / 16];
    this.vista = por(camara(this.aspecto), por(mover(0, 0.05, 0), girarX(0.2)));
    this.suelo = -0.6;
  }
  alEscuchar() {
    // Al mover la página, la foto se balancea como algo que cuelga del aire
    let y = scrollY;
    addEventListener("scroll", () => {
      const d = limitar(scrollY - y, -60, 60);
      y = scrollY;
      if (!this.visible || !this.lanzada) return;
      this.vy += d * 0.012;
      this.mantener(5);
    }, { passive: true });
  }
  paso(dt, t) {
    const hx = this.raton.dentro ? (this.raton.x - 0.5) * 0.26 : 0, hy = this.raton.dentro ? (0.5 - this.raton.y) * 0.3 : 0;
    const f = this.lanzada && !quieto ? 1 : 0;
    this.vx += ((hx * f - this.mx) * 16 - this.vx * 4.6) * dt;
    this.vy += ((hy * f - this.my) * 16 - this.vy * 4.6) * dt;
    this.mx += this.vx * dt;
    this.my += this.vy * dt;
    // El vaivén se apaga poco a poco cuando nadie la toca
    const queda = limitar((this.hasta - performance.now()) / 3000);
    this.brio += (queda - this.brio) * (1 - Math.exp(-dt * 2));
  }
  dibujar(t) {
    const { gl, prog: { p, u } } = this;
    const e = Math.max(this.p, this.q * 0.16 * (1 - this.p)), aire = quieto ? 0 : this.p * this.brio;
    const arco = Math.sin(Math.PI * e);
    const alto = mezclar(this.suelo + 0.012, 0.08, e) + this.my + Math.sin(t * 1.15) * 0.028 * aire;
    const cx = mezclar(-0.05, 0, e) - arco * 0.05 + this.mx;
    let m = mover(cx, alto, mezclar(0.1, 0, e));
    m = por(m, girarY(mezclar(0, -0.14, e) + this.mx * 0.9 + this.vx * 0.22 + Math.sin(t * 0.7) * 0.035 * aire));
    m = por(m, girarX(mezclar(-Math.PI / 2 + 0.004, -0.17, e) - this.my * 0.6 + this.vy * 0.2 + Math.sin(t * 0.9 + 1) * 0.025 * aire));
    m = por(m, girarZ(mezclar(0.3, 0.02, e) + this.vx * 0.08 + Math.sin(t * 0.6) * 0.012 * aire));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p);
    gl.bindVertexArray(this.papel.vao);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniformMatrix4fv(u.uVista, false, this.vista);
    gl.uniformMatrix4fv(u.uModelo, false, m);
    gl.uniform2f(u.uMedida, ...this.medida);
    gl.uniform1f(u.uCurva, arco * 0.55 + Math.abs(this.vx) * 0.12 + 0.05 * e);
    gl.uniform1f(u.uRelieve, 0.13 * suave(e));
    gl.uniform1f(u.uOnda, 0.02 * arco + 0.005 * aire);
    gl.uniform1f(u.uTiempo, t % 1000);
    gl.uniform1f(u.uSuelo, this.suelo);
    gl.uniform1f(u.uBrillo, mezclar(0.95, 1.04, e));
    gl.uniform1f(u.uBrasa, arco * 0.5 + (this.lanzada ? 0 : this.q * 0.5));
    for (const r of [1, 0]) {
      gl.uniform1f(u.uReflejo, r);
      gl.drawElements(gl.TRIANGLES, this.papel.total, gl.UNSIGNED_SHORT, 0);
    }
  }
}

/* ---------- REPARO: la foto rota en pedazos con grosor ---------- */
const VERTICE_PEDAZO = `
attribute vec3 aP; attribute vec2 aC; attribute vec4 aR; attribute float aB; attribute vec3 aN;
uniform mat4 uVista; uniform float uUnido, uTiempo, uEscala, uAlReves, uAbre; uniform vec2 uGolpe, uFoto2;
varying vec2 vUv; varying float vB, vLuz, vCara, vRoto;
mat3 giro(vec3 e, float a){
  float c = cos(a), s = sin(a), o = 1. - c;
  return mat3(o*e.x*e.x+c, o*e.x*e.y+e.z*s, o*e.z*e.x-e.y*s, o*e.x*e.y-e.z*s, o*e.y*e.y+c, o*e.y*e.z+e.x*s, o*e.z*e.x+e.y*s, o*e.y*e.z-e.x*s, o*e.z*e.z+c);
}
void main(){
  vec2 desde = aC - uGolpe;
  float lejos = length(desde);
  float espera = min(lejos * .26 + aR.w * .16, .5);
  espera = mix(espera, .5 - espera, uAlReves);
  float roto = 1. - smoothstep(espera, espera + .5, uUnido);
  vec2 dir = desde / (lejos + .08);
  vec3 va = vec3(dir * vec2(uAbre, .5) * (.08 + .27 * aR.x) + (aR.zw - .5) * vec2(.14 * uAbre, .08), (aR.y - .62) * .95);
  va += vec3(sin(uTiempo * .55 + aR.x * 30.), cos(uTiempo * .48 + aR.y * 30.), 0.) * .016;
  va.xy -= aC * uEscala * (1. - uAbre) * .15;
  va.z *= .55 + .45 * uAbre;
  float ang = roto * (aR.z - .5) * 2.1 + roto * sin(uTiempo * .4 + aR.w * 20.) * .06;
  mat3 g = giro(normalize(vec3(aR.x - .5, aR.y - .5, (aR.w - .5) * .6) + .002), ang);
  vec3 w = (vec3(aC, 0.) + g * aP) * uEscala + va * roto;
  vec3 n = g * aN;
  vLuz = max(dot(n, normalize(vec3(-.35, .5, .85))), 0.);
  vCara = aN.z;
  vB = aB; vRoto = roto;
  vUv = (aC + aP.xy) / uFoto2 + .5;
  gl_Position = uVista * vec4(w, 1.);
}`;

const PEDAZO = `
precision highp float;
varying vec2 vUv; varying float vB, vLuz, vCara, vRoto;
uniform sampler2D uFoto; uniform float uCostura;
void main(){
  vec3 foto = texture2D(uFoto, vec2(vUv.x, 1. - vUv.y)).rgb;
  float brillo = pow(vLuz, 40.) * .1 * vRoto;
  vec3 frente = foto * mix(1., .3 + .66 * vLuz, vRoto) + brillo;
  float hilo = exp(-vB * 230.), halo = exp(-vB * 48.);
  frente += vec3(1., .72, .24) * (hilo * 1.1 + halo * .22) * uCostura;
  frente = mix(frente, vec3(.98, .78, .42) * (.25 + .75 * vLuz), hilo * .55 * vRoto);
  vec3 canto = mix(vec3(.14, .10, .05), vec3(.80, .56, .22), vLuz) + vec3(1., .66, .2) * uCostura * .8;
  gl_FragColor = vec4(mix(canto, frente, step(.5, vCara)), 1.);
}`;

const FOTO_ENTERA = `
precision mediump float; varying vec2 vUv; uniform sampler2D uFoto; uniform float uAlfa;
void main(){ gl_FragColor = vec4(texture2D(uFoto, vUv).rgb * uAlfa, uAlfa); }`;

class Reparo extends Escena {
  duracion = 2.8;
  vuelta = 1.1;
  curvaVuelta = (t) => 1 - Math.pow(1 - t, 2.4);
  costura = 0;
  golpe = [-0.12, 0.06];
  alReves = 0;
  async construir() {
    const { gl } = this;
    this.prog = programa(gl, VERTICE_PEDAZO, PEDAZO);
    this.progFoto = programa(gl, `attribute vec2 aP; varying vec2 vUv; uniform mat4 uVista; uniform vec2 uMitad;
      void main(){ vUv = vec2(aP.x, 1. - aP.y); gl_Position = uVista * vec4((aP * 2. - 1.) * uMitad, -.001, 1.); }`, FOTO_ENTERA);
    this.entera = malla(gl, this.progFoto, [0, 0, 1, 0, 0, 1, 1, 1], [["aP", 2]]);
    const A = this.img.naturalWidth / this.img.naturalHeight;
    this.A = A;
    this.pedazos = malla(gl, this.prog, this.romper(A), [["aP", 3], ["aC", 2], ["aR", 4], ["aB", 1], ["aN", 3]]);
  }
  // Celdas de Voronoi: más pequeñas cerca del golpe, como un cristal
  romper(A) {
    let s = 20261225;
    const azar = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const semillas = [];
    for (let i = 0; i < 74; i++) {
      const r = Math.pow(azar(), 0.72) * 1.05, a = azar() * TAU;
      const x = this.golpe[0] + Math.cos(a) * r, y = this.golpe[1] + Math.sin(a) * r * 0.72;
      if (Math.abs(x) < A / 2 && Math.abs(y) < 0.5) semillas.push([x, y]);
    }
    const datos = [], GROSOR = 0.028;
    for (const [sx, sy] of semillas) {
      let celda = [[-A / 2, -0.5], [A / 2, -0.5], [A / 2, 0.5], [-A / 2, 0.5]];
      for (const [ox, oy] of semillas) {
        if (ox === sx && oy === sy) continue;
        const mx = (sx + ox) / 2, my = (sy + oy) / 2, nx = ox - sx, ny = oy - sy;
        const lado = ([x, y]) => (x - mx) * nx + (y - my) * ny, corte = [];
        celda.forEach((p, i) => {
          const q = celda[(i + 1) % celda.length], a = lado(p), b = lado(q);
          if (a <= 0) corte.push(p);
          if (a < 0 !== b < 0) {
            const t = a / (a - b);
            corte.push([mezclar(p[0], q[0], t), mezclar(p[1], q[1], t)]);
          }
        });
        celda = corte;
        if (celda.length < 3) break;
      }
      if (celda.length < 3) continue;
      const cx = celda.reduce((v, p) => v + p[0], 0) / celda.length, cy = celda.reduce((v, p) => v + p[1], 0) / celda.length;
      const R = [azar(), azar(), azar(), azar()];
      const punto = (x, y, z, b, n) => datos.push(x - cx, y - cy, z, cx, cy, ...R, b, ...n);
      celda.forEach((p, i) => {
        const q = celda[(i + 1) % celda.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
        const n = [dy / l, -dx / l, 0], b = Math.abs((cx - p[0]) * n[0] + (cy - p[1]) * n[1]);
        punto(cx, cy, 0, b, [0, 0, 1]);
        punto(p[0], p[1], 0, 0, [0, 0, 1]);
        punto(q[0], q[1], 0, 0, [0, 0, 1]);
        for (const [v, z] of [[p, 0], [p, -GROSOR], [q, 0], [q, 0], [p, -GROSOR], [q, -GROSOR]]) punto(v[0], v[1], z, 0, n);
      });
    }
    return datos;
  }
  alMedir() {
    this.vista = camara(this.aspecto);
    this.escala = Math.min((2 * this.aspecto * (this.aspecto < 1.3 ? 0.88 : 0.7)) / this.A, 1.52);
    this.abre = this.aspecto < 1.3 ? 0.2 : 1;
  }
  alLanzar() {
    this.costura = 1;
    this.animar("costura", 0, 2.2, frenar);
  }
  alDeshacer(origen) {
    this.golpe = origen || [mezclar(-0.4, 0.4, Math.random()), mezclar(-0.2, 0.2, Math.random())];
    this.alReves = 1;
  }
  alEscuchar() {
    // Entera, se puede romper tocándola: se rompe desde donde se toca
    this.lienzo.addEventListener("click", (ev) => {
      if (!this.lanzada || this.p < 1) return;
      const r = this.lienzo.getBoundingClientRect();
      const x = (((ev.clientX - r.left) / r.width) * 2 - 1) * this.aspecto / this.escala, y = (1 - ((ev.clientY - r.top) / r.height) * 2) / this.escala;
      if (Math.abs(x) > this.A / 2 || Math.abs(y) > 0.5) return;
      this.deshacer([x, y]);
    });
  }
  paso() {
    if (this.p === 0 && this.alReves) this.alReves = 0;
    if (this.lanzada && this.p > 0.55 && this.p < 1) this.costura = Math.max(this.costura, suave(limitar((this.p - 0.55) / 0.4)));
  }
  dibujar(t) {
    const { gl } = this;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    if (this.p > 0.995) {
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(this.progFoto.p);
      gl.bindVertexArray(this.entera.vao);
      gl.uniformMatrix4fv(this.progFoto.u.uVista, false, this.vista);
      gl.uniform2f(this.progFoto.u.uMitad, (this.A / 2) * this.escala, 0.5 * this.escala);
      gl.uniform1f(this.progFoto.u.uAlfa, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    const { p, u } = this.prog;
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(p);
    gl.bindVertexArray(this.pedazos.vao);
    gl.uniformMatrix4fv(u.uVista, false, this.vista);
    gl.uniform1f(u.uUnido, this.lanzada ? Math.max(this.p, 0.26 * (1 - this.p)) : Math.max(this.p, this.q * 0.26));
    gl.uniform1f(u.uTiempo, quieto ? 0 : t % 1000);
    gl.uniform1f(u.uEscala, this.escala);
    gl.uniform1f(u.uAlReves, this.alReves);
    gl.uniform1f(u.uAbre, this.abre);
    gl.uniform2f(u.uGolpe, ...this.golpe);
    gl.uniform2f(u.uFoto2, this.A, 1);
    gl.uniform1f(u.uCostura, Math.max(this.costura, this.lanzada ? 0 : this.q * 0.5));
    gl.drawArrays(gl.TRIANGLES, 0, this.pedazos.total);
  }
}

const tipos = { lumos: Lumos, levioso: Levioso, reparo: Reparo };
for (const el of document.querySelectorAll(".escena")) new tipos[el.dataset.hechizo](el);
