# Hogwarts Legacy · Detalles del proyecto

[← Volver al inicio](https://github.com/FrankUsqAbant/astro-sitio-web#readme) · [Ver la web](https://frankusqabant.github.io/astro-sitio-web/)

Una web de práctica inspirada en el juego. [Astro](https://astro.build/) arma las páginas de antemano y [React](https://react.dev/) solo se usa en las tarjetas.

## Qué tiene

| Parte | Qué hace |
| :--- | :--- |
| **Inicio** | Video de fondo, logo que flota y dos botones |
| **Día y noche** | El botón del sol cambia toda la página y recuerda lo que elegiste |
| **Tarjetas** | Tres, con su marco dorado; se levantan al pasar el cursor |
| **Blog** | Tres noticias escritas en Markdown, cada una bajo un hechizo que se lanza dibujándolo (WebGL sin librerías) |
| **FAQ** | Preguntas que se abren al tocarlas |

## Cómo funciona

- **Páginas listas:** Astro las genera al publicar, así que el navegador recibe HTML y no espera a que se construya nada.
- **React solo donde hace falta:** las tarjetas son la única pieza que carga React.
- **Tema:** la primera vez sigue el de tu equipo; después manda lo que elijas.
- **Movimiento:** se apaga si tu equipo pide menos animaciones.

## Qué hay aquí

```
src/pages/        inicio, blog, FAQ y noticias
src/components/   menú, inicio, tarjetas, tema
src/layouts/      base de cada página
public/assets/    video, fotos y adornos
docs/             portada animada y esta página
```

## Verla en tu computadora

```bash
npm install
npm run dev
```

Cada cambio en `main` se publica solo en GitHub Pages.

## Licencia

El código se distribuye con licencia [MIT](../LICENSE). El nombre, el logo y las imágenes del juego pertenecen a sus dueños; aquí se usan solo como práctica.
