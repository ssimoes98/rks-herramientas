// Comparativo de stock: lectura de los informes de Avelon y cálculo. Lo usan el panel de la web y el Excel interactivo.
import { hojaAMatriz, normalizar, aNumero } from '../comun/excel.js';
import { TIENDAS } from './datos/descuentos-fijos.js';
import { ZONAS, REGIONALES } from './datos/zonas-tiendas.js';

export const METRICAS = ['pend', 'disp', 'vend', 'stock'];
export const NOMBRES = { pend: 'Uds. Pendts.', disp: 'Uds. Dispuestas', vend: 'Uds. Vend.', stock: 'Uds. Stock.' };
const BUSCADAS = { pend: 'udspendts', disp: 'udsdispuestas', vend: 'udsvend', stock: 'udsstock' };
const SIN_ZONA = 'No asignado', SIN_REGIONAL = 'Sin asignar';

const norm = s => String(s ?? '').replace(/[\s.]/g, '').toLowerCase();
const vacio = v => v === null || v === undefined || String(v).trim() === '';
const texto = v => String(v).replace(/\s+/g, ' ').trim();

const NOMBRE_TIENDA = new Map(TIENDAS.map(([n, nombre]) => [`T${n}`, nombre]));
const ZONA_TIENDA = new Map(Object.entries(ZONAS).flatMap(([z, l]) => l.map(t => [`T${t}`, /^\d+$/.test(z) ? `Zona ${z}` : z])));
export const nombreTienda = t => (NOMBRE_TIENDA.has(t) ? `${t} · ${NOMBRE_TIENDA.get(t)}` : t);

// ---------- Temporada y fecha, del nombre del archivo ----------
/** Temporadas del nombre del archivo: «V26 A FECHA» → V26; «STOCK V26 + I26» → V26 + I26. */
export function temporadaDe(nombre) {
  const t = normalizar(nombre).toUpperCase();
  const halladas = [];
  const re = /(?<![A-Z0-9])(?:(V|I|SS|FW|AW|PV|OI)[ .\-]?|(VERANO|INVIERNO|PRIMAVERA|OTONO)[ .\-]*)(?:20)?(\d{2})(?!\d)/g;
  for (const m of t.matchAll(re)) {
    const x = m[1] ? `${m[1]}${m[3]}` : `${m[2].replace('OTONO', 'OTOÑO')} ${m[3]}`;
    if (!halladas.includes(x)) halladas.push(x);
  }
  return halladas.join(' + ');
}
/** Año de la temporada («V26» → 26), para avisar si los archivos están al revés. */
export const anioTemporada = t => Math.max(...(String(t).match(/\d{2}(?!\d)/g) || [NaN]).map(Number));
export const anioDe = nombre => (nombre.match(/20\d{2}/g) || []).pop() || '';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Día y mes del nombre del archivo («16 SEPTIEMBRE», «26.11», «16-09») como dd-mm. */
export function diaMes(nombre) {
  const t = normalizar(nombre);
  const p = n => String(n).padStart(2, '0');
  const conMes = t.match(new RegExp(`(?:^|\\D)(\\d{1,2})\\s*(?:de\\s+)?(${MESES.join('|')})`));
  if (conMes) return `${p(conMes[1])}-${p(MESES.indexOf(conMes[2]) + 1)}`;
  const m = t.match(/(?:^|\D)(\d{1,2})[.\-_](\d{1,2})(?!\d)/);
  return m && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12 ? `${p(m[1])}-${p(m[2])}` : '';
}

// ---------- Lectura ----------
const CONOCIDAS = [['regional', /^regional/], ['zona', /^zona/], ['tienda', /^(n[ºo°]? ?)?tienda/], ['familia', /^familia/],
  ['marca', /^marca/], ['seccion', /^seccion/], ['linea', /^temporada/]];

/**
 * Lee un informe de stock de Avelon con los niveles que traiga (Zonas > Nº Tienda > Familia > Marca > Sección…).
 * Avelon pone una fila de subtotal por cada nivel: solo se suman las que no tienen otras debajo.
 */
