// Con lo leído de la proforma y lo que sabemos de cada marca, propone la ficha de cada artículo.
import {
  NA, norm, palabras, pvp95, sinSignos, gtinOk, esMedia, tallasDe, tallaRks, periodoDe, coloresEn, alternativasColor,
  materialDe, claseDe, claseFamilia, seccionDe, generoDe, generoPorTallas, claseDeTallas, TACONES, taconDe, corteDe, marcaPara, familiaPara, FAMILIAS, SECCIONES, MATERIALES, COLORES,
} from './alta-reglas.js';

// ---------- lo que ya sabemos de las marcas (datos/base-altas.js) ----------
export function prepararBase(b) {
  const fichas = new Map(b.marcas.map(([m, f, c, h, nombra]) => [m, { m, f, c, h: !!h, nombra }]));
  return { fichas, marcas: [...fichas.keys()].sort((x, y) => x.localeCompare(y, 'es')), colores: b.colores, materiales: b.materiales, lineas: b.lineas };
}

const familiasDe = f => String(f?.f || '').replace(/SPORT\/CASUAL/g, 'SPORT-CASUAL').split('/').map(x => x.replace('SPORT-CASUAL', 'SPORT/CASUAL').trim()).filter(x => FAMILIAS.includes(x));
const casa = m => m.replace(/ (WEAR|ACCESORIOS|KIDS|UNDERWEAR|ORANGE|GREEN|JEANS|ATHLEISURE|IKONIK)\b/g, '');
const marcasDeLaCasa = (ref, marca) => ref.marcas.filter(m => casa(m) === casa(marca));
/** Línea conocida («KORE KUSHION»): la sección y el tacón que ya tienen sus hermanos en Avelon. */
function porNombre(ref, marca, nombre) {
  const p = palabras(nombre).split(' ').filter(x => x.length >= 4 && !/\d/.test(x))[0];
  const [Seccion, Tacon] = (ref.lineas[`${marca.split(' ')[0]}|${p}`] || '').split('|');
  return SECCIONES.some(x => x.trim() === Seccion) ? { Seccion: SECCIONES.find(x => x.trim() === Seccion), Tacon } : null;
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
  const hist = ref.colores[`${b}|${cc}${ct}`] || ref.colores[`${b}|${ct}`];
  if (COLORES.includes(hist)) return { color: hist, fuente: 'Avelon' };
  const c = coloresEn(r.color);
  if (c.length) return { color: c[0], fuente: 'proforma', otros: c.slice(1) };
  const cod = cc && ref.colores[`${b}|#${cc}`];
  if (COLORES.includes(cod)) return { color: cod, fuente: 'código en Avelon' };
  const abr = coloresEn(r.codcolor);
  return abr.length ? { color: abr[0], fuente: 'código', otros: [] } : { color: '', fuente: '' };
}

