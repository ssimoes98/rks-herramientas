// Comprobación semanal de descuentos y cambios de precio (skill «comprobacion-de-descuentos»).
// Cruza el informe de descuentos de una zona con su informe de ventas, Gold Service y los
// listados, y saca la plantilla SOLO con lo que hay que reclamar (más los descuentos de empleado
// y las líneas a revisar del último jueves, como pidió Simón).
import { leerLibro, buscarTabla, hojaAMatriz, nuevoLibro, libroABlob } from '../comun/excel.js';

// ---------- utilidades ----------
const DIA_MS = 86400000;
const fechaUTC = s => new Date(Math.round((s - 25569) * DIA_MS));
const diaDe = s => Math.floor(s + 1e-9);
const p2 = n => String(n).padStart(2, '0');
const ddmm = s => { const d = fechaUTC(s); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}`; };
const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
const r1 = x => Math.round((x + Number.EPSILON) * 10) / 10;
const e2 = x => r2(x).toFixed(2);
const c = x => Math.round(Number(x || 0) * 100); // céntimos
const num = v => (typeof v === 'number' ? v : (v === null || v === undefined || v === '' ? 0 : Number(String(v).replace(',', '.')) || 0));
const txt = v => (v === null || v === undefined ? '' : String(v));
const may = v => txt(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const fmtPct = x => (Number.isInteger(r1(x)) ? String(r1(x)) : r1(x).toFixed(1));
/** round() de Python: los empates exactos van al par. */
function redondeoPar(x) {
  const f = Math.floor(x);
  if (x - f === 0.5) return f % 2 === 0 ? f : f + 1;
  return Math.round(x);
}
/** Al ,95 más cercano (94,95 × 50 % = 47,475 → 47,95), como el script original: round(p + 0,05) − 0,05. */
const a95 = p => Math.max(0.95, r2(redondeoPar(p + 0.05) - 0.05));

function semanaISO(lunes) {
  const d = fechaUTC(lunes + 3); // jueves de esa semana
  const ene1 = Date.UTC(d.getUTCFullYear(), 0, 1);
  return 1 + Math.floor((d.getTime() - ene1) / DIA_MS / 7);
}
const diaSemana = s => fechaUTC(diaDe(s)).getUTCDay(); // 0 = domingo
const lunesDe = s => diaDe(s) - ((diaSemana(s) + 6) % 7);
function esUltimoJueves(s) {
  if (diaSemana(s) !== 4) return false;
  return fechaUTC(diaDe(s) + 7).getUTCMonth() !== fechaUTC(diaDe(s)).getUTCMonth();
}

// ---------- tiendas y regiones ----------
const OUTLETS = new Set([44, 62, 91, 96, 97, 134]);
function region(t) {
  if (t === 22 || t === 48) return 'PVP2';
  if ([13, 35, 39, 40, 42, 50, 51, 69, 85].includes(t)) return 'PVP3';
  if (OUTLETS.has(t)) return 'OUTLET';
  if (t >= 401 && t <= 404) return 'PVP4';
  if ([37, 38, 46, 47].includes(t) || t >= 900) return 'PVP5';
  if (t >= 201 && t <= 204) return 'XTI STORE';
  return 'PVP1';
}

// ---------- clasificación ----------
const FAMILIAS_CALZADO = new Set(['MODA JOVEN', 'MAN', 'MODA SPORT/CASUAL', 'MODA SENIOR', 'KIDS', 'UNISEX']);
function claseLinea(l) {
  const sec = may(l.sec), marca = may(l.marca);
  if (marca.startsWith('PRODUCTOS RUBIA')) return 'rubia';
  if (sec === 'UNDERWEAR' || sec === 'LEGWEAR') return 'intimo';
  if (sec.startsWith('BOLSAS') || marca.startsWith('RKS BOLSAS')) return 'bolsa';
  if (sec.startsWith('NO ASIGNADO')) return 'servicio';
  if (FAMILIAS_CALZADO.has(may(l.fam))) return 'calzado';
  return 'textil';
}
const aFullPrice = l => Math.abs(l.desc) < 0.005 && l.dif > -0.005;

/** Tipo de motivo manual según el código (por palabras clave, porque las etiquetas varían). */
const AUTOMATICOS = new Set(['REBAJAS', 'PROMOCIONES']);
function tipoCodigo(codigo) {
  const k = may(codigo);
  if (!k || k === 'REBAJAS' || k === 'PROMOCIONES' || k.startsWith('FIDELIZACION')) return null;
  if (k.includes('JUEVES')) return 'jueves';
  if (k.includes('CAMBIO TALLA')) return 'talla'; // cambio de talla que respeta el precio de la venta original: fuera
  if (k.includes('DEFECTO')) return 'defecto';
  if (k.includes('EMPLEADO')) return k.includes('XTI') ? 'emp_xti' : k.includes('40') ? 'emp_40' : 'emp_20';
  if (k.includes('ENVIO')) return 'envio';
  if (k.includes('AUTORIZADO')) return 'autorizado';
  if (k.includes('UNDERWEAR') || k.includes('INTIMO')) return 'intimo';
  if (k.includes('RUBIA')) return 'rubia';
  if (k.includes('50')) return 'promo50';
  return 'otro';
}
const ETIQUETA = {
  defecto: 'Defecto', emp_20: 'Empleado 20%', emp_40: 'Empleado 40%', emp_xti: 'Empleado XTI',
  autorizado: 'Autorizado dirección', envio: 'GASTOS DE ENVÍO 3.95€', intimo: 'PROMO ÍNTIMO AL 20%',
  rubia: 'PROMO RUBIA AL 20%', promo50: 'PROMO AL 50%',
};
const ORDEN_TIPO = ['defecto', 'emp_20', 'emp_40', 'emp_xti', 'autorizado', 'envio', 'intimo', 'rubia', 'promo50', 'otro'];
const esEmpleado = t => t === 'emp_20' || t === 'emp_40' || t === 'emp_xti';

// ---------- lectura ----------
async function abrir(archivo) {
  // Fechas como número de serie de Excel: evita desfases de zona horaria al leer y al escribir.
  return leerLibro(archivo, { fechas: false });
}

/** ¿Es un informe de descuentos? (el que tiene CodigoDescuento) */
function esDescuentos(libro) {
  const m = hojaAMatriz(libro.Sheets[libro.SheetNames[0]]);
  return m.slice(0, 30).some(f => (f || []).some(v => may(v) === 'CODIGODESCUENTO'));
}

async function leerDescuentos(libro) {
  const t = buscarTabla(libro, {
    idEmp: ['IdEmpleadoVenta'], emp: ['EmpleadoVenta'], tienda: ['IdTienda'], fecha: ['FechaVenta'], art: ['IdArticulo'],
    talla: ['Talla'], precio: ['PrecioActual'], valor: ['Valor%'], unidad: ['Unidad'], importe: ['ValorDescuento'],
    numero: ['Numero'], serie: ['Serie'], pedido: ['NroPedido'], marca: ['Marca'], ref: ['RefExterna'],
    codigo: ['CodigoDescuento'], empDesc: ['EmpleadoDescuento'], envia: ['TiendaEnvia'], dir: ['DirEnvio'],
  }, { obligatorias: ['tienda', 'fecha', 'art', 'importe', 'numero', 'serie', 'codigo'] });
  const i = t.indices, g = (f, k) => (i[k] === undefined ? null : f[i[k]]);
  return t.filas.filter(f => f && f[i.codigo] !== null && f[i.fecha] !== null).map((f, n) => ({
    n, emp: g(f, 'emp'), tienda: num(g(f, 'tienda')), fecha: num(g(f, 'fecha')), art: num(g(f, 'art')), talla: g(f, 'talla'),
    precio: num(g(f, 'precio')), valor: g(f, 'valor'), unidad: g(f, 'unidad'), importe: num(g(f, 'importe')),
    numero: txt(g(f, 'numero')).trim(), serie: txt(g(f, 'serie')).trim(), pedido: g(f, 'pedido'), marca: g(f, 'marca'),
    ref: g(f, 'ref'), codigo: txt(g(f, 'codigo')), empDesc: g(f, 'empDesc'), envia: g(f, 'envia'), dir: g(f, 'dir'),
  }));
}

const RE_TICKET = /^(\d+)\/(\d+)\/([A-Za-z0-9_.]+)-(\d+)$/;
async function leerVentas(libro) {
  const t = buscarTabla(libro, {
    tienda: ['Tienda'], emp: ['Nombre empleado línea'], fecha: ['Fecha/Hora'], art: ['Artículo'], talla: ['Talla'],
    pt: ['Precio tarifa'], precio: ['Precio'], marca: ['Marca'], tarifa: ['Tarifa'], dif: ['Diferencia'], ticket: ['Ticket'],
    sec: ['Sección'], fam: ['Familia'], q: ['Cantidad'], desc: ['Descuento'], v: ['Venta.Con.IVA'], nota: ['Nota de línea'],
  }, { obligatorias: ['tienda', 'fecha', 'art', 'pt', 'precio', 'tarifa', 'dif', 'ticket', 'sec', 'fam', 'q', 'desc', 'v'] });
  const i = t.indices, g = (f, k) => (i[k] === undefined ? null : f[i[k]]);
  const filas = [];
  for (const f of t.filas) {
    if (!f || f[i.ticket] === null || f[i.fecha] === null) continue;
    const ticket = txt(f[i.ticket]).trim();
    const m = ticket.match(RE_TICKET);
    filas.push({
      tienda: num(f[i.tienda]), emp: g(f, 'emp'), fecha: num(f[i.fecha]), art: num(f[i.art]), talla: g(f, 'talla'),
      pt: num(f[i.pt]), p: num(f[i.precio]), marca: g(f, 'marca'), tarifa: txt(f[i.tarifa]).trim(), dif: num(f[i.dif]),
      ticket, clave: m ? `${m[1]}|${m[3]}|${Number(m[4])}` : null, sec: g(f, 'sec'), fam: g(f, 'fam'),
      q: num(f[i.q]), desc: num(f[i.desc]), v: num(f[i.v]), nota: g(f, 'nota'),
    });
  }
  return { filas, conNota: i.nota !== undefined };
}

async function leerGoldService(archivos) {
  const ok = new Set();
  for (const a of archivos) {
    const libro = await abrir(a);
    const t = buscarTabla(libro, {
      fecha: ['Fecha Pedido'], pedido: ['Pedido'], fam: ['Familia'], cancel: ['Es línea cancelada'],
      devuelta: ['Es línea devuelta'], estado: ['Estado reserva (final)'],
    });
    const i = t.indices;
    for (const f of t.filas) {
      const m = txt(f?.[i.pedido]).trim().match(/^SD-(\d+)-/i);
      if (!m || f[i.fecha] === null) continue;
      if (may(f[i.estado]) !== 'VENDIDO' || may(f[i.cancel]) !== 'NO' || may(f[i.devuelta]) !== 'NO') continue;
      if (!FAMILIAS_CALZADO.has(may(f[i.fam]))) continue;
      ok.add(`${Number(m[1])}|${diaDe(num(f[i.fecha]))}`);
    }
  }
  return ok;
}

async function leerPromoCalzado(archivo) {
  const libro = await abrir(archivo);
  const nombre = libro.SheetNames.find(n => may(n) === 'ARTICULOS A REGALAR');
  if (!nombre) throw new Error(`«${archivo.name}» no tiene la hoja «Artículos a regalar».`);
  const m = hojaAMatriz(libro.Sheets[nombre]);
  const f0 = m.findIndex(f => (f || []).some(v => may(v) === 'ARTICULO'));
  const col = m[f0].findIndex(v => may(v) === 'ARTICULO');
  return new Set(m.slice(f0 + 1).map(f => num(f?.[col])).filter(Boolean));
}

async function leerTiendas(archivo) {
  const libro = await abrir(archivo);
  for (const nh of libro.SheetNames) {
    const m = hojaAMatriz(libro.Sheets[nh]);
    for (let f = 0; f < Math.min(30, m.length); f++) {
      const cab = (m[f] || []).map(may);
      const ct = cab.indexOf('TIENDA'), cd = cab.findIndex(v => v.startsWith('DIRECCION'));
      if (ct < 0 || cd < 0) continue;
      const cn = cab[ct + 1] ? ct : ct + 1; // el nombre va en la columna sin título junto a «TIENDA»
      const lista = [];
      for (const r of m.slice(f + 1)) {
        const cod = txt(r?.[ct]).trim().match(/^T\s*(\d+)$/i);
        if (!cod) continue;
        const nombre = txt(r[cn === ct ? ct : cn]).replace(/\s+/g, ' ').trim();
        lista.push({ t: Number(cod[1]), nombre, palabrasNombre: palabras(nombre), palabrasDir: palabras(r[cd]) });
      }
      if (lista.length) return lista;
    }
  }
  throw new Error(`No encuentro las columnas «TIENDA» y «DIRECCION» en «${archivo.name}».`);
}

// ---------- tarifas de outlet ----------
// Bloques de «Outlets tarifas.xlsx» identificados por su contenido (orden de pegado, desde 0).
const BLOQUES_CONOCIDOS = { 0: '1504', 1: '2213', 2: '2302', 3: '2425', 8: '2485', 12: '2670', 14: '2675', 17: '2716', 18: '2765' };
const NOMBRES_BLOQUE = { 3: '2425 OUTL FUERA I24,V24', 14: '2675 OUTL V26 50%', 17: '2716 OUTLET20% (I26)' };
const BLOQUES_INACTIVOS = new Set([4, 6, 19]);

async function leerOutlets(archivo) {
  const libro = await abrir(archivo);
  const nh = libro.SheetNames.find(n => may(n) === 'HOJA1') || libro.SheetNames[0];
  const m = hojaAMatriz(libro.Sheets[nh]);
  const cabeceras = [];
  m.forEach((f, k) => { if (may(f?.[0]) === 'ARTICULO') cabeceras.push(k); });
  const conocido = cabeceras.length === 20; // el fichero con el que se identificaron los bloques
  const precios = new Map(); // art -> [{bloque, precio}]
  cabeceras.forEach((ini, b) => {
    if (conocido && BLOQUES_INACTIVOS.has(b)) return;
    const cab = m[ini];
    const desde = cab.findIndex(v => may(v) === 'PR.COSTO');
    const grupos = [];
    cab.forEach((v, k) => {
      if (k <= Math.max(desde, 9) || typeof v !== 'number') return;
      if (v === 1 || !grupos.length) grupos.push([]);
      grupos[grupos.length - 1].push(k);
    });
    if (grupos.length < 3) return;
    const col = grupos[2][0];
    const fin = b + 1 < cabeceras.length ? cabeceras[b + 1] : m.length;
    for (let k = ini + 1; k < fin; k++) {
      const a = num(m[k]?.[0]), p = num(m[k]?.[col]);
      if (!a || !(p > 0)) continue;
      if (!precios.has(a)) precios.set(a, []);
      precios.get(a).push({ bloque: b, precio: p });
    }
  });
  const codigo = b => (conocido && BLOQUES_CONOCIDOS[b]) || `bloque ${b + 1}`;
  const nombre = b => (conocido && (NOMBRES_BLOQUE[b] ? `tarifa de outlet ${NOMBRES_BLOQUE[b]}`
    : BLOQUES_CONOCIDOS[b] ? `tarifa de outlet ${BLOQUES_CONOCIDOS[b]}` : null)) || `tarifa de outlet del bloque ${b + 1} de Outlets tarifas.xlsx`;
  return { precios, codigo, nombre, conocido, bloques: cabeceras.length };
}

// ---------- tienda de entrega a partir de DirEnvio ----------
const VACIAS = new Set(['CC', 'C', 'DE', 'LA', 'LAS', 'EL', 'LOS', 'Y', 'PASEO', 'PSEO', 'AVDA', 'AVD', 'AV', 'AVENIDA', 'CALLE', 'CL',
  'RKS', 'LOCAL', 'LOCALES', 'DEL', 'S', 'N', 'SN', 'PZA', 'PLAZA', 'CTRA', 'CRTA', 'CARRETERA', 'LOJA', 'NO', 'BAJO', 'PLANTA', 'I']);
function palabras(texto) {
  return new Set(may(texto).replace(/TARRASA|TERRASA\b/g, 'TERRASSA').split(/[^A-Z0-9]+/)
    .filter(w => w && !VACIAS.has(w) && !/^\d/.test(w)));
}
function tiendaDeDireccion(dir, tiendas) {
  const pd = palabras(dir);
  let mejor = null;
  for (const t of tiendas) {
    const nom = [...t.palabrasNombre];
    if (!nom.length) continue;
    const dentro = nom.filter(w => pd.has(w)).length;
    if (!dentro) continue;
    const exacto = dentro / nom.length;
    const calle = [...t.palabrasDir].filter(w => pd.has(w)).length;
    const k = [dentro, exacto, calle];
    if (!mejor || k[0] > mejor.k[0] || (k[0] === mejor.k[0] && (k[1] > mejor.k[1] || (k[1] === mejor.k[1] && k[2] > mejor.k[2])))) mejor = { t, k };
  }
  if (mejor) return mejor.t;
  let porCalle = null;
  for (const t of tiendas) {
    const n = [...t.palabrasDir].filter(w => pd.has(w)).length;
    if (n >= 2 && (!porCalle || n > porCalle.n)) porCalle = { t, n };
  }
  return porCalle?.t || null;
}

// ---------- salida ----------
const COLUMNAS = ['Semana', 'DESCUENTO', 'Tienda', 'Empleado venta', 'Fecha/Hora', 'Artículo', 'Talla', 'Precio', 'Valor',
  'IMPORTE RECLAMADO', 'Empleado descuento', 'Marca', 'Referencia.externa', 'OBSERVACIONES'];
const ANCHOS = [26, 32.3, 11.6, 41.4, 20.3, 15, 13.4, 10.4, 19.1, 26, 44.1, 27.6, 42.3, 86.6];
const FUENTE = { name: 'Aptos Narrow', size: 11 };
const ROJO = 'FF9C0006';

function hoja(libro, nombre, colorCabecera, filas) {
  const ws = libro.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = ANCHOS.map(w => ({ width: w }));
  const cab = ws.addRow(COLUMNAS);
  cab.height = 30;
  cab.eachCell(x => {
    x.font = { ...FUENTE, bold: true, color: { argb: colorCabecera ? 'FFFFFFFF' : 'FF000000' } };
    x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colorCabecera || 'FFD9E1F2' } };
    x.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  for (const f of filas) {
    const row = ws.addRow(f.valores);
    row.eachCell({ includeEmpty: true }, (x, k) => {
      x.font = { ...FUENTE, ...(f.gris ? { color: { argb: 'FF808080' } } : {}) };
      if (f.rojo) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFC7CE' } };
      if (k === 5) x.numFmt = 'dd/mm/yyyy hh:mm';
      if (k === 9 && f.valorPct) x.numFmt = '0.0"%"';
      if (k === 10) { x.numFmt = '#,##0.00 €'; x.font = { ...FUENTE, bold: true, color: { argb: ROJO } }; }
      if (f.rojo && (k === 2 || k === 14)) x.font = { ...FUENTE, bold: true, color: { argb: ROJO } };
    });
  }
  ws.autoFilter = `A1:N${filas.length + 1}`;
  return ws;
}

const n0 = n => n.toLocaleString('es-ES');
const eur = n => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

// ---------- proceso ----------
export async function comprobar({ descuentos: archDesc, ventas: archVentas, pedidos = [], historico = [], promo, outlets, tiendas: archTiendas }, avisar = () => {}) {
  const avisos = [];
  avisar(`Leyendo ${archDesc.name}…`);
  const todas = await leerDescuentos(await abrir(archDesc));
  if (!todas.length) throw new Error('El informe de descuentos está vacío.');

  // Semana: la del lunes más repetido en las fechas de dentro (no la del nombre del fichero).
  const cuenta = new Map();
  for (const d of todas) cuenta.set(lunesDe(d.fecha), (cuenta.get(lunesDe(d.fecha)) || 0) + 1);
  const lunes = [...cuenta].sort((a, b) => b[1] - a[1])[0][0];
  const domingo = lunes + 6, nSemana = semanaISO(lunes);
  const textoSemana = `${nSemana} (Del ${ddmm(lunes)} al ${ddmm(domingo)})`;
  const enSemana = s => diaDe(s) >= lunes && diaDe(s) <= domingo;
  const desc = todas.filter(d => enSemana(d.fecha));
  if (desc.length < todas.length) avisos.push(`Se descartan ${n0(todas.length - desc.length)} líneas del informe de descuentos que no son de la semana ${textoSemana}.`);
  avisar(`  Semana ${textoSemana}: ${n0(desc.length)} líneas de descuento.`);
  const tiendasZona = new Set(desc.map(d => d.tienda));

  // Ventas: la de la zona y la semana (la que más tiendas comparte con el informe de descuentos);
  // todas las demás alimentan el histórico de precios y las tarifas promo.
  // En «otros informes» pueden venir también informes de descuentos de otras semanas o de la otra
  // zona: sirven para quitar del histórico de precios los descuentos manuales.
  const listaVentas = [...archVentas, ...historico];
  const leidas = [], descHist = [todas];
  for (const a of listaVentas) {
    avisar(`Leyendo ${a.name}…`);
    const libro = await abrir(a);
    if (esDescuentos(libro)) { if (a !== archDesc) descHist.push(await leerDescuentos(libro)); continue; }
    const v = await leerVentas(libro);
    const dentro = v.filas.filter(f => enSemana(f.fecha)).length;
    const comunes = new Set(v.filas.filter(f => tiendasZona.has(f.tienda)).map(f => f.tienda)).size;
    leidas.push({ a, ...v, dentro, comunes });
  }
  const candidatas = leidas.filter(x => x.dentro > x.filas.length / 2).sort((a, b) => b.comunes - a.comunes);
  if (!candidatas.length) throw new Error(`Ningún informe de ventas es de la semana ${textoSemana}. Comprueba que has subido el de esta semana.`);
  const zona = candidatas[0];
  const ventas = zona.filas.filter(f => enSemana(f.fecha));
  avisar(`  Ventas de la zona: ${zona.a.name} (${n0(ventas.length)} líneas).`);
  const nTickets = new Set(ventas.map(f => f.ticket)).size;
  if (ventas.length < 5000) avisos.unshift(`El informe de ventas «${zona.a.name}» trae solo ${n0(ventas.length)} líneas (${n0(nTickets)} tickets); lo normal son ~24.000-28.000. Puede que se exportara con el campo «Filtro» lleno: revisa antes de reclamar nada.`);
  if (candidatas.length < 2) avisos.push('Solo hay un informe de ventas de esta semana: las tarifas promo se sacan solo de esta zona. Sube también el de la otra zona.');
  if (leidas.length - candidatas.length === 0) avisos.push('Sin informes de ventas de semanas anteriores: el «precio rebajado correcto» solo se busca en esta semana y saldrán más líneas con VERIFICAR TARIFA.');

  const tickets = new Map();
  for (const f of ventas) {
    if (!f.clave) continue;
    if (!tickets.has(f.clave)) tickets.set(f.clave, []);
    tickets.get(f.clave).push(f);
  }

  avisar('Leyendo Gold Service, promoción y tiendas…');
  const gold = await leerGoldService(pedidos);
  if (!pedidos.length) avisos.push('Sin informe de Gold Service: ninguna promoción se valida por venta de Gold Service.');
  const promo50 = await leerPromoCalzado(promo);
  const tiendas = archTiendas ? await leerTiendas(archTiendas) : [];
  const nombreTienda = new Map(tiendas.map(t => [t.t, t.nombre]));
  let outl = null;
  if (outlets) {
    avisar('Leyendo las tarifas de outlet…');
    outl = await leerOutlets(outlets);
    if (!outl.conocido) avisos.push(`«${outlets.name}» tiene ${outl.bloques} tarifas pegadas (se esperaban 20): las tarifas se citan como «bloque N» y no se descarta ninguna como inactiva. Hay que repetir la comprobación de coincidencias.`);
  } else avisos.push('Sin «Outlets tarifas.xlsx»: en los outlets el precio correcto se busca en el histórico de ventas.');

  // Histórico de precios rebajados: última venta con Diferencia 0 y Descuento ≠ 0 (solo ventas).
  // Los descuentos manuales de esa línea (promos manuales, empleado, defecto…) no son una rebaja:
  // se vuelven a sumar y, si no queda rebaja automática, la venta no cuenta.
  // Para las ventas a mano solo vale una rebaja de verdad («Rebajas»): también se suman las «Promociones».
  const manualHist = new Map(), promoHist = new Map();
  for (const lista of descHist) for (const d of lista) {
    if (d.importe >= 0 || may(d.codigo) === 'REBAJAS') continue;
    const k = `${d.tienda}|${d.serie}|${Number(d.numero)}|${d.art}`;
    const m = may(d.codigo) === 'PROMOCIONES' ? promoHist : manualHist;
    m.set(k, (m.get(k) || 0) - d.importe);
  }
  const ultTienda = new Map(), ultRegion = new Map();
  const listaTienda = new Map(), listaRegion = new Map();
  const apuntar = (m, k, f, precio) => { const o = m.get(k); if (!o || f.fecha > o.fecha) m.set(k, { fecha: f.fecha, precio }); };
  for (const x of leidas) for (const f of x.filas) {
    if (f.q <= 0 || Math.abs(f.dif) > 0.005 || Math.abs(f.desc) < 0.005 || f.art === 49109) continue;
    const k = `${f.clave}|${f.art}`;
    const neto = (f.v + (manualHist.get(k) || 0)) / f.q;
    if (c(neto) >= c(f.pt)) continue;
    const precio = a95(neto);
    const kt = `${f.tienda}|${f.art}`, kr = `${region(f.tienda)}|${f.art}`;
    apuntar(ultTienda, kt, f, precio);
    apuntar(ultRegion, kr, f, precio);
    // Lista para las ventas a mano: desde el lunes de la semana anterior y sin contar las «Promociones».
    const neto2 = neto + (promoHist.get(k) || 0) / f.q;
    if (diaDe(f.fecha) >= lunes - 7 && c(neto2) < c(f.pt)) {
      const v = { fecha: f.fecha, precio: a95(neto2) };
      for (const [L, kk] of [[listaTienda, kt], [listaRegion, kr]]) { if (!L.has(kk)) L.set(kk, []); L.get(kk).push(v); }
    }
  }

  // ---------- DESCUENTOS ----------
  // Rebajas/Promociones automáticas por ticket + artículo (para la promo del último jueves).
  const rebajado = new Set();
  const manuales = [];
  for (const d of desc) {
    d.tipo = tipoCodigo(d.codigo);
    d.clave = `${d.tienda}|${d.serie}|${Number(d.numero)}`;
    if (d.tipo === null) { if (d.importe < 0 && AUTOMATICOS.has(may(d.codigo))) rebajado.add(`${d.clave}|${d.art}`); continue; }
    manuales.push(d);
  }
  // Devoluciones: fuera la positiva y la última venta igual anterior o del mismo momento (nunca una posterior).
  manuales.sort((a, b) => a.fecha - b.fecha || a.n - b.n);
  const quitadas = new Set();
  let nDevol = 0;
  for (const d of manuales) {
    if (d.importe <= 0) continue;
    quitadas.add(d); nDevol++;
    let par = null;
    for (const o of manuales) {
      if (o.fecha > d.fecha) break;
      if (!quitadas.has(o) && o.importe < 0 && o.tienda === d.tienda && o.art === d.art &&
          c(-o.importe) === c(d.importe) && o.codigo === d.codigo) par = o;
    }
    if (par) quitadas.add(par);
  }
  const vivas = manuales.filter(d => !quitadas.has(d) && d.importe < 0 && d.tipo !== 'talla');
  // Descuentos manuales de cada línea de ticket: lo «cobrado» en un cambio de precio es antes de ellos.
  const manualLinea = new Map();
  // (todo lo que no sea Rebajas ni Promociones, también la Fidelización 10 %, que está fuera del control).
  for (const d of desc) {
    if (quitadas.has(d) || d.importe >= 0 || AUTOMATICOS.has(may(d.codigo))) continue;
    const k = `${d.clave}|${d.art}`;
    manualLinea.set(k, (manualLinea.get(k) || 0) - d.importe);
  }

  // Tarifas promo activas de la semana: las tarifas con PROMO en el nombre (de los informes de ventas
  // de la semana de las dos zonas).
  // Precio de cada artículo = el precio cobrado más repetido; cuenta desde el día en que aparece.
  const promoTarifa = new Map(); // art -> [{tarifa, precio, desde}]
  {
    const porTarifa = new Map();
    const anotar = (tarifa, f, precio) => {
      if (!porTarifa.has(tarifa)) porTarifa.set(tarifa, { desde: diaDe(f.fecha), arts: new Map() });
      const T = porTarifa.get(tarifa);
      T.desde = Math.min(T.desde, diaDe(f.fecha));
      if (!T.arts.has(f.art)) T.arts.set(f.art, new Map());
      T.arts.get(f.art).set(precio, (T.arts.get(f.art).get(precio) || 0) + 1);
    };
    for (const x of candidatas) for (const f of x.filas) {
      if (!enSemana(f.fecha) || f.q <= 0 || !may(f.tarifa).includes('PROMO')) continue;
      anotar(f.tarifa, f, r2(f.v / f.q));
    }
    for (const [tarifa, T] of porTarifa) for (const [art, cnt] of T.arts) {
      const precio = [...cnt].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
      if (!promoTarifa.has(art)) promoTarifa.set(art, []);
      promoTarifa.get(art).push({ tarifa, precio, desde: T.desde });
    }
  }
  /** La tarifa promo activa ese día con el precio más bajo. */
  const promoPara = (art, dia) => (promoTarifa.get(art) || []).filter(p => p.desde <= dia).sort((a, b) => a.precio - b.precio)[0] || null;

  const filasDesc = [], filasJueves = [];
  const cuentaMotivo = new Map();
  const motivo = (m, importe) => { const o = cuentaMotivo.get(m) || { n: 0, e: 0 }; o.n++; o.e += importe || 0; cuentaMotivo.set(m, o); };
  const fila = (d, etiqueta, obs, importe, extra = {}) => ({
    ...extra, tipo: d.tipo, tienda: d.tienda, fecha: d.fecha,
    valores: [textoSemana, etiqueta, d.tienda, d.emp, d.fecha, d.art, d.talla, d.precio, d.valor, importe, d.empDesc, d.marca, d.ref, obs],
  });
  const pctAplicado = d => (num(d.unidad) === 0 && d.unidad !== null && d.precio ? Math.abs(d.importe) / d.precio * 100 : num(d.valor));
  const ticketDe = d => tickets.get(d.clave) || [];
  const lleva = lineas => [...new Set(lineas.filter(l => l.q > 0 && claseLinea(l) !== 'bolsa').map(l => l.art))].join(', ');
  const hayGold = d => gold.has(`${d.tienda}|${diaDe(d.fecha)}`);
  const juevesGrupos = new Map();
  const fueraDeFecha = new Map();

  // Cupo N−1 de íntimo/Rubia: por ticket, qué líneas de la promo del 20 % sobran.
  const cupoSobra = new Set();
  {
    const porTicket = new Map();
    for (const d of vivas) if (d.tipo === 'intimo' || d.tipo === 'rubia') {
      if (!porTicket.has(d.clave)) porTicket.set(d.clave, []);
      porTicket.get(d.clave).push(d);
    }
    for (const [clave, lineasPromo] of porTicket) {
      const lin = tickets.get(clave) || [];
      const intimo = lin.filter(l => l.q > 0 && claseLinea(l) === 'intimo');
      const rubia = intimo.length ? lin.filter(l => l.q > 0 && claseLinea(l) === 'rubia') : [];
      const N = [...intimo, ...rubia].reduce((s, l) => s + l.q, 0);
      const sobran = lineasPromo.length - Math.max(0, N - 1);
      if (N >= 2 && sobran > 0) [...lineasPromo].sort((a, b) => a.precio - b.precio).slice(0, sobran).forEach(d => cupoSobra.add(d));
    }
  }

  for (const d of vivas) {
    const t = d.tipo, importe = r2(Math.abs(d.importe));
    const jueves = esUltimoJueves(d.fecha);
    if (t === 'jueves' || (jueves && !['defecto', 'envio', 'intimo', 'rubia', 'promo50'].includes(t))) {
      const k = `${d.clave}|${d.art}|${diaDe(d.fecha)}`;
      if (!juevesGrupos.has(k)) juevesGrupos.set(k, []);
      juevesGrupos.get(k).push(d);
      continue;
    }
    if (t === 'defecto') {
      const pct = pctAplicado(d);
      if (pct <= 10 + 1e-9) continue;
      filasDesc.push(fila(d, ETIQUETA.defecto, `Descuento por defecto mayor al 10% (aplicado ${fmtPct(pct)}%), necesitamos foto en Drive`, importe));
      motivo('Defecto > 10 %', importe);
    } else if (esEmpleado(t)) {
      const dia = fechaUTC(d.fecha).getUTCDate();
      if (dia <= 7) {
        filasDesc.push(fila(d, ETIQUETA[t], 'Dentro del periodo de descuentos de empleado (días 1 al 7 del mes): correcto, no se reclama', null, { gris: true, orden: 1 }));
        motivo('Empleado dentro del periodo (sin importe)', 0);
      } else {
        filasDesc.push(fila(d, ETIQUETA[t], `FUERA DE FECHA: descuento de empleado aplicado el ${ddmm(d.fecha)}, fuera del periodo de descuentos de empleado (días 1 al 7 del mes): se reclama`, importe, { rojo: true, orden: 0 }));
        motivo('Empleado fuera de fecha', importe);
        fueraDeFecha.set(d.tienda, (fueraDeFecha.get(d.tienda) || 0) + 1);
      }
    } else if (t === 'autorizado') {
      filasDesc.push(fila(d, ETIQUETA.autorizado, 'Descuento autorizado por dirección: confirmar quién lo autorizó', importe));
      motivo('Autorizado dirección', importe);
    } else if (t === 'envio') {
      if (c(importe) !== 395) continue; // solo los de 3,95 €
      const ped = txt(d.pedido).trim();
      const pre = ped ? `Pedido ${ped}. ` : 'Sin nº de pedido en el informe. ';
      const envia = num(d.envia);
      const dir = txt(d.dir).trim();
      let obs;
      if (!may(dir).startsWith('RKS')) obs = `${pre}Prepara T${envia} y se entrega en un domicilio particular, no en tienda: el cargo procedía`;
      else {
        const dest = tiendas.length ? tiendaDeDireccion(dir, tiendas) : null;
        if (!dest) obs = `${pre}Prepara T${envia} y no se reconoce la tienda de entrega («${dir}»): revisar`;
        else if (dest.t === envia) continue; // prepara y entrega la misma tienda: correcto
        else obs = `${pre}Prepara T${envia} y se entrega en T${dest.t} (${dest.nombre}): tiendas distintas, el cargo procedía`;
      }
      filasDesc.push(fila(d, ETIQUETA.envio, obs, importe));
      motivo('Gastos de envío 3,95 €', importe);
    } else if (t === 'intimo' || t === 'rubia') {
      const lin = ticketDe(d);
      const propia = lin.find(l => l.art === d.art);
      const clase = propia ? claseLinea(propia) : (may(d.marca).startsWith('PRODUCTOS RUBIA') ? 'rubia' : null);
      let obs = null;
      if (clase !== 'intimo' && clase !== 'rubia' && propia) {
        obs = promo50.has(d.art) ? `Promoción equivocada: el artículo ${d.art} es de regalo de la promoción calzado, pero se aplicó la de íntimo/rubia`
          : `El artículo ${d.art} no es de íntimo ni de Rubia: no puede llevar la promoción del 20%`;
      } else if (!lin.length) {
        obs = `No se encuentra el ticket ${d.tienda}/${d.serie}-${d.numero} en el informe de ventas: revisar manualmente`;
      } else {
        const vivasT = lin.filter(l => l.q > 0);
        const hayCalzado = vivasT.some(l => claseLinea(l) === 'calzado');
        const textilFull = vivasT.some(l => claseLinea(l) === 'textil' && aFullPrice(l));
        if (hayCalzado || textilFull || hayGold(d)) continue;
        const hayIntimo = vivasT.some(l => claseLinea(l) === 'intimo');
        if (!hayIntimo) obs = `El ticket solo lleva productos Rubia (lleva: ${lleva(lin)}) y ningún calzado ni underwear: la Rubia necesita calzado o una prenda de underwear en el ticket, y la tienda no tiene venta de Gold Service de calzado ese día`;
        else {
          const N = vivasT.filter(l => ['intimo', 'rubia'].includes(claseLinea(l))).reduce((s, l) => s + l.q, 0);
          if (N <= 1) obs = 'El ticket lleva un solo artículo de íntimo y nada más que active la promoción (ni calzado, ni ropa o bolso a full price), y la tienda no tiene venta de Gold Service de calzado ese día: un artículo solo nunca puede llevar el 20%';
          else if (cupoSobra.has(d)) obs = `El ticket lleva ${N} artículos de íntimo/Rubia y ninguno a full price: pueden llevar el 20% ${N - 1} (los de importe mayor), uno tiene que ir a full price`;
          else continue;
        }
      }
      filasDesc.push(fila(d, ETIQUETA[t], obs, importe));
      motivo('Promo íntimo/Rubia 20 %', importe);
    } else if (t === 'promo50') {
      const lin = ticketDe(d);
      const propia = lin.find(l => l.art === d.art);
      let obs = null;
      if (!promo50.has(d.art)) {
        const pt = promoPara(d.art, diaDe(d.fecha));
        const cobrado = propia ? propia.v / (propia.q || 1) : null;
        if (pt && cobrado !== null && c(cobrado) >= c(pt.precio)) continue; // tarifa promo: sin pérdida
        const clase = propia ? claseLinea(propia) : (may(d.marca).startsWith('PRODUCTOS RUBIA') ? 'rubia' : null);
        obs = clase === 'intimo' || clase === 'rubia' ? `Promoción equivocada: el artículo ${d.art} es de íntimo/Rubia, su promoción es la del 20%`
          : `El artículo ${d.art} no está en el listado de artículos de la promoción del 50%`;
      } else if (!lin.length) {
        obs = `No se encuentra el ticket ${d.tienda}/${d.serie}-${d.numero} en el informe de ventas: revisar manualmente`;
      } else {
        const con50 = new Set(vivas.filter(o => o.tipo === 'promo50' && o.clave === d.clave).map(o => o.art));
        const activa = lin.some(l => {
          if (l.q <= 0) return false;
          const cl = claseLinea(l);
          if (cl === 'bolsa' || cl === 'servicio') return false;
          if (cl === 'intimo' || cl === 'rubia') return aFullPrice(l);
          if (con50.has(l.art) && !aFullPrice(l)) return false; // los del 50 % no se activan entre sí
          return true;
        });
        if (activa || hayGold(d)) continue;
        obs = `En el ticket no hay ningún otro calzado, textil o accesorio, ni íntimo a full price, que active la promoción del 50% (lleva: ${lleva(lin)}), y la tienda no tiene venta de Gold Service de calzado ese día`;
      }
      filasDesc.push(fila(d, ETIQUETA.promo50, obs, importe));
      motivo('Promo calzado 50 %', importe);
    } else {
      filasDesc.push(fila(d, d.codigo, `Código «${d.codigo}» sin regla: revisar manualmente`, importe));
      motivo('Códigos sin regla (revisar)', importe);
    }
  }

  // Promo del último jueves (y códigos de jueves en otros días).
  for (const grupo of juevesGrupos.values()) {
    const d = grupo[0];
    const total = r2(grupo.reduce((s, o) => s - o.importe, 0));
    const pct = d.precio ? total / d.precio * 100 : 0;
    const codigos = [...new Set(grupo.map(o => o.codigo))].join(' + ');
    const pre = `Descuento del ${fmtPct(pct)}% (código «${codigos}»): `;
    const esJ = esUltimoJueves(d.fecha);
    let reclamar = true, importe = total, obs;
    if (rebajado.has(`${d.clave}|${d.art}`)) obs = pre + 'artículo rebajado: la promo del último jueves no aplica a lo rebajado; se reclama entero';
    else if (may(d.marca).startsWith('PRODUCTOS RUBIA')) obs = pre + 'producto Rubia: la promo del último jueves excluye Rubia; se reclama entero';
    else if (!esJ && grupo.some(o => o.tipo === 'jueves')) {
      if (grupo.some(o => may(o.codigo).includes('CAMBIO TALLA')) && pct <= 20.5) { reclamar = false; obs = pre + `código de jueves usado el ${ddmm(d.fecha)}, que no es el último jueves del mes, en un cambio de talla: revisar`; }
      else obs = pre + `código de jueves usado el ${ddmm(d.fecha)}, que no es el último jueves del mes: se reclama`;
    } else if (pct > 20.5) { importe = r2(total - d.precio * 0.2); obs = pre + 'la promo del último jueves es del 20% sobre full price; se reclama el exceso'; }
    else { reclamar = false; obs = pre + '20% sobre full price el último jueves: revisar'; }
    filasJueves.push({
      orden: reclamar ? 0 : 1, tienda: d.tienda, fecha: d.fecha, gris: !reclamar, valorPct: true,
      valores: [textoSemana, reclamar ? 'ÚLTIMO JUEVES - RECLAMAR' : 'ÚLTIMO JUEVES - REVISAR', d.tienda, d.emp, d.fecha, d.art, d.talla,
        d.precio, r1(pct), reclamar ? importe : null, d.empDesc, d.marca, d.ref, obs],
    });
    motivo(reclamar ? 'Último jueves: reclamar' : 'Último jueves: revisar', reclamar ? importe : 0);
  }

  // ---------- 49109 ----------
  const filas49109 = [];
  for (const f of ventas) {
    if (f.art !== 49109) continue;
    const nota = txt(f.nota);
    if (f.tienda === 7 && /PRUEBA/i.test(nota)) continue; // pruebas de central
    let obs;
    if (f.q < 0) obs = 'Devolución (cantidad negativa) del artículo 49109';
    else if (zona.conNota) {
      const sd = nota.replace(/\s+/g, '').match(/SD-?(\d+)-?(\d+)/i);
      obs = sd ? `Artículo 49109: siempre se reclama. Pedido SD-${sd[1]}-${sd[2]}` : 'Sin SD en la nota de línea: indicar el pedido';
    } else obs = 'Artículo 49109: siempre se reclama. ¿A qué pedido pertenece?';
    filas49109.push({ tienda: f.tienda, fecha: f.fecha, valores: [textoSemana, 'ARTÍCULO 49109', f.tienda, f.emp, f.fecha, 49109, f.talla, f.v, null, r2(Math.abs(f.v)), f.emp, f.marca, f.ticket, obs] });
  }
  if (!zona.conNota) avisos.push('El informe de ventas no trae la columna «Nota de línea»: los 49109 salen sin su SD. Hay que añadir esa columna a la exportación.');

  // ---------- CAMBIOS DE PRECIO ----------
  const filasCambio = [];
  const fueraCambio = { devolucion: 0, talla: 0, bien: 0, promo: 0 };
  const precioOutlet = (f) => {
    const lista = outl?.precios.get(f.art);
    if (!lista?.length) return null;
    const distintos = [...new Set(lista.map(x => c(x.precio)))];
    if (distintos.length === 1) return { precio: lista[0].precio, src: outl.nombre(lista[0].bloque) };
    const enum_ = lista.map(x => `${e2(x.precio)} € (${outl.codigo(x.bloque)})`).join(', ');
    const ult = ultRegion.get(`OUTLET|${f.art}`);
    if (ult) return { precio: ult.precio, src: `el artículo está en varias tarifas de outlet (${enum_}); se toma el PVP de su última venta en outlet` };
    const reciente = lista.reduce((a, b) => (b.bloque > a.bloque ? b : a));
    return { precio: reciente.precio, src: `el artículo está en varias tarifas de outlet (${enum_}) y no tiene ventas en outlet: se toma la más reciente (${outl.codigo(reciente.bloque)})` };
  };
  const precioHistorico = (f, soloSemana = false) => {
    if (soloSemana) {
      // Para las ventas a mano: ventas anteriores a la línea; de la propia tienda desde el lunes de la
      // semana anterior (p. ej. el fin de semana de Black Friday) y de las demás tiendas, solo de esta semana.
      const ult = l => (l || []).filter(h => h.fecha <= f.fecha).reduce((a, b) => (!a || b.fecha > a.fecha ? b : a), null);
      const p = ult(listaTienda.get(`${f.tienda}|${f.art}`));
      if (p) return { precio: p.precio, src: `precio rebajado al que se ha vendido estos días en la propia T${f.tienda}` };
      // De otras tiendas de la región, solo ventas de esta misma semana (PVP4/PVP5 miran PVP1).
      const reg = region(f.tienda) === 'PVP4' || region(f.tienda) === 'PVP5' ? 'PVP1' : region(f.tienda);
      const r = ult((listaRegion.get(`${reg}|${f.art}`) || []).filter(h => diaDe(h.fecha) >= lunes));
      return r ? { precio: r.precio, src: `precio rebajado al que se ha vendido estos días en ${reg}` } : null;
    }
    const propia = ultTienda.get(`${f.tienda}|${f.art}`);
    if (propia) return { precio: propia.precio, src: `último precio rebajado de la propia T${f.tienda}` };
    const reg = region(f.tienda);
    if (reg === 'PVP4' || reg === 'PVP5') {
      const r = ultRegion.get(`PVP1|${f.art}`);
      return r ? { precio: r.precio, src: 'último precio rebajado de PVP1, como referencia' } : null;
    }
    const r = ultRegion.get(`${reg}|${f.art}`);
    return r ? { precio: r.precio, src: `último precio rebajado de ${reg}` } : null;
  };

  for (const f of ventas) {
    if (f.q < 0) { if (f.dif < -0.005) fueraCambio.devolucion++; continue; }
    if (f.q === 0 || f.art === 49109 || f.pt <= 0 || f.dif > -0.005) continue;
    const lin = f.clave ? tickets.get(f.clave) || [] : [];
    if (lin.filter(l => l.art === f.art).length > 1) { fueraCambio.talla++; continue; }
    // Lo cobrado: la venta más los descuentos manuales de la línea (esos ya se controlan en DESCUENTOS).
    const cobrado = r2((f.v + (manualLinea.get(`${f.clave}|${f.art}`) || 0)) / f.q);
    if (c(cobrado) >= c(f.pt)) { fueraCambio.bien++; continue; }
    let ref, obs, etiqueta;
    const pt = promoPara(f.art, diaDe(f.fecha));
    if (pt && c(cobrado) >= c(pt.precio)) { fueraCambio.promo++; continue; } // a precio de una promo activa: sin pérdida
    if (!f.tarifa) {
      etiqueta = 'CAMBIO DE PRECIO A MANO';
      const h = pt ? null : precioHistorico(f, true);
      if (pt) {
        ref = pt.precio;
        obs = `Sin ninguna tarifa aplicada: el artículo está en la tarifa promo «${pt.tarifa}» a ${e2(pt.precio)} € y se cobró ${e2(cobrado)} €, metido a mano; se reclama hasta el precio promo`;
      } else if (h && c(cobrado) >= c(h.precio)) {
        fueraCambio.bien++; continue; // cobrado al precio rebajado con el que se viene vendiendo
      } else {
        ref = f.pt;
        obs = `Sin ninguna tarifa aplicada: el precio que tocaba es el PVP de ${e2(f.pt)} € y se cobró ${e2(cobrado)} €, metido a mano`;
      }
    } else {
      etiqueta = 'CAMBIO DE PRECIO POR TARIFA';
      let r = null;
      if (may(f.tarifa).includes('PROMO') && pt) r = { precio: pt.precio, src: 'precio de la tarifa promo' };
      if (!r && OUTLETS.has(f.tienda)) r = precioOutlet(f);
      if (!r) r = precioHistorico(f);
      if (r) {
        if (c(cobrado) >= c(r.precio)) { fueraCambio.bien++; continue; }
        ref = r.precio;
        obs = `Se aplicó la tarifa «${f.tarifa}». El precio rebajado correcto es ${e2(ref)} € (${r.src}) y se cobró ${e2(cobrado)} €: faltan ${e2(ref - cobrado)} €. El PVP sin rebaja es ${e2(f.pt)} €`;
      } else {
        ref = f.pt;
        obs = `VERIFICAR TARIFA: se aplicó la tarifa «${f.tarifa}» y no hay precio rebajado de referencia; se reclama la diferencia entera contra el PVP de ${e2(f.pt)} € (se cobró ${e2(cobrado)} €)`;
      }
    }
    const devueltas = lin.filter(l => l.q < 0);
    if (devueltas.length) {
      const X = devueltas.reduce((s, l) => s + Math.abs(l.v), 0), Y = lin.filter(l => l.q > 0).reduce((s, l) => s + l.v, 0);
      obs += `. Forma parte de un cambio: se devuelven ${e2(X)} € y se venden ${e2(Y)} €; la venta nueva se ha cobrado por debajo de su precio para cuadrar el cambio`;
    }
    const hueco = r2(ref - cobrado);
    filasCambio.push({
      orden: etiqueta === 'CAMBIO DE PRECIO A MANO' ? 0 : 1, tienda: f.tienda, fecha: f.fecha,
      valores: [textoSemana, etiqueta, f.tienda, f.emp, f.fecha, f.art, f.talla, ref, r1(hueco / ref * 100), hueco, f.emp, f.marca, f.ticket, obs],
    });
    motivo(etiqueta === 'CAMBIO DE PRECIO A MANO' ? 'Cambio de precio a mano' : 'Cambio de precio por tarifa', hueco);
  }

  // ---------- orden y libro ----------
  const ord = (a, b) => (a.orden || 0) - (b.orden || 0) || a.tienda - b.tienda || a.fecha - b.fecha;
  filasDesc.sort((a, b) => ORDEN_TIPO.indexOf(a.tipo) - ORDEN_TIPO.indexOf(b.tipo) || ord(a, b));
  filasCambio.sort(ord);
  filas49109.sort(ord);
  filasJueves.sort(ord);
  if (!filas49109.length) filas49109.push({ valores: [textoSemana, 'ARTÍCULO 49109', null, null, null, null, null, null, null, null, null, null, null, 'Esta semana no hay ninguna línea del artículo 49109'] });

  const libro = nuevoLibro();
  hoja(libro, 'DESCUENTOS ', null, filasDesc);
  hoja(libro, '49109', 'FF1F3864', filas49109);
  hoja(libro, 'CAMBIOS DE PRECIO', 'FF7F6000', filasCambio);
  if (filasJueves.length) hoja(libro, 'ÚLTIMO JUEVES', 'FF375623', filasJueves);
  const zonas = (archDesc.name.match(/\d+(?:-\d+){2,}/) || [''])[0];
  const nombre = `Descuentos y cambios de precio${zonas ? ' ' + zonas : ''} - SEMANA ${nSemana}.xlsx`;

  const muchos = [...fueraDeFecha].filter(([, n]) => n >= 3).map(([t, n]) => `T${t} (${n})`);
  if (muchos.length) avisos.push(`Tiendas con muchas líneas de empleado fuera de fecha: ${muchos.join(', ')}.`);

  const reclamado = [...filasDesc, ...filasCambio, ...filas49109, ...filasJueves].reduce((s, f) => s + (num(f.valores[9]) || 0), 0);
  const resumen = {
    textoSemana, nSemana, nombre, manuales: manuales.length, devoluciones: nDevol,
    descuentos: filasDesc.length, cambios: filasCambio.length, l49109: filas49109.length, jueves: filasJueves.length,
    reclamado: r2(reclamado), motivos: cuentaMotivo, fueraCambio,
  };
  return { libro, nombre, avisos, resumen };
}

export default {
  descripcion: 'Cruza el informe semanal de descuentos de una zona con el de ventas, el de Gold Service y los listados de promoción, y saca la plantilla «Descuentos y cambios de precio» solo con lo que hay que reclamar (pestañas DESCUENTOS, 49109, CAMBIOS DE PRECIO y, si toca, ÚLTIMO JUEVES).',
  instrucciones: [
    'Se hace <b>por zona</b> (3-5-6-8-11 o 1-2-4-7-9-10) y solo para la última semana.',
    'Sube el <b>Informe descuentos</b> de la zona y el <b>Informe ventas</b> de la misma semana (la semana se saca de las fechas de dentro, no del nombre).',
    'Sube los <b>Pedidos Online</b> (Gold Service) de las dos zonas de esa semana.',
    'Para el histórico de precios y las tarifas promo, sube también los <b>informes de ventas y de descuentos</b> de la <b>otra zona</b> y de <b>semanas anteriores</b> de las dos zonas (cuantas más, menos líneas con «VERIFICAR TARIFA»; los de descuentos sirven para no tomar como precio rebajado una venta con descuento manual).',
    'Los fijos están en <code>AUTOMATIZACIONES CONTROL</code>: <b>Listado referencias promocion calzado.xlsx</b>, <b>Outlets tarifas.xlsx</b> y el <b>listado de tiendas</b> (con las columnas TIENDA y DIRECCION).',
    'Descarga el Excel y revísalo antes de mandarlo a las tiendas. Abajo sale el resumen de lo que se ha reclamado.',
  ],
  entradas: [
    { id: 'descuentos', etiqueta: 'Informe descuentos (zona y semana)', ayuda: 'Hoja «Result» con CodigoDescuento' },
    { id: 'ventas', etiqueta: 'Informe ventas (misma zona y semana)', ayuda: 'El que tiene la columna Ticket', multiple: true },
    { id: 'pedidos', etiqueta: 'Pedidos Online (Gold Service)', ayuda: 'Los de las dos zonas de la semana', multiple: true, obligatorio: false },
    { id: 'historico', etiqueta: 'Otros informes (otra zona y semanas anteriores)', ayuda: 'Ventas y descuentos de otras semanas y de la otra zona: para el histórico de precios y las tarifas promo', multiple: true, obligatorio: false },
    { id: 'promo', etiqueta: 'Listado referencias promoción calzado', ayuda: 'Hoja «Artículos a regalar»' },
    { id: 'outlets', etiqueta: 'Outlets tarifas', ayuda: 'Tarifas de outlet de Avelon (Hoja1)', obligatorio: false },
    { id: 'tiendas', etiqueta: 'Listado de tiendas', ayuda: 'Con las columnas TIENDA y DIRECCION (para los gastos de envío)' },
  ],
  opciones: [],

  async ejecutar({ archivos, avisar }) {
    const t0 = Date.now();
    const { libro, nombre, avisos, resumen: r } = await comprobar(archivos, avisar);
    avisar('Generando el Excel…');
    const blob = await libroABlob(libro);
    const filasMotivo = [...r.motivos].map(([m, o]) => `<tr><td>${esc(m)}</td><td class="num">${n0(o.n)}</td><td class="num">${o.e ? eur(r2(o.e)) : '—'}</td></tr>`).join('');
    const f = r.fueraCambio;
    return {
      mensaje: `Semana ${r.textoSemana}: ${n0(r.descuentos)} filas en DESCUENTOS, ${n0(r.cambios)} cambios de precio, ${n0(r.l49109)} líneas 49109` +
        (r.jueves ? `, ${n0(r.jueves)} del último jueves` : '') + ` · reclamado ${eur(r.reclamado)} · ${((Date.now() - t0) / 1000).toFixed(1)} s`,
      avisos,
      descargas: [{ nombre, blob }],
      resumenHtml: `<table><thead><tr><th>Motivo</th><th class="num">Líneas</th><th class="num">Importe</th></tr></thead><tbody>${filasMotivo}</tbody></table>
        <p>${n0(r.manuales)} líneas de motivo manual en el informe; ${n0(r.devoluciones)} devoluciones emparejadas.
        Cambios de precio que quedan fuera: ${n0(f.devolucion)} devoluciones, ${n0(f.talla)} cambios de talla, ${n0(f.bien)} bien cobrados y ${n0(f.promo)} a precio de tarifa promo.</p>`,
    };
  },
};
