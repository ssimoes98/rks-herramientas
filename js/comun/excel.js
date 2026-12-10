// Utilidades comunes para leer y escribir Excel en el navegador.
// Leer: SheetJS (window.XLSX), que entiende .xlsx, .xls y .csv.
// Escribir: ExcelJS (window.ExcelJS), que permite formatos, colores y fórmulas.

/** Quita tildes, pasa a minúsculas y deja un solo espacio entre palabras. */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Lee un archivo (File) y devuelve el libro de SheetJS. */
export async function leerLibro(archivo, { fechas = true, hojas } = {}) {
  const datos = await archivo.arrayBuffer();
  try {
    // Opciones "ligeras": sin estilos, fórmulas ni texto formateado, para que quepan exportaciones grandes.
    return window.XLSX.read(datos, {
      type: 'array', cellDates: fechas, cellFormula: false, cellHTML: false,
      cellText: false, cellStyles: false, sheets: hojas,
    });
  } catch (e) {
    throw new Error(`No se ha podido abrir «${archivo.name}». ¿Es un Excel?`);
  }
}

/** Primera hoja del libro como matriz. */
export function primeraHoja(libro) {
  return hojaAMatriz(libro.Sheets[libro.SheetNames[0]]);
}

/** Ordena como Python: por clave (array), comparando números y textos sin reglas de idioma. */
export function comparar(a, b) {
  for (let i = 0; i < a.length; i++) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
}

/** round(x, 3) de Python (redondeo al par en empates exactos). */
export function redondear3(x) {
  if (Number.isInteger(x * 16) && !Number.isInteger(x * 8)) {
    const f = Math.floor(x * 1000);
    return (f % 2 === 0 ? f : f + 1) / 1000;
  }
  return Number(x.toFixed(3));
}

/** Devuelve la hoja como matriz de filas (arrays), con valores ya calculados. */
export function hojaAMatriz(hoja) {
  return window.XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: null, blankrows: false });
}

/**
 * Busca en el libro la tabla que tenga todas las columnas pedidas
 * (las exportaciones de Avelon suelen traer filas de título antes de la cabecera).
 * `columnas` es un objeto { clave: ['nombre posible', 'otro nombre', ...] }.
 * Devuelve { hoja, filaCabecera, indices: {clave: nº columna}, filas: [array de arrays] }.
 */
export function buscarTabla(libro, columnas, { obligatorias = Object.keys(columnas), maxFilasCabecera = 30 } = {}) {
  const buscadas = Object.fromEntries(
    Object.entries(columnas).map(([clave, nombres]) => [clave, nombres.map(normalizar)])
  );
  for (const nombreHoja of libro.SheetNames) {
    const matriz = hojaAMatriz(libro.Sheets[nombreHoja]);
    for (let f = 0; f < Math.min(maxFilasCabecera, matriz.length); f++) {
      const cab = (matriz[f] || []).map(normalizar);
      const indices = {};
      for (const [clave, nombres] of Object.entries(buscadas)) {
        let i = cab.findIndex(c => nombres.includes(c));
        if (i < 0) i = cab.findIndex(c => c && nombres.some(n => c.startsWith(n)));
        if (i >= 0) indices[clave] = i;
      }
      if (obligatorias.every(k => k in indices)) {
        return { hoja: nombreHoja, filaCabecera: f, indices, cabecera: matriz[f], filas: matriz.slice(f + 1) };
      }
    }
  }
  const lista = obligatorias.map(k => `«${columnas[k][0]}»`).join(', ');
  throw new Error(`No encuentro las columnas ${lista} en el archivo. Revisa que sea la exportación correcta.`);
}

/** Convierte un valor de celda a número (acepta "1.234,56" y "12,5 %"). */
export function aNumero(valor) {
  if (valor === null || valor === undefined || valor === '') return 0;
  if (typeof valor === 'number') return valor;
  let t = String(valor).replace(/[€%\s]/g, '');
  if (t.includes(',') && t.includes('.')) t = t.replace(/\./g, '').replace(',', '.');
  else if (t.includes(',')) t = t.replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

/** Libro nuevo de ExcelJS. */
export function nuevoLibro() {
  const libro = new window.ExcelJS.Workbook();
  libro.creator = 'Herramientas RKS';
  libro.created = new Date();
  return libro;
}

/** Estilos de uso común para las hojas de salida. */
export const estilos = {
  cabecera: {
    font: { bold: true, color: { argb: 'FFFFFFFF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F1F1F' } },
    alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
  },
  total: {
    font: { bold: true },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDEDED' } },
  },
  verde: { font: { color: { argb: 'FF0F7A2F' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2F3E6' } } },
  rojo: { font: { color: { argb: 'FFB42318' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFDE4E1' } } },
  formatos: {
    euros: '#,##0.00 €;-#,##0.00 €',
    enteros: '#,##0;-#,##0',
    porcentaje: '0.00%;-0.00%',
  },
};

/** Aplica un objeto de estilo a una celda de ExcelJS. */
export function aplicarEstilo(celda, estilo) {
  for (const [k, v] of Object.entries(estilo)) celda[k] = v;
}

/** Convierte un libro de ExcelJS en Blob descargable. */
export async function libroABlob(libro) {
  const buffer = await libro.xlsx.writeBuffer();
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Junta varios archivos { nombre, blob } en un .zip. */
export async function comprimir(archivos) {
  const zip = new window.JSZip();
  for (const a of archivos) zip.file(a.nombre, a.blob);
  return zip.generateAsync({ type: 'blob' });
}

/** Limpia un texto para usarlo como nombre de archivo en Windows. */
export function nombreArchivo(texto) {
  return String(texto).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 120);
}

/** Fecha de hoy como DD.MM.AAAA. */
export function hoyTexto(separador = '.') {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return [p(d.getDate()), p(d.getMonth() + 1), d.getFullYear()].join(separador);
}
