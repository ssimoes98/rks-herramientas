// Zona de cada tienda según Avelon (informe por Zonas y Nº Tienda de diciembre de 2026). Solo se usa cuando el
// informe que se sube no trae la columna Zonas: si la trae, manda el informe.
export const ZONAS = {
  1: [2, 3, 4, 7, 16, 61, 70, 86, 104, 107, 127, 128],
  2: [9, 12, 15, 26, 36, 48, 60, 72, 73, 76, 81, 98, 105, 112, 129, 131, 201],
  3: [22, 27, 44, 45, 53, 57, 58, 79, 88, 96, 103, 120],
  4: [18, 28, 49, 64, 65, 68, 84, 100, 106, 122, 202],
  5: [1, 8, 10, 11, 14, 19, 31, 54, 87, 102, 121, 123, 133, 203],
  6: [6, 24, 41, 55, 66, 77, 80, 90, 95, 101, 130],
  7: [23, 35, 39, 40, 50, 51, 83, 204],
  8: [29, 32, 62, 78, 82, 89, 108, 132],
  9: [21, 25, 34, 43, 63, 67, 71, 94, 134],
  10: [13, 20, 42, 69, 75, 85, 91, 92, 97],
  11: [56, 99, 109, 110, 111, 113, 114, 115, 116, 117, 118, 119],
  13: [401, 402, 403, 404],
  Online: [37, 38, 46, 137, 904, 906, 912],
};

/** Zonas de cada regional. Aquí no van nombres de personas (el código es público): cada uno los escribe en su navegador. */
export const REGIONALES = [[1, 2, 5, 6, 11, 12], [3, 4, 7, 8, 9, 10, 13]];
