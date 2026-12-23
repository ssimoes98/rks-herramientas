// Catálogo de herramientas de la app.
// Cada entrada es un apartado de la portada. Las que tienen `cargar` ya funcionan;
// las demás salen como «Próximamente» hasta que se pasen a la web.
//
// Para añadir una herramienta:
//   1. Crear js/herramientas/<id>.js con un `export default { entradas, opciones, ejecutar }`.
//   2. Poner aquí `cargar: () => import('./<id>.js')` en su entrada.

export const grupos = [
  'Comparativos de ventas',
  'Stock y logística',
  'Facturación y descuentos',
  'Proveedores',
  'Avelon',
];

export const catalogo = [
  {
    id: 'comparativo-por-tienda',
    grupo: 'Comparativos de ventas',
    nombre: 'Comparativo por tienda',
    resumen: 'Ventas de dos años tienda a tienda con 9 métricas y semáforo verde/rojo.',
    cargar: () => import('./comparativo-por-tienda.js'),
  },
  {
    id: 'comparativo-por-seccion',
    grupo: 'Comparativos de ventas',
    nombre: 'Comparativo por sección',
    resumen: 'Ventas de dos años por sección, ordenado por venta con IVA, con semáforo.',
  },
  {
    id: 'comparativo-por-familia',
    grupo: 'Comparativos de ventas',
    nombre: 'Comparativo por familia',
    resumen: 'Ventas de dos años por familia, ordenado por venta con IVA, con semáforo.',
  },
  {
    id: 'comparativo-por-temporada',
    grupo: 'Comparativos de ventas',
    nombre: 'Comparativo por temporada',
    resumen: 'Ventas de dos años agrupadas por temporada y campaña, con semáforo.',
  },
  {
    id: 'comparable-por-periodo-de-venta',
    grupo: 'Comparativos de ventas',
    nombre: 'Comparable por periodo de venta',
    resumen: 'Comparable LFL por zona, 1ª/2ª venta, sección y tienda. Versión Dirección o Áreas.',
  },
  {
    id: 'comparable-interactivo',
    grupo: 'Comparativos de ventas',
    nombre: 'Comparable interactivo',
    resumen: 'Excel comparable año contra año con filtros para moverse por los datos.',
  },
  {
    id: 'comparativo-de-stock',
    grupo: 'Stock y logística',
    nombre: 'Comparativo de stock',
    resumen: 'Stock de dos temporadas con filtros de regional, zona, tienda, familia, marca y sección.',
    cargar: () => import('./comparativo-de-stock.js'),
  },
  {
    id: 'transitos-pendientes-emparejar',
    grupo: 'Stock y logística',
    nombre: 'Tránsitos pendientes de emparejar',
    resumen: 'Informe semanal de tránsitos y ODTs pendientes por zona, con arrastre a Seur.',
  },
  {
    id: 'pesos-facturacion',
    grupo: 'Facturación y descuentos',
    nombre: 'Pesos de facturación',
    resumen: 'Peso Verano vs Invierno en unidades y facturación por zona y tienda.',
  },
  {
    id: 'comprobacion-de-descuentos',
    grupo: 'Facturación y descuentos',
    nombre: 'Comprobación de descuentos',
    resumen: 'Cruza el informe de descuentos con ventas, Gold Service y promociones.',
    cargar: () => import('./comprobacion-de-descuentos.js'),
  },
  {
    id: 'sell-out-proveedores',
    grupo: 'Proveedores',
    nombre: 'Sell out por proveedor',
    resumen: 'Parte la exportación «Sell out a DD.MM.AAAA» en un Excel por proveedor, con su borrador de correo.',
    cargar: () => import('./sell-out-proveedores.js'),
  },
  {
    id: 'alta-articulos-avelon',
    grupo: 'Avelon',
    nombre: 'Alta de artículos',
    resumen: 'Excel maestro y XML de importación a partir de la proforma y las fotos.',
    cargar: () => import('./alta-articulos-avelon.js'),
  },
];
