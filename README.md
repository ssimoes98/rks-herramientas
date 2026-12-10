# Herramientas RKS

App web interna del Dpto. de Producto de RKS. Cada apartado es una de las skills del robot pasada a la web:
el compañero sube sus Excel, la página hace los cálculos **en su navegador** y le devuelve el resultado para descargar.
Los archivos no se suben a ningún servidor.

## Cómo está hecha
- Página estática (HTML, CSS y JavaScript), publicada con GitHub Pages. No hay servidor ni base de datos.
- Leer Excel: SheetJS. Escribir Excel con formato: ExcelJS. Varios archivos en un .zip: JSZip.
- `js/app.js`: portada, buscador y página de cada herramienta (subida de archivos, opciones, descargas).
- `js/comun/excel.js`: utilidades comunes (buscar la tabla en la exportación, convertir números, estilos, descargar).
- `js/herramientas/indice.js`: catálogo de apartados. Las que no tienen `cargar` salen como «Próximamente».
- `js/herramientas/<id>.js`: una herramienta. Exporta `{ descripcion, instrucciones, entradas, opciones, ejecutar }`.

## Añadir una herramienta
1. Crear `js/herramientas/<id>.js` siguiendo el formato de las que ya hay.
2. En `js/herramientas/indice.js`, añadir `cargar: () => import('./<id>.js')` a su entrada.
3. Probar en local y subir los cambios (`git push`). GitHub Pages se actualiza en uno o dos minutos.

## Probar en local
```powershell
python -m http.server 4330 --directory herramientas-web
```
y abrir http://127.0.0.1:4330
