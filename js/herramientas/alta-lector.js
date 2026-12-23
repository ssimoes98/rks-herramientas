// Lee lo que manda el proveedor (Excel, CSV, PDF, ZIP y fotos) y lo convierte en una lista de artículos.
// Cada tabla encontrada queda con sus columnas identificadas; la persona puede corregirlas en pantalla.
import { norm, palabras, numero, limpiarEan, limpiarTalla, TALLA_VALIDA, coloresEn } from './alta-reglas.js';

const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/';
const ES_IMAGEN = /\.(jpe?g|jfif|png|webp|gif|bmp|avif)$/i;
const ES_EXCEL = /\.(xlsx|xlsm|xls|csv)$/i;
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif' };
const ext = n => (n.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();

export const CAMPOS = [
  ['', '(no usar)'], ['modelo', 'Modelo'], ['tejido', 'Tejido / parte del modelo'], ['opcion', 'Código de opción (modelo + color)'],
  ['nombre', 'Nombre del modelo'], ['codcolor', 'Código de color'], ['color', 'Color'], ['coste', 'Coste'], ['pvp', 'PVP'],
  ['uds', 'Unidades'], ['talla', 'Talla'], ['ean', 'EAN'], ['material', 'Material'], ['tipo', 'Tipo de producto'], ['genero', 'Hombre / mujer / niño'],
  ['marca', 'Marca'], ['continuidad', 'Continuidad (EAN en blanco)'],
];
const MULTI = new Set(['tipo', 'genero', 'material']);

// ---------- cabeceras: nombre de la columna → campo ----------
const REGLAS = [
  [/^(EAN|EANS|EAN13.*|EANCODE|CODEBARRE|CODIGOBARRAS|CODIGOEAN|BARCODE|BARCODES|ANUPC|EANUPC|UPCEAN|GTIN|CODIGODEBARRAS|EANCODE.*)$/, 'ean', 10], [/^(UPC|BARCODEUPC|UPCCODE)$/, 'ean', 7],
  [/^(OPTIONCODE|MATERIALNUMBER|STYLEOPTION|OPTION)$/, 'opcion', 9],
  [/^(STYLENUMBER|STYLENO|STYLECODE|MODELCODE|MODELO|MODELOS|MODELLO|SAPMATERIAL|CROSSPLANTCM|CODIGOMODELO|CODMODELO|REFERENCIAPROVEEDOR|MODELNUMBER|MODELNO)$/, 'modelo', 10], [/^STYLECOLOR$/, 'modelo', 7],
  [/^(MODEL|STYLE|MOD)$/, 'modelo', 9], [/^(ARTICULO|REFERENCIA|REFERENCE|REF|CODIGOARTICULO|CODIGO|ARTICLENUMBER|ARTICLENO|ARTICLECODE)$/, 'modelo', 8],
  [/^(ITEM|ITEMCODE|ITEMNUMBER|PRODUCTCODE|MODCOL|REFCOL)$/, 'modelo', 6], [/^ARTICLE$/, 'modelo', 5], [/^MATERIAL$/, 'modelo', 3], [/^SKU$/, 'modelo', 2],
  [/^(FABRIC|TEJIDO|PARTE|PARTNUMBER)$/, 'tejido', 9], [/^(ARTICLE)$/, 'tejido', 6],
  [/^(COLORCODE|COLCODE|COLNO|COLOURCODE|CODCOLOR|CODIGOCOLOR|COLORNO|COLORNUMBER|COLOURNO)$/, 'codcolor', 10],
  [/^(COLORDESC|COLORDESCRIPTION|DESCCOLOR|COLNAME|COLOURDESCRIPTION|DESCRPCOLOR|COLORDESCRIPCION|COLOREDESC|COLORWAY|COLORNAME|COLOURNAME|DESCRIPCIONCOLOR|NOMBRECOLOR)$/, 'color', 10],
  [/^(COLOR|COLORE|COLOUR|COLORES|COULEUR|FARBE)$/, 'color', 8],
  [/^(STYLENAME|MODELNAME|STYLEDESCRIPTION|NOMBREMODELO|DESCRMODELO)$/, 'nombre', 9], [/^(NAME|UPPERNAME)$/, 'nombre', 8], [/^OUTSOLE$/, 'nombre', 7], [/^FORMNAME$/, 'nombre', 6],
  [/^(ARTICOLO)$/, 'nombre', 6], [/^(MATERIALDESCRIPTION|DESCRIPTION|DESCRIPCION)$/, 'nombre', 4],
  [/^(PCOSTE|COSTE|COSTO|ORIGINALCOST|PRICEWS|PRECIOCOSTE|PCOMPRA|PVC|PRECIOCOMPRA|SELLIN|SELLINPRICE|PRECIOSELLIN)$/, 'coste', 10], [/^(WHOLESALE|WHOLESALEEUR|WHOLESALEPRICE|WHOLESALEPRICEEUR|WHS|WHSE|WHSEUR|WHL|EUROWSALE|COST|PVIPROV|PVI|EUROWHOLESALE|WSP|WHLS|WHLSEUR|WHSPRICE|NETWHOLESALE)$/, 'coste', 9],
  [/^(PREZZO1|PVNETO|PV|PRECIONETO|PREZZO)$/, 'coste', 8], [/^(PRICE|PRECIO|PRICEEUR|NETPRICE|UNITPRICE|PRICEE)$/, 'coste', 6],
  [/^(PVP|PVPPED|PVPR|RRP|RRPE|RRPEUR|RECOMMENDEDRETAILPRICE|RECOMMENDEDRETAILPRICEEUR|MSRP|MSRPEUR|SUGGESTEDRETAIL|SUGGESTEDRETAILPRICE|EURORRP|RRPPRICE|RETAIL|RETAILPRICE|PRECIOVENTA|PVPRECOMENDADO|SRP|SELLOUT|SELLOUTPRICE|PRECIOSELLOUT)$/, 'pvp', 10],
  [/^(QUANTITY|QTY|CANT|CANTIDAD|QORD|UDS|UNIDADES|PARES|ORDERQUANTITY|UNITS|PAIRS|QTYNET)$/, 'uds', 8], [/^(TOTALPARES|TOTALUNITS|TOTALPAIRS|TOTALQTY|TOTALQUANTITY|TTLQUANTITY|TOTALUDS)$/, 'uds', 6],
  [/^(SIZE|SIZELABEL|TALLA|TAIL|EANSIZE|CURVATALLAS|TALLAS|TAILLE|TAGLIA|SIZEEU|EUSIZE)$/, 'talla', 9], [/^(SIZES|AVAILABLESIZES)$/, 'talla', 5],
  [/^(COMPOSITION|MATERIALCOMPOSITION|FABRICCONTENT|FABRICCOMPOSITION|MATERIALCOMP|COMPOSICION|QUALITY|MATERIALS|CORTE|FABRICDESCRIPTION|UPPERMATERIAL|MATERIALCOMMERCIALNAME|MATERIAL)$/, 'material', 7],
  [/^(PRODUCT|PRODUCTGROUP|PRODUCTCLASS|CATEGORY|CATEGORIA|SUBCATEGORY|SUBCATEGORIA|TIPOMODELO|NOMBRE|CATEG|CIERRE|CONST|TACON|ALTO|ALTURACMS|MPG|SPG|PGNAME|DESCRIPTION|DESCRIPCION|DESCRMODELO|DETAILEDDESCRIPTION|PRODLINE|TIPO|SECCION|FAMILIA|CLASS|SILHOUETTE|LIBRESEAU|THEME|DESIGNDETAILS|PRODUCTTYPE)$/, 'tipo', 5],
  [/^(GENDER|GENRE|SECTOR|DEPARTMENT|SKXGENDERDESCRIPTION|SEXO|GENERO|DIVISION|DEPARTAMENTO|SEX)$/, 'genero', 6],
  [/^(BRAND|MARCA)$/, 'marca', 8], [/^CORKS.*$/, 'continuidad', 8],
];
const candidatosDe = cab => {
  const n = norm(cab);
  return n ? REGLAS.filter(([re]) => re.test(n)).map(([, campo, p]) => ({ campo, p })) : [];
};
/** ¿La cabecera es una talla? (columnas de tallas con cantidades) */
function cabeceraTalla(v) {
  if (v === null || v === undefined || v instanceof Date) return '';
  const t = limpiarTalla(v);
  return t && t !== 'u' && t !== 'M' && TALLA_VALIDA(t) ? t : (String(v).trim() === 'M' ? 'M' : '');
}

const lleno = v => v !== null && v !== undefined && String(v).trim() !== '';
const texto = v => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'number' ? String(Number(v.toFixed(6))) : String(v ?? '')).replace(/\s+/g, ' ').trim();