export function leerInforme(libro, archivo) {
  let filas = null, h = -1, hoja = '';
  for (const n of libro.SheetNames) {
    filas = hojaAMatriz(libro.Sheets[n]);
    h = filas.findIndex(r => (r || []).some(c => norm(c) === BUSCADAS.stock));
    if (h >= 0) { hoja = n; break; }
  }
  if (h < 0) throw new Error(`En «${archivo}» no encuentro la columna «Uds. Stock.». Tiene que ser la exportación de stock de Avelon, sin tocar.`);
  const cab = filas[h].map(norm);
  const idx = METRICAS.map(k => cab.indexOf(BUSCADAS[k]));
  const faltan = METRICAS.filter((k, i) => idx[i] < 0).map(k => `«${NOMBRES[k]}»`);
  if (faltan.length) throw new Error(`En «${archivo}» falta la columna ${faltan.join(', ')}.`);

  // Columnas de nivel: las que van antes de la primera de datos.
  const primera = Math.max(1, cab.findIndex(c => c === 'partidas' || c.startsWith('uds')));
  const titulos = filas[h].slice(0, primera).filter(c => !vacio(c)).map(texto);
  if (!titulos.length) throw new Error(`En «${archivo}» la primera columna no tiene título (tendría que ser Zonas, Nº Tienda, Marca…).`);

  const crudas = [];
  let control = null;
  for (const r of filas.slice(h + 1)) {
    const cols = [];
    for (let c = 0; c < primera; c++) if (!vacio(r[c])) cols.push(c);
    if (!cols.length) continue;
    const v = idx.map(i => aNumero(r[i]));
    if (/^total( general)?$/i.test(texto(r[cols[0]]))) { control = v; continue; }
    crudas.push({ cols, r, v });
  }
  if (!crudas.length) throw new Error(`«${archivo}» no tiene ninguna línea de stock.`);

  const niveles = [...new Set(crudas.flatMap(l => l.cols))].sort((a, b) => a - b);
  const usados = new Set();
  const dims = niveles.map((_, i) => {
    const titulo = titulos[i] || `Nivel ${i + 1}`, t = normalizar(titulo);
    let id = CONOCIDAS.find(([, re]) => re.test(t))?.[0] || `x_${t}`;
    if (usados.has(id)) id = `x_${t}_${i}`;
    usados.add(id);
    return { id, titulo };
  });
  const lineas = [], actual = Array(niveles.length).fill(null), primeros = [0, 0, 0, 0];
  crudas.forEach(({ cols, r, v }, n) => {
    for (const c of cols) {
      const i = niveles.indexOf(c), t = texto(r[c]);
      actual[i] = dims[i].id === 'tienda' && /^\d+(\.0+)?$/.test(t) ? `T${Number(t)}` : t;
      actual.fill(null, i + 1);
    }
    if (cols[0] === niveles[0]) v.forEach((x, i) => { primeros[i] += x; });
    const sig = crudas[n + 1];
    if (sig && sig.cols[0] > cols[cols.length - 1]) return; // subtotal: debajo viene su detalle
    lineas.push({ k: Object.fromEntries(dims.map((d, i) => [d.id, actual[i] ?? `(sin ${d.titulo.toLowerCase()})`])), v });
  });
  return { dims, lineas, control: control || (niveles.length > 1 ? primeros : null), hoja, primeraHoja: hoja === libro.SheetNames[0] };
}

// ---------- Modelo ----------
const TITULOS = { regional: 'REGIONAL', zona: 'ZONA', tienda: 'TIENDA', familia: 'FAMILIA', marca: 'MARCA', seccion: 'SECCIÓN', linea: 'LÍNEA DE TEMPORADA' };
const PLURAL = { regional: 'Regionales', zona: 'Zonas (solo totales)', tienda: 'Tiendas', familia: 'Familias', marca: 'Marcas', seccion: 'Secciones', linea: 'Líneas de temporada' };
const ORDEN = ['regional', 'zona', 'tienda', 'familia', 'marca', 'seccion', 'linea'];
const num = s => { const m = String(s).match(/^\D*(\d+)$/); return m ? Number(m[1]) : Infinity; };
const alfabetico = (a, b) => num(a) - num(b) || (a < b ? -1 : a > b ? 1 : 0);
const porNumero = (a, b) => { const x = num(a), y = num(b); return x === y ? (a < b ? -1 : a > b ? 1 : 0) : x < y ? -1 : 1; };

