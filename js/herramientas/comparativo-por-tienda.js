// Comparativo por tienda: dos años de ventas, 9 métricas y semáforo verde/rojo.
// Pasado a la web desde la skill «comparativo-por-tienda» (mismo cálculo y mismo formato que su script).
import { leerLibro, primeraHoja, nuevoLibro, libroABlob, nombreArchivo } from '../comun/excel.js';

const CANARIAS = new Set([4, 7, 9, 10]); // zonas de Canarias (columna «Zonas» = «Zona N»); el resto, Península
const COLUMNAS = ['Cantidad', 'Venta.Con.IVA', 'Venta.Sin.IVA', 'Precio', 'Descuento', 'Costo.Sin.IVA', 'Margen.Sin.IVA'];

// (nombre, formato, tipo de variación) · q=entero e=euros pp=porcentaje x=múltiplo · pct=(n-o)/o diff=n-o
const BLOQUES = [
  ['Cantidad', 'q', 'pct'], ['Venta c/IVA', 'e', 'pct'], ['Precio', 'e', 'pct'],
  ['Descuento', 'e', 'pct'], ['Costo s/IVA', 'e', 'pct'], ['Margen s/IVA (€)', 'e', 'pct'],
  ['Descuento medio', 'pp', 'diff'], ['Mark Up medio', 'x', 'diff'], ['Margen s/IVA (%)', 'pp', 'diff'],
];

const FUENTE = 'Arial';
const NAVY = 'FF1F3864', MIDBLUE = 'FF305496', LBLUE = 'FFD9E1F2', BAND = 'FFEEF3FA';
const VERDE_T = 'FF006100', VERDE_F = 'FFC6EFCE', ROJO_T = 'FF9C0006', ROJO_F = 'FFFFC7CE';
const borde = { style: 'thin', color: { argb: 'FFD0D0D0' } };
const BORDES = { left: borde, right: borde, top: borde, bottom: borde };
const relleno = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

const formato = k => ({ q: '#,##0', e: '#,##0.00', pp: '0.0%', x: '0.00"x"' }[k]);
const formatoVar = (tipo, v) => (v === 'pct' || tipo === 'pp') ? '+0.0%;-0.0%' : (tipo === 'x' ? '+0.00;-0.00' : '+0.0%;-0.0%');

function metricas(a) {
  const [cant, vciva, vsin, precio, desc, costo, margen] = a;
  return [cant, vciva, precio, desc, costo, margen,
    precio ? desc / precio : 0, costo ? precio / costo : 0, vsin ? margen / vsin : 0];
}

function region(zona) {
  const m = String(zona ?? '').match(/(\d+)/);
  return m && CANARIAS.has(Number(m[1])) ? 'Canarias' : 'Península';
}

const aNum = x => (x === null || x === undefined || x === '') ? 0 : Number(x) || 0;

/** Suma por tienda y estación. Devuelve { V: Map, I: Map, ALL: Map, lineas, sinTienda }. */
function agregar(matriz, y2, filtroRegion, nombreArchivo) {
  const cab = (matriz[0] || []).map(h => (h === null || h === undefined) ? h : String(h).trim());
  const idx = {};
  cab.forEach((h, i) => { if (h) idx[h] = i; }); // como el script: si una cabecera se repite, vale la última
  const faltan = ['Tienda', ...COLUMNAS].filter(c => !(c in idx));
  if (faltan.length) {
    throw new Error(`En «${nombreArchivo}» faltan las columnas: ${faltan.join(', ')}. ` +
      'Tiene que ser la exportación de ventas con una fila por línea (primera fila = cabecera).');
  }
  if (filtroRegion && !('Zonas' in idx)) {
    throw new Error(`En «${nombreArchivo}» no está la columna «Zonas», que hace falta para filtrar por región.`);
  }
  const iT = idx.Tienda, iTemp = idx.Temporada, iZ = idx.Zonas;
  const cols = COLUMNAS.map(c => idx[c]);
  const out = { V: new Map(), I: new Map(), ALL: new Map(), lineas: 0, sinTemporada: iTemp === undefined };
  const sumar = (mapa, t, vals) => {
    let a = mapa.get(t);
    if (!a) { a = [0, 0, 0, 0, 0, 0, 0]; mapa.set(t, a); }
    for (let i = 0; i < 7; i++) a[i] += vals[i];
  };
  for (let f = 1; f < matriz.length; f++) {
    const r = matriz[f];
    if (!r || r[iT] === null || r[iT] === undefined || r[iT] === '') continue;
    if (filtroRegion && iZ !== undefined && region(r[iZ]) !== filtroRegion) continue;
    const vals = cols.map(c => aNum(r[c]));
    const tNum = Number(r[iT]);
    const tienda = Number.isFinite(tNum) ? Math.trunc(tNum) : String(r[iT]).trim();
    sumar(out.ALL, tienda, vals);
    out.lineas++;
    if (iTemp !== undefined) {
      const t = String(r[iTemp] ?? '').toUpperCase();
      const est = t.includes('V' + y2) ? 'V' : (t.includes('I' + y2) ? 'I' : null);
      if (est) sumar(out[est], tienda, vals);
    }
  }
  return out;
}