/** Fila de cabecera más probable de una hoja. */
function buscarCabecera(filas) {
  let mejor = null;
  for (let i = 0; i < Math.min(filas.length, 80); i++) {
    const f = filas[i]?.celdas;
    if (!f) continue;
    const campos = new Set();
    for (const v of f) if (typeof v === 'string' && v.length < 60) for (const c of candidatosDe(v)) if (c.p >= 3) campos.add(c.campo);
    const vale = campos.has('modelo') || campos.has('opcion');
    if (!vale || campos.size < 3) continue;
    if (!mejor || campos.size > mejor.n) mejor = { i, n: campos.size };
  }
  return mejor ? mejor.i : -1;
}

/** Asigna un campo a cada columna mirando el nombre y también lo que hay dentro. */
function asignarColumnas(cab, datos) {
  const ancho = Math.max(cab.length, ...datos.slice(0, 200).map(f => f.celdas.length));
  const muestra = c => datos.slice(0, 400).map(f => f.celdas[c]).filter(lleno);
  const cols = [];
  for (let c = 0; c < ancho; c++) {
    const vals = muestra(c);
    const n = vals.length || 1;
    cols.push({
      c, cab: texto(cab[c]), vals, cands: candidatosDe(cab[c]),
      num: vals.filter(v => numero(v) !== null && !(v instanceof Date)).length / n,
      ean: vals.filter(v => String(v).split(/[,;]/).some(e => limpiarEan(e).length >= 12)).length / n,
      codigo: vals.filter(v => /\d/.test(String(v)) && !/\s\S+\s/.test(String(v).trim())).length / n,
      talla: cabeceraTalla(cab[c]),
    });
  }
  const campos = {};
  const usada = new Set();
  const elegir = (campo, filtro = () => true) => {
    let m = null;
    for (const k of cols) {
      if (usada.has(k.c)) continue;
      const p = k.cands.find(x => x.campo === campo)?.p;
      if (p && filtro(k) && (!m || p > m.p)) m = { c: k.c, p };
    }
    if (m) { campos[campo] = [m.c]; usada.add(m.c); }
    return m?.c;
  };
  elegir('ean', k => k.ean > 0.3 || !k.vals.length);
  elegir('modelo', k => k.vals.length && k.codigo > 0.6 && (norm(k.cab) !== 'MATERIAL' || k.codigo > 0.9));
  if (campos.modelo === undefined) elegir('modelo', k => k.vals.length > 0 && norm(k.cab) !== 'MATERIAL' && k.num < 1.1 && norm(k.cab) !== 'ARTICLE');
  elegir('opcion', k => k.codigo > 0.8);
  elegir('codcolor');
  const col = elegir('color', k => k.vals.length > 0);
  if (campos.codcolor === undefined && col !== undefined) {
    // «COLOR» + «COLOR DESC»: el primero es el código
    const otra = cols.find(k => !usada.has(k.c) && k.vals.length && k.cands.some(x => x.campo === 'color'));
    if (otra) { campos.codcolor = [otra.c]; usada.add(otra.c); }
  }
  const pvp = elegir('pvp', k => k.num > 0.5);
  // Excel de marca propia con la columna del 400 % (PVP / 4): esa es el coste
  const x4 = pvp === undefined ? null : cols.find(k => /^(4|400 ?%?|4,?0?)$/.test(k.cab) && k.num > 0.3
    && datos.some(f => numero(f.celdas[pvp]) > 0 && Math.abs(numero(f.celdas[k.c]) * 4 - numero(f.celdas[pvp])) < 0.05));
  if (x4) { campos.coste = [x4.c]; usada.add(x4.c); } else elegir('coste', k => k.num > 0.5);
  elegir('talla'); elegir('uds', k => k.num > 0.5 || !k.vals.length); elegir('marca'); elegir('continuidad');
  elegir('tejido', k => k.vals.length && k.codigo > 0.6);
  elegir('nombre', k => k.vals.length > 0);
  for (const k of cols) {
    if (!k.vals.length) continue;
    for (const campo of MULTI) if (k.cands.some(x => x.campo === campo) && (!usada.has(k.c) || (campo === 'tipo' && campos.nombre?.[0] === k.c))) (campos[campo] ||= []).push(k.c);
  }
  const tallas = cols.filter(k => k.talla && !usada.has(k.c)).map(k => [k.c, k.talla]);
  return { campos, tallas: tallas.length >= 3 ? tallas : [], cols: cols.map(k => ({ c: k.c, cab: k.cab, ej: texto(k.vals[0]).slice(0, 30) })) };
}

function tablaDe(hoja) {
  const i = buscarCabecera(hoja.filas);
  if (i < 0) return null;
  const cab = hoja.filas[i].celdas;
  const firma = cab.map(norm).join('|');
  const datos = hoja.filas.slice(i + 1).filter(f => f.celdas.some(lleno) && f.celdas.map(norm).join('|') !== firma);
  if (!datos.length) return null;
  const a = asignarColumnas(cab, datos);
  if (!a.campos.modelo && !a.campos.opcion) return null;
  return { archivo: hoja.archivo, hoja: hoja.nombre, imagenes: hoja.imagenes || [], pdf: !!hoja.pdf, datos, ...a };
}

/** Papel de cada tabla: artículos (manda), ean (solo aporta códigos), datos (completa huecos) o nada. */
function repartirPapeles(tablas) {
  const tiene = (t, c) => t.campos[c] !== undefined;
  const conPrecio = t => tiene(t, 'coste') || tiene(t, 'pvp');
  const esListaEan = t => /\b(EANS?|UPC|BARCODE|PRICAT|CODIGOS?)\b/.test(palabras(`${t.hoja}`)) || /\b(EAN|EANS|PRICAT|BARCODE)\b/.test(palabras(t.archivo.replace(/CON EAN|SIN EANS?/i, '')));
  const pedido = tablas.some(t => conPrecio(t) && !(tiene(t, 'ean') && esListaEan(t)));
  const algunPrecio = tablas.some(conPrecio);
  for (const t of tablas) {
    if (tiene(t, 'ean') && pedido && (esListaEan(t) || !conPrecio(t))) t.papel = 'ean';
    else if (conPrecio(t)) t.papel = 'articulos';
    else if (tiene(t, 'ean') && algunPrecio) t.papel = 'ean';
    else t.papel = algunPrecio ? 'datos' : 'articulos';
  }
}

