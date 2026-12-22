// Comparativo de stock: Excel interactivo en una sola hoja (PANEL), con el diseño del «comparable interactivo» de RKS.
// Los filtros son desplegables y todo va con fórmulas; las hojas DATOS, LISTAS y CALCULO van ocultas.
import { nuevoLibro, libroABlob } from '../comun/excel.js';
import { calcular, columnas, disponibles } from './comparativo-de-stock-modelo.js';

const NAVY = 'FF1F2A44', NAVY2 = 'FF34486E', CLARO = 'FFE9EDF4', LINEA = 'FFC9D1DE', AMARILLO = 'FFFFF2CC', AMARILLO2 = 'FFFFFBEE', GRIS = 'FF6B7A90';
const VERDE = 'FF1E7B3C', VERDE_F = 'FFD5F0DD', ROJO = 'FFB3261E', ROJO_F = 'FFF8D7D5', BANDA = 'FFF7F9FC';
const fuente = (size = 10, bold = false, color = 'FF222222', italic = false) => ({ name: 'Arial', size, bold, italic, color: { argb: color } });
const relleno = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const lado = (argb, style = 'thin') => ({ style, color: { argb } });
const CENTRO = { horizontal: 'center', vertical: 'middle', wrapText: true };
const F_U = '#,##0;-#,##0;"-"', F_D = '+#,##0;-#,##0;"="', F_P = '+0.0%;-0.0%;0.0%', F_VC = '0.0%', F_PP = '+0.0" pp";-0.0" pp";"="';

/** Las tiendas van sangradas debajo de su zona. */
const sangria = it => (it.tipo === 'h' ? '    ' : '') + it.etiqueta;
/** Letra de columna: 1 → A, 27 → AA. */
const L = n => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };

const HUECOS = [['B', 'B'], ['D', 'E'], ['G', 'H'], ['J', 'K'], ['M', 'N'], ['P', 'Q']]; // los seis filtros, como en el comparable
const FIJOS = [['regional', 'REGIONAL'], ['zona', 'ZONA'], ['tienda', 'TIENDA'], ['familia', 'FAMILIA'], ['marca', 'MARCA'], ['seccion', 'SECCIÓN']];
const F_FIL = 5, N_CEL = 4;           // filas de las celdas amarillas (4 por filtro)
const F_VISTA = 10, F_KPI = 12, F_TAB = 18, F_TOT = 21, F_ITEM = 22;

/** Texto sin espacios ni mayúsculas con el que se comparan los filtros («T401» = «401», «Zona 4» = «4»). */
function claveDe(id, v) {
  const t = String(v).replace(/ /g, '').toUpperCase();
  return id === 'tienda' ? t.replaceAll('T', '') : id === 'zona' ? t.replaceAll('ZONA', '').replaceAll('Z', '') : t;
}
function formulaClave(id, x) {
  const t = `SUBSTITUTE(UPPER(SUBSTITUTE(${x}," ","")),"TODAS","")`;
  return id === 'tienda' ? `SUBSTITUTE(SUBSTITUTE(${t},",","|"),"T","")` : id === 'zona' ? `SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(${t},",","|"),"ZONA",""),"Z","")` : t;
}

/** Reparto de los filtros en los seis huecos; lo que el informe no trae queda en gris (o lo ocupa otro nivel). */
export function repartoFiltros(dims) {
  const otros = dims.filter(d => !FIJOS.some(([id]) => id === d.id));
  return FIJOS.map(([id, titulo]) => dims.find(d => d.id === id) || (['familia', 'marca', 'seccion'].includes(id) && otros.shift()) || { id: null, titulo });
}

