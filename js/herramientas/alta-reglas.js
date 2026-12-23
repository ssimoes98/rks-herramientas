// Reglas de RKS para dar de alta artículos en Avelon (skill «alta-articulos-avelon»).
// Aquí no hay ningún dato de proveedor, coste ni margen: este código es público.

export const NA = 'No assignado / desconocido';

const CURVA_LETRAS_H = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'XXXXL'];
const CURVA_LETRAS_M = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];
const rango = (a, b, paso = 1) => {
  const s = [];
  for (let x = a; x <= b + 1e-9; x += paso) s.push(String(x));
  return s;
};

export const TALLAS_FAMILIA = {
  'MODA JOVEN': rango(35, 43), 'MODA SENIOR': rango(35, 43), 'MODA SPORT/CASUAL': rango(35, 43),
  MAN: rango(39, 48), KIDS: rango(26, 41),
  'ROPA HOMBRE': CURVA_LETRAS_H, 'ROPA MUJER': CURVA_LETRAS_M,
  'ACCESORIOS HOMBRE': ['u'], 'ACCESORIOS MUJER': ['u'],
  'UNDERWEAR HOMBRE': ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'], 'UNDERWEAR MUJER': CURVA_LETRAS_M,
};
const TALLAS_MEDIAS = {
  'MODA JOVEN': rango(35, 43.5, 0.5), 'MODA SENIOR': rango(35, 43.5, 0.5), 'MODA SPORT/CASUAL': rango(35, 43.5, 0.5),
  MAN: rango(40, 47.5, 0.5),
};

export const FAMILIAS = ['MODA JOVEN', 'MODA SENIOR', 'MODA SPORT/CASUAL', 'MAN', 'KIDS', 'ACCESORIOS MUJER', 'ACCESORIOS HOMBRE',
  'ROPA MUJER', 'ROPA HOMBRE', 'UNDERWEAR MUJER', 'UNDERWEAR HOMBRE'];
// Ojo: «CHANCLA » lleva un espacio al final en Avelon.
export const SEC_CALZADO = ['DEPORTIVAS', 'BAILARINAS', 'SANDALIAS', 'FIESTA', 'BOTINES', 'BOTAS', 'CAMPERAS', 'ZAPATOS', 'ZUECO', 'MOCASINES',
  'ALPARGATA', 'YUTE', 'NAUTICO', 'MENORQUINAS', 'BAREFOOT', 'SANDALIAS BAREFOOT', 'CHANCLA '];
export const SEC_ROPA = ['CAMISETA', 'POLO', 'CAMISA', 'SOBRECAMISA', 'SUDADERA', 'JERSEY', 'PANTALON', 'BERMUDA', 'ROPA DE BAÑO', 'OUTWEAR', 'VESTIDO'];
export const SEC_INTIMO = ['BOXER', 'SLIP', 'TANGA', 'CALCETINES'];
export const SEC_ACCESORIOS = ['BOLSO', 'BANDOLERA', 'MOCHILA', 'NECESER', 'RIÑONERA', 'GORRA'];
export const SECCIONES = [...SEC_CALZADO, ...SEC_ROPA, ...SEC_INTIMO, ...SEC_ACCESORIOS];
export const TACONES = ['PLANO', 'TACON BAJO', 'TACON MEDIO', 'TACON ALTO', 'CUÑA BAJA', 'CUÑA MEDIA', 'CUÑA ALTA', 'PLATAFORMA', NA];
export const MATERIALES = ['PIEL', 'SERRAJE', 'ANTELINA', 'TEXTIL', 'LONA', 'GOMA CAUCHO', 'YUTE', 'RAFIA', 'CHAROL', 'NYLON', 'POLIÉSTER',
  'RESPETUOSO', 'VARIOS', 'POLIPIEL'];