// ---------- filas → artículos ----------
const PREFIJO_XTI = /^(ZAPATO|BOTIN|BOT[IÍ]N|BOTA|SANDALIA|BOLSO|ZAPATILLA|DEPORTIVO|MOCASIN|ZUECO|CHANCLA|ALPARGATA|BAILARINA)\s+(SRA|CRO|CAB|NI[ÑN][AO]|UNISEX|SE[ÑN]ORA|CABALLERO|KIDS?)\.?\s+/i;
function leerFila(t, f) {
  const de = campo => (t.campos[campo] || []).map(c => f.celdas[c]).filter(lleno);
  const uno = campo => texto(de(campo)[0]);
  const r = {
    modelo: uno('modelo'), tejido: uno('tejido'), opcion: uno('opcion'), nombre: uno('nombre'), codcolor: uno('codcolor'), color: uno('color'),
    coste: numero(de('coste')[0]), pvp: numero(de('pvp')[0]), uds: numero(de('uds')[0]), marca: uno('marca'), continuidad: !!uno('continuidad'),
    material: de('material').map(texto).join(' | '), genero: de('genero').map(texto).join(' | '),
    tipo: (t.campos.tipo || []).filter(c => lleno(f.celdas[c])).map(c => {
      const cab = palabras(t.cols[c]?.cab);
      return /^(CONST|TACON|ALTO|ALTURA|CIERRE)/.test(cab) ? `${cab} ${texto(f.celdas[c])}` : texto(f.celdas[c]);
    }).join(' | '),
    tallas: {},
  };
  if (!r.modelo && r.opcion) r.modelo = r.opcion;
  // «1.000 prs» son mil pares, no uno
  const mil = de('uds').map(texto).find(v => /^\d{1,3}(\.\d{3})+\b/.test(v));
  if (mil) r.uds = +mil.match(/^[\d.]+/)[0].replace(/\./g, '');
  if (r.modelo && /^\d+(\.0)?$/.test(r.modelo)) r.modelo = r.modelo.replace(/\.0$/, '');
  // El modelo ya trae pegado el tejido («HMBODB P7150») o el color («104754_DKTP»); Lacoste añade «-00»
  if (r.tejido && norm(r.modelo).length > norm(r.tejido).length && norm(r.modelo).endsWith(norm(r.tejido))) r.tejido = '';
  if (r.codcolor) { const p = r.modelo.match(/^(.{4,})[-_ ]([A-Z0-9]+)$/i); if (p && norm(p[2]) === norm(r.codcolor)) r.modelo = p[1]; }
  // Geox: «Material» trae el código de la piel (0BU22) y el nombre del color va entre corchetes en la descripción
  const entre = r.nombre.match(/^(.*?)\s*\[([^\]]{3,})\]$/);
  if (entre && !r.codcolor && /\d/.test(r.color)) {
    r.codcolor = r.color; r.color = entre[2]; r.nombre = entre[1];
    if (!r.tejido && /^(?=.*\d)[A-Z0-9]{4,6}$/.test(r.material)) { r.tejido = r.material; r.material = ''; }
    r.tipo = r.tipo.replace(/\s*\[[^\]]*\]/g, '');
  }
  // «COLOR» con solo un código corto («70V», «QYR»)
  if (!r.codcolor && /^[A-Z0-9]{2,4}$/.test(r.color) && !coloresEn(r.color).length) { r.codcolor = r.color; r.color = ''; }
  r.modelo = r.modelo.replace(/^([A-Z]{1,2}\d{3,4}[A-Z]?)-00$/, '$1');
  // «120-Open White» → código y nombre del color
  const cc = !r.codcolor && r.color.match(/^([A-Z0-9]{2,6})\s*-\s*(.{3,})$/i);
  if (cc && /\d/.test(cc[1])) { r.codcolor = cc[1]; r.color = cc[2]; }
  // «1121644-CHE» → modelo y color
  const mc = !r.codcolor && r.modelo.match(/^([A-Z]*\d{4,}[A-Z]?)[-_]([A-Z0-9]{2,5})$/i);
  if (mc) { r.modelo = mc[1]; r.codcolor = mc[2]; }
  // Grupo XTI: la descripción trae material + color («ZAPATO SRA SERRAJE CAMEL»)
  const desc = r.nombre || r.tipo;
  if (PREFIJO_XTI.test(desc)) {
    const resto = desc.split(' | ')[0].replace(PREFIJO_XTI, '').replace(/^C\.?\s+/i, '').trim();
    r.genero = r.genero || desc.match(PREFIJO_XTI)[2];
    r.material = [desc.split(' | ')[0].replace(PREFIJO_XTI, ''), r.material].filter(Boolean).join(' | ');
    r.tipo = [r.tipo, desc].filter(Boolean).join(' | ');
    if (resto) { r.color = resto; r.descrCompleta = true; }
    r.nombre = '';
  }
  // Tallas y EAN: una por fila, o varias separadas por comas en la misma celda
  const sep = v => String(v ?? '').split(/\s*[,;\n]\s*/).filter(Boolean);
  const tt = sep(de('talla')[0]).map(limpiarTalla), ee = sep(de('ean')[0]).map(limpiarEan);
  if (tt.length > 1 || ee.length > 1) tt.forEach((x, i) => { if (x) r.tallas[x] = ee.length === tt.length ? ee[i] || '' : ''; });
  else if (tt.length || ee.length) r.tallas[tt[0] || 'u'] = ee[0] || '';
  if (t.tallas.length) {
    let suma = 0;
    for (const [c, talla] of t.tallas) {
      const v = f.celdas[c];
      if (!lleno(v)) continue;
      const e = limpiarEan(v);
      if (e.length >= 12) r.tallas[talla] = e;
      else { suma += numero(v) > 0 ? numero(v) : 0; if (numero(v) > 0) r.tallas[talla] ??= ''; }
    }
    if (r.uds === null && suma) r.uds = suma;
  }
  return r;
}

const claveModelo = r => norm(r.modelo) + norm(r.tejido);
/** ¿Es el mismo color? Compara código, texto y códigos sin ceros a la izquierda. */
function mismoColor(a, r) {
  const x = [norm(a.codcolor), norm(a.color)].filter(Boolean), y = [norm(r.codcolor), norm(r.color)].filter(Boolean);
  if (!x.length || !y.length) return !x.length && !y.length;
  if (a.codcolor && r.codcolor) {
    const p = norm(a.codcolor), q = norm(r.codcolor);
    return p === q || (p.replace(/^0+/, '') === q.replace(/^0+/, '') && /^\d+$/.test(p + q));
  }
  return x.some(i => y.some(j => i === j));
}

export function extraer(tablas) {
  const arts = [];
  const porModelo = new Map();
  const buscar = r => {
    const op = norm(r.opcion);
    if (op && op !== norm(r.modelo)) {
      const a = arts.find(x => norm(x.opcion) === op);
      if (a) return { lista: porModelo.get(claveModelo(a)), art: a };
    }
    const lista = porModelo.get(claveModelo(r)) || (r.tejido ? null : porModelo.get(norm(r.modelo)));
    return { lista, art: lista?.find(a => mismoColor(a, r)) };
  };
  const sumar = (a, r, t, f) => {
    for (const c of ['nombre', 'codcolor', 'color', 'marca', 'opcion']) if (!a[c] && r[c]) a[c] = r[c];
    for (const c of ['coste', 'pvp']) if (!(a[c] > 0) && r[c] > 0) a[c] = r[c];
    for (const c of ['material', 'tipo', 'genero']) if (r[c] && !a[c].includes(r[c])) a[c] = a[c] ? `${a[c]} | ${r[c]}` : r[c];
    a.descrCompleta ||= r.descrCompleta;
    if (r.continuidad) a.continuidad = true;
    for (const [talla, e] of Object.entries(r.tallas)) if (e || !(talla in a.tallas)) a.tallas[talla] = e;
    if (t && r.uds > 0 && t.papel === 'articulos') {
      const id = tablas.indexOf(t), total = /^TOTAL|^TTL/.test(norm(t.cols[t.campos.uds?.[0]]?.cab));
      a.uds[id] = total ? Math.max(a.uds[id] || 0, r.uds) : (a.uds[id] || 0) + r.uds;
    }
  };
  let orden = 0;
  // El Excel manda sobre el PDF cuando vienen los dos
  for (const t of tablas.filter(x => x.papel === 'articulos').sort((x, y) => x.pdf - y.pdf)) {
    let previo = null, precio = {};
    for (const f of t.datos) {
      const r = leerFila(t, f);
      // Filas sueltas: totales, subcabeceras o filas de imagen
      const clave = claveModelo(r);
      if (!clave || /^(TOTAL|SUBTOTAL|TOTALES)/.test(clave) || !/\d/.test(clave) && !r.coste && !r.pvp) {
        if (!clave && previo && r.color && r.coste === null && !norm(r.color).startsWith('TOTAL')) r.modelo = previo.modelo; // color suelto del modelo de arriba
        else continue;
      }
      if (!r.codcolor && !r.color && r.coste === null && r.pvp === null && !Object.keys(r.tallas).length) continue;
      // Marca propia: el precio solo viene en el primer color del modelo
      const k = claveModelo(r);
      if (r.coste > 0 || r.pvp > 0) precio[k] = { coste: r.coste > 0 ? r.coste : precio[k]?.coste, pvp: r.pvp > 0 ? r.pvp : precio[k]?.pvp };
      if (precio[k]) { r.coste = r.coste > 0 ? r.coste : precio[k].coste ?? null; r.pvp = r.pvp > 0 ? r.pvp : precio[k].pvp ?? null; }
      if (!r.color && !r.codcolor && r.nombre && coloresEn(r.nombre).length) { r.color = r.nombre; r.nombre = ''; }
      previo = r;
      let { art, lista } = buscar(r);
      if (!art) {
        art = { ...r, tallas: {}, uds: {}, orden: orden++, origen: `${t.archivo} › ${t.hoja}`, texto: `${t.archivo} ${t.hoja}`, filas: [], resaltada: false, oculta: true };
        if (!lista) porModelo.set(k, lista = []);
        lista.push(art);
        if (!porModelo.has(norm(r.modelo))) porModelo.set(norm(r.modelo), lista);
        arts.push(art);
      }
      sumar(art, r, t, f);
      art.filas.push({ tabla: tablas.indexOf(t), fila: f.fila, x: f.x, debajo: f.debajo, encima: f.encima });
      if (f.color) art.resaltada = f.color;
      if (!f.oculta) art.oculta = false;
    }
  }
  const sinCasar = {};
  for (const t of tablas.filter(x => x.papel === 'ean' || x.papel === 'datos')) {
    let si = 0, no = 0;
    for (const f of t.datos) {
      const r = leerFila(t, f);
      if (!claveModelo(r)) continue;
      const { art, lista } = buscar(r);
      const a = art || (lista && !r.codcolor && !r.color && lista.length === 1 ? lista[0] : null);
      if (!a) { no++; continue; }
      si++;
      if (t.pdf) { a.filas.push({ tabla: tablas.indexOf(t), fila: f.fila, x: f.x, debajo: f.debajo, encima: f.encima }); if (f.color) a.resaltada = f.color; }
      if (t.papel === 'ean') { const { coste, pvp, uds, ...resto } = r; sumar(a, { ...resto, coste: null, pvp: null, uds: null }, null); } else sumar(a, r, null);
    }
    sinCasar[tablas.indexOf(t)] = { si, no };
  }
  for (const a of arts) a.uds = Math.max(0, ...Object.values(a.uds));
  return { arts, sinCasar };
}

