# Tool

Web de herramientas en el navegador, empezando por un convertidor de formatos. Detalles en [README.md](README.md).

## Commits

- Cada cambio terminado lleva su propio commit y se sube a `main` en https://github.com/Spinnin34/Karmancos-Tool.git, sin esperar a que se pida.
- Antes del commit deben pasar `bunx tsc -p .` y `bun test`.
- Mensajes en español, cortos, que digan qué cambia para quien usa la web.
- Nunca se fuerza el push ni se suben claves, `node_modules/`, `dist/` ni archivos personales.

## Proyecto

- Bun para todo: `bun install`, `bun run dev`, `bun test`, `bun run build`. Nada de npm ni Node.js.
- Los archivos se convierten en el equipo del usuario; nunca se envían a un servidor.

## Diseño

- Solo dos colores: rojo `#ff0a14` y negro `#000`.
- La página no tiene scroll, tampoco en móvil.
- Tipografía Archivo en toda la interfaz. Solo las letras grandes de píxeles son angulares (Tektur), con esquinas suaves.
- Los píxeles se mueven con física: vuelan sueltos, dejan estela y orbitan el cursor al arrastrar.
- Sin sonidos ni ondas expansivas.
