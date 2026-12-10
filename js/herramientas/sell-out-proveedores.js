// Sell out semanal por PROVEEDOR: parte la exportación «Sell out a DD.MM.AAAA» de Avelon en un Excel por proveedor,
// con su control de cuadre y un borrador de correo (.eml) por proveedor. No envía nada.
// Pasado a la web desde la skill «sell-out-proveedores» (mismas reglas que _sistema/sell_out_proveedores.py).
import { leerLibro, hojaAMatriz, nuevoLibro, libroABlob, comprimir, comparar, redondear3, hoyTexto } from '../comun/excel.js';

const MINIATURA = 78; // px, lado máximo
const EXCLUIR_TEMPORADA = ['(ENLACES)'];

// clave normalizada -> cabecera de salida (las 11 columnas que se envían tal cual)
const COLS = [
  ['PENDIENTE PROV', 'Pendiente Prov'], ['NUMERO', 'Numero'], ['TEMPORADA', 'Temporada'],
  ['MARCA', 'Marca'], ['FAMILIA', 'Familia'], ['SECCION', 'Sección'], ['MODELO', 'Modelo'],
  ['DESCR', 'Descr'], ['UNID STOCK', 'Unid Stock'], ['UNID VENDIDOS', 'Unid Vendidos'], ['% V/C', '% V/C'],
];
const CLAVES = COLS.map(c => c[0]);
const CABECERA = Object.fromEntries(COLS);