// ---------- Excel ----------
function hojasDeLibro(buf, archivo) {
  let libro;
  try {
    libro = globalThis.XLSX.read(buf, { type: 'array', cellStyles: true, cellDates: true, cellFormula: false, cellHTML: false, cellText: false, sheetRows: 20000 });
  } catch (e) {
    throw new Error(/password|encrypt/i.test(e.message) ? `«${archivo}» tiene contraseña. Guárdalo sin contraseña y súbelo otra vez.` : `No se ha podido abrir «${archivo}».`);
  }
  const estado = new Map((libro.Workbook?.Sheets || []).map(s => [s.name, s.Hidden]));
  return libro.SheetNames.filter(n => !estado.get(n)).map(nombre => {
    const ws = libro.Sheets[nombre];
    const porFila = new Map();
    const nFondo = new Map();
    for (const dir in ws) {
      if (dir[0] === '!') continue;
      const m = /^([A-Z]+)(\d+)$/.exec(dir);
      if (!m) continue;
      let c = 0;
      for (const l of m[1]) c = c * 26 + l.charCodeAt(0) - 64;
      if (c > 300) continue;
      const cel = ws[dir], fila = +m[2] - 1;
      if (!porFila.has(fila)) porFila.set(fila, { fila, celdas: [], fondos: [] });
      const f = porFila.get(fila);
      if (cel.t !== 'e' && cel.v !== undefined) f.celdas[c - 1] = cel.v;
      const s = cel.s;
      if (s?.patternType === 'solid' && lleno(cel.v)) {
        const g = s.fgColor || {};
        const id = g.theme !== undefined ? `t${g.theme}${Math.round((g.tint || 0) * 10)}` : String(g.rgb || g.indexed || '');
        if (!/^(FF)?FFFFFF$/i.test(id) && id !== '64' && id !== 't00') f.fondos.push([c - 1, id]);
      }
    }
    const filas = [...porFila.values()].sort((a, b) => a.fila - b.fila);
    filas.forEach(f => { f.celdas = Array.from(f.celdas, v => v ?? null); f.oculta = !!ws['!rows']?.[f.fila]?.hidden; });
    return { archivo, nombre, filas };
  });
}
/** Marca las filas resaltadas: la celda del modelo tiene un color de fondo que no es el habitual de la tabla. */
function marcarResaltadas(t) {
  if (t.pdf) return; // en los PDF ya vienen los subrayados
  const c = (t.campos.modelo || t.campos.opcion)[0];
  const cuenta = new Map();
  let conFondo = 0;
  for (const f of t.datos) {
    f.color = f.fondos?.find(x => x[0] === c)?.[1] || '';
    if (f.color) { conFondo++; cuenta.set(f.color, (cuenta.get(f.color) || 0) + 1); }
  }
  // Si casi todo está coloreado, el color que manda es el «normal» de la tabla
  if (conFondo > t.datos.length * 0.8) {
    const normal = [...cuenta].sort((a, b) => b[1] - a[1])[0][0];
    for (const f of t.datos) if (f.color === normal) f.color = '';
  }
}

