# Tool

Web de herramientas. La primera es un conversor de formatos que funciona entero en el navegador: los archivos no se suben a ningún sitio.

```sh
bun install
bun run dev     # desarrollo, http://localhost:4321
bun run build   # genera dist/, que se puede alojar como sitio estático
bun run start   # sirve dist/
bun test
```

## Cómo está hecho

- `src/formats.ts`: formatos y rutas (qué entra, qué sale y con qué motor). El contador de la web se calcula aquí.
- `src/convert.ts`: elige el motor y encadena pasos.
- `src/engines/`: ImageMagick (imagen), Pandoc y Typst (documentos y PDF), pdf.js (leer PDF), FFmpeg (audio y vídeo), SheetJS (hojas), 7-Zip, three.js (3D), fonteditor (fuentes) y subtítulos propios.
- `src/stage.ts`: las letras de partículas. `src/main.ts`: la interfaz.

## Pruebas con los motores reales

`python tests/fixtures.py` crea los archivos de prueba (necesita FFmpeg). Con `bun run dev`, abre `/bench.html?g=imagen`
(o `documento`, `hoja`, `datos`, `audio`, `video`, `comprimido`, `3d`, `fuente`, `subtitulo`).

## Límites

- De PDF a Word se reconstruyen texto, títulos, listas, tablas e imágenes, no la maquetación exacta. No hay OCR.
- De `.doc` antiguo solo se extrae el texto. `.ppt` antiguo no está soportado.
- El vídeo va más lento que en un programa nativo, y el resultado tiene que caber en memoria.

Antes de publicarlo, revisa las licencias: FFmpeg (con x264) y Pandoc son GPL.

## Funciones

- Logo y «Convertir» vuelven al inicio; la lista se guarda y se recupera con «Volver a tus archivos».
- «Ver» abre el resultado; si original y resultado son imágenes o PDF, los compara con un corte móvil.
- «Unir en PDF» junta todos los archivos compatibles en `unido.pdf`.
- Se pueden soltar carpetas enteras.
- Atajos: `O` elegir, `/` buscar formato, `S` intercambiar, `Enter` convertir o descargar, `Esc` inicio.

## Despliegue en Pterodactyl

Se usa el egg [GitHub Auto Deploy con Bun](https://github.com/Spinnin34/ptero-bun-deploy)
con la rama `main`, el comando de compilación predeterminado y
`bash scripts/ptero.sh` como comando de inicio. El repositorio es público.

Cada 30 segundos se consulta GitHub. Si hay una revisión nueva, se descarga,
se compila y se reinicia el proceso de Tool dentro del contenedor. Varios
pushes seguidos pueden agruparse en una sola actualización. La consola
muestra el commit activo junto a `watching main`.