export const CORTES = ['SIN DEFINIR', 'MANGA CORTA', 'MANGA LARGA', 'TIRANTES', NA];
export const PERIODOS = ['1ª venta', '2ª venta'];
export const CATEGORIAS = ['COMERCIAL', 'CASUAL', 'PREMIUM', 'SENIOR', 'GAMA ALTA', 'NIÑA', 'NIÑO', 'NIÑA/NIÑO'];
export const SUBTEMPORADAS = [NA, 'RETIRADA', 'RETIRADA %', 'ENGANCHE', 'ENGANCHE ABIERTO', 'MATRIZ', 'AC2'];
export const COLORES = ['NEGRO', 'BEIGE', 'MARRON', 'BLANCO', 'NAVY', 'TAUPE', 'CAMEL', 'KAKI', 'AZUL', 'VERDE', 'ORO', 'GRIS', 'ROSA', 'CUERO',
  'ROJO', 'HIELO', 'MULTICOLOR', 'ARENA', 'PLATINO', 'NUDE', 'PLATA', 'MARINO', 'NATURAL', 'JEANS', 'AMARILLO', 'AQUA', 'CRUDO', 'BRONCE', 'LILA',
  'NARANJA', 'BURDEOS', 'GRANATE', 'CHAMPÁN', 'CHOCOLATE', 'TEJA', 'MOKA', 'LEOPARDO', 'MOSTAZA', 'PIEDRA', 'CORAL', 'SAND', 'MORADO', 'FUCSIA',
  'ANIMAL PRINT', 'CELESTE', 'PLOMO', 'ROBLE', 'INCOLORO', 'SALMÓN', 'VIOLETA', 'OCRE', 'TURQUESA', 'CEBRA', 'SERPIENTE'];

// ---------- texto ----------
/** Mayúsculas, sin acentos (la Ñ pasa a N) ni signos: clave de comparación. */
export const norm = s => String(s ?? '').normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Igual, pero dejando las palabras separadas por un espacio. */
export const palabras = s => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase()
  .replace(/[^A-Z0-9]+/g, ' ').trim();