export async function excelInteractivo(modelo, { ant, act, subtitulo, sel = {}, vista = modelo.inicial }) {
  const { dims, filas, vistas } = modelo;
  const libro = nuevoLibro();
  libro.calcProperties.fullCalcOnLoad = true;
  const P = libro.addWorksheet('PANEL', { views: [{ state: 'frozen', ySplit: 10, showGridLines: false, zoomScale: 85 }], properties: { tabColor: { argb: NAVY } } });
  const D = libro.addWorksheet('DATOS', { state: 'hidden' });
  const LI = libro.addWorksheet('LISTAS', { state: 'hidden' });
  const C = libro.addWorksheet('CALCULO', { state: 'hidden' });
  const poner = (ref, valor, estilo = {}) => { const x = P.getCell(ref); if (valor !== undefined) x.value = valor; Object.assign(x, estilo); return x; };
  const f = (formula, result) => ({ formula, result: result ?? '' });

  // ---------- LISTAS: por cada nivel, valor · clave · ¿elegido? · (acumulado) · lista del desplegable ----------
  const reparto = repartoFiltros(dims);
  const celdaFiltro = id => { const i = reparto.findIndex(d => d.id === id); return i < 0 ? null : HUECOS[i][0]; };
  const elegido = dims.map(d => { const s = sel[d.id]; return n => (!s?.size || s.has(n) ? 1 : 0); });
  const colDe = i => 1 + i * 6;
  dims.forEach((d, i) => {
    const c = colDe(i), [cv, ck, ce, ca, cl] = [0, 1, 2, 3, 4].map(k => L(c + k));
    const hueco = celdaFiltro(d.id);
    LI.getCell(`${cv}1`).value = d.titulo;
    if (hueco) {
      const juntas = Array.from({ length: N_CEL }, (_, k) => `PANEL!$${hueco}$${F_FIL + k}`).join('&"|"&');
      const s = sel[d.id]?.size ? [...sel[d.id]].sort((a, b) => a - b).map(n => claveDe(d.id, d.valores[n])).join('|') : '';
      LI.getCell(`${ck}1`).value = f(`"|"&${formulaClave(d.id, juntas)}&"|"`, `|${s}|||`);
      LI.getCell(`${ce}1`).value = f(`IF(LEN(SUBSTITUTE(${ck}1,"|",""))=0,1,0)`, sel[d.id]?.size ? 0 : 1);
    } else LI.getCell(`${ce}1`).value = 1;
    LI.getCell(`${cl}2`).value = 'TODAS';
    // Los desplegables de zona y tienda solo enseñan lo que cabe en lo elegido por encima (regional → zona → tienda).
    const encima = ({ zona: ['regional'], tienda: ['regional', 'zona'] }[d.id] || []).map(x => dims.findIndex(q => q.id === x)).filter(j => j >= 0);
    const caben = disponibles(modelo, sel, d.id);
    if (encima.length) LI.getCell(`${ca}2`).value = 0;
    const padre = encima.map(j => { const m = new Map(); for (const x of filas) if (!m.has(x.k[i])) m.set(x.k[i], x.k[j]); return m; });
    let acum = 0;
    d.valores.forEach((v, n) => {
      const r = 3 + n;
      LI.getCell(`${cv}${r}`).value = v;
      LI.getCell(`${ck}${r}`).value = claveDe(d.id, v);
      LI.getCell(`${ce}${r}`).value = hueco ? f(`IF(${ce}$1=1,1,IF(ISNUMBER(FIND("|"&${ck}${r}&"|",${ck}$1)),1,0))`, elegido[i](n)) : 1;
      if (encima.length) {
        const pasa = encima.map((j, q) => `${L(colDe(j) + 2)}$${3 + padre[q].get(n)}`).join('*');
        acum += caben.includes(n) ? 1 : 0;
        LI.getCell(`${ca}${r}`).value = f(`${ca}${r - 1}+${pasa}`, acum);
        LI.getCell(`${cl}${r}`).value = f(`IFERROR(INDEX(${cv}$3:${cv}$${2 + d.valores.length},MATCH(${n + 1},${ca}$3:${ca}$${2 + d.valores.length},0)),"")`, n < caben.length ? d.valores[caben[n]] : '');
      } else LI.getCell(`${cl}${r}`).value = v;
    });
  });
  const cVista = L(colDe(dims.length));
  vistas.forEach((v, i) => { LI.getCell(`${cVista}${2 + i}`).value = v.titulo; });
  LI.getCell(`${cVista}1`).value = 'VER TABLA POR';

  // ---------- DATOS: una fila por combinación, con la posición de cada valor en LISTAS ----------
  const nD = dims.length, cM = nD + 2, cOk = nD + 6, ultD = filas.length + 1;
  D.getRow(1).values = ['Temporada (1 anterior, 2 actual)', ...dims.map(d => d.titulo), 'Pendientes', 'Dispuestas', 'Vendidas', 'Stock', 'Pasa filtros'];
  const conFiltro = dims.map((d, i) => (celdaFiltro(d.id) ? i : -1)).filter(i => i >= 0);
  filas.forEach((x, n) => {
    const ok = conFiltro.every(i => elegido[i](x.k[i])) ? 1 : 0;
    D.getRow(n + 2).values = [x.y + 1, ...x.k.map(k => k + 1), ...x.v, f(conFiltro.map(i => `LISTAS!$${L(colDe(i) + 2)}$${3 + x.k[i]}`).join('*') || '1', ok)];
  });
  const rango = c => `DATOS!$${L(c)}$2:$${L(c)}$${ultD}`;
  const suma = (m, y, extra = '') => `SUMIFS(${rango(cM + m)},${rango(1)},${y + 1},${rango(cOk)},1${extra})`;

  // ---------- CALCULO: una fila por línea posible de cada vista; solo se calcula la vista elegida ----------
  const iv = vistas.findIndex(v => v.id === vista);
  C.getRow(1).values = ['Vista', 'Tipo', 'Etiqueta', 'Posición', '¿Se ve?', 'Orden', 'Pend. ant.', 'Pend. act.', 'Disp. ant.', 'Disp. act.', 'Vend. ant.', 'Vend. act.', 'Stock ant.', 'Stock act.'];
  C.getCell('F2').value = 0;
  C.getCell('Q1').value = f(`IFERROR(MATCH(PANEL!$D$${F_VISTA},LISTAS!$${cVista}$2:$${cVista}$${1 + vistas.length},0),1)`, iv + 1);
  const R = calcular(modelo, sel, vista), vis = new Map(R.items.map(it => [it.n, it]));
  let rc = 3, orden = 0;
  vistas.forEach((v, i) => v.items.forEach((it, n) => {
    const dc = rango(2 + it.dim), hay = i === iv ? vis.get(n) : null;
    if (hay) orden++;
    C.getRow(rc).values = [i + 1, it.tipo, sangria(it), it.val + 1,
      f(`IF($A${rc}=$Q$1,IF(COUNTIFS(${dc},$D${rc},${rango(cOk)},1)>0,1,0),0)`, hay ? 1 : 0), f(`F${rc - 1}+E${rc}`, orden),
      ...[0, 1, 2, 3].flatMap(m => [0, 1].map(y => f(`IF($E${rc}=1,${suma(m, y, `,${dc},$D${rc}`)},0)`, hay ? hay.s[m * 2 + y] : 0)))];
    rc++;
  }));
  const ultC = rc - 1, maxItems = Math.max(...vistas.map(v => v.items.length)), ultP = F_ITEM + maxItems - 1;

  // ---------- PANEL ----------
  P.getColumn('A').width = 2; P.getColumn('B').width = 34;
  for (let c = 3; c <= 17; c++) P.getColumn(c).width = 11.5;
  P.getColumn('R').width = 2; P.getColumn('S').hidden = true; P.getColumn('T').hidden = true;
  P.mergeCells('B1:Q1');
  for (let c = 2; c <= 17; c++) { P.getCell(1, c).fill = relleno(NAVY); P.getCell(2, c).fill = relleno(NAVY2); }
  poner('B1', f('"COMPARATIVO DE STOCK · "&$P$2&" vs "&$N$2&" · RKS"', `COMPARATIVO DE STOCK · ${act} vs ${ant} · RKS`), { font: fuente(18, true, 'FFFFFFFF'), alignment: { vertical: 'middle', indent: 1 } });
  P.getRow(1).height = 34; P.getRow(2).height = 22;
  poner('B2', subtitulo, { font: fuente(10, false, 'FFDDE3EE', true), alignment: { vertical: 'middle', indent: 1 } });
  for (const [e, v, t, x] of [['M2', 'N2', 'Temp. anterior', ant], ['O2', 'P2', 'Temp. actual', act]]) {
    poner(e, t, { font: fuente(9, true, 'FFDDE3EE'), alignment: { horizontal: 'right', vertical: 'middle' } });
    poner(v, x, { font: fuente(11, true, NAVY), fill: relleno(AMARILLO), alignment: { ...CENTRO, wrapText: false, shrinkToFit: true }, numFmt: '@' });
  }

  reparto.forEach((d, i) => {
    const [a, b] = HUECOS[i], di = dims.indexOf(d);
    poner(`${a}${F_FIL - 1}`, d.titulo, { font: fuente(8, true, GRIS) });
    const s = d.id && sel[d.id]?.size ? [...sel[d.id]].sort((x, y) => x - y).map(n => d.valores[n]) : [];
    const comas = d.id === 'tienda' || d.id === 'zona';
    for (let k = 0; k < N_CEL; k++) {
      const r = F_FIL + k, ref = `${a}${r}`;
      if (a !== b) P.mergeCells(`${ref}:${b}${r}`);
      // Hasta cuatro elegidos, uno por celda; si son más, todos en la primera.
      const valor = !d.id ? (k ? null : 'No viene en el informe') : s.length > N_CEL ? (k ? null : s.join(comas ? ', ' : ' | ')) : s[k] ?? (k ? null : 'TODAS');
      poner(ref, valor, {
        font: d.id ? fuente(10, true, NAVY) : fuente(8, false, 'FF9AA5B5', true), numFmt: '@',
        fill: relleno(d.id ? (k ? AMARILLO2 : AMARILLO) : 'FFF1F3F6'), alignment: { horizontal: 'center', vertical: 'middle', shrinkToFit: true },
      });
      for (const c of new Set([a, b])) {
        P.getCell(`${c}${r}`).border = { left: c === a ? lado('FF8EA0BD') : undefined, right: c === b ? lado('FF8EA0BD') : undefined, top: lado(k ? 'FFD9DFEA' : 'FF8EA0BD'), bottom: k === N_CEL - 1 ? lado(NAVY, 'medium') : lado('FFD9DFEA') };
      }
      if (!d.id) continue;
      const cl = L(colDe(di) + 4), ca = L(colDe(di) + 3), ult = 2 + d.valores.length;
      P.getCell(ref).dataValidation = {
        type: 'list', allowBlank: true, showErrorMessage: !comas, errorStyle: 'stop', errorTitle: 'Filtro', error: 'Elige un valor de la lista.',
        formulae: [comas && LI.getCell(`${ca}2`).value === 0 ? `OFFSET(LISTAS!$${cl}$2,0,0,LISTAS!$${ca}$${ult}+1,1)` : `LISTAS!$${cl}$2:$${cl}$${ult}`],
      };
    }
  });
  P.getRow(F_FIL).height = 20;
  P.getRow(9).height = 6;

  poner(`B${F_VISTA}`, 'VER TABLA POR', { font: fuente(9, true, GRIS), alignment: { horizontal: 'right', vertical: 'middle', indent: 1 } });
  P.mergeCells(`D${F_VISTA}:E${F_VISTA}`);
  poner(`D${F_VISTA}`, vistas[iv].titulo, { font: fuente(10, true, NAVY), fill: relleno(AMARILLO), alignment: { ...CENTRO, wrapText: false, shrinkToFit: true } });
  for (const c of ['D', 'E']) P.getCell(`${c}${F_VISTA}`).border = { left: c === 'D' ? lado('FF8EA0BD') : undefined, right: c === 'E' ? lado('FF8EA0BD') : undefined, top: lado('FF8EA0BD'), bottom: lado(NAVY, 'medium') };
  P.getCell(`D${F_VISTA}`).dataValidation = { type: 'list', allowBlank: false, showErrorMessage: true, errorTitle: 'Vista', error: 'Elige una de la lista.', formulae: [`LISTAS!$${cVista}$2:$${cVista}$${1 + vistas.length}`] };
  const ayuda = 'Cada filtro admite hasta 4 valores, uno por celda. En ZONA y TIENDA también puedes escribir varias con comas: 7, 35, 401.';
  poner(`G${F_VISTA}`, f(`IF(COUNTIFS(${rango(cOk)},1)=0,"No hay datos con estos filtros: revisa que se crucen (p. ej. que la tienda sea de esa zona) o pon TODAS.","${ayuda}")`, R.items.length ? ayuda : 'No hay datos con estos filtros: revisa que se crucen (p. ej. que la tienda sea de esa zona) o pon TODAS.'),
    { font: fuente(9, false, GRIS, true), alignment: { vertical: 'middle' } });
  P.getRow(F_VISTA).height = 20;

  // Total: la primera fila de la tabla, para que no baile al filtrar.
  const T = columnas(R.total), ult = 17;
  const formatos = [...Array(10).fill(F_U), F_D, F_P, F_VC, F_VC, F_PP];
  const derivadas = r => [`IF($C${r}="","",C${r}+I${r})`, `IF($C${r}="","",D${r}+J${r})`, `IF($C${r}="","",L${r}-K${r})`, `IF(N($K${r})<=0,"",L${r}/K${r}-1)`,
    `IF(N($E${r})<=0,"",G${r}/E${r})`, `IF(N($F${r})<=0,"",H${r}/F${r})`, `IF(OR(O${r}="",P${r}=""),"",(P${r}-O${r})*100)`];
  // Orden de columnas: C-D pendientes, E-F dispuestas, G-H vendidas, I-J stock, K-L stock total, M dif., N var., O-P %V/C, Q dif. pp

  P.mergeCells(`B${F_TAB}:Q${F_TAB}`);
  const cab = vistas.map(v => v.cabecera);
  poner(`B${F_TAB}`, f(`"STOCK POR "&UPPER($D$${F_VISTA})`, `STOCK POR ${vistas[iv].titulo.toUpperCase()}`), { font: fuente(12, true, NAVY) });
  for (let c = 2; c <= ult; c++) P.getCell(F_TAB, c).border = { bottom: lado(NAVY, 'medium') };
  const h1 = F_TAB + 1, h2 = F_TAB + 2;
  P.mergeCells(`B${h1}:B${h2}`);
  poner(`B${h1}`, f(`CHOOSE(CALCULO!$Q$1,${cab.map(x => `"${x.replaceAll('"', '""')}"`).join(',')})`, cab[iv]));
  const grupos = [['PENDIENTES', 3, 2], ['DISPUESTAS', 5, 2], ['VENDIDAS', 7, 2], ['STOCK', 9, 2], ['STOCK TOTAL (stock + pendientes)', 11, 4], ['% V/C', 15, 3]];
  for (const [t, c0, n] of grupos) {
    P.mergeCells(h1, c0, h1, c0 + n - 1);
    P.getCell(h1, c0).value = t;
    P.getCell(h2, c0).value = f('$N$2', ant); P.getCell(h2, c0 + 1).value = f('$P$2', act);
    if (n === 4) { P.getCell(h2, c0 + 2).value = 'Dif. uds.'; P.getCell(h2, c0 + 3).value = 'Var. %'; }
    if (n === 3) P.getCell(h2, c0 + 2).value = 'Dif. pp';
  }
  for (let c = 2; c <= ult; c++) for (const r of [h1, h2]) {
    Object.assign(P.getCell(r, c), { font: fuente(9, true, 'FFFFFFFF'), fill: relleno(r === h1 || c === 2 ? NAVY : NAVY2), alignment: CENTRO, border: { left: lado('FF5A6E92'), right: lado('FF5A6E92') } });
  }
  P.getRow(h1).height = 18;
  poner(`B${F_TOT}`, 'TOTAL', { alignment: { vertical: 'middle' } });
  const formTot = [...[0, 1, 2, 3].flatMap(m => [0, 1].map(y => suma(m, y))), ...derivadas(F_TOT)];
  formTot.forEach((x, i) => { P.getCell(F_TOT, 3 + i).value = f(x, T[i]); });
  for (let c = 2; c <= ult; c++) {
    const x = P.getCell(F_TOT, c);
    Object.assign(x, { font: fuente(10, true, NAVY), fill: relleno(CLARO), border: { top: lado(NAVY, 'medium'), bottom: lado(NAVY, 'medium') } });
    if (c > 2) { x.numFmt = formatos[c - 3]; x.alignment = { horizontal: 'right' }; }
  }
  for (let n = 0; n < maxItems; n++) {
    const r = F_ITEM + n, it = R.items[n], v = it ? columnas(it.s) : [];
    P.getCell(r, 19).value = f(`IFERROR(MATCH(${n + 1},CALCULO!$F$3:$F$${ultC},0),"")`, it ? vistas.slice(0, iv).reduce((t, q) => t + q.items.length, 0) + it.n + 1 : '');
    P.getCell(r, 20).value = f(`IF($S${r}="","",INDEX(CALCULO!$B$3:$B$${ultC},$S${r}))`, it?.tipo);
    const b = P.getCell(r, 2);
    b.value = f(`IF($S${r}="","",INDEX(CALCULO!$C$3:$C$${ultC},$S${r}))`, it && sangria(it));
    b.font = fuente(10); b.alignment = { horizontal: 'left', vertical: 'middle', shrinkToFit: true };
    const form = [...Array.from({ length: 8 }, (_, i) => `IF($S${r}="","",INDEX(CALCULO!$${L(7 + i)}$3:$${L(7 + i)}$${ultC},$S${r}))`), ...derivadas(r)];
    form.forEach((x, i) => {
      const c = P.getCell(r, 3 + i);
      c.value = f(x, v[i]); c.numFmt = formatos[i]; c.alignment = { horizontal: 'right' };
      c.font = fuente(10, i === 8 || i === 9);
    });
  }

  // Tarjetas
  P.getRow(11).height = 8;
  const tarjetas = [['STOCK TOTAL', 'L', 'K', F_U], ['STOCK EN TIENDA', 'J', 'I', F_U], ['UDS. PENDIENTES', 'D', 'C', F_U], ['UDS. VENDIDAS', 'H', 'G', F_U], ['% V/C', 'P', 'O', F_VC]];
  const iCol = l => l.charCodeAt(0) - 67;
  tarjetas.forEach(([t, cn, ca, fmt], k) => {
    const c0 = 3 + 3 * k, [a, b, z] = [L(c0), L(c0 + 1), L(c0 + 2)], r = F_KPI, vc = fmt === F_VC;
    const n = T[iCol(cn)], o = T[iCol(ca)];
    for (const x of [r, r + 1]) P.mergeCells(`${a}${x}:${z}${x}`);
    for (const x of [r + 2, r + 3, r + 4]) P.mergeCells(`${b}${x}:${z}${x}`);
    poner(`${a}${r}`, t, { font: fuente(9, true, 'FFFFFFFF'), alignment: CENTRO });
    poner(`${a}${r + 1}`, f(`${cn}${F_TOT}`, n), { font: fuente(20, true, NAVY), alignment: CENTRO, numFmt: fmt });
    poner(`${a}${r + 2}`, f('$N$2', ant)); poner(`${b}${r + 2}`, f(`${ca}${F_TOT}`, o), { numFmt: fmt });
    poner(`${a}${r + 3}`, 'Dif.');
    poner(`${b}${r + 3}`, vc ? f(`Q${F_TOT}`, T[14]) : f(`${a}${r + 1}-${b}${r + 2}`, n - o), { numFmt: vc ? F_PP : F_D });
    poner(`${a}${r + 4}`, 'Var.');
    poner(`${b}${r + 4}`, f(`IF(N(${b}${r + 2})<=0,"",${a}${r + 1}/${b}${r + 2}-1)`, o > 0 ? n / o - 1 : ''), { numFmt: '▲ 0.0%;▼ 0.0%;"="' });
    for (let x = r; x <= r + 4; x++) for (const c of [a, b, z]) {
      const q = P.getCell(`${c}${x}`);
      q.fill = relleno(x === r ? NAVY : BANDA);
      q.border = { left: c === a ? lado(LINEA) : undefined, right: c === z ? lado(LINEA) : undefined, bottom: x === r + 4 ? lado(LINEA) : undefined };
      if (x > r + 1) { q.font = c === a ? fuente(9, true, GRIS) : fuente(10, true, 'FF333333'); q.alignment = { horizontal: c === a ? 'left' : 'right', indent: 1, shrinkToFit: c === a }; }
    }
  });
  poner(`B${F_KPI + 1}`, f('$P$2', act), { font: fuente(16, true, NAVY), alignment: { ...CENTRO, shrinkToFit: true, wrapText: false } });
  poner(`B${F_KPI + 2}`, f('"vs "&$N$2', `vs ${ant}`), { font: fuente(10, false, GRIS, true), alignment: { horizontal: 'center' } });
  P.getRow(F_KPI + 1).height = 32;

  // Colores que dependen de lo que se ve
  const cf = (ref, formula, style, priority) => P.addConditionalFormatting({ ref, rules: [{ type: 'expression', formulae: [formula], style, priority }] });
  const cfRelleno = argb => ({ type: 'pattern', pattern: 'solid', bgColor: { argb } });
  let p = 1;
  const semaforo = (ref, c) => {
    cf(ref, `AND(ISNUMBER(${c}),${c}>0)`, { font: { bold: true, color: { argb: VERDE } }, fill: cfRelleno(VERDE_F) }, p++);
    cf(ref, `AND(ISNUMBER(${c}),${c}<0)`, { font: { bold: true, color: { argb: ROJO } }, fill: cfRelleno(ROJO_F) }, p++);
  };
  for (const c of ['M', 'N', 'Q']) semaforo(`${c}${F_TOT}:${c}${ultP}`, `${c}${F_TOT}`);
  for (const c of ['D', 'P']) for (const r of [F_KPI + 3, F_KPI + 4]) semaforo(`${c}${r}`, `${c}${r}`);
  const cuerpo = `B${F_ITEM}:Q${ultP}`;
  // Raya a la izquierda de cada bloque, solo en las filas con datos.
  for (const c of ['C', 'E', 'G', 'I', 'K', 'O']) cf(`${c}${F_ITEM}:${c}${ultP}`, `AND($S${F_ITEM}<>"",$T${F_ITEM}<>"g")`, { border: { left: lado(LINEA), bottom: lado(LINEA) } }, p++);
  cf(cuerpo, `$T${F_ITEM}="g"`, { font: { bold: true, color: { argb: NAVY } }, fill: cfRelleno(CLARO), border: { top: lado('FF8EA0BD'), bottom: lado('FF8EA0BD') } }, p++);
  cf(cuerpo, `AND($S${F_ITEM}<>"",MOD(ROW(),2)=1)`, { fill: cfRelleno(BANDA), border: { bottom: lado(LINEA) } }, p++);
  cf(cuerpo, `$S${F_ITEM}<>""`, { border: { bottom: lado(LINEA) } }, p++);

  P.pageSetup = { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: `${h1}:${h2}` };
  return libroABlob(libro);
}