function ordenTiendas(a, b) {
  const na = typeof a === 'number', nb = typeof b === 'number';
  if (na && nb) return a - b;
  if (na) return -1;
  if (nb) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

function hoja(libro, nombre, aggN, aggO, titulo, subtitulo, anioN, anioO, resaltar) {
  const ws = libro.addWorksheet(nombre, { views: [{ state: 'frozen', xSplit: 1, ySplit: 5, showGridLines: false }] });
  ws.getCell(1, 1).value = titulo;
  ws.getCell(1, 1).font = { name: FUENTE, bold: true, size: 15, color: { argb: NAVY } };
  ws.getCell(2, 1).value = subtitulo;
  ws.getCell(2, 1).font = { name: FUENTE, italic: true, size: 8, color: { argb: 'FF808080' } };
  const filaGrupo = 4, filaSub = 5, fila0 = 6;

  ws.mergeCells(filaGrupo, 1, filaSub, 1);
  const hc = ws.getCell(filaGrupo, 1);
  hc.value = 'Nº tienda';
  hc.font = { name: FUENTE, bold: true, color: { argb: 'FFFFFFFF' } };
  hc.fill = relleno(NAVY);
  hc.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  hc.border = BORDES;

  let col = 2;
  const bloques = [];
  BLOQUES.forEach(([nombreB, tipo, v], bi) => {
    ws.mergeCells(filaGrupo, col, filaGrupo, col + 2);
    const gc = ws.getCell(filaGrupo, col);
    gc.value = nombreB;
    gc.font = { name: FUENTE, bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    gc.fill = relleno(bi % 2 === 0 ? MIDBLUE : NAVY);
    gc.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    for (let j = 0; j < 3; j++) ws.getCell(filaGrupo, col + j).border = BORDES;
    const etqVar = (v === 'diff' && tipo === 'pp') ? 'Var. (p.p.)' : (v === 'diff' ? 'Var.' : 'Var. %');
    [anioN, anioO, etqVar].forEach((txt, j) => {
      const sc = ws.getCell(filaSub, col + j);
      sc.value = txt;
      sc.font = { name: FUENTE, bold: true, size: 9 };
      sc.fill = relleno(LBLUE);
      sc.alignment = { horizontal: 'center' };
      sc.border = BORDES;
    });
    bloques.push([tipo, v, col]);
    col += 3;
  });
  const ultimaCol = col - 1;

  const tiendas = [...new Set([...aggN.keys(), ...aggO.keys()])].sort(ordenTiendas);
  const cero = [0, 0, 0, 0, 0, 0, 0];

  function poner(r, mN, mO, { total = false, banda = false, resalte = false } = {}) {
    const idc = ws.getCell(r, 1);
    idc.alignment = { horizontal: 'center' };
    idc.border = BORDES;
    idc.font = { name: FUENTE, bold: total || resalte };
    if (resalte && !total) idc.fill = relleno('FFFFF2CC');
    else if (banda && !total) idc.fill = relleno(BAND);
    bloques.forEach(([tipo, v, c], i) => {
      const vN = mN[i], vO = mO[i];
      const c1 = ws.getCell(r, c), c2 = ws.getCell(r, c + 1), c3 = ws.getCell(r, c + 2);
      c1.value = vN; c2.value = vO;
      const variacion = (v === 'pct' && vO) ? (vN - vO) / vO : (v === 'diff' ? vN - vO : null);
      c3.value = variacion === null ? '' : variacion;
      for (const cc of [c1, c2]) {
        cc.font = { name: FUENTE, bold: total };
        cc.alignment = { horizontal: 'center' };
        cc.border = BORDES;
        cc.numFmt = formato(tipo);
        if (resalte && !total) cc.fill = relleno('FFFFF9E6');
        else if (banda && !total) cc.fill = relleno(BAND);
      }
      c3.alignment = { horizontal: 'center' };
      c3.border = BORDES;
      c3.numFmt = formatoVar(tipo, v);
      if (variacion !== null && variacion > 0) { c3.font = { name: FUENTE, bold: true, color: { argb: VERDE_T } }; c3.fill = relleno(VERDE_F); }
      else if (variacion !== null && variacion < 0) { c3.font = { name: FUENTE, bold: true, color: { argb: ROJO_T } }; c3.fill = relleno(ROJO_F); }
    });
  }

  tiendas.forEach((t, i) => {
    const r = fila0 + i;
    ws.getCell(r, 1).value = t;
    poner(r, metricas(aggN.get(t) || cero), metricas(aggO.get(t) || cero),
      { banda: i % 2 === 1, resalte: resaltar.has(String(t)) });
  });

  const totales = agg => {
    const T = [0, 0, 0, 0, 0, 0, 0];
    for (const t of tiendas) { const v = agg.get(t) || cero; for (let i = 0; i < 7; i++) T[i] += v[i]; }
    return T;
  };
  const filaTotal = fila0 + tiendas.length;
  ws.getCell(filaTotal, 1).value = 'Total';
  const TN = totales(aggN), TO = totales(aggO);
  poner(filaTotal, metricas(TN), metricas(TO), { total: true });
  const medio = { style: 'medium', color: { argb: NAVY } };
  for (let c = 1; c <= ultimaCol; c++) {
    const cell = ws.getCell(filaTotal, c);
    cell.border = { left: borde, right: borde, top: medio, bottom: medio };
    cell.font = { name: FUENTE, bold: true }; // como el script: la fila Total va en negrita negra (el fondo verde/rojo se queda)
  }
  ws.getColumn(1).width = 10;
  for (let c = 2; c <= ultimaCol; c++) ws.getColumn(c).width = 11;
  ws.getRow(filaGrupo).height = 30;
  return { tiendas: tiendas.length, TN: metricas(TN), TO: metricas(TO) };
}

const eur = n => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const ent = n => Math.round(n).toLocaleString('es-ES');
const pctTxt = (n, o) => o ? `${((n - o) / o * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %` : '—';

const anioActual = new Date().getFullYear();

export default {
  descripcion: 'Compara las ventas de dos años tienda a tienda con 9 métricas (cantidad, venta c/IVA, precio, descuento, coste, margen €, descuento medio, mark up y margen %) y semáforo verde/rojo. Puede separar Verano/Invierno y filtrar Península o Canarias.',
  instrucciones: [
    'Saca de Avelon la exportación de ventas de cada año, con <b>una fila por línea de venta</b>.',
    'Tienen que venir las columnas <code>Tienda</code>, <code>Temporada</code>, <code>Cantidad</code>, <code>Venta.Con.IVA</code>, <code>Venta.Sin.IVA</code>, <code>Precio</code>, <code>Descuento</code>, <code>Costo.Sin.IVA</code> y <code>Margen.Sin.IVA</code> (y <code>Zonas</code> si quieres filtrar por región). El orden da igual.',
    'Sube el archivo del año más reciente a la izquierda y el del año anterior a la derecha.',
    'Verano = la temporada contiene V + los 2 dígitos del año (V26); invierno = I + 2 dígitos (I26). Zonas 4, 7, 9 y 10 = Canarias.',
  ],
  entradas: [
    { id: 'nuevo', etiqueta: 'Ventas del año más reciente', ayuda: 'Ej.: ventas 2026' },
    { id: 'viejo', etiqueta: 'Ventas del año anterior', ayuda: 'Ej.: ventas 2025' },
  ],
  opciones: [
    { id: 'anioNuevo', etiqueta: 'Año más reciente', tipo: 'numero', defecto: String(anioActual) },
    { id: 'anioViejo', etiqueta: 'Año anterior', tipo: 'numero', defecto: String(anioActual - 1) },
    {
      id: 'region', etiqueta: 'Región', tipo: 'select', defecto: '',
      valores: [{ valor: '', texto: 'Todas las tiendas' }, { valor: 'Península', texto: 'Solo Península' }, { valor: 'Canarias', texto: 'Solo Canarias' }],
    },
    { id: 'resaltar', etiqueta: 'Tiendas a resaltar (opcional)', tipo: 'texto', ejemplo: 'Ej.: 35, 76' },
    { id: 'separar', etiqueta: 'Separar Verano e Invierno en pestañas', tipo: 'check', defecto: true },
  ],

  async ejecutar({ archivos, opciones, avisar }) {
    const anioN = String(opciones.anioNuevo || '').trim(), anioO = String(opciones.anioViejo || '').trim();
    if (!/^\d{4}$/.test(anioN) || !/^\d{4}$/.test(anioO)) throw new Error('Pon los dos años con 4 cifras (p. ej. 2026 y 2025).');
    const yN = anioN.slice(-2), yO = anioO.slice(-2);
    const reg = opciones.region || null;
    const resaltar = new Set(String(opciones.resaltar || '').split(/[\s,;]+/).filter(Boolean));

    avisar(`Leyendo ${archivos.nuevo.name}…`);
    const AN = agregar(primeraHoja(await leerLibro(archivos.nuevo, { fechas: false })), yN, reg, archivos.nuevo.name);
    avisar(`  ${AN.lineas.toLocaleString('es-ES')} líneas, ${AN.ALL.size} tiendas.`);
    avisar(`Leyendo ${archivos.viejo.name}…`);
    const AO = agregar(primeraHoja(await leerLibro(archivos.viejo, { fechas: false })), yO, reg, archivos.viejo.name);
    avisar(`  ${AO.lineas.toLocaleString('es-ES')} líneas, ${AO.ALL.size} tiendas.`);

    const avisos = [];
    if (opciones.separar && (AN.sinTemporada || AO.sinTemporada)) {
      throw new Error('Para separar Verano e Invierno hace falta la columna «Temporada» en los dos archivos (o desmarca la opción).');
    }

    avisar('Montando el Excel…');
    const libro = nuevoLibro();
    const txtReg = reg ? ` · ${reg}` : '';
    const resultados = [];
    if (opciones.separar) {
      resultados.push(['Verano', hoja(libro, `Verano V${yN} vs V${yO}`, AN.V, AO.V,
        `Comparativa por tienda — VERANO${txtReg} (V${yN} vs V${yO})`,
        `Verano = temporada contiene V${yN}/V${yO}. Var.% = (${anioN}-${anioO})/${anioO}. Verde = mejora, Rojo = empeora.`, anioN, anioO, resaltar)]);
      resultados.push(['Invierno', hoja(libro, `Invierno I${yN} vs I${yO}`, AN.I, AO.I,
        `Comparativa por tienda — INVIERNO${txtReg} (I${yN} vs I${yO})`,
        `Invierno = temporada contiene I${yN}/I${yO}. Var.% = (${anioN}-${anioO})/${anioO}. Verde = mejora, Rojo = empeora.`, anioN, anioO, resaltar)]);
      for (const [n, r] of resultados) if (!r.tiendas) avisos.push(`La pestaña de ${n} sale vacía: ninguna temporada contiene ${n === 'Verano' ? 'V' : 'I'}${yN} o ${n === 'Verano' ? 'V' : 'I'}${yO}.`);
    } else {
      resultados.push(['Total', hoja(libro, `${anioN} vs ${anioO}`, AN.ALL, AO.ALL,
        `Comparativa por tienda${txtReg} (${anioN} vs ${anioO})`,
        `Var.% = (${anioN}-${anioO})/${anioO}. Verde = mejora, Rojo = empeora.`, anioN, anioO, resaltar)]);
    }

    const nombre = nombreArchivo(`Comparativa por tienda ${anioN} vs ${anioO}${reg ? ' - ' + reg : ''}.xlsx`);
    const blob = await libroABlob(libro);

    const filas = resultados.map(([n, r]) => `<tr><td>${n}</td><td class="num">${r.tiendas}</td>
      <td class="num">${eur(r.TN[1])}</td><td class="num">${eur(r.TO[1])}</td><td class="num">${pctTxt(r.TN[1], r.TO[1])}</td>
      <td class="num">${ent(r.TN[0])}</td><td class="num">${ent(r.TO[0])}</td></tr>`).join('');
    return {
      mensaje: `Comparativa lista: ${resultados.map(([n, r]) => `${n} ${r.tiendas} tiendas`).join(' · ')}.`,
      avisos,
      descargas: [{ nombre, blob }],
      resumenHtml: `<table><thead><tr><th>Pestaña</th><th class="num">Tiendas</th>
        <th class="num">Venta c/IVA ${anioN}</th><th class="num">Venta c/IVA ${anioO}</th><th class="num">Var.</th>
        <th class="num">Uds. ${anioN}</th><th class="num">Uds. ${anioO}</th></tr></thead><tbody>${filas}</tbody></table>`,
    };
  },
};