// ---------- estilos (los del script) ----------
const F = 'Arial';
const f_norm = { name: F, size: 10 }, f_bold = { name: F, size: 10, bold: true };
const f_head = { name: F, size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
const f_title = { name: F, size: 14, bold: true };
const f_sub = { name: F, size: 10, italic: true, color: { argb: 'FF555555' } };
const solido = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const fill_head = solido('FF1F2937'), fill_sub = solido('FFE5E7EB'), fill_tot = solido('FFD1D5DB');
const top_border = { top: { style: 'thin', color: { argb: 'FF9CA3AF' } } };
const NUM = '#,##0', PCT = '0.0%';

/** Como norm() del script: sin tildes, espacios simples, mayúsculas. */
function norm(s) {
  return String(s ?? '').normalize('NFKD').replace(/[^\x00-\x7F]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}
const pct = (v, s) => (s + v) ? v / (s + v) : 0;
const safeName = s => s.replace(/[\\/:*?"<>|]/g, '-').trim().replace(/\.+$/, '');
const pyStr = v => (v === null || v === undefined) ? 'None' : String(v);
const entero = v => { const n = Number(v ?? 0); return Number.isFinite(n) ? Math.trunc(n) : 0; };
const yJoin = l => l.length === 1 ? l[0] : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`;

// ---------- lectura ----------
function leerMaestro(libro) {
  const hoja = libro.Sheets.Maestro;
  if (!hoja) throw new Error('El maestro no tiene la hoja «Maestro» (MARCA, PROVEEDOR, ORIGEN).');
  const m = new Map();
  hojaAMatriz(hoja).slice(1).forEach(r => {
    if (r && r[0] && r[1]) m.set(norm(r[0]), String(r[1]).trim());
  });
  const emails = new Map();
  const hojaE = libro.Sheets.Emails;
  const partir = v => String(v ?? '').split(/[;,\s]+/).map(x => x.trim()).filter(x => x.includes('@'));
  if (hojaE) {
    hojaAMatriz(hojaE).slice(1).forEach(r => {
      if (r && r[0]) emails.set(norm(r[0]), [partir(r[1]), partir(r[2])]);
    });
  }
  return { maestro: m, emails, hayEmails: !!hojaE };
}

function leerSellOut(libro, nombre) {
  const matriz = hojaAMatriz(libro.Sheets[libro.SheetNames[0]]);
  const cab = (matriz[0] || []).map(norm);
  const idx = {};
  for (const k of CLAVES) {
    const i = cab.indexOf(k);
    if (i < 0) throw new Error(`Falta la columna «${CABECERA[k]}» en «${nombre}». ¿Es la exportación «Sell out a DD.MM.AAAA» de Avelon?`);
    idx[k] = i;
  }
  const filas = [];
  for (const r of matriz.slice(1)) {
    if (!r || r.every(c => c === null || c === undefined)) continue;
    const o = {};
    for (const k of CLAVES) o[k] = r[idx[k]] ?? null;
    filas.push(o);
  }
  return filas;
}

// ---------- fotos ----------
function indexarFotos(archivos) {
  const idx = new Map();
  for (const f of [...archivos].sort((a, b) => a.lastModified - b.lastModified)) {
    const m = f.name.match(/^(.*)\.(jpe?g|png)$/i);
    if (m) idx.set(m[1].trim(), f); // la más reciente gana
  }
  return idx;
}

async function miniatura(archivo) {
  try {
    const bmp = await createImageBitmap(archivo);
    const k = Math.min(1, MINIATURA / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise(ok => canvas.toBlob(ok, 'image/jpeg', 0.8));
    return { buffer: await blob.arrayBuffer(), w, h };
  } catch {
    return null;
  }
}

// ---------- Excel de un proveedor ----------
function anchos(ws, lista) {
  lista.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}
function estiloFila(fila, estilo) {
  fila.eachCell({ includeEmpty: true }, c => { for (const [k, v] of Object.entries(estilo)) c[k] = v; });
}

async function excelProveedor(prov, filas, fecha, etiqueta, thumbs) {
  const libro = nuevoLibro();
  const extra = etiqueta ? ` · ${etiqueta}` : '';

  // Resumen
  const rs = libro.addWorksheet('Resumen', { views: [{ state: 'frozen', ySplit: 4 }] });
  rs.getCell('A1').value = `Sell out RKS · ${prov}${extra}`; rs.getCell('A1').font = f_title;
  rs.getCell('A2').value = `Datos a ${fecha} · Unidades`; rs.getCell('A2').font = f_sub;
  const cabR = rs.getRow(4);
  cabR.values = ['Marca', 'Familia', 'Pendiente Prov', 'Unid Stock', 'Unid Vendidos', '% V/C'];
  cabR.eachCell(c => { c.font = f_head; c.fill = fill_head; c.alignment = { horizontal: 'center' }; });

  const agg = new Map(); // marca -> familia -> [p, s, v]
  for (const r of filas) {
    if (!agg.has(r.MARCA)) agg.set(r.MARCA, new Map());
    const fams = agg.get(r.MARCA);
    if (!fams.has(r.FAMILIA)) fams.set(r.FAMILIA, [0, 0, 0]);
    const a = fams.get(r.FAMILIA);
    a[0] += r['PENDIENTE PROV']; a[1] += r['UNID STOCK']; a[2] += r['UNID VENDIDOS'];
  }
  const multi = agg.size > 1;
  const totMarca = marca => [0, 1, 2].map(i => [...agg.get(marca).values()].reduce((s, x) => s + x[i], 0));
  const marcas = [...agg.keys()].sort((a, b) => {
    const ta = totMarca(a), tb = totMarca(b);
    return comparar([-pct(ta[2], ta[1]), -ta[2], pyStr(a)], [-pct(tb[2], tb[1]), -tb[2], pyStr(b)]);
  });
  let fila = 5;
  const G = [0, 0, 0];
  const ponerFila = (valores, estilo) => {
    const row = rs.getRow(fila++);
    row.values = valores;
    for (let c = 1; c <= 6; c++) Object.assign(row.getCell(c), estilo);
    for (let c = 3; c <= 5; c++) row.getCell(c).numFmt = NUM;
    row.getCell(6).numFmt = PCT;
  };
  for (const marca of marcas) {
    const fams = agg.get(marca);
    const M = [0, 0, 0];
    const orden = [...fams.keys()].sort((a, b) => {
      const A = fams.get(a), B = fams.get(b);
      return comparar([-pct(A[2], A[1]), -A[2], pyStr(a)], [-pct(B[2], B[1]), -B[2], pyStr(b)]);
    });
    for (const fam of orden) {
      const [p, s, v] = fams.get(fam);
      ponerFila([marca, fam, p, s, v, pct(v, s)], { font: f_norm });
      M[0] += p; M[1] += s; M[2] += v;
    }
    if (multi || fams.size > 1) ponerFila([`Total ${marca}`, null, M[0], M[1], M[2], pct(M[2], M[1])], { font: f_bold, fill: fill_sub });
    G[0] += M[0]; G[1] += M[1]; G[2] += M[2];
  }
  ponerFila(['TOTAL', null, G[0], G[1], G[2], pct(G[2], G[1])], { font: f_bold, fill: fill_tot, border: top_border });
  fila++;
  rs.getCell(fila, 1).value = '% V/C = Unid Vendidos / (Unid Stock + Unid Vendidos)';
  rs.getCell(fila, 1).font = f_sub;
  anchos(rs, [38, 26, 15, 13, 15, 10]);

  // Detalle
  const ds = libro.addWorksheet('Detalle', { views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }] });
  ds.getCell('A1').value = `Sell out RKS · ${prov}${extra} · Detalle`; ds.getCell('A1').font = f_title;
  ds.getCell('A2').value = `Datos a ${fecha} · Unidades`; ds.getCell('A2').font = f_sub;
  const cabD = ds.getRow(4);
  cabD.values = ['Foto', ...CLAVES.map(k => CABECERA[k])];
  cabD.eachCell(c => { c.font = f_head; c.fill = fill_head; c.alignment = { horizontal: 'center', wrapText: true }; });

  const ordenadas = [...filas].sort((a, b) => comparar(
    [-a['% V/C'], -a['UNID VENDIDOS'], -a['UNID STOCK'], pyStr(a.MARCA), pyStr(a.MODELO)],
    [-b['% V/C'], -b['UNID VENDIDOS'], -b['UNID STOCK'], pyStr(b.MARCA), pyStr(b.MODELO)]));
  let n = 5;
  let conFoto = 0;
  for (const r of ordenadas) {
    const row = ds.getRow(n);
    row.values = [null, ...CLAVES.map(k => r[k])];
    for (let c = 1; c <= 12; c++) { const cell = row.getCell(c); cell.font = f_norm; cell.alignment = { vertical: 'middle' }; }
    for (const c of [2, 10, 11]) row.getCell(c).numFmt = NUM;
    row.getCell(12).numFmt = PCT;
    const t = thumbs.get(String(r.NUMERO ?? '').trim());
    if (t) {
      const id = libro.addImage({ buffer: t.buffer, extension: 'jpeg' });
      ds.addImage(id, { tl: { col: 0, row: n - 1 }, ext: { width: t.w, height: t.h }, editAs: 'oneCell' });
      row.height = 62;
      conFoto++;
    }
    n++;
  }
  const ultima = n - 1;
  const P = filas.reduce((s, r) => s + r['PENDIENTE PROV'], 0);
  const S = filas.reduce((s, r) => s + r['UNID STOCK'], 0);
  const V = filas.reduce((s, r) => s + r['UNID VENDIDOS'], 0);
  const tot = ds.getRow(n);
  tot.values = [null, P, null, null, null, null, null, null, 'TOTAL', S, V, pct(V, S)];
  for (let c = 1; c <= 12; c++) { const cell = tot.getCell(c); cell.font = f_bold; cell.fill = fill_tot; cell.border = top_border; }
  for (const c of [2, 10, 11]) tot.getCell(c).numFmt = NUM;
  tot.getCell(12).numFmt = PCT;
  tot.getCell(9).alignment = { horizontal: 'right' };
  ds.autoFilter = `A4:L${ultima}`;
  anchos(ds, [12, 11, 10, 20, 28, 20, 16, 34, 30, 11, 12, 9]);

  return { blob: await libroABlob(libro), filas: ordenadas.length, P, S, V, conFoto };
}

// ---------- correo .eml (X-Unsent: 1: Outlook lo abre como correo nuevo, listo para Enviar) ----------
const utf8b64 = texto => {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin);
};
function cabeceraCodificada(texto) {
  if (/^[\x20-\x7E]*$/.test(texto)) return texto;
  // Trozos de ~40 caracteres (sin partir letras) en palabras codificadas de RFC 2047.
  const trozos = [];
  let actual = '';
  for (const ch of texto) {
    if (new TextEncoder().encode(actual + ch).length > 42) { trozos.push(actual); actual = ''; }
    actual += ch;
  }
  if (actual) trozos.push(actual);
  return trozos.map(t => `=?UTF-8?B?${utf8b64(t)}?=`).join('\r\n ');
}
async function blobB64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const lineas76 = s => s.replace(/.{1,76}/g, '$&\r\n');

async function crearEml({ para, cc, asunto, cuerpo, adjunto, nombreAdjunto }) {
  const limite = `----=_RKS_${Math.random().toString(36).slice(2)}`;
  const nombreEnc = encodeURIComponent(nombreAdjunto).replace(/['()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const cab = [
    `Subject: ${cabeceraCodificada(asunto)}`,
    para.length ? `To: ${para.join(', ')}` : null,
    cc.length ? `Cc: ${cc.join(', ')}` : null,
    'X-Unsent: 1',
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${limite}"`,
  ].filter(Boolean).join('\r\n');
  const partes = [
    `--${limite}`,
    'Content-Type: text/plain; charset="utf-8"',
    'Content-Transfer-Encoding: base64',
    '',
    lineas76(utf8b64(cuerpo.replace(/\n/g, '\r\n'))),
    `--${limite}`,
    `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet; name="${cabeceraCodificada(nombreAdjunto).replace(/\r\n /g, '')}"`,
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: attachment; filename*=UTF-8''${nombreEnc}`,
    '',
    lineas76(await blobB64(adjunto)),
    `--${limite}--`,
    '',
  ].join('\r\n');
  return new Blob([cab, '\r\n\r\n', partes], { type: 'message/rfc822' });
}

// ---------- control ----------
async function excelControl({ fecha, origen, maestroNombre, resumen, cuadre, excl_sin, excl_ast, negativos }) {
  const libro = nuevoLibro();
  const c = libro.addWorksheet('Proveedores', { views: [{ state: 'frozen', ySplit: 4 }] });
  c.getCell('A1').value = `Control envío sell out ${fecha}`; c.getCell('A1').font = f_title;
  c.getCell('A2').value = `Origen: ${origen} · Maestro: ${maestroNombre}`; c.getCell('A2').font = f_sub;
  c.getRow(4).values = ['Proveedor', 'Marcas', 'Filas', 'Pendiente Prov', 'Unid Stock', 'Unid Vendidos', '% V/C', 'Archivo', 'Filas con foto'];
  c.getRow(4).eachCell(x => { x.font = f_head; x.fill = fill_head; });
  resumen.forEach((r, i) => {
    const row = c.getRow(5 + i);
    row.values = [r.prov, r.marcas, r.filas, r.P, r.S, r.V, pct(r.V, r.S), r.archivo, r.conFoto];
    row.eachCell({ includeEmpty: true }, x => { x.font = f_norm; });
    for (let k = 3; k <= 6; k++) row.getCell(k).numFmt = NUM;
    row.getCell(7).numFmt = PCT;
  });
  anchos(c, [36, 60, 8, 14, 12, 14, 9, 60]);

  const q = libro.addWorksheet('Cuadre');
  q.addRow(['Concepto', 'Filas', 'Pendiente Prov', 'Unid Stock', 'Unid Vendidos']);
  for (const fila of cuadre.filas) q.addRow(fila);
  q.addRow(['Cuadre', null, cuadre.ok ? 'OK' : 'DESCUADRE']);
  q.getRow(1).eachCell(x => { x.font = f_head; x.fill = fill_head; });
  for (let i = 2; i <= q.rowCount; i++) {
    const row = q.getRow(i);
    for (let k = 1; k <= 5; k++) { row.getCell(k).font = f_norm; if (k > 1) row.getCell(k).numFmt = NUM; }
  }
  for (let k = 1; k <= 5; k++) q.getRow(q.rowCount - 1).getCell(k).font = f_bold;
  anchos(q, [38, 10, 15, 13, 15]);

  const e = libro.addWorksheet('Excluidas');
  e.addRow(['Motivo', ...CLAVES.map(k => CABECERA[k])]);
  e.getRow(1).eachCell(x => { x.font = f_head; x.fill = fill_head; });
  for (const r of excl_sin) e.addRow(['Marca sin proveedor en maestro', ...CLAVES.map(k => r[k])]);
  for (const r of excl_ast) e.addRow(['Modelo con *', ...CLAVES.map(k => r[k])]);
  for (const r of negativos) e.addRow(['Stock negativo -> 0 (sí enviada)', ...CLAVES.map(k => r[k])]);
  anchos(e, [32, 11, 10, 20, 28, 20, 16, 34, 30, 11, 12, 9]);
  return libroABlob(libro);
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n0 = n => n.toLocaleString('es-ES');

export default {
  descripcion: 'Parte la exportación «Sell out a DD.MM.AAAA» de Avelon en un Excel por PROVEEDOR (no por marca), con hoja Resumen y Detalle, el control de cuadre y un borrador de correo por proveedor para abrir en Outlook. No envía nada.',
  instrucciones: [
    'Sube la exportación <b>Sell out a DD.MM.AAAA.xlsx</b> de Avelon (la fecha se coge del nombre del archivo).',
    'Sube el <b>Maestro Marca-Proveedor.xlsx</b> (hojas <code>Maestro</code> y <code>Emails</code>). Está en <code>X:\\GESTION DE PRODUCTO\\2.INFORMES AUTOMATIZADOS\\Informe sell out</code>.',
    'Opcional: elige las carpetas <code>Photos_…</code> de esa misma carpeta para que el Detalle lleve la foto de cada artículo (la foto se llama como el <code>Numero</code>). Puedes elegir la carpeta <i>Informe sell out</i> entera.',
    'Para las exportaciones de XTI separadas, genera cada una aparte con su etiqueta (TIENDAS RKS / FRANQUICIAS).',
    'Descarga el .zip: dentro van los Excel, el <code>00_Control</code> y la carpeta <code>Borradores</code>. Abre cada borrador con doble clic, revisa y pulsa Enviar en Outlook.',
  ],
  entradas: [
    { id: 'sellout', etiqueta: 'Sell out a DD.MM.AAAA', ayuda: 'Exportación de Avelon (.xlsx)' },
    { id: 'maestro', etiqueta: 'Maestro Marca-Proveedor', ayuda: 'Hojas «Maestro» y «Emails»' },
    { id: 'fotos', etiqueta: 'Carpeta de fotos (opcional)', ayuda: 'Carpetas Photos_… de Avelon', carpeta: true, obligatorio: false },
  ],
  opciones: [
    { id: 'etiqueta', etiqueta: 'Etiqueta (opcional)', tipo: 'texto', ejemplo: 'Ej.: TIENDAS RKS o FRANQUICIAS' },
    { id: 'borradores', etiqueta: 'Crear borradores de correo (.eml)', tipo: 'check', defecto: true },
  ],

  async ejecutar({ archivos, opciones, avisar }) {
    const etiqueta = String(opciones.etiqueta || '').trim();
    const sufijo = etiqueta ? ` - ${etiqueta}` : '';
    const mf = archivos.sellout.name.match(/(\d{2})[.\-_](\d{2})[.\-_](\d{4})/);
    const fecha = mf ? `${mf[1]}.${mf[2]}.${mf[3]}` : hoyTexto('.');
    const avisos = [];
    if (!mf) avisos.push(`El nombre del archivo no lleva la fecha (DD.MM.AAAA): se ha usado la de hoy, ${fecha}.`);

    avisar('Leyendo el maestro…');
    const { maestro, emails, hayEmails } = leerMaestro(await leerLibro(archivos.maestro, { fechas: false }));
    avisar(`  ${maestro.size} marcas asignadas a proveedor.`);
    if (opciones.borradores && !hayEmails) avisos.push('El maestro no tiene la hoja «Emails»: los borradores salen sin destinatario.');

    avisar(`Leyendo ${archivos.sellout.name}…`);
    const raw = leerSellOut(await leerLibro(archivos.sellout, { fechas: false }), archivos.sellout.name);
    for (const r of raw) {
      for (const k of ['PENDIENTE PROV', 'UNID STOCK', 'UNID VENDIDOS']) r[k] = entero(r[k]);
      for (const k of ['TEMPORADA', 'MARCA', 'FAMILIA', 'SECCION', 'MODELO', 'DESCR']) {
        if (typeof r[k] === 'string') r[k] = r[k].replace(/\s+/g, ' ').trim();
      }
    }
    avisar(`  ${n0(raw.length)} filas.`);
    const sumas = lista => ['PENDIENTE PROV', 'UNID STOCK', 'UNID VENDIDOS'].map(k => lista.reduce((s, r) => s + r[k], 0));
    const totOrigen = sumas(raw);

    const excl_ast = [], excl_sin = [], excl_enl = [], negativos = [];
    let ceros = 0;
    const porProv = new Map();
    for (const r of raw) {
      if (EXCLUIR_TEMPORADA.some(t => norm(r.TEMPORADA).includes(t))) { excl_enl.push(r); continue; }
      if (String(r.MODELO ?? '').trimStart().startsWith('*')) { excl_ast.push(r); continue; }
      const prov = maestro.get(norm(r.MARCA));
      if (!prov) { excl_sin.push(r); continue; }
      if (r['UNID STOCK'] < 0) { negativos.push({ ...r }); r['UNID STOCK'] = 0; }
      if (r['PENDIENTE PROV'] === 0 && r['UNID STOCK'] === 0 && r['UNID VENDIDOS'] === 0) { ceros++; continue; }
      r['% V/C'] = redondear3(pct(r['UNID VENDIDOS'], r['UNID STOCK']));
      if (!porProv.has(prov)) porProv.set(prov, []);
      porProv.get(prov).push(r);
    }

    // Fotos: solo se leen las de los artículos que se envían
    const fotos = indexarFotos(archivos.fotos || []);
    const thumbs = new Map();
    if (fotos.size) {
      const necesarias = new Set();
      for (const filas of porProv.values()) for (const r of filas) {
        const k = String(r.NUMERO ?? '').trim();
        if (fotos.has(k)) necesarias.add(k);
      }
      avisar(`Preparando ${n0(necesarias.size)} miniaturas (de ${n0(fotos.size)} fotos)…`);
      const lista = [...necesarias];
      for (let i = 0; i < lista.length; i += 24) {
        const lote = lista.slice(i, i + 24);
        const res = await Promise.all(lote.map(k => miniatura(fotos.get(k))));
        lote.forEach((k, j) => { if (res[j]) thumbs.set(k, res[j]); });
        if (i && i % 480 === 0) avisar(`  ${n0(i)} / ${n0(lista.length)}`);
      }
    }

    const salida = [];
    const resumen = [];
    const proveedores = [...porProv.keys()].sort((a, b) => comparar([a], [b]));
    for (const prov of proveedores) {
      const filas = porProv.get(prov);
      const marcasL = [...new Set(filas.map(r => r.MARCA))].sort((a, b) => comparar([pyStr(a)], [pyStr(b)])).map(pyStr);
      let archivo = `Sell out RKS - ${safeName(marcasL.join(', '))} - ${fecha}${sufijo}.xlsx`;
      if (archivo.length + 100 > 240) {
        const stock = m => filas.filter(r => pyStr(r.MARCA) === m).reduce((s, r) => s + r['UNID STOCK'], 0);
        const princ = marcasL.reduce((mejor, m) => (stock(m) > stock(mejor) ? m : mejor), marcasL[0]);
        archivo = `Sell out RKS - ${safeName(princ)} (+${marcasL.length - 1} marcas) - ${fecha}${sufijo}.xlsx`;
      }
      avisar(`Excel de ${prov} (${filas.length} filas)…`);
      const x = await excelProveedor(prov, filas, fecha, etiqueta, thumbs);
      const nf = filas.filter(r => fotos.has(String(r.NUMERO ?? '').trim())).length;
      salida.push({ nombre: archivo, blob: x.blob });
      resumen.push({ prov, marcasL, marcas: marcasL.join(', '), filas: x.filas, P: x.P, S: x.S, V: x.V, archivo, conFoto: nf });
    }

    // Cuadre
    const env = [resumen.reduce((s, r) => s + r.P, 0), resumen.reduce((s, r) => s + r.S, 0), resumen.reduce((s, r) => s + r.V, 0)];
    const enl = sumas(excl_enl), ast = sumas(excl_ast), sin = sumas(excl_sin);
    const neg = negativos.reduce((s, r) => s + r['UNID STOCK'], 0);
    const chk = [0, 1, 2].map(i => totOrigen[i] - enl[i] - ast[i] - sin[i] - [0, neg, 0][i]);
    const ok = chk.every((v, i) => v === env[i]);
    const filasEnviadas = resumen.reduce((s, r) => s + r.filas, 0);
    const cuadre = {
      ok,
      filas: [
        ['Origen (Avelon)', raw.length, ...totOrigen],
        ['(-) Temporadas (enlaces)', excl_enl.length, ...enl],
        ['(-) Modelos con *', excl_ast.length, ...ast],
        ['(-) Marcas sin proveedor en maestro', excl_sin.length, ...sin],
        ['(+) Stock negativo puesto a 0', negativos.length, 0, -neg, 0],
        ['(-) Filas a cero quitadas', ceros, 0, 0, 0],
        ['= Enviado a proveedores', filasEnviadas, ...env],
      ],
    };
    avisar('Control de envío…');
    const control = await excelControl({
      fecha, origen: archivos.sellout.name, maestroNombre: archivos.maestro.name,
      resumen, cuadre, excl_sin, excl_ast, negativos,
    });
    const nombreControl = `00_Control envío ${fecha}${sufijo}.xlsx`;

    // Borradores
    const sinEmail = [];
    const borradores = [];
    if (opciones.borradores) {
      avisar('Borradores de correo…');
      for (const r of resumen) {
        const [para, cc] = emails.get(norm(r.prov)) || [[], []];
        if (!para.length) sinEmail.push(r.prov);
        const asunto = `Sell out RKS – ${r.marcasL.join(', ')} – ${fecha}${etiqueta ? ' – ' + etiqueta : ''}`;
        const cuerpo = 'Buenas tardes,\n\n' +
          `Os adjuntamos el sell out de ${yJoin(r.marcasL)}${etiqueta ? ' de ' + etiqueta.toLowerCase() : ''} a fecha ${fecha}, con el pendiente, el stock, ` +
          'las unidades vendidas y el % venta/compra por modelo.\n\n' +
          'Cualquier duda, quedamos a vuestra disposición.\n\n' +
          'Un saludo,\n';
        const adjunto = salida.find(s => s.nombre === r.archivo).blob;
        borradores.push({
          nombre: `Borradores/${r.archivo.slice(0, -5)}.eml`,
          blob: await crearEml({ para, cc, asunto, cuerpo, adjunto, nombreAdjunto: r.archivo }),
        });
      }
    }

    avisar('Comprimiendo…');
    const zip = await comprimir([{ nombre: nombreControl, blob: control }, ...salida, ...borradores]);
    const nombreZip = `Envíos ${fecha}${sufijo}.zip`;

    if (!ok) avisos.unshift(`DESCUADRE: origen − excluidas = ${chk.map(n0).join(' / ')} y enviado = ${env.map(n0).join(' / ')}. No lo envíes: revisa el control.`);
    const marcasSin = [...new Set(excl_sin.map(r => pyStr(r.MARCA)))].sort();
    if (marcasSin.length) avisos.push(`Marcas sin proveedor en el maestro (no se ha generado su archivo; hay que añadirlas al maestro): ${marcasSin.join(', ')}.`);
    if (sinEmail.length) avisos.push(`Proveedores sin email en la hoja «Emails» (su borrador sale sin destinatario): ${sinEmail.join(', ')}.`);
    if (!fotos.size) avisos.push('Sin carpeta de fotos: el Detalle sale sin miniaturas.');

    const conFoto = resumen.reduce((s, r) => s + r.conFoto, 0);
    const filasHtml = resumen.map(r => `<tr><td>${esc(r.prov)}</td><td>${esc(r.marcas)}</td><td class="num">${n0(r.filas)}</td>
      <td class="num">${n0(r.P)}</td><td class="num">${n0(r.S)}</td><td class="num">${n0(r.V)}</td>
      <td class="num">${(pct(r.V, r.S) * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %</td></tr>`).join('');

    return {
      mensaje: `${resumen.length} proveedores · ${n0(filasEnviadas)} filas · cuadre ${ok ? 'OK' : 'DESCUADRE'}` +
        (fotos.size ? ` · ${n0(conFoto)} con foto (${Math.round(conFoto / Math.max(1, filasEnviadas) * 100)} %)` : '') +
        ` · excluidas: ${excl_enl.length} enlaces, ${excl_ast.length} con *, ${excl_sin.length} sin proveedor.`,
      avisos,
      descargas: [
        { nombre: nombreZip, blob: zip },
        { nombre: nombreControl, blob: control },
      ],
      resumenHtml: `<table><thead><tr><th>Proveedor</th><th>Marcas</th><th class="num">Filas</th><th class="num">Pendiente</th>
        <th class="num">Stock</th><th class="num">Vendidas</th><th class="num">% V/C</th></tr></thead><tbody>${filasHtml}</tbody></table>`,
    };
  },
};