/**
 * Junta los dos informes. `ant` y `act` son lo que devuelve leerInforme; `regionales`, el nombre de cada uno.
 * Devuelve { dims: [{id, titulo, valores}], filas: [{k: [posición en cada dim], y: 0|1, v: [4 métricas]}], vistas, zonaDe, avisos }.
 */
export function crearModelo(ant, act, { regionales = [] } = {}) {
  const avisos = [];
  const ids = new Set(act.dims.map(d => d.id));
  const titulos = { ...Object.fromEntries(act.dims.map(d => [d.id, d.titulo.toUpperCase()])), ...TITULOS };

  // Zona de cada tienda: la del informe actual, si no la del anterior, y si no hay columna Zonas, la lista fija.
  const zonaDe = new Map();
  if (ids.has('tienda')) {
    const vistas = [ant, act].map(R => {
      const m = new Map();
      if (ids.has('zona')) for (const { k } of R.lineas) if (!m.has(k.tienda)) m.set(k.tienda, k.zona);
      return m;
    });
    for (const R of [ant, act]) for (const { k } of R.lineas) {
      zonaDe.set(k.tienda, ids.has('zona') ? vistas[1].get(k.tienda) ?? vistas[0].get(k.tienda) : ZONA_TIENDA.get(k.tienda) || SIN_ZONA);
    }
    const cambian = [...vistas[1]].filter(([t, z]) => vistas[0].has(t) && vistas[0].get(t) !== z);
    if (cambian.length) avisos.push(`Han cambiado de zona y salen con la actual en las dos temporadas: ${cambian.map(([t, z]) => `${t} (de ${vistas[0].get(t)} a ${z})`).join(', ')}.`);
    if (!ids.has('zona')) avisos.push('Los informes no traen la columna Zonas: se ha usado la zona de cada tienda guardada en la web (Avelon, diciembre de 2026).');
    ids.add('zona');
  }
  if (ids.has('zona')) ids.add('regional');
  const nombreRegional = REGIONALES.map((z, i) => texto(regionales[i] || '') || `Zonas ${z.join('-')}`);
  const regionalDe = z => { const m = String(z).match(/^zona (\d+)$/i); const i = m ? REGIONALES.findIndex(l => l.includes(Number(m[1]))) : -1; return i < 0 ? SIN_REGIONAL : nombreRegional[i]; };
  const conRegional = act.dims.some(d => d.id === 'regional');

  const orden = [...ORDEN.filter(id => ids.has(id)), ...[...ids].filter(id => !ORDEN.includes(id))];
  const juntas = new Map();
  [ant, act].forEach((R, y) => {
    for (const { k, v } of R.lineas) {
      if (!v.some(Boolean)) continue;
      const q = { ...k };
      if (ids.has('tienda')) q.zona = zonaDe.get(k.tienda);
      if (ids.has('zona') && !conRegional) q.regional = regionalDe(q.zona);
      const claves = orden.map(id => q[id]), c = `${y}\u0001${claves.join('\u0001')}`;
      const f = juntas.get(c);
      if (f) v.forEach((x, i) => { f.v[i] += x; });
      else juntas.set(c, { claves, y, v: [...v] });
    }
  });
  const todas = [...juntas.values()];
  if (!todas.length) throw new Error('Los dos informes están a cero: no hay nada que comparar.');

  const dims = orden.map((id, i) => {
    const peso = new Map();
    for (const f of todas) peso.set(f.claves[i], (peso.get(f.claves[i]) || 0) + (f.y ? f.v[0] + f.v[3] : 0));
    const valores = [...peso.keys()];
    if (id === 'familia' || id === 'seccion') valores.sort((a, b) => peso.get(b) - peso.get(a) || alfabetico(a, b));
    else valores.sort(id === 'zona' || id === 'tienda' ? porNumero : (a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return { id, titulo: titulos[id] || id, valores };
  });
  const pos = dims.map(d => new Map(d.valores.map((v, i) => [v, i])));
  const filas = todas.map(f => ({ k: f.claves.map((v, i) => pos[i].get(v)), y: f.y, v: f.v }));

  // Vistas de la tabla. «Zonas y tiendas» lleva cada zona seguida de sus tiendas.
  const de = id => dims.findIndex(d => d.id === id);
  const vistas = [];
  const simple = id => { const i = de(id); return { id, titulo: PLURAL[id] || dims[i].titulo, cabecera: dims[i].titulo, items: dims[i].valores.map((v, n) => ({ tipo: 'n', etiqueta: id === 'tienda' ? nombreTienda(v) : v, dim: i, val: n })) }; };
  if (de('tienda') >= 0) {
    const iz = de('zona'), it = de('tienda'), items = [];
    dims[iz].valores.forEach((z, n) => {
      items.push({ tipo: 'g', etiqueta: z, dim: iz, val: n });
      dims[it].valores.forEach((t, m) => { if (zonaDe.get(t) === z) items.push({ tipo: 'h', etiqueta: nombreTienda(t), dim: it, val: m }); });
    });
    vistas.push({ id: 'zt', titulo: 'Zonas y tiendas', cabecera: 'ZONA / TIENDA', items });
  }
  for (const id of orden.filter(x => x !== 'tienda' && x !== 'regional')) vistas.push(simple(id));
  if (de('regional') >= 0) vistas.push(simple('regional'));
  // De entrada: zonas y tiendas; si el informe no trae tiendas, su último nivel.
  const inicial = de('tienda') >= 0 ? 'zt' : act.dims[act.dims.length - 1].id;
  return { dims, filas, vistas, inicial, zonaDe, regionalDe, avisos };
}

/** Valores que se pueden elegir en un filtro según lo ya elegido en los de encima (regional → zona → tienda). */
export function disponibles(modelo, sel, id) {
  const i = modelo.dims.findIndex(d => d.id === id);
  const encima = { zona: ['regional'], tienda: ['regional', 'zona'] }[id] || [];
  const filtros = encima.map(x => modelo.dims.findIndex(d => d.id === x)).filter(j => j >= 0 && sel[modelo.dims[j].id]?.size);
  if (!filtros.length) return modelo.dims[i].valores.map((_, n) => n);
  const ok = new Set();
  for (const f of modelo.filas) if (filtros.every(j => sel[modelo.dims[j].id].has(f.k[j]))) ok.add(f.k[i]);
  return [...ok].sort((a, b) => a - b);
}

/**
 * Aplica los filtros. `sel` = { idDim: Set de posiciones } (vacío = todas). Dentro de un filtro se suman los valores
 * elegidos y entre filtros se cruzan. Devuelve total e ítems visibles con sus 8 sumas: [pend ant, pend act, disp ant…].
 */
export function calcular(modelo, sel, vistaId) {
  const vista = modelo.vistas.find(v => v.id === vistaId);
  const activos = modelo.dims.map((d, i) => [i, sel[d.id]]).filter(([, s]) => s?.size);
  const total = Array(8).fill(0);
  const usadas = [...new Set(vista.items.map(it => it.dim))];
  const sumas = new Map(usadas.map(i => [i, new Map()]));
  for (const f of modelo.filas) {
    if (!activos.every(([i, s]) => s.has(f.k[i]))) continue;
    f.v.forEach((x, m) => { total[m * 2 + f.y] += x; });
    for (const i of usadas) {
      const m = sumas.get(i);
      if (!m.has(f.k[i])) m.set(f.k[i], Array(8).fill(0));
      const s = m.get(f.k[i]);
      f.v.forEach((x, j) => { s[j * 2 + f.y] += x; });
    }
  }
  const items = vista.items.map((it, n) => ({ ...it, n, s: sumas.get(it.dim).get(it.val) })).filter(it => it.s);
  return { vista, total, items };
}

/** Las 15 columnas de la tabla a partir de las 8 sumas: pendientes, dispuestas, vendidas, stock, stock total (y dif., var.) y %V/C. */
export function columnas(s) {
  const [pa, pn, da, dn, va, vn, sa, sn] = s;
  const ta = pa + sa, tn = pn + sn, ca = da > 0 ? va / da : null, cn = dn > 0 ? vn / dn : null;
  return [pa, pn, da, dn, va, vn, sa, sn, ta, tn, tn - ta, ta > 0 ? tn / ta - 1 : null, ca, cn, ca === null || cn === null ? null : (cn - ca) * 100];
}
