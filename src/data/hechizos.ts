// Cada noticia del Blog está bajo un hechizo distinto.
// "trazo" es el dibujo que hay que seguir. En Lumos usa las coordenadas de la foto
// (1600 x 900) para terminar justo en la punta de la varita.
export const hechizos = {
  lumos: {
    nombre: "Lumos",
    lanzar: "Lanzar Lumos",
    deshacer: "Apagar la luz",
    pista: "o lleva la luz por la línea hasta la varita",
    despues: "La luz va a donde señales en la foto",
    lanzado: "La foto se ha iluminado.",
    trazo: "M 700 800 C 960 730 900 560 690 540 C 470 520 360 330 423 117",
    caja: "0 0 1600 900",
  },
  levioso: {
    nombre: "Levioso",
    lanzar: "Lanzar Levioso",
    deshacer: "Dejarla caer",
    pista: "o sigue la línea para levantarla del suelo",
    despues: "Señala a un lado y la foto te sigue",
    lanzado: "La foto está flotando.",
    trazo: "M 190 330 C 260 560 520 590 640 400 C 700 305 735 200 760 90",
    caja: "0 0 1000 760",
  },
  reparo: {
    nombre: "Reparo",
    lanzar: "Lanzar Reparo",
    deshacer: "Romperla otra vez",
    pista: "o cierra el círculo para unir los pedazos",
    despues: "o toca la foto donde quieras romperla",
    lanzado: "La foto está entera.",
    trazo: "M 500 130 C 705 130 870 260 870 400 C 870 540 705 670 500 670 C 295 670 130 540 130 400 C 130 260 295 130 500 130",
    caja: "0 0 1000 800",
  },
} as const;

export type Hechizo = keyof typeof hechizos;