/** Fotos que hay dentro de un .xlsx, con la hoja y la fila en la que están puestas. */
async function imagenesDeXlsx(buf) {
  const salida = {};
  let zip;
  try { zip = await globalThis.JSZip.loadAsync(buf); } catch { return salida; }
  const leer = async p => (zip.file(p) ? zip.file(p).async('string') : '');
  const resolver = (base, t) => {
    if (t.startsWith('/')) return t.slice(1);
    const partes = base.split('/').slice(0, -1);
    for (const x of t.split('/')) { if (x === '..') partes.pop(); else if (x !== '.') partes.push(x); }
    return partes.join('/');
  };
  const rels = async p => {
    const i = p.lastIndexOf('/');
    const x = await leer(`${p.slice(0, i)}/_rels/${p.slice(i + 1)}.rels`);
    return new Map([...x.matchAll(/<Relationship\b[^>]*>/g)].map(m => {
      const at = n => m[0].match(new RegExp(`\\b${n}="([^"]*)"`))?.[1] || '';
      return [at('Id'), { destino: resolver(p, at('Target').replace(/&amp;/g, '&')), tipo: at('Type'), externo: at('TargetMode') === 'External' }];
    }));
  };
  const libro = await leer('xl/workbook.xml'), relLibro = await rels('xl/workbook.xml');
  // Fotos «en la celda» (richData)
  const enCelda = [];
  if (zip.file('xl/richData/rdrichvalue.xml')) {
    const rv = await leer('xl/richData/rdrichvalue.xml'), relImg = await leer('xl/richData/richValueRel.xml');
    const mapa = await rels('xl/richData/richValueRel.xml');
    const ids = [...relImg.matchAll(/r:id="([^"]+)"/g)].map(m => mapa.get(m[1])?.destino);
    for (const m of rv.matchAll(/<rv\b[^>]*>([\s\S]*?)<\/rv>/g)) enCelda.push(ids[+(m[1].match(/<v>(\d+)<\/v>/)?.[1] ?? -1)]);
  }
  const meta = enCelda.length ? [...(await leer('xl/metadata.xml')).matchAll(/<xlrd:rvb\b[^>]*\bi="(\d+)"/g)].map(m => +m[1]) : [];
  for (const h of libro.matchAll(/<sheet\b[^>]*>/g)) {
    const nombre = (h[0].match(/\bname="([^"]*)"/)?.[1] || '').replace(/&amp;/g, '&').replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const ruta = relLibro.get(h[0].match(/r:id="([^"]*)"/)?.[1])?.destino;
    if (!ruta || !zip.file(ruta)) continue;
    const lista = [];
    const anadir = (fila, col, media) => { if (media && ES_IMAGEN.test(media) && zip.file(media)) lista.push({ fila, col, media, leer: () => zip.file(media).async('uint8array').then(b => new Blob([b], { type: MIME[ext(media)] })) }); };
    for (const [, r] of await rels(ruta)) {
      if (!/\/drawing$/.test(r.tipo)) continue;
      const d = await leer(r.destino), relD = await rels(r.destino);
      for (const a of d.matchAll(/<(?:\w+:)?(?:twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/(?:\w+:)?(?:twoCellAnchor|oneCellAnchor)>/g)) {
        const de = a[0].match(/<(?:\w+:)?from>([\s\S]*?)<\/(?:\w+:)?from>/)?.[1] || '';
        const hasta = a[0].match(/<(?:\w+:)?to>([\s\S]*?)<\/(?:\w+:)?to>/)?.[1] || '';
        const n = (x, t) => +(x.match(new RegExp(`<(?:\\w+:)?${t}>(\\d+)<`))?.[1] ?? -1);
        const f1 = n(de, 'row'), f2 = hasta ? n(hasta, 'row') : f1;
        for (const b of a[0].matchAll(/r:embed="([^"]+)"/g)) { anadir(f1, n(de, 'col'), relD.get(b[1])?.destino); if (lista.length) lista[lista.length - 1].hasta = f2; }
      }
    }
    if (enCelda.length) {
      const x = await leer(ruta);
      for (const c of x.matchAll(/<c\b[^>]*\bvm="(\d+)"[^>]*>/g)) {
        const dir = c[0].match(/\br="([A-Z]+)(\d+)"/);
        if (dir) anadir(+dir[2] - 1, 0, enCelda[meta[+c[1] - 1] ?? +c[1] - 1]);
      }
    }
    // Un logo repetido muchas veces no es la foto de un artículo
    const veces = new Map();
    lista.forEach(i => veces.set(i.media, (veces.get(i.media) || 0) + 1));
    salida[nombre] = lista.filter(i => veces.get(i.media) < 15 || lista.length < 20);
  }
  return salida;
}

// ---------- PDF ----------
let pdfjs;
async function cargarPdfjs() {
  if (!pdfjs) {
    pdfjs = globalThis.pdfjsPrueba || await import(`${PDFJS}pdf.min.mjs`);
    if (!globalThis.pdfjsPrueba) pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}pdf.worker.min.mjs`;
  }
  return pdfjs;
}
async function hojasDePdf(buf, archivo, avisar) {
  const lib = await cargarPdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(buf.slice(0)), isEvalSupported: false, verbosity: 0 }).promise;
  const paginas = [];
  for (let p = 1; p <= Math.min(doc.numPages, 300); p++) {
    const pag = await doc.getPage(p);
    const { height: alto, width: ancho } = pag.getViewport({ scale: 1 });
    const { items } = await pag.getTextContent();
    const piezas = items.filter(i => i.str && i.str.trim() && !/^(https?:|Product Detail$)/.test(i.str.trim())).map(i => ({ t: i.str.trim(), x: i.transform[4], x2: i.transform[4] + i.width, y: alto - i.transform[5] }));
    // Subrayados de quien ha elegido los modelos: marcan las piezas de texto que tocan
    const marcas = (await pag.getAnnotations().catch(() => [])).filter(n => n.subtype === 'Highlight').map(n => ({ x: n.rect[0], x2: n.rect[2], y: alto - n.rect[3], y2: alto - n.rect[1] }));
    for (const m of marcas) for (const x of piezas) if (x.x < m.x2 - 1 && x.x2 > m.x + 1 && x.y - 2 > m.y && x.y - 2 < m.y2) x.marcada = true;
    paginas.push({ n: p, pag, alto, ancho, piezas, lineas: enLineas(piezas) });
    if (p % 20 === 0) avisar?.(`${archivo}: ${p} páginas leídas`);
  }
  const todo = paginas.flatMap(p => p.piezas.map(x => x.t)).join(' ');
  const xti = /D ?E ?S ?C ?R ?I ?P ?C ?I ?O ?N/.test(todo) && paginas.some(p => p.piezas.some(x => /^PRECIO$/.test(x.t)) && p.piezas.some(x => /^CANT\.?$/.test(x.t)));
  const hoja = xti ? proformaXti(paginas, archivo) : catalogoPdf(paginas, archivo, todo) || tablaPdf(paginas, archivo);
  if (hoja) hoja.imagenes = await imagenesPdf(paginas, hoja, lib);
  return { hojas: hoja ? [hoja] : [], hayTexto: todo.length > 200, texto: todo };
}
function enLineas(piezas) {
  const lineas = [];
  for (const p of [...piezas].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const l = lineas[lineas.length - 1];
    if (l && Math.abs(l.y - p.y) < 3) l.piezas.push(p);
    else lineas.push({ y: p.y, piezas: [p] });
  }
  lineas.forEach(l => l.piezas.sort((a, b) => a.x - b.x));
  return lineas;
}
/** «FACTURA PROFORMA» del Grupo XTI: descripción, línea de tallas y línea de cantidades por color; modelo y PVP al margen. */
function proformaXti(paginas, archivo) {
  const filas = [{ fila: 0, celdas: ['Modelo', 'Descripción', 'PV', 'PVP', 'Talla', 'Cant.'] }];
  let modelo = '', pvp = null;
  for (const p of paginas) {
    const modelos = p.piezas.filter(x => /^\d{5,6}$/.test(x.t) && x.x < 60).sort((a, b) => a.y - b.y);
    const desc = p.piezas.filter(x => x.x > 95 && x.x < 200 && PREFIJO_XTI.test(`${x.t} `)).sort((a, b) => a.y - b.y);
    desc.forEach((d, i) => {
      const fin = desc[i + 1]?.y ?? Infinity;
      const m = modelos.find(x => x.y > d.y - 6 && x.y < fin - 2);
      if (m) { modelo = m.t; pvp = numero(p.piezas.find(x => x.x > 520 && Math.abs(x.y - m.y) < 6 && /^\d+,\d\d$/.test(x.t))?.t); }
      if (!modelo) return;
      const bloque = p.piezas.filter(x => x.y > d.y + 2 && x.y < Math.min(fin - 2, d.y + 40));
      const cabPrecio = bloque.find(x => /^PRECIO$/.test(x.t));
      const tallas = bloque.filter(x => /^\d{2}$/.test(x.t) && cabPrecio && Math.abs(x.y - cabPrecio.y) < 3.5 && x.x < cabPrecio.x - 20);
      const abajo = bloque.filter(x => cabPrecio && x.y > cabPrecio.y + 5);
      const coste = numero(abajo.find(x => cabPrecio && Math.abs(x.x - cabPrecio.x) < 25 && /^\d+,\d\d$/.test(x.t))?.t);
      const y = p.n * 100000 + Math.round(d.y * 10);
      let alguna = false;
      for (const t of tallas) {
        const c = abajo.find(x => Math.abs(x.x - t.x) < 7 && /^\d+$/.test(x.t));
        if (c) { filas.push({ fila: y, celdas: [modelo, d.t, coste, pvp, t.t, +c.t] }); alguna = true; }
      }
      if (!alguna) filas.push({ fila: y, celdas: [modelo, d.t, coste, pvp, null, null] });
    });
  }
  return filas.length > 1 ? { archivo, nombre: 'Proforma PDF', pdf: true, filas } : null;
}
/** Catálogos en fichas (no en tabla): Calvin Klein / Tommy, New Balance, Pepe Jeans y pedido de Polo Ralph Lauren. */
function catalogoPdf(paginas, archivo, todo) {
  const filas = [{ fila: 0, celdas: ['Modelo', 'Cod Color', 'Color', 'Style Name', 'WHS', 'RRP', 'Composition', 'Category', 'Gender', 'Option Code'] }];
  const precio = s => numero(String(s || '').replace(/[€\s]/g, ''));
  for (const p of paginas) {
    // Texto seguido, sabiendo en qué altura está cada trozo
    let t = '';
    const donde = [];
    for (const x of p.piezas) { donde.push([t.length, x.y, x]); t += `${x.t} `; }
    // Sitio de la ficha en la página y si algo de su texto (de «desde» a «hasta») está subrayado
    const sitio = (i, desde, hasta) => ({ x: donde.findLast(d => d[0] <= i)?.[2].x, color: donde.some(d => d[2].marcada && d[0] >= desde && d[0] < hasta) ? 'subrayado' : null });
    const y = i => { let v = 0; for (const [a, b] of donde) { if (a > i) break; v = b; } return p.n * 100000 + Math.round(v * 10); };
    if (/Product Group:/.test(todo) && /Color Code:/.test(todo)) {
      const partes = [...t.matchAll(/Product Group:/g)].map(m => m.index);
      // El subrayado suele estar en el título, encima de la ficha: es de la ficha más cercana
      const fichas = partes.map(i => donde.findLast(d => d[0] <= i)[2]);
      const cercanas = new Set(p.piezas.filter(x => x.marcada).map(x => {
        const d = fichas.map(f => Math.abs(f.y - x.y) + Math.abs(f.x - x.x));
        return d.indexOf(Math.min(...d));
      }));
      partes.forEach((ini, i) => {
        const b = t.slice(ini, partes[i + 1] ?? t.length);
        const cod = b.match(/Code:\s*(?:\d{4}[A-Z]+_)?([A-Z0-9 ]{8,20}?)\s*\|/)?.[1]?.replace(/ /g, '');
        if (!cod) return;
        const eur = [...b.matchAll(/€\s*(\d+[.,]\d\d)/g)].map(m => m[1]);
        const antes = t.slice(partes[i - 1] ?? 0, ini);
        const nombre = antes.split(/€\s*\d+[.,]\d\d/).pop().replace(/^(\s*(\d?X{0,3}[SML]|\d{2}([/-]\d{2})?|OS|ONE SIZE|NS)(?=\s))+/g, '').trim().slice(-60);
        const cc = b.match(/Color Code:\s*(\w+)/)?.[1] || '';
        filas.push({ fila: y(ini), ...sitio(ini, 0, 0), color: cercanas.has(i) ? 'subrayado' : null, celdas: [cc && cod.endsWith(cc) ? cod.slice(0, -cc.length) : cod, cc, b.match(/Color Name:\s*([^|]+)/)?.[1]?.trim() || '', nombre, precio(eur[0]), precio(eur[1]),
          b.match(/Fabric:\s*([^|]+)/)?.[1]?.replace(/WHS.*/, '').trim() || '', b.match(/Product Group:\s*([^|]+)/)?.[1]?.trim() || '', /^YW/.test(cod) ? 'WOMENS' : /^[EF]?[HM][MF]0/.test(cod) ? 'MENS' : '', cod] });
      });
    } else if (/Size Scale - /.test(todo) && /Original Cost/.test(todo) && /\d{4,6}[A-Z]{0,4}\s+—\s/.test(todo)) {
      const partes = [...t.matchAll(/\b(\d{4,6}[A-Z]{0,4})\s+—\s/g)];
      partes.forEach((m, i) => {
        const fin = partes[i + 1]?.index ?? t.length, b = t.slice(m.index, fin), pieza = donde.findLast(d => d[0] <= m.index)[2];
        // El código del color va en negrita arriba a la derecha de la ficha
        const cod = donde.find(d => d[0] > m.index && d[0] < fin && Math.abs(d[2].y - pieza.y) < 6 && d[2].x > pieza.x + 180 && /^[A-Z0-9]{2,5}$/.test(d[2].t));
        if (!cod) return;
        const cc = [0, cod[2].t, b.slice(cod[0] - m.index + cod[2].t.length).match(/^\s*(?:\(NRF \d+\))?\s*(.*?)\s*Size Scale/)?.[1] || ''], antes = b.slice(0, cod[0] - m.index);
        const nombre = p.piezas.filter(x => Math.abs(x.y - pieza.y) < 2 && x.x >= pieza.x && x.x < pieza.x + 200 && x !== cod[2]).map(x => x.t).join(' ').replace(/^\S+\s+—\s*/, '');
        filas.push({ fila: y(m.index), ...sitio(m.index, m.index, fin), debajo: true, celdas: [m[1], cc[1], cc[2], nombre, precio(b.match(/Original Cost\s*€\s*([\d.,]+)/)?.[1]), precio(b.match(/Sugg\. Retail\s*€\s*([\d.,]+)/)?.[1]),
          '', antes.replace(/^\S+\s+—\s*/, '').replace(nombre, '').trim(), b.match(/\b(WOMENS|MENS|GIRLS|BOYS|KIDS|UNISEX)\b/)?.[1] || '', ''] });
      });
    } else if (/UGG/.test(todo) && /W\/S/.test(todo) && /€/.test(todo)) {
      fichasUgg(p, filas, precio);
    } else if (/Region Wholesale Price:/.test(todo)) {
      const whs = precio(t.match(/Region Wholesale Price:\s*([\d.,]+)/)?.[1]), rrp = precio(t.match(/Region Retail:\s*([\d.,]+)/)?.[1]);
      const genero = t.match(/\b(Womens|Mens|Unisex|Boys|Girls|Kids|Infant)\b/)?.[1] || '';
      const m = [...t.matchAll(/(?:^|\s)((?=[A-Z0-9]*\d)[A-Z]{1,3}\d{2,4}[A-Z0-9]{2,3})\s+([^a-z]{3,70}?)(?=\s+(?:New|Carry\s?over|Core|Restock|Update[d]?|Region|Season|\d+ ¦)|\s+[A-Z]{1,3}\d{3}[A-Z0-9]{2,4}\s|\s*$)/g)];
      for (const x of m) if (/[A-Z]{3}/.test(x[2])) filas.push({ fila: y(x.index + 1), ...sitio(x.index + 1, x.index + 1, x.index + x[0].length), encima: true, celdas: [x[1], '', x[2].replace(/^\s*NB \d+\s+/, m0 => m0).trim(), '', whs, rrp, '', /(Backpack|Bag|Hat|Beanie|Sock|Cap)/.test(t) ? t.match(/(Backpack|Bag|Hat|Beanie|Sock|Cap)/)[1] : 'Sneaker', genero] });
    } else if (/R\.R\.P\.\s*[\d.,]+\s*€\s*WHL/.test(todo)) {
      const g = todo.match(/\b(LADIES|MEN|GIRLS?|BOYS?|KIDS|WOMEN)\b/)?.[1] || '';
      const partes = [...t.matchAll(/([A-Z]{2,4}\d{5,6}[A-Z]?)\s*\|\s*(.+?)\s+Size Offer/g)];
      partes.forEach((m, i) => {
        const b = t.slice(m.index, partes[i + 1]?.index ?? t.length), pr = b.match(/R\.R\.P\.\s*([\d.,]+)\s*€\s*WHL\s*([\d.,]+)/);
        const tras = b.slice(pr ? pr.index + pr[0].length : 0).replace(/(\b[A-Z]{2}\d{2} PC\b|FTW |©).*/g, ' ');
        for (const c of tras.matchAll(/\b(\d{3})\b\s+([A-Z][A-Z .]+?)(?=\s+\d{3}\b|\s*$|\s{2,})/g)) filas.push({ fila: y(m.index), ...sitio(m.index, m.index, partes[i + 1]?.index ?? t.length), celdas: [m[1], c[1], c[2].trim(), m[2].trim(), precio(pr?.[2]), precio(pr?.[1]), '', '', g] });
      });
    } else if (/Material Number\s?\w{9,}/.test(todo) && /MSRP:/.test(todo)) {
      const partes = [...t.matchAll(/Material Number\s?(\w{9,14})/g)];
      partes.forEach((m, i) => {
        const b = t.slice(m.index, partes[i + 1]?.index ?? t.length);
        const nombre = t.slice(partes[i - 1]?.index ?? 0, m.index).split(/D:\s*\d+|Total Price/).pop().trim();
        filas.push({ fila: y(m.index), ...sitio(m.index, m.index, partes[i + 1]?.index ?? t.length), celdas: [m[1].length === 12 ? m[1].slice(0, -3) : m[1], '', b.match(/Color:\s*(.+?)\s+(?:Board|Merch|Fabrication)/)?.[1] || '', nombre.slice(-50), precio(b.replace(/MSRP:\s*€[\d.,]+/, '').match(/€\s*([\d.,]+)/)?.[1]), precio(b.match(/MSRP:\s*€([\d.,]+)/)?.[1]), b.match(/Fabrication\s+([A-Z ]+?)\s+€/)?.[1] || '', '', 'MENS', m[1]] });
      });
    }
  }
  return filas.length > 1 ? { archivo, nombre: 'Catálogo PDF', pdf: true, filas } : null;
}
/** Catálogo de UGG: cabecera con nombre, código y precios; debajo, una foto por color con su nombre y su código entre paréntesis. */
function fichasUgg(p, filas, precio) {
  const lado = x => (p.ancho > 900 && x.x > p.ancho / 2 ? 1 : 0);
  const cabs = p.piezas.map(x => ({ x, cod: x.t.match(/(?:^|\s)(\d{7}[A-Z]?)$/)?.[1] })).filter(c => c.cod).map(({ x, cod }) => {
    const linea = p.piezas.filter(z => Math.abs(z.y - x.y) < 3 && lado(z) === lado(x));
    const euros = linea.filter(z => /^€/.test(z.t)).sort((a, b) => a.x - b.x);
    return { cod, y: x.y, lado: lado(x), marcada: linea.some(z => z.marcada), coste: precio(euros[0]?.t), pvp: precio(euros[1]?.t),
      nombre: linea.filter(z => z.x <= x.x && !/^(W\/S|£|€)/.test(z.t)).map(z => z.t).join(' ').replace(cod, '').trim() };
  });
  const colores = [];
  for (const c of p.piezas) {
    const cod = c.t.match(/^\(([A-Z0-9]{2,5})\)$/)?.[1];
    const cab = cod && cabs.filter(k => k.lado === lado(c) && k.y < c.y).sort((a, b) => b.y - a.y)[0];
    if (!cab) continue;
    // El nombre del color son las líneas de justo encima, centradas con el código
    const centro = (c.x + c.x2) / 2, trozos = [c];
    for (let seguir = true, alto = c.y; seguir;) {
      const z = p.piezas.find(k => k.y < alto - 4 && k.y > alto - 10 && Math.abs((k.x + k.x2) / 2 - centro) < 25 && !/^([A-Z]{1,2} ){2,}[A-Z]{1,2}$|^\(|^\d+\/\d+$/.test(k.t));
      seguir = !!z;
      if (z) { trozos.unshift(z); alto = z.y; }
    }
    if (trozos.length > 1) colores.push({ cab, c, cod, nombre: trozos.slice(0, -1).map(z => z.t).join(' ').replace(/\s*\/\s*/g, ' ').trim(), marcada: trozos.some(z => z.marcada) });
  }
  for (const { cab, c, cod, nombre, marcada } of colores) {
    const suyos = colores.filter(k => k.cab === cab);
    const texto = p.piezas.filter(z => lado(z) === cab.lado && z.y > cab.y + 5 && z.y < Math.min(...suyos.map(k => k.c.y)) - 25).sort((a, b) => a.y - b.y || a.x - b.x).map(z => z.t).join(' ');
    const genero = texto.match(/\b([WMKTIY]) \d/)?.[1];
    filas.push({ fila: p.n * 100000 + Math.round(c.y * 10), x: (c.x + c.x2) / 2, encima: true, color: marcada || (cab.marcada && !suyos.some(k => k.marcada)) ? 'subrayado' : null,
      celdas: [cab.cod, cod, nombre, cab.nombre, cab.coste, cab.pvp, /suede|sheepskin|leather/i.test(texto.slice(0, 260)) ? 'LEATHER' : texto.slice(0, 120), '', { W: 'WOMENS', M: 'MENS' }[genero] || (genero ? 'KIDS' : ''), ''] });
  }
}
/** PDF con una tabla normal: se reconstruyen las columnas con la posición de la cabecera. */
function tablaPdf(paginas, archivo) {
  let cols = null;
  const filas = [];
  for (const p of paginas) {
    for (const l of p.lineas) {
      const campos = new Set(l.piezas.flatMap(x => candidatosDe(x.t).filter(c => c.p >= 4).map(c => c.campo)));
      if (campos.has('modelo') && campos.size >= 3) {
        const nuevas = l.piezas.map(x => ({ t: x.t, x: x.x, x2: x.x2 }));
        if (!cols) { cols = nuevas; filas.push({ fila: p.n * 100000 + Math.round(l.y * 10), celdas: cols.map(c => c.t) }); }
        continue;
      }
      if (!cols) continue;
      const celdas = cols.map(() => null);
      for (const x of l.piezas) {
        let mejor = 0, d = Infinity;
        cols.forEach((c, i) => {
          const dist = x.x > c.x2 ? x.x - c.x2 : x.x2 < c.x ? c.x - x.x2 : 0;
          const centro = Math.abs((x.x + x.x2) / 2 - (c.x + c.x2) / 2) / 1000;
          if (dist + centro < d) { d = dist + centro; mejor = i; }
        });
        celdas[mejor] = celdas[mejor] ? `${celdas[mejor]} ${x.t}` : x.t;
      }
      filas.push({ fila: p.n * 100000 + Math.round(l.y * 10), color: l.piezas.some(x => x.marcada) ? 'subrayado' : null, celdas });
    }
  }
  return filas.length > 1 ? { archivo, nombre: 'Tabla del PDF', pdf: true, filas } : null;
}
async function imagenesPdf(paginas, hoja, lib) {
  const lista = [];
  if (typeof document === 'undefined' && !globalThis.pdfjsPrueba) return lista;
  for (const p of paginas) {
    let ops;
    try { ops = await p.pag.getOperatorList(); } catch { continue; }
    let m = [1, 0, 0, 1, 0, 0];
    const pila = [];
    const por = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    ops.fnArray.forEach((fn, i) => {
      const a = ops.argsArray[i];
      if (fn === lib.OPS.save) pila.push(m);
      else if (fn === lib.OPS.restore) m = pila.pop() || m;
      else if (fn === lib.OPS.transform) m = por(m, a);
      else if (fn === lib.OPS.paintFormXObjectBegin) { pila.push(m); if (a[0]) m = por(m, a[0]); }
      else if (fn === lib.OPS.paintFormXObjectEnd) m = pila.pop() || m;
      else if (fn === lib.OPS.paintImageXObject) {
        const h = Math.abs(m[3]) || Math.abs(m[1]), w = Math.abs(m[0]) || Math.abs(m[2]);
        const arriba = p.alto - Math.max(m[5], m[5] + m[3]);
        // Las de la proforma del Grupo XTI son un punteado a dos colores de 89 px: no sirven
        if (h > 20 && w > 20 && Math.max(a[1], a[2]) >= (hoja.nombre === 'Proforma PDF' ? 110 : 60)) {
          lista.push({ fila: p.n * 100000 + Math.round(arriba * 10), hasta: p.n * 100000 + Math.round((arriba + h) * 10), col: 0, x: Math.min(m[4], m[4] + (m[0] || m[2])), x2: Math.max(m[4], m[4] + (m[0] || m[2])), media: `${p.n}-${a[0]}`, leer: () => imagenPdf(p.pag, a[0]) });
        }
      }
    });
  }
  const veces = new Map();
  lista.forEach(i => { const k = i.media.split('-').slice(1).join('-'); veces.set(k, (veces.get(k) || 0) + 1); });
  return lista.filter(i => paginas.length < 4 || veces.get(i.media.split('-').slice(1).join('-')) < Math.max(4, paginas.length * 0.6));
}
async function imagenPdf(pag, nombre) {
  const almacen = nombre.startsWith('g_') ? pag.commonObjs : pag.objs;
  const img = await new Promise((ok, mal) => { setTimeout(() => mal(new Error('imagen')), 8000); almacen.get(nombre, ok); });
  const lienzo = document.createElement('canvas');
  lienzo.width = img.width; lienzo.height = img.height;
  const g = lienzo.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, img.width, img.height);
  if (img.bitmap) g.drawImage(img.bitmap, 0, 0);
  else {
    const n = img.width * img.height, rgba = new Uint8ClampedArray(n * 4), d = img.data, canales = Math.round(d.length / n);
    for (let i = 0; i < n; i++) {
      rgba[i * 4] = d[i * canales]; rgba[i * 4 + 1] = d[i * canales + (canales > 2 ? 1 : 0)]; rgba[i * 4 + 2] = d[i * canales + (canales > 2 ? 2 : 0)];
      rgba[i * 4 + 3] = canales === 4 ? d[i * 4 + 3] : 255;
    }
    const tmp = document.createElement('canvas');
    tmp.width = img.width; tmp.height = img.height;
    tmp.getContext('2d').putImageData(new ImageData(rgba, img.width, img.height), 0, 0);
    g.drawImage(tmp, 0, 0);
  }
  return new Promise(ok => lienzo.toBlob(ok, 'image/jpeg', 0.92));
}

// ---------- entrada general ----------
/** Abre todo lo subido (también lo que haya dentro de los ZIP) y devuelve tablas, fotos y avisos. */
export async function leerTodo(archivos, avisar = () => {}) {
  const tablas = [], fotos = [], avisos = [], raros = [], textos = []; // textos: para saber de qué marca es
  const cola = archivos.map(f => ({ nombre: f.name, ruta: f.webkitRelativePath || f.name, leer: () => f.arrayBuffer(), blob: async () => f }));
  while (cola.length) {
    const a = cola.shift();
    if (/(^|\/)(__MACOSX|\._|~\$|Thumbs\.db|\.DS_Store|desktop\.ini)/i.test(a.ruta)) continue;
    if (!/\.zip$/i.test(a.nombre)) textos.push({ p: ES_IMAGEN.test(a.nombre) ? 1 : 6, t: a.ruta });
    if (ES_IMAGEN.test(a.nombre)) { fotos.push({ nombre: a.nombre, ruta: a.ruta, leer: a.blob }); continue; }
    if (/\.zip$/i.test(a.nombre)) {
      avisar(`Abriendo ${a.nombre}…`);
      let zip;
      try { zip = await globalThis.JSZip.loadAsync(await a.leer()); } catch { avisos.push(`No se ha podido abrir «${a.nombre}». Descomprímelo y sube los archivos sueltos.`); continue; }
      zip.forEach((ruta, e) => {
        if (!e.dir) cola.push({ nombre: ruta.split('/').pop(), ruta: `${a.nombre}/${ruta}`, leer: () => e.async('arraybuffer'), blob: async () => new Blob([await e.async('uint8array')], { type: MIME[ext(ruta)] || '' }) });
      });
      continue;
    }
    if (ES_EXCEL.test(a.nombre)) {
      avisar(`Leyendo ${a.nombre}…`);
      await new Promise(r => setTimeout(r));
      const buf = await a.leer();
      const hojas = hojasDeLibro(buf, a.nombre);
      const imgs = /\.(xlsx|xlsm)$/i.test(a.nombre) ? await imagenesDeXlsx(buf) : {};
      let alguna = false;
      for (const h of hojas) {
        textos.push({ p: 4, t: h.nombre }, { p: 2, t: h.filas.slice(0, 60).flatMap(f => f.celdas.filter(c => typeof c === 'string')).join(' | ').slice(0, 20000) });
        h.imagenes = imgs[h.nombre] || [];
        const t = tablaDe(h);
        if (t) { marcarResaltadas(t); tablas.push(t); alguna = true; }
      }
      if (!alguna) avisos.push(`En «${a.nombre}» no he encontrado una tabla con modelo, color y precio. Comprueba que es la proforma o el pedido.`);
      continue;
    }
    if (/\.pdf$/i.test(a.nombre)) {
      avisar(`Leyendo ${a.nombre}…`);
      try {
        const { hojas, hayTexto, texto: tx } = await hojasDePdf(await a.leer(), a.nombre, avisar);
        textos.push({ p: 2, t: tx.slice(0, 20000) });
        const t = hojas.map(tablaDe).filter(Boolean);
        tablas.push(...t);
        if (!t.length) avisos.push(hayTexto ? `«${a.nombre}» no trae una tabla que se pueda leer (parece un catálogo). Pide al proveedor el pedido en Excel.`
          : `«${a.nombre}» es una imagen escaneada, sin texto. Pide al proveedor el pedido en Excel.`);
      } catch (e) { console.error(e); avisos.push(`No se ha podido leer «${a.nombre}». Pide al proveedor el pedido en Excel.`); }
      continue;
    }
    raros.push(a.nombre);
  }
  if (raros.length) avisos.push(`No sé leer estos archivos y no los he usado: ${raros.slice(0, 8).join(', ')}${raros.length > 8 ? '…' : ''}. Valen Excel, PDF, ZIP y fotos JPG o PNG.`);
  repartirPapeles(tablas);
  return { tablas, fotos, avisos, textos };
}

// ---------- fotos ↔ artículos ----------
const VISTA_MALA = /(BACK|SOLE|SUELA|TOP|DETAIL|DETALLE|TRASERA|HEEL|INNER|REAR|BOTTOM|PAIR|MODEL)/;
/** Foto de un PDF: la que está a la altura del texto (tablas y fichas en fila) o, si no, la que tiene justo encima. */
function fotoCercana(imagenes, fila, x, { debajo, encima: arriba }) {
  const deLaPagina = imagenes.filter(i => Math.floor(i.fila / 100000) === Math.floor(fila / 100000));
  const centro = i => Math.abs((i.x + i.x2) / 2 - (x ?? 0));
  if (debajo) return { img: deLaPagina.filter(i => i.hasta > fila && i.fila - fila < 1300 && i.x >= x - 10 && i.x - x < 260).sort((a, b) => a.fila - b.fila || a.x - b.x)[0], dudosa: false };
  const alLado = !arriba && deLaPagina.filter(i => i.fila - 120 <= fila && i.hasta >= fila && i.hasta - i.fila < 2500).sort((a, b) => centro(a) - centro(b))[0];
  if (alLado) return { img: alLado, dudosa: false };
  const encima = deLaPagina.filter(i => i.hasta <= fila + 60 && (!arriba || fila - i.hasta < 1600) && (x == null || (i.x - 30 <= x && i.x2 >= x))).sort((a, b) => b.hasta - a.hasta)[0];
  if (encima) return { img: encima, dudosa: false };
  return deLaPagina.length === 1 ? { img: deLaPagina[0], dudosa: true } : { img: null, dudosa: false };
}

/** Da a cada artículo su foto: primero los archivos sueltos (mejor calidad) y después las que van dentro del Excel o PDF. */
export function casarFotos(arts, fotos, tablas) {
  const lista = fotos.map(f => ({ ...f, n: norm(f.nombre.replace(/\.[^.]+$/, '')), p: ` ${palabras(f.nombre.replace(/\.[^.]+$/, ''))} `, r: norm(f.ruta) }));
  const modelos = new Map();
  for (const a of arts) {
    const k = norm(a.modelo) + norm(a.tejido);
    if (!modelos.has(k)) modelos.set(k, []);
    modelos.get(k).push(a);
  }
  for (const [k, grupo] of modelos) {
    const m = norm(grupo[0].modelo), t = norm(grupo[0].tejido);
    if (m.length < 3) continue;
    let cand = lista.filter(f => f.n.includes(k));
    if (!cand.length && t) cand = lista.filter(f => f.n.includes(m) && f.n.includes(t));
    if (!cand.length && t && t.length >= 5) cand = lista.filter(f => f.n.includes(t) && grupo.some(a => a.codcolor && f.n.includes(norm(a.codcolor))));
    if (!cand.length && !t) cand = lista.filter(f => f.n.includes(m));
    if (!cand.length && !t) cand = lista.filter(f => f.r.includes(m));
    if (!cand.length) continue;
    const puntos = (a, f) => {
      const resto = f.n.replace(k, ' ').replace(m, ' ');
      let p = 0;
      const cc = norm(a.codcolor), op = norm(a.opcion);
      if (op && op !== m && f.n.includes(op)) p += 60;
      if (cc && (resto.includes(cc) || f.p.includes(` ${cc} `))) p += 40 + cc.length;
      const nom = norm(a.color);
      if (nom && nom.length > 2 && resto.includes(nom)) p += 38;
      else if (nom) {
        const pal = palabras(a.color).split(' ').filter(x => x.length > 2);
        const dentro = pal.filter(x => resto.includes(x) || (x.length >= 4 && new RegExp(`${x.slice(0, 3)}($|[^A-Z])`).test(resto.trim())));
        if (pal.length) p += 26 * dentro.length / pal.length;
        const suyos = coloresEn(a.color), deFoto = coloresEn(f.p.replace(/(\d)([A-Z])/g, '$1 $2').replace(/_/g, ' '));
        if (p < 20 && suyos.length && deFoto[0] === suyos[0]) p += 22;
      }
      return p;
    };
    for (const a of grupo) {
      const orden = cand.map(f => ({ f, p: puntos(a, f) })).sort((x, y) => y.p - x.p
        || VISTA_MALA.test(x.f.p) - VISTA_MALA.test(y.f.p) || / (F|PROFILE|LATERAL|SIDE|FRONT) /.test(y.f.p) - / (F|PROFILE|LATERAL|SIDE|FRONT) /.test(x.f.p) || (x.f.n < y.f.n ? -1 : 1));
      const mejor = orden[0];
      if (mejor.p >= 12) a.foto = { nombre: mejor.f.nombre, leer: mejor.f.leer, fuente: 'archivo', dudosa: mejor.p < 20 };
      else if (grupo.length === 1) a.foto = { nombre: mejor.f.nombre, leer: mejor.f.leer, fuente: 'archivo', dudosa: cand.length > 1 };
      else a._otra = mejor.f;
      a.otrasFotos = orden.slice(0, 12).map(o => ({ nombre: o.f.nombre, leer: o.f.leer, fuente: 'archivo' }));
    }
  }
  // Fotos incrustadas: la de la fila del artículo
  for (const a of arts) {
    if (a.foto) continue;
    for (const { tabla, fila, x, ...sitio } of [...a.filas].sort((x, y) => tablas[x.tabla].pdf - tablas[y.tabla].pdf)) {
      const t = tablas[tabla];
      if (!t.imagenes.length) continue;
      let img, dudosa = false;
      if (t.pdf) ({ img, dudosa } = fotoCercana(t.imagenes, fila, x, sitio));
      else img = t.imagenes.find(i => i.fila === fila) || t.imagenes.find(i => i.fila <= fila && (i.hasta ?? i.fila) >= fila && (i.hasta ?? i.fila) - i.fila < 40);
      if (img) { a.foto = { nombre: `${t.archivo} (dentro)`, leer: img.leer, media: `${tabla}:${img.media}`, fuente: t.pdf ? 'PDF' : 'Excel', dudosa }; break; }
    }
  }
  // Una misma foto de PDF para varios colores solo puede ser de uno de ellos
  const deMedia = new Map();
  for (const a of arts) if (a.foto?.fuente === 'PDF') deMedia.set(a.foto.media, (deMedia.get(a.foto.media) || 0) + 1);
  for (const a of arts) if (deMedia.get(a.foto?.media) > 1) a.foto.dudosa = true;
  // Sin foto propia: la de otro color del mismo modelo, avisando
  for (const [, grupo] of modelos) {
    const con = grupo.find(a => a.foto);
    for (const a of grupo) {
      if (!a.foto && con) a.foto = { ...con.foto, otroColor: true };
      else if (!a.foto && a._otra) a.foto = { nombre: a._otra.nombre, leer: a._otra.leer, fuente: 'archivo', dudosa: true };
      delete a._otra;
    }
  }
  const usadas = new Set(arts.map(a => a.foto?.nombre));
  return { sinUsar: lista.filter(f => !usadas.has(f.nombre)).length };
}
export { tablaDe, repartirPapeles };