/** Convierte lo leído en fichas de alta. `op`: marca (la identificada), temporada, subtemporada y obs. */
export function proponer(leidos, op, ref) {
  const fichas = ref.fichas;
  const arts = leidos.map((r, i) => {
    const notas = [];
    const textoMarca = palabras(r.marca).replace(/^\d+ /, '');
    // Marca: la identificada en el pedido; si la proforma trae otra que también existe en Avelon (Grupo XTI: CAR, REF, KID…), manda la proforma
    const cod = { CAR: 'CARMELA', REF: 'REFRESH', KID: 'XTI KIDS', ESP: 'XTI KIDS', XTI: 'XTI' }[textoMarca];
    let marca = op.marca;
    // Pedido con varias marcas de la misma casa (Armani Exchange + EA7): manda la de la fila
    if (textoMarca && !cod) {
      const otra = ref.marcas.filter(m => !/WEAR|ACCESORIOS|KIDS/.test(m) && norm(textoMarca).startsWith(norm(m))).sort((x, y) => y.length - x.length)[0];
      if (otra && otra.split(' ')[0] !== marca.split(' ')[0]) marca = otra;
    }
    if (cod && /^(XTI|REFRESH|CARMELA|RKS BY XTI)/.test(marca) && !marca.startsWith(cod) && !/^(XTI BASICS|XTI SALA|REFRESH SALA|RKS BY XTI)$/.test(marca)) marca = cod;
    const contexto = [r.nombre, r.tipo, r.genero, r.texto];
    // Una marca que solo hace calzado no puede dar «camiseta» por un «mid top»
    const clases = marcasDeLaCasa(ref, marca).some(m => familiasDe(fichas.get(m)).some(f => claseFamilia(f) === 'ropa')) ? null : new Set(['calzado', 'accesorios', 'intimo']);
    const parecido = porNombre(ref, marca, r.nombre);
    let genero = generoDe([r.genero, r.tipo, r.nombre, r.origen, r.texto]) || generoPorTallas(Object.keys(r.tallas || {}));
    let seccion = seccionDe(contexto, op.temporada, clases) || parecido?.Seccion || (/^(SKECHERS|NIKE|NEW BALANCE|CONVERSE|HOKA)/.test(marca) ? 'DEPORTIVAS' : '');
    const clase = seccion ? claseDe(seccion) : claseDeTallas(Object.keys(r.tallas || {})) || (/^\d - TEXTIL\b/.test(r.tipo) ? 'ropa' : null) || claseFamilia(fichas.get(marca)?.f?.split('/')[0]);
    const kids = ['K', 'NIÑA', 'NIÑO'].includes(genero);
    if (genero === 'U') { genero = /^EA7/.test(marca) || clase === 'ropa' || !/MODA|MUJER/.test(fichas.get(marca)?.f || 'MODA') ? 'H' : 'M'; if (genero === 'M') notas.push('Unisex: se crea una vez, en mujer 35-43'); }
    if (marca === 'HUGO' && clase === 'calzado' && /\bORANGE\b/.test(palabras(r.texto)) && fichas.has('HUGO ORANGE')) marca = 'HUGO ORANGE';
    marca = marcaPara(marca, clase, kids, fichas);
    const ficha = fichas.get(marca) || fichas.get(op.marca);
    let familia = '';
    if (!genero && ficha) {
      const f = familiasDe(ficha).filter(x => claseFamilia(x) === clase);
      if (f.length === 1) [familia] = f;
      else if (clase === 'ropa' && f.length) { [familia] = f; notas.push('El pedido no dice si es de hombre o de mujer: comprobar la familia'); }
    }
    if (!familia && genero) familia = familiaPara(clase, genero, ficha) || '';
    if (familia === 'KIDS' && clase !== 'calzado') familia = '';
    const c = colorDe(ref, marca, r);
    const mp = materialDe(r.material, clase) || materialDe(r.color, clase) || materialDe(r.nombre, clase);
    let material = '', fuenteMat = '';
    if (clase === 'ropa' || clase === 'intimo') { material = 'TEXTIL'; fuenteMat = 'ropa'; }
    else if (mp && mp !== 'POLIPIEL') { material = mp; fuenteMat = 'proforma'; }
    else if (mp) { material = mp; fuenteMat = 'proforma (sintético)'; }
    else {
      const m = ref.materiales[`${marca}|${seccion.trim()}`] || ref.materiales[`${marca}|*`];
      if (MATERIALES.includes(m)) { material = m; fuenteMat = 'lo habitual de la marca'; }
    }
    if (seccion === 'GORRA' && material !== 'TEXTIL') { material = 'TEXTIL'; fuenteMat = 'gorra'; }
    const tacon = clase !== 'calzado' ? NA : TACONES.includes(parecido?.Tacon) && taconDe(r.tipo, seccion) === 'PLANO' ? parecido.Tacon : taconDe(r.tipo, seccion);
    const corte = clase === 'calzado' ? 'SIN DEFINIR' : clase !== 'ropa' ? NA : corteDe(`${r.tipo} ${r.nombre}`, seccion);
    const categoria = familia === 'KIDS' ? (['NIÑA', 'NIÑO'].includes(genero) ? genero : '')
      : /por foto/.test(ficha?.c || '') ? '' : ficha?.c || '';
    let periodo = seccion ? periodoDe(seccion, op.temporada) : '';
    // Precios
    let coste = Math.round((r.coste || 0) * 100) / 100, pvp = 0, origen = 'proforma';
    if (r.pvp > 0) { pvp = pvp95(r.pvp); if (Math.abs(pvp - r.pvp) > 0.001) origen = 'redondeado a ,95'; }
    else { origen = 'falta'; notas.push('La proforma no trae PVP: escribirlo'); }
    // Style
    const codigo = sinSignos(r.tejido ? `${r.modelo} ${r.tejido}` : r.modelo).toUpperCase();
    let style;
    const porOpcion = r.opcion && norm(r.opcion) !== norm(r.modelo) && /^(CALVIN|TOMMY|POLO)/.test(marca);
    const m = marcaPara(marca, clase, kids, fichas);
    const nombra = Math.max(fichas.get(marca)?.nombra || 0, fichas.get(m)?.nombra || 0) > 0.5;
    style = porOpcion ? sinSignos(r.opcion).toUpperCase() : codigo;
    const nom = sinSignos(r.nombre.replace(/\(.*$/, '')).toUpperCase().replace(/[^A-Z0-9'’&À-Ý ]/g, '').trim();
    if (nombra && nom && !norm(style).includes(norm(nom)) && !coloresEn(nom).length) style = `${style} ${nom}`.slice(0, 50).trim();
    if (r.foto?.otroColor) notas.push('La foto es de otro color: pedir foto');
    if (r.foto?.dudosa) notas.push('Comprobar que la foto es de este color');
    if (r.continuidad) notas.push('Continuidad: EAN en blanco');
    if (!c.color) notas.push('Color sin reconocer');
    return {
      id: i, leido: r, Marca: marca, Modelo: codigo, Style: style, Color: c.color, FuenteColor: c.fuente, _otros: c.otros || [], Descr: descrDe(r, marca),
      DescrProveedor: [r.codcolor, r.color].filter(Boolean).join(' '), Seccion: seccion, Familia: familia, Material: material, FuenteMaterial: fuenteMat,
      Tacon: tacon, Corte: corte, Categoria: categoria, Periodo: periodo, Temporada: op.temporada,
      Subtemporada: op.subtemporada, Coste: coste, PVP: pvp, PVPorigen: origen, Uds: r.uds || 0, Obs: op.obs || '',
      Continuidad: !!r.continuidad, foto: r.foto || null, Voltear: false, revisado: false, incluir: !r.oculta,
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
    const lider = l.find(a => a.Seccion && a.Familia) || l.find(a => a.Seccion) || l[0];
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
    for (const a of [...l].sort((x, y) => x.id - y.id)) {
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

export const OBLIGATORIOS = ['Marca', 'Style', 'Color', 'Familia', 'Seccion', 'Material', 'Tacon', 'Corte', 'Categoria', 'Periodo']; // la subtemporada se elige una vez para todo el pedido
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