/** Descr y Referencia Proveedor: puntos, comas, guiones y barras pasan a espacio; `medidas` quita los grosores (1.8-, 1,6 MM, 2-2.2). */
export function sinSignos(s, medidas = false) {
  let t = String(s ?? '');
  if (medidas) {
    t = t.replace(/\b\d+[.,]\d+\s*-\s*\d+[.,]\d+\b/g, ' ').replace(/\b\d+\s*-\s*\d+[.,]\d+\b/g, ' ')
      .replace(/\b\d+[.,]\d+\s*(MM|mm)?\s*-?(?=\s|$)/g, ' ');
  }
  return t.replace(/[.,\-/_+]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Número de una celda: 14.99, "14,99", "36.7 per piece", "1.234,50 €". */
export function numero(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v === null || v === undefined || v instanceof Date || typeof v === 'boolean') return null;
  // «39-46: 44,40»: el precio va detrás del tramo de tallas
  const m = String(v).replace(/\s/g, ' ').replace(/^\s*\d{2}([.,]5)?\s*[-/]\s*\d{2}([.,]5)?\s*:\s*/, '').match(/^[^\d-]{0,5}(-?\d[\d.,]*)/);
  if (!m) return null;
  let t = m[1].replace(/[.,]+$/, '');
  const c = t.lastIndexOf(','), p = t.lastIndexOf('.');
  if (c >= 0 && p >= 0) t = c > p ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  else if (c >= 0) t = t.replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** PVP siempre en ,95: con decimales, entero + ,95; redondo, la ,95 anterior (120 → 119,95). */
export function pvp95(x) {
  const n = Number(x);
  if (!(n > 0)) return 0;
  const p = Math.round(n * 100) / 100;
  return Number((Number.isInteger(p) ? p - 0.05 : Math.floor(p) + 0.95).toFixed(2));
}

/** EAN-13, UPC-A (12) o EAN-8 con el dígito de control correcto. */
export function gtinOk(e) {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(e || '')) return false;
  const d = [...e].map(Number);
  const s = d.slice(0, -1).reverse().reduce((t, x, i) => t + x * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (s % 10)) % 10 === d[d.length - 1];
}
/** EAN tal como viene en la celda → solo dígitos; los de 14 con ceros delante se dejan en 13 o 12. */
export function limpiarEan(v) {
  let e = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : '') : String(v ?? '').replace(/[\s'"]/g, '').replace(/\.0$/, '');
  if (!/^\d{7,14}$/.test(e)) return '';
  if (e.length === 14 && e[0] === '0') e = e.startsWith('00') ? e.slice(2) : e.slice(1);
  if (e.length === 11 && gtinOk('0' + e)) e = '0' + e; // Excel se ha comido el cero inicial
  return e;
}

// ---------- tallas ----------
const LETRAS = { '2XS': 'XXS', '2XL': 'XXL', '3XL': 'XXXL', '4XL': 'XXXXL', '2X': 'XXL', '3X': 'XXXL', SMALL: 'S', MEDIUM: 'M', LARGE: 'L' };
export const esMedia = t => /^\d+[.,]5$/.test(String(t).trim());
export function limpiarTalla(v) {
  let t = String(v ?? '').trim().toUpperCase().replace(/\s+/g, ' ').replace(',', '.');
  if (!t) return '';
  if (/^(U|TU|T\/U|T\.U\.?|UNI|UNICA|OS|O\/S|ONE SIZE|NS|NOSZ|ONESIZE|1SIZE|000|TALLA UNICA)$/.test(t)) return 'u';
  t = t.replace(/^(EU|EUR|TALLA|T)\s*(?=\d)/, '').replace(/^(\d+)(½| 1\/2|H)$/, '$1.5').replace(/^(\d+)\.0+$/, '$1');
  if (/^\d{3}$/.test(t) && t.endsWith('5') && +t >= 355 && +t <= 485) t = `${t.slice(0, 2)}.5`;
  return LETRAS[t] || t;
}
export function tallasDe(familia, medias, propias) {
  if (propias?.length) return [...new Set(propias)];
  return [...((medias && TALLAS_MEDIAS[familia]) || TALLAS_FAMILIA[familia] || [])];
}
export const TALLA_VALIDA = t => /^(X{0,4}[SL]|M|u)$/.test(t) || (/^\d{2}(\.5)?$/.test(t) && +t >= 15 && +t <= 60) || /^\d{2}[-/]\d{2}$/.test(t);
const EA7 = { 6: '40', 7: '41', 8: '42', 8.5: '43', 9.5: '44', 10: '45', 11: '46', 11.5: '47' };
/** Talla del proveedor → talla europea nuestra. Devuelve '' si no hay equivalencia decidida (no se inventa). */
export function tallaRks(t, art) {
  const calzado = !/^(ROPA|UNDERWEAR|ACCESORIOS)/.test(art.Familia || '');
  if (!calzado) {
    if (/^ACCESORIOS/.test(art.Familia)) return 'u';
    if (/^(ROPA) /.test(art.Familia) && /^KARL/.test(art.Marca) && /^\d{2}$/.test(t)) {
      const i = [44, 46, 48, 50, 52, 54, 56, 58].indexOf(+t);
      return i >= 0 ? CURVA_LETRAS_H[i] : t;
    }
    return t;
  }
  const n = Number(t);
  if (n && n < 16) {
    if (art.Marca.startsWith('EA7')) return EA7[n] || '';
    if (art.Marca.startsWith('ARMANI') && art.Familia === 'MAN' && Number.isInteger(n) && n >= 6 && n <= 12) return String(n + 34);
    return '';
  }
  return t;
}

// ---------- temporada, periodo, subtemporada ----------
export const temporadaOk = s => /^[VI]\d{2}$/.test(s || '');
const SEGUNDA_COMUN = ['SANDALIAS', 'SANDALIAS BAREFOOT', 'CHANCLA ', 'ALPARGATA', 'YUTE', 'FIESTA', 'MENORQUINAS',
  'CAMISETA', 'POLO', 'CAMISA', 'BERMUDA', 'ROPA DE BAÑO', 'VESTIDO', 'GORRA'];
const SEGUNDA_VERANO = new Set([...SEGUNDA_COMUN, 'NAUTICO']);
const SEGUNDA_INVIERNO = new Set([...SEGUNDA_COMUN, 'BOTAS', 'BOTINES', 'CAMPERAS', 'ZUECO']);
export const periodoDe = (seccion, temporada) =>
  ((temporada || '')[0] === 'I' ? SEGUNDA_INVIERNO : SEGUNDA_VERANO).has(seccion) ? '2ª venta' : '1ª venta';

// ---------- color ----------
const PALABRAS_COLOR = Object.entries({
  NEGRO: 'NEGRO BLACK BLK BBK BKW BLACKBLACK NOIR NERO JET CAVIAR COAL', BLANCO: 'BLANCO WHITE WHT BLANC BIANCO OPTIC|WHITE BRIGHT|WHITE',
  CRUDO: 'CRUDO OFF|WHITE OFFWHITE OFWT NEW|OFF|WHITE OPEN|OFF|WHITE ECRU CREAM IVORY MARFIL VANILLA CLOUD|DANCER BONE EGGNOG MILK EGRET',
  GRIS: 'GRIS GREY GRAY GRY CHARCOAL ANTRACITA ANTHRACITE ACERO IRON GUNMETAL ASPHALT MAGNET STEEL SLATE GRAFITO LEAD CEMENT',
  PLATA: 'PLATA SILVER SLV ARGENT', PLOMO: 'PLOMO PEWTER PLUMB', PLATINO: 'PLATINO PLATINUM',
  NAVY: 'NAVY NVY MIDNIGHT MIDNIGHT|BLUE DARK|BLUE DEEP|BLUE BLUE|NAVY NAVY|BLUE ARMANI|BLUE DARK|NAVY DESERT|SKY', MARINO: 'MARINO',
  CELESTE: 'CELESTE LIGHT|BLUE PASTEL|BLUE SKY|BLUE BABY|BLUE LIGHT|PASTEL|BLUE', AZUL: 'AZUL BLUE BLU BLEU INDIGO COBALT ROYAL MEDIUM|BLUE BRIGHT|BLUE OPEN|BLUE',
  JEANS: 'JEANS JEAN DENIM VAQUERO', TURQUESA: 'TURQUESA TURQUOISE TEAL', AQUA: 'AQUA AGUA',
  ARENA: 'ARENA DARK|SAND', SAND: 'SAND', BEIGE: 'BEIGE BEI CASHMERE OAT OATMEAL LATTE ALMOND BISCUIT CHAMOIS|BEIGE BUFF LIGHT|BEIGE DARK|BEIGE',
  PIEDRA: 'PIEDRA STONE', TAUPE: 'TAUPE TPE MUD MUSHROOM TOPO VISON BEACHWOOD', CAMEL: 'CAMEL PANAMA WHEAT CHESTNUT CSNT TOFFEE CARAMEL',
  CUERO: 'CUERO TAN COGNAC COGNAC|BROWN LUGGAGE', MARRON: 'MARRON BROWN BRN COCOA BRINDLE MULCH TOBACCO MARRONE BRUN DARK|BROWN MEDIUM|BROWN RUST|BROWN MAHOGANY',
  CHOCOLATE: 'CHOCOLATE CHOC DOUBLE|CHOCOLATE', MOKA: 'MOKA MOCHA MOCA COFFEE CAFE', ROBLE: 'ROBLE', KAKI: 'KAKI KHAKI OLIVE OLIVA MILITARY CAZA OLV',
  VERDE: 'VERDE GREEN GRN MINT MOSS FOREST SAGE EMERALD BOTELLA PINE LIME JADE', AMARILLO: 'AMARILLO YELLOW LEMON', MOSTAZA: 'MOSTAZA MUSTARD', OCRE: 'OCRE OCHRE',
  NARANJA: 'NARANJA ORANGE', TEJA: 'TEJA RUST TERRACOTTA CALDERO BRICK', CORAL: 'CORAL', SALMON: 'SALMON PEACH',
  ROJO: 'ROJO RED ROSSO ROUGE', BURDEOS: 'BURDEOS BURDEO BURGUNDY BORDEAUX WINE OXBLOOD BOR BUR BURG DARK|RED VINO MERLOT', GRANATE: 'GRANATE MAROON GARNET',
  ROSA: 'ROSA PINK PNK ROSE BLUSH MAUVE MVE LIGHT|PINK', FUCSIA: 'FUCSIA FUCHSIA MAGENTA', NUDE: 'NUDE', LILA: 'LILA LILAC LAVENDER LAVANDA',
  MORADO: 'MORADO PURPLE GRAPE BERENJENA', VIOLETA: 'VIOLETA VIOLET', ORO: 'ORO GOLD GLD', BRONCE: 'BRONCE BRONZE COPPER COBRE', CHAMPAN: 'CHAMPAN CHAMPAGNE',
  HIELO: 'HIELO ICE', NATURAL: 'NATURAL NAT NATURALE', INCOLORO: 'INCOLORO TRANSPARENTE CLEAR', LEOPARDO: 'LEOPARDO LEOPARD LEO LEOP', CEBRA: 'CEBRA ZEBRA',
  SERPIENTE: 'SERPIENTE SNAKE PITON PYTHON', 'ANIMAL PRINT': 'ANIMAL ANIMAL|PRINT ANIMALIER', MULTICOLOR: 'MULTICOLOR MULTI MULTICOLOUR MISCELLANEOUS OPEN|MISCELLANEOUS ASSORTED MLT ESTAMPADO',
}).flatMap(([c, l]) => l.split(' ').map(p => [p.replace(/\|/g, ' '), COLORES.find(x => norm(x) === norm(c))]))
  .sort((a, b) => b[0].length - a[0].length);

/** Todos los colores que se reconocen en un texto, en el orden en que aparecen. */
export function coloresEn(texto) {
  const t = ` ${palabras(texto).replace(/\bOFFWHITE\b/g, 'OFF WHITE').replace(/\b(MINT|DARK|LIGHT|NAVY|SAND)(GREEN|BLUE|GREY|BROWN|BEIGE|STONE)\b/g, '$1 $2')} `;
  const hallados = [];
  const usado = new Array(t.length).fill(false);
  for (const [p, c] of PALABRAS_COLOR) {
    let i = -1;
    while ((i = t.indexOf(` ${p} `, i + 1)) >= 0) {
      if (!usado.slice(i + 1, i + 1 + p.length).some(Boolean)) {
        usado.fill(true, i + 1, i + 1 + p.length);
        hallados.push([i, c]);
      }
    }
  }
  return [...new Set(hallados.sort((a, b) => a[0] - b[0]).map(x => x[1]))];
}
const ALTERNATIVAS = { BLANCO: ['CRUDO', 'HIELO', 'BEIGE'], GRIS: ['PLOMO', 'HIELO', 'PIEDRA'], NAVY: ['MARINO', 'AZUL'], AZUL: ['MARINO', 'CELESTE', 'JEANS'],
  NEGRO: ['PLOMO', 'GRIS'], BEIGE: ['ARENA', 'SAND', 'NATURAL'], MARRON: ['CHOCOLATE', 'MOKA', 'CUERO'], CAMEL: ['CUERO', 'MOSTAZA'], VERDE: ['KAKI', 'AQUA'],
  KAKI: ['VERDE'], ROSA: ['NUDE', 'SALMÓN', 'FUCSIA'], ROJO: ['BURDEOS', 'GRANATE'], CRUDO: ['HIELO', 'NATURAL', 'BEIGE'], TAUPE: ['PIEDRA', 'MOKA'],
  BURDEOS: ['GRANATE'], CUERO: ['CAMEL', 'ROBLE'], ORO: ['CHAMPÁN', 'BRONCE'], PLATA: ['PLATINO', 'PLOMO'], MULTICOLOR: [] };
export const alternativasColor = c => ALTERNATIVAS[c] || [];

// ---------- material ----------
const PALABRAS_MATERIAL = [
  ['POLIPIEL', 'FAKE LEATHER|FAUX LEATHER|VEGAN LEATHER|ECO LEATHER|SYNTHETIC LEATHER|DURALEATHER|POLYURETHANE|POLIURETANO|POLIPIEL|SINTETICO|SINTETICA|SYNTHETIC|PU|C'],
  ['SERRAJE', 'COW SUEDE LEATHER|COW SUEDE|SUEDE LEATHER|SERRAJE|SUEDE|AFELPADO'], ['ANTELINA', 'ANTELINA|MICROFIBRA|MICROSUEDE|MICROFIBER'],
  ['CHAROL', 'CHAROL|PATENT'], ['PIEL', 'NOBUCK|NOBUK|NUBUCK|ENGRASADO|VACUNO|COW LEATHER|FULL GRAIN LEATHER|LEATHER|PIEL|NAPA|LTHR'],
  ['RAFIA', 'RAFIA|RAFFIA'], ['YUTE', 'YUTE|JUTE|ESPARTO'], ['LONA', 'LONA|CANVAS'],
  ['GOMA CAUCHO', 'EVA|RUBBER|PVC|GOMA|CAUCHO|TPR'], ['NYLON', 'NYLON|POLYAMIDE|NY|PA'], ['POLIÉSTER', 'POLYESTER|POLIESTER|PES|PL'],
  ['TEXTIL', 'TEXTIL|TEXTILE|KNIT|MESH|COTTON|ALGODON|FABRIC|CO|CV|WOOL|LANA|VISCOSE|TEJIDO|JERSEY'],
].flatMap(([m, l]) => l.split('|').map(p => [p, m])).sort((a, b) => b[0].length - a[0].length);

/** Primer material que nombra la proforma (el principal). `clase`: calzado, ropa, intimo o accesorios. */
export function materialDe(texto, clase) {
  const t = ` ${palabras(texto).replace(/(\d)([A-Z])/g, '$1 $2').replace(/([A-Z])(\d)/g, '$1 $2')} `;
  let mejor = null;
  for (const [p, m] of PALABRAS_MATERIAL) {
    const i = t.indexOf(` ${p} `);
    if (i >= 0 && (!mejor || i < mejor[0])) mejor = [i, m];
  }
  if (!mejor) return null;
  const m = mejor[1];
  if ((m === 'NYLON' || m === 'POLIÉSTER') && clase !== 'accesorios') return 'TEXTIL';
  return m;
}

// ---------- tipo de producto ----------
const TIPOS = [
  ['MOCHILA', /\b(BACKPACK|MOCHILA|RUCKSACK)\b/], ['RIÑONERA', /\b(BELT ?BAG|BUM ?BAG|FANNY|WAIST ?BAG|RINONERA)\b/],
  ['NECESER', /\b(NECESER|WASH ?BAG|TOILETRY|COSMETIC|BEAUTY|VANITY)\b/],
  ['BANDOLERA', /\b(CROSS ?BODY|BANDOLERA|CAMERA ?BAG|MESSENGER|REPORTER|TRACOLLA|SHOULDER BAG MAN)\b/],
  ['GORRA', /\b(BASEBALL|CAPS?|HATS?|GORRAS?|GORRO|BEANIE|HEADWEAR)\b/],
  ['BOLSO', /\b(TOTE|SHOPPING|SHOPPER|HANDBAG|HOBO|SATCHEL|CLUTCH|BAGS?|BOLSOS?|SHOULDER|BUCKET|TOP ?HANDLE|DUFFLE)\b/],
  ['BOXER', /\b(BOXERS?|TRUNKS?)\b/], ['SLIP', /\b(HIP ?)?BRIEFS?\b/], ['CALCETINES', /\b(SOCKS?|CALCETIN(ES)?|HOSIERY)\b/], ['TANGA', /\bTANGA\b/],
  ['CHANCLA ', /\b(FLIP ?FLOPS?|CHANCLAS?|SLIDES?|POOL)\b/], ['ALPARGATA', /\b(ESPADRILLES?|ALPARGATAS?)\b/],
  ['SANDALIAS', /\b(SANDALS?|SANDALIAS?)\b/], ['BAILARINAS', /\b(BALLERINAS?|BAILARINAS?|BALLET|BALLERINE|MANOLETINAS?)\b/],
  ['CAMPERAS', /\b(COWBOY|CAMPERAS?|WESTERN|TEXAN)\b/], ['MOCASINES', /\b(MOC?CASINS?|LOAFERS?|MOCASIN(ES)?|MOC)\b/],
  ['NAUTICO', /\b(BOAT SHOES?|NAUTICOS?|DECK SHOES?)\b/], ['ZUECO', /\b(CLOGS?|ZUECOS?|SLIPPERS?|MULES?)\b/],
  ['BOTINES', /\b(BOOTIES?|CHUGGAS?|BOTIN(ES)?|ANKLE BOOTS?|CHELSEA|CHUKKA|BOOTS?)\b/], ['BOTAS', /\b(BOTAS?|KNEE HIGH|TALL BOOTS?)\b/],
  ['DEPORTIVAS', /\b(SNEAKERS?|DEPORTIV[AO]S?|ZAPATILLAS?|TRAINERS?|RUNNING|LOW TOP|HIGH TOP|SNKR|SLIP INS|ATHLETIC|LACE UP SNEAKER)\b/],
  ['CAMISETA', /\b(T ?SHIRTS?|TEES?|CAMISETAS?|TANK|TOPS?)\b/], ['POLO', /\b(POLO ?SHIRTS?|POLOS?)\b/],
  ['BERMUDA', /\b(SWEAT ?SHORTS?|JOGGER SHORTS?)\b/], ['PANTALON', /\b(SWEAT ?PANTS?|JOG(GER|GING)? ?PANTS?|JOGGERS?|TRACK ?PANTS?)\b/],
  ['SUDADERA', /\b(SWEATSHIRTS?|HOOD(IE|IES|ED|Y)?|SUDADERAS?|SWEATS?|FLEECE|FULL ZIP|HALF ZIP)\b/],
  ['ROPA DE BAÑO', /\b(SWIM\w*|BANADOR(ES)?|BANO|BOARD ?SHORTS?|BEACHWEAR|BATHING)\b/],
  ['BERMUDA', /\b(SHORTS?|BERMUDAS?)\b/], ['SOBRECAMISA', /\b(OVERSHIRTS?|SOBRECAMISAS?)\b/],
  ['PANTALON', /\b(PANTS?|TROUSERS?|PANTALON(ES)?|JOGGERS?|JEANS|CHINOS?|LEGGINGS?|SWEATPANTS?)\b/],
  ['OUTWEAR', /\b(JACKETS?|COATS?|CHAQUETAS?|ABRIGOS?|VESTS?|PARKAS?|OUTERWEAR|BLAZERS?|PUFFER|CAZADORAS?|CHALECOS?|ANORAK|WINDBREAKER|BLOUSON|BOMBER)\b/],
  ['VESTIDO', /\b(DRESS|DRESSES|VESTIDOS?)\b/], ['JERSEY', /\b(SWEATERS?|KNITWEAR|JERSEYS?|PULLOVERS?|CARDIGANS?|KNITS?|PULL)\b/],
  ['CAMISA', /\b(SHIRTS?|CAMISAS?)\b/], ['ZAPATOS', /\b(ZAPATOS?|SHOES?|PUMPS?|STILETTO|OXFORD|DERBY|SALON(ES)?|HEELS?)\b/],
];
const CLASES = new Map([...SEC_CALZADO.map(s => [s, 'calzado']), ...SEC_ROPA.map(s => [s, 'ropa']), ...SEC_INTIMO.map(s => [s, 'intimo']),
  ...SEC_ACCESORIOS.map(s => [s, 'accesorios'])]);
export const claseDe = seccion => CLASES.get(seccion) || 'calzado';
export function claseFamilia(f) {
  return /^ROPA/.test(f || '') ? 'ropa' : /^UNDERWEAR/.test(f || '') ? 'intimo' : /^ACCESORIOS/.test(f || '') ? 'accesorios' : 'calzado';
}
/** Sección que se deduce del texto del proveedor. Es una propuesta: la confirma una persona mirando la foto. */
export function seccionDe(textos, temporada, clases = null) {
  for (const x of textos) {
    const t = palabras(x);
    if (!t) continue;
    for (const [s, re] of TIPOS) {
      if (!re.test(t) || (clases && !clases.has(claseDe(s)))) continue;
      if (s === 'BOTINES' && /\b(BOTAS|KNEE|HIGH SHAFT|CANA ALTA|TALL)\b/.test(t)) return 'BOTAS';
      if (s === 'CAMISETA' && /\bPOLO SHIRT\b/.test(t)) return 'POLO';
      if (s === 'BOXER' && /\bSWIM/.test(t)) return 'ROPA DE BAÑO';
      if (s === 'NAUTICO' && (temporada || '')[0] === 'I') return 'MOCASINES';
      return s;
    }
  }
  return null;
}
export function generoDe(textos) {
  for (const x of textos) {
    const t = ` ${palabras(x)} `;
    if (/ (NINA|GIRLS?|NINAS) /.test(t)) return 'NIÑA';
    if (/ (NINO|BOYS?|NINOS) /.test(t)) return 'NIÑO';
    if (/ (KIDS?|JUNIOR|INFANTIL|CHILDREN|INFANT|TODDLER) /.test(t)) return 'K';
    if (/ (UNISEX|UNI) /.test(t)) return 'U';
    if (/ (WOMAN|WOM|WOMENS?|WOMEN S|WMNS|WMN|LADIES|LADY|MUJER|SRA|SENORA|FEMALE|FEMME|DONNA|W) /.test(t)) return 'M';
    if (/ (MAN|MENS?|MEN S|HOMBRE|CRO|CABALLERO|MALE|HOMME|UOMO|MSW|M) /.test(t)) return 'H';
  }
  return null;
}
/** Tipo de producto por las tallas, cuando el texto no lo dice: letras = ropa, única = accesorio. */
export function claseDeTallas(tallas) {
  if (tallas.filter(t => /^(X{0,4}[SL]|M|\dXL)$/.test(t)).length >= 3) return 'ropa';
  return tallas.length === 1 && tallas[0] === 'u' ? 'accesorios' : null;
}
/** Sin nada escrito, las tallas de la proforma dicen para quién es. */
export function generoPorTallas(tallas) {
  const n = tallas.map(t => Number(String(t).replace(',', '.'))).filter(x => x >= 16 && x <= 52);
  if (n.length < 3) return null;
  const min = Math.min(...n), max = Math.max(...n);
  if (min <= 33 && max <= 41) return 'K';
  if (min >= 34 && min <= 37 && max <= 43) return 'M';
  return min >= 39 && max >= 44 ? 'H' : null;
}
export function taconDe(texto, seccion) {
  if (claseDe(seccion) !== 'calzado') return NA;
  const t = palabras(texto);
  const cm = /\bALTURA CMS? (\d+)/.exec(t)?.[1];
  const nivel = cm ? (+cm < 2 ? 0 : +cm < 4 ? 1 : +cm <= 7 ? 2 : 3) : /\bALTO ALTO\b/.test(t) ? 3 : /\bALTO MEDIO\b/.test(t) ? 2 : /\bALTO BAJO\b/.test(t) ? 1 : null;
  if (/\bCUNA\b|\bWEDGE\b/.test(t)) return ['CUÑA BAJA', 'CUÑA BAJA', 'CUÑA MEDIA', 'CUÑA ALTA'][nivel ?? 1];
  if (/\bPLATAFORMA\b|\bPLATFORM\b|\bFLATFORM\b/.test(t)) return 'PLATAFORMA';
  if (/\bCONST PLANO\b|\bFLAT\b/.test(t)) return 'PLANO';
  if (/\bCONST TACON\b|\bHEEL(ED)?\b|\bTACON\b|\bPUMP\b/.test(t)) return ['TACON BAJO', 'TACON BAJO', 'TACON MEDIO', 'TACON ALTO'][nivel ?? 2];
  return 'PLANO';
}
export function corteDe(texto, seccion) {
  const c = claseDe(seccion);
  if (c === 'calzado') return 'SIN DEFINIR';
  if (c !== 'ropa') return NA;
  const t = palabras(texto);
  if (/\b(LONG ?SLEEVES?|MANGA LARGA|LS)\b/.test(t)) return 'MANGA LARGA';
  if (/\b(TANK|TIRANTES|SLEEVELESS|VESTS?|CHALECO)\b/.test(t)) return 'TIRANTES';
  if (['CAMISETA', 'POLO'].includes(seccion)) return 'MANGA CORTA';
  if (seccion === 'CAMISA') return /\b(SHORT ?SLEEVES?|MANGA CORTA|SS)\b/.test(t) ? 'MANGA CORTA' : 'MANGA LARGA';
  if (['SUDADERA', 'JERSEY', 'OUTWEAR', 'SOBRECAMISA'].includes(seccion)) return 'MANGA LARGA';
  return NA;
}

// ---------- marca ----------
const SUFIJOS = { accesorios: ' ACCESORIOS', ropa: ' WEAR', intimo: ' UNDERWEAR' };
/** La marca de Avelon según el producto: ARMANI EXCHANGE + gorra → ARMANI EXCHANGE ACCESORIOS. */
export function marcaPara(marca, clase, kids, fichas) {
  const base = marca.replace(/ (ACCESORIOS|WEAR|UNDERWEAR|KIDS)$/, '');
  const suf = clase === 'calzado' ? (kids ? ' KIDS' : '') : SUFIJOS[clase];
  if (fichas.has(base + suf)) return base + suf;
  if (clase === 'intimo' && fichas.has(`${base} WEAR`)) return `${base} WEAR`;
  // Casas cuya ropa o accesorios solo existen dentro de una línea: CALVIN KLEIN JEANS WEAR, KARL LAGERFELD IKONIK WEAR…
  if (suf && clase !== 'calzado') {
    const lineas = [...fichas.keys()].filter(m => m.startsWith(`${base} `) && m.endsWith(suf)).sort((x, y) => /IKONIK/.test(y) - /IKONIK/.test(x));
    if (lineas.length) return lineas[0];
  }
  const partes = base.split(' ');
  if (!fichas.has(base) && partes.length > 1) {
    const corta = partes.slice(0, -1).join(' ');
    if (fichas.has(corta + suf)) return corta + suf;
    if (fichas.has(corta)) return corta;
  }
  return fichas.has(marca) ? marca : fichas.has(base) ? base : marca;
}
/** Familia de Avelon por tipo de producto, público y tabla de la marca. */
export function familiaPara(clase, genero, ficha) {
  const h = genero === 'H';
  if (clase === 'accesorios') return h ? 'ACCESORIOS HOMBRE' : 'ACCESORIOS MUJER';
  if (clase === 'ropa') return h ? 'ROPA HOMBRE' : 'ROPA MUJER';
  if (clase === 'intimo') return h ? 'UNDERWEAR HOMBRE' : 'UNDERWEAR MUJER';
  if (['K', 'NIÑA', 'NIÑO'].includes(genero)) return 'KIDS';
  if (h) return 'MAN';
  const mujer = String(ficha?.f || '').match(/MODA (JOVEN|SENIOR|SPORT\/CASUAL)/);
  return mujer ? mujer[0] : null;
}
