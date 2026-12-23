// Cruza lo leído de la proforma con lo que ya hay creado en Avelon (archivo de referencia) y propone la ficha de cada artículo.
import {
  NA, norm, palabras, pvp95, sinSignos, gtinOk, esMedia, tallasDe, tallaRks, periodoDe, subtemporadaDe, coloresEn, alternativasColor,
  materialDe, claseDe, claseFamilia, seccionDe, generoDe, taconDe, corteDe, marcaPara, familiaPara, FAMILIAS, SECCIONES, MATERIALES, COLORES,
} from './alta-reglas.js';

// ---------- archivo de referencia ----------
const CAMPOS_ART = ['Marca', 'Style', 'Color', 'Temporada', 'Coste', 'PVP', 'Seccion', 'Familia', 'Material', 'Tacon', 'Corte', 'Categoria', 'Periodo', 'Subtemporada', 'Descr'];

export function prepararReferencia(datos) {
  const arts = datos.arts.map(a => Object.fromEntries(CAMPOS_ART.map((c, i) => [c, a[i]])));
  const porMarca = new Map(), materiales = new Map(), colores = new Map();
  for (const x of arts) {
    x.n = norm(x.Style);
    x.nd = norm(x.Descr);
    if (x.Seccion?.trim() === 'AUSTRALIANA') { x.Seccion = 'BOTINES'; x.antigua = true; } // sección que ya no se usa
    if (!SECCIONES.includes(x.Seccion)) x.Seccion = SECCIONES.find(s => s.trim() === x.Seccion) || '';
    if (x.Material === 'SINTÉTICO') x.Material = 'POLIPIEL';
    if (!MATERIALES.includes(x.Material)) x.Material = '';
    if (/^no as/i.test(x.Tacon)) x.Tacon = NA;
    if (/^no as/i.test(x.Corte)) x.Corte = NA;
    if (!porMarca.has(x.Marca)) porMarca.set(x.Marca, []);
    porMarca.get(x.Marca).push(x);
    if (x.Material) for (const k of [`${x.Marca}|${x.Seccion}`, `${x.Marca}|*`]) contar(materiales, k, x.Material);
    if (x.nd && COLORES.includes(x.Color)) {
      contar(colores, `${x.Marca.split(' ')[0]}|${x.nd}`, x.Color);
      const c = palabras(x.Descr).split(' ')[0];
      if (/\d/.test(c) || c === palabras(x.Descr)) contar(colores, `${x.Marca.split(' ')[0]}|#${norm(c)}`, x.Color);
    }
  }
  // ¿La marca lleva el nombre del modelo en el Style («129825 SLIP INS»)?
  const conNombre = new Map();
  for (const [m, l] of porMarca) conNombre.set(m, l.filter(x => /^\S*\d\S*( \S*\d\S*)? [A-ZÁ-Ú'’]{3,}/i.test(x.Style)).length / l.length);
  return {
    fecha: datos.fecha, porMarca, materiales, colores, conNombre, eans: new Set(datos.eans || []),
    fichas: new Map(datos.marcas.map(m => [m.m, m])), marcas: datos.marcas.map(m => m.m).sort((a, b) => a.localeCompare(b, 'es')), n: arts.length,
  };
}
function contar(mapa, k, v) {
  if (!mapa.has(k)) mapa.set(k, new Map());
  mapa.get(k).set(v, (mapa.get(k).get(v) || 0) + 1);
}
const masComun = m => (m ? [...m].sort((a, b) => b[1] - a[1])[0] : null);

/** Lee un XML de catálogo de Avelon (exportación o uno de los que se importan) para usarlo como referencia. */
export function referenciaDeXml(xml, temporadaDefecto = '') {
  const arts = new Map(), eans = [];
  const deco = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  for (const m of xml.matchAll(/<Item>([\s\S]*?)<\/Item>/g)) {
    const g = {};
    for (const c of m[1].matchAll(/<(\w+)>([^<]*)<\/\1>/g)) g[c[1]] = deco(c[2]);
    const k = `${g.Brand}|${g.Style}|${g.Color}|${g.Season}`;
    if (!arts.has(k)) {
      arts.set(k, [(g.Brand || '').trim(), (g.Style || '').trim(), g.Color || '', g.Season || temporadaDefecto, +g.PurchasePrice || 0, +g.RetailPrice || 0,
        g.Group1 || '', g.Group2 || '', g.Group3 || '', g.Group4 || '', g.Group5 || '', g.Group6 || '', g.Group7 || '', g.Group8 || '', g.SupplierInfo1 || '']);
    }
    if (gtinOk(g.EAN)) eans.push(g.EAN);
  }
  return { arts: [...arts.values()], eans };
}

/** Busca el modelo en Avelon: mismo artículo (modelo + color) o el mismo modelo en otro color. */
function buscar(ref, marca, r) {
  const base = marca.split(' ')[0];
  const claves = [norm(r.modelo) + norm(r.tejido), norm(r.opcion)].filter(k => k.length >= 4);
  if (!claves.length) return { mismo: null, modelo: null };
  const marcas = [marca, ...[...ref.porMarca.keys()].filter(b => b !== marca && b.split(' ')[0] === base)];
  for (const b of marcas) {
    const c = (ref.porMarca.get(b) || []).filter(x => claves.some(k => x.n === k || x.n.startsWith(k) || (k.length >= 5 && x.n.includes(k))));
    if (!c.length) continue;
    const cc = norm(r.codcolor), ct = norm(r.color);
    const h = c.find(x => cc && x.nd.startsWith(cc)) || c.find(x => ct && (x.nd === ct || x.nd.endsWith(ct) || (x.nd.length > 3 && ct.endsWith(x.nd))))
      || c.find(x => ct && norm(x.Color) === ct);
    // Un color de la misma temporada que se crea no sirve de modelo si hay otro con datos completos
    const m = [...c].sort((x, y) => !!y.Seccion - !!x.Seccion)[0];
    return { mismo: h || null, modelo: m };
  }
  return { mismo: null, modelo: null };
}

const familiasDe = f => String(f?.f || '').replace(/SPORT\/CASUAL/g, 'SPORT-CASUAL').split('/').map(x => x.replace('SPORT-CASUAL', 'SPORT/CASUAL').trim()).filter(x => FAMILIAS.includes(x));
const casa = m => m.replace(/ (WEAR|ACCESORIOS|KIDS|UNDERWEAR|ORANGE|GREEN|JEANS|ATHLEISURE|IKONIK)\b/g, '');
const marcasDeLaCasa = (ref, marca) => ref.marcas.filter(m => casa(m) === casa(marca));
/** Modelo nuevo de una línea conocida («KORE KUSHION»): la sección y el tacón que ya tienen sus hermanos en Avelon. */
function porNombre(ref, marca, nombre) {
  const p = palabras(nombre).split(' ').filter(x => x.length >= 4 && !/\d/.test(x))[0];
  if (!p) return null;
  const l = marcasDeLaCasa(ref, marca).flatMap(m => ref.porMarca.get(m) || []).filter(x => x.Seccion && ` ${palabras(x.Style)} `.includes(` ${p} `));
  if (l.length < 2) return null;
  const c = new Map();
  l.forEach(x => c.set(`${x.Seccion}|${x.Tacon}`, (c.get(`${x.Seccion}|${x.Tacon}`) || 0) + 1));
  const [k, n] = masComun(c);
  return n / l.length >= 0.6 ? { Seccion: k.split('|')[0], Tacon: k.split('|')[1] } : null;
}

function descrDe(r, marca) {
  const cc = String(r.codcolor || '').trim();
  // «GOLD PU LADIES SANDALS» → «GOLD PU»
  const ct = String(r.color || '').trim().replace(/\s+(LADIES|WOMENS?|MENS?|KIDS)\s+(SANDALS?|SHOES?|BOOTS?|SNEAKERS?)$/i, '');
  if (/^SKECHERS/.test(marca) && cc) return sinSignos(cc.toUpperCase());
  if (/^UGG/.test(marca)) return sinSignos(`${ct} ${cc}`.trim(), true).toUpperCase();
  const t = !cc || norm(ct).startsWith(norm(cc)) ? ct : `${cc} ${ct}`.trim();
  return sinSignos(t || cc, true).toUpperCase();
}
function colorDe(ref, marca, r) {
  const b = marca.split(' ')[0], cc = norm(r.codcolor), ct = norm(r.color);
  const hist = masComun(ref.colores.get(`${b}|${cc}${ct}`)) || masComun(ref.colores.get(`${b}|${ct}`));
  if (hist) return { color: hist[0], fuente: 'Avelon' };
  const c = coloresEn(r.color);
  if (c.length) return { color: c[0], fuente: 'proforma', otros: c.slice(1) };
  const cod = cc && masComun(ref.colores.get(`${b}|#${cc}`));
  if (cod) return { color: cod[0], fuente: 'código en Avelon' };
  const abr = coloresEn(r.codcolor);
  return abr.length ? { color: abr[0], fuente: 'código', otros: [] } : { color: '', fuente: '' };
}

/** Convierte lo leído en fichas de alta. `op`: marca, temporada, subtemporada, publico, familia, obs, medias. */
export function proponer(leidos, op, ref) {
  const fichas = ref.fichas;
  const arts = leidos.map((r, i) => {
    const notas = [];
    const textoMarca = palabras(r.marca).replace(/^\d+ /, '');
    // Marca: la elegida; si la proforma trae otra que también existe en Avelon (Grupo XTI: CAR, REF, KID…), manda la proforma
    const cod = { CAR: 'CARMELA', REF: 'REFRESH', KID: 'XTI KIDS', ESP: 'XTI KIDS', XTI: 'XTI' }[textoMarca];
    let marca = op.marca;
    // Pedido con varias marcas de la misma casa (Armani Exchange + EA7): manda la de la fila
    if (textoMarca && !cod) {
      const otra = ref.marcas.filter(m => !/WEAR|ACCESORIOS|KIDS/.test(m) && norm(textoMarca).startsWith(norm(m))).sort((x, y) => y.length - x.length)[0];
      if (otra && otra.split(' ')[0] !== marca.split(' ')[0]) marca = otra;
    }
    if (cod && /^(XTI|REFRESH|CARMELA|RKS BY XTI)/.test(marca) && !marca.startsWith(cod) && !/^(XTI BASICS|XTI SALA|REFRESH SALA|RKS BY XTI)$/.test(marca)) marca = cod;
    const hallado = buscar(ref, marca, r);
    const { modelo } = hallado;
    let { mismo } = hallado;
    const yaCreado = mismo && mismo.Temporada === op.temporada ? mismo : null;
    if (mismo && !mismo.Seccion) mismo = null;
    const base = mismo || (modelo?.Seccion ? modelo : null);
    const contexto = [r.nombre, r.tipo, r.genero, r.texto];
    // Una marca que solo hace calzado no puede dar «camiseta» por un «mid top»
    const clases = marcasDeLaCasa(ref, marca).some(m => familiasDe(fichas.get(m)).some(f => claseFamilia(f) === 'ropa')) ? null : new Set(['calzado', 'accesorios', 'intimo']);
    const parecido = base ? null : porNombre(ref, marca, r.nombre);
    let genero = op.publico || generoDe([r.genero, r.tipo, r.nombre, r.origen, r.texto]);
    let seccion = base?.Seccion || seccionDe(contexto, op.temporada, clases) || parecido?.Seccion || (/^(SKECHERS|NIKE|NEW BALANCE|CONVERSE|HOKA)/.test(marca) ? 'DEPORTIVAS' : '');
    if (op.familia && !base) {
      const cl = claseFamilia(op.familia);
      if (seccion && claseDe(seccion) !== cl) seccion = seccionDe(contexto, op.temporada) || '';
    }
    const clase = seccion ? claseDe(seccion) : claseFamilia(op.familia || fichas.get(marca)?.f?.split('/')[0]);
    const kids = ['K', 'NIÑA', 'NIÑO'].includes(genero);
    if (genero === 'U') { genero = /^EA7/.test(marca) || !/MODA|MUJER/.test(fichas.get(marca)?.f || 'MODA') ? 'H' : 'M'; if (genero === 'M') notas.push('Unisex: se crea una vez, en mujer 35-43'); }
    if (!op.marcaFija) marca = mismo?.Marca || marcaPara(marca, clase, kids, fichas);
    const ficha = fichas.get(marca) || fichas.get(op.marca);
    let familia = op.familia && claseFamilia(op.familia) === clase ? op.familia : '';
    if (!familia && base && FAMILIAS.includes(base.Familia)) familia = base.Familia;
    if (!familia && !genero && ficha) {
      const f = familiasDe(ficha).filter(x => claseFamilia(x) === clase);
      if (f.length === 1) [familia] = f;
    }
    if (!familia && genero) familia = familiaPara(clase, genero, ficha) || '';
    if (familia === 'KIDS' && clase !== 'calzado') familia = '';
    const c = mismo ? { color: mismo.Color, fuente: 'Avelon' } : colorDe(ref, marca, r);
    const mp = materialDe(r.material, clase) || materialDe(r.color, clase) || materialDe(r.nombre, clase);
    let material = '', fuenteMat = '';
    if (clase === 'ropa' || clase === 'intimo') { material = 'TEXTIL'; fuenteMat = 'ropa'; }
    else if (mp && mp !== 'POLIPIEL') { material = mp; fuenteMat = 'proforma'; }
    else if (base?.Material) { material = base.Material; fuenteMat = `Avelon ${base.Temporada}`; }
    else if (mp) { material = mp; fuenteMat = 'proforma (sintético)'; }
    else {
      const m = masComun(ref.materiales.get(`${marca}|${seccion}`)) || masComun(ref.materiales.get(`${marca}|*`));
      if (m) { material = m[0]; fuenteMat = 'lo habitual de la marca'; }
    }
    if (seccion === 'GORRA' && material !== 'TEXTIL') { material = 'TEXTIL'; fuenteMat = 'gorra'; }
    if (mismo?.Material && mismo.Material !== material) notas.push(`En ${mismo.Temporada} el material era ${mismo.Material}`);
    const tacon = clase !== 'calzado' ? NA : base && base.Tacon !== NA && base.Tacon ? base.Tacon : parecido?.Tacon && parecido.Tacon !== NA && taconDe(r.tipo, seccion) === 'PLANO' ? parecido.Tacon : taconDe(r.tipo, seccion);
    const corte = clase === 'calzado' ? 'SIN DEFINIR' : clase !== 'ropa' ? NA : base?.Corte || corteDe(`${r.tipo} ${r.nombre}`, seccion);
    const categoria = familia === 'KIDS' ? (['NIÑA', 'NIÑO'].includes(genero) ? genero : /^NIÑ/.test(base?.Categoria || '') ? base.Categoria : '')
      : /por foto/.test(ficha?.c || '') ? '' : ficha?.c || base?.Categoria || '';
    let periodo = seccion ? periodoDe(seccion, op.temporada) : '';
    if (base && op.temporada[0] === 'V' && base.Temporada[0] === 'V' && base.Periodo && !/^no as/i.test(base.Periodo)) periodo = base.Periodo;
    // Precios
    let coste = Math.round((r.coste || 0) * 100) / 100, pvp = 0, origen = 'proforma';
    if (!coste && base?.Coste > 0) { coste = base.Coste; notas.push(`Sin coste en la proforma: el de ${base.Temporada}`); }
    if (r.pvp > 0) { pvp = pvp95(r.pvp); if (Math.abs(pvp - r.pvp) > 0.001) origen = 'redondeado a ,95'; }
    else if (base?.PVP > 0) { pvp = base.PVP; origen = `Avelon ${base.Temporada}`; notas.push(`Sin PVP en la proforma: el de ${base.Temporada}`); }
    else if (ficha?.k && coste) { pvp = pvp95(coste * ficha.k); origen = `coste × ${String(ficha.k).replace('.', ',')}`; notas.push('PVP calculado con el margen de la marca'); }
    if (mismo?.PVP > 0 && Math.abs(mismo.PVP - pvp) > 0.01) notas.push(`PVP en ${mismo.Temporada}: ${mismo.PVP.toFixed(2).replace('.', ',')}`);
    // Style
    const codigo = sinSignos(r.tejido ? `${r.modelo} ${r.tejido}` : r.modelo).toUpperCase();
    let style = modelo?.Style || '';
    const porOpcion = r.opcion && norm(r.opcion) !== norm(r.modelo) && /^(CALVIN|TOMMY|POLO)/.test(marca);
    if (porOpcion && !mismo) style = '';
    if (!style) {
      const m = marcaPara(marca, clase, kids, fichas);
      const nombra = Math.max(ref.conNombre.get(marca) || 0, ref.conNombre.get(m) || 0) > 0.5;
      style = porOpcion ? sinSignos(r.opcion).toUpperCase() : codigo;
      const nom = sinSignos(r.nombre.replace(/\(.*$/, '')).toUpperCase().replace(/[^A-Z0-9'’&À-Ý ]/g, '').trim();
      if (nombra && nom && !norm(style).includes(norm(nom)) && !coloresEn(nom).length) style = `${style} ${nom}`.slice(0, 50).trim();
    }
    if (yaCreado) notas.push(`Ya está creado en Avelon en ${op.temporada}`);
    if (base?.antigua) notas.push('En Avelon estaba en AUSTRALIANA, que ya no se usa: comprobar la sección');
    if (r.foto?.otroColor) notas.push('La foto es de otro color: pedir foto');
    if (r.foto?.dudosa) notas.push('Comprobar que la foto es de este color');
    if (r.continuidad) notas.push('Continuidad: EAN en blanco');
    if (!c.color) notas.push('Color sin reconocer');
    return {
      id: i, leido: r, Marca: marca, Modelo: codigo, Style: style, Color: c.color, FuenteColor: c.fuente, _otros: c.otros || [], Descr: descrDe(r, marca),
      DescrProveedor: [r.codcolor, r.color].filter(Boolean).join(' '), Seccion: seccion, Familia: familia, Material: material, FuenteMaterial: fuenteMat,
      Tacon: tacon, Corte: corte, Categoria: categoria, Periodo: periodo, Temporada: op.temporada,
      Subtemporada: op.subtemporada || subtemporadaDe(ficha, familia), Coste: coste, PVP: pvp, PVPorigen: origen, Uds: r.uds || 0, Obs: op.obs || '',
      Continuidad: !!r.continuidad, foto: r.foto || null, Voltear: false, enAvelon: mismo ? 'SI' : base ? 'MODELO' : 'NO', yaCreado: !!yaCreado,
      desde: base ? `${base.Marca} ${base.Style} (${base.Temporada})` : '', revisado: !!base && !base.antigua, incluir: !r.oculta && !yaCreado,
      tipo: [...new Set(`${r.nombre} | ${r.tipo}`.split(' | ').map(x => x.trim()).filter(Boolean))].join(' · ').slice(0, 200), Nota: notas,
    };
  });
  unificarModelos(arts);
  resolverColores(arts);
  return arts;
}

export const claveModelo = a => `${a.Marca}|${norm(a.Style)}`;
/** Un modelo = una clasificación: todos los colores comparten sección, familia, tacón, corte y periodo. */
function unificarModelos(arts) {
  const g = new Map();
  for (const a of arts) { const k = `${norm(a.leido.modelo)}${norm(a.leido.tejido)}`; if (!g.has(k)) g.set(k, []); g.get(k).push(a); }
  for (const l of g.values()) {
    const lider = l.find(a => a.enAvelon === 'SI') || l.find(a => a.enAvelon === 'MODELO') || l.find(a => a.Seccion) || l[0];
    for (const a of l) for (const c of ['Marca', 'Seccion', 'Familia', 'Tacon', 'Corte', 'Periodo']) if (lider[c] && a[c] !== lider[c]) a[c] = lider[c];
  }
}
/** Dos colores del proveedor del mismo Style no pueden caer en el mismo color de Avelon: se fusionarían. */
function resolverColores(arts) {
  const g = new Map();
  for (const a of arts) { const k = claveModelo(a); if (!g.has(k)) g.set(k, []); g.get(k).push(a); }
  for (const l of g.values()) {
    if (l.length < 2) continue;
    const usados = new Set();
    for (const a of [...l].sort((x, y) => (y.enAvelon === 'SI') - (x.enAvelon === 'SI') || x.id - y.id)) {
      if (!a.Color) continue;
      if (usados.has(a.Color)) {
        const otro = [...a._otros, ...alternativasColor(a.Color)].find(c => !usados.has(c) && !l.some(b => b !== a && b.Color === c));
        if (otro) { a.Nota.push(`${a.Color} ya lo tiene otro color de este modelo: propongo ${otro}`); a.Color = otro; }
      }
      usados.add(a.Color);
    }
  }
}

/** Tallas y EAN de un artículo con las reglas actuales (familia, medias y equivalencias). */
export function tallasYEan(a, medias, eansUsados = new Set()) {
  const prov = Object.entries(a.leido.tallas || {});
  const dobles = prov.map(([t]) => t).filter(t => /^\d{2}[-/]\d{2}$/.test(t));
  let propias = null;
  const barra = t => (/^NEW BALANCE/.test(a.Marca) ? t.replace('/', '-') : t.replace('-', '/'));
  if (dobles.length && (claseDe(a.Seccion) === 'calzado' || a.Seccion === 'CALCETINES')) propias = dobles.map(barra);
  if (/^UNDERWEAR/.test(a.Familia) && prov.length && prov.every(([t]) => t === 'u')) propias = ['u'];
  // Nike trabaja con su propia escala de medias
  if (/^NIKE/.test(a.Marca) && medias && prov.length > 3 && claseDe(a.Seccion) === 'calzado') propias = prov.map(([t]) => t).sort((x, y) => x - y);
  const tallas = tallasDe(a.Familia, medias, propias);
  const ean = {}, fuera = [];
  for (const [t, e] of prov) {
    const n = dobles.includes(t) ? barra(t) : tallaRks(t, a);
    if (!e) continue;
    if (n && tallas.includes(n)) ean[n] ||= e;
    else if (!(esMedia(t) || esMedia(n)) || medias) fuera.push(t);
  }
  const filas = tallas.map(t => {
    const e = a.Continuidad ? '' : ean[t] || '';
    let estado = e ? 'OK' : a.Continuidad ? 'continuidad' : 'sin EAN';
    if (e && !gtinOk(e)) estado = 'inválido';
    else if (e && eansUsados.has(e)) estado = 'ya existe en Avelon';
    return { talla: t, ean: e, estado };
  });
  return { filas, fuera };
}

export const OBLIGATORIOS = ['Marca', 'Style', 'Color', 'Familia', 'Seccion', 'Material', 'Tacon', 'Corte', 'Categoria', 'Periodo', 'Subtemporada'];
/** Lo que impide generar el XML (bloquea) y lo que conviene mirar (avisa). */
export function validar(arts) {
  const bloquea = new Map(), poner = (a, t) => { if (!bloquea.has(a)) bloquea.set(a, []); bloquea.get(a).push(t); };
  const sku = new Map(), clas = new Map();
  for (const a of arts) {
    if (!a.incluir) continue;
    const falta = OBLIGATORIOS.filter(c => !a[c]);
    if (falta.length) poner(a, `Falta: ${falta.join(', ').replace('Seccion', 'Sección').replace('Tacon', 'Tacón').replace('Categoria', 'Categoría')}`);
    if (!a.revisado) poner(a, 'Modelo nuevo sin confirmar');
    if (a.Seccion && a.Familia && claseDe(a.Seccion) !== claseFamilia(a.Familia)) poner(a, `La sección ${a.Seccion.trim()} no va con la familia ${a.Familia}`);
    const k = `${a.Marca}|${norm(a.Style)}|${a.Color}`;
    if (a.Color && sku.has(k)) { poner(a, 'Color repetido en el mismo modelo'); poner(sku.get(k), 'Color repetido en el mismo modelo'); } else sku.set(k, a);
    const m = claveModelo(a), v = [a.Familia, a.Seccion, a.Tacon, a.Periodo].join('|');
    if (clas.has(m) && clas.get(m) !== v) poner(a, 'Este modelo tiene dos clasificaciones distintas'); else clas.set(m, v);
  }
  for (const [a, l] of bloquea) bloquea.set(a, [...new Set(l)]);
  return bloquea;
}
