// Averigua la marca a partir de lo que ha mandado el proveedor: nombres de archivo, hojas, texto y códigos de modelo.
import { norm, palabras } from './alta-reglas.js';

// Otras formas de escribir la marca, y textos que solo salen en los archivos de una
const ALIAS = [
  ['POLO RALPH LAUREN', /\b(RALPH LAUREN|POLO RL|PRL)\b/], ['CALVIN KLEIN', /\b(CK|CKJ|CKF|CKA)\b/], ['TOMMY HILFIGER', /\b(TOMMY|HILFIGER|THF?)\b/],
  ['NEW BALANCE PENINSULA', /\b(NEW BALANCE|NB)\b/], ['ARMANI EXCHANGE', /\b(ARMANI|AX)\b/], ['KARL LAGERFELD', /\b(KARL|LAGERFELD|FASHIONHOUSE)\b/],
  ['HUGO', /\bHUGO( BOSS)?\b/], ['MICHAEL KORS', /\b(MICHAEL KORS|MK|MRTW)\b/], ['LOVE MOSCHINO', /\bMOSCHINO\b/], ['PEPE JEANS', /\bPEPE\b/],
  ['CARMELA', /\bCARMELA\b/], ['REFRESH', /\bREFRESH\b/], ['XTI KIDS', /\bXTI KIDS\b/], ['XTI BASICS', /\bXTI BASICS\b|^ COMFORT SANDALS\b/],
];
// Códigos de modelo que solo usa una marca
const CODIGOS = [
  ['CALVIN KLEIN', /^(HM0HM|HW0HW|YM0YM|YW0YW|LV04|K[1-9]0K|J[1-9]0J)/], ['TOMMY HILFIGER', /^(FM0FM|FW0FW|EM0EM|EN0EN|MW0MW|DM0DM|AM0AM|AW0AW)/],
  ['NEW BALANCE PENINSULA', /^(U|M|W|MS|WS|BB|GC|PC|GS)(\d{3,4}|204L|574)[A-Z0-9]{2,3}$/], ['GUESS', /^(FL|FM|FMP|FLP|FLG|FMT|FLT|HW)[A-Z0-9]{3,}(LEA|ELE|FAL|SUE|FAB|PEL)\d\d$/],
  ['PEPE JEANS', /^P[MLBG]S\d{5}/], ['ARMANI EXCHANGE', /^XM\d{6}/], ['LACOSTE', /^\d\d(SMA|SFA|SUI|SUJ|SUC|CMA|CFA|CUJ|CUC|SUA)\d{4}/], ['UGG', /^1[01]\d{5}$/], ['EA7', /^(EA7|7M\d{6}|X8[XZ]\d{3})/],
];
// Códigos de la columna Marca de Grupo XTI
const XTI = { XTI: 'XTI', CAR: 'CARMELA', REF: 'REFRESH', KID: 'XTI KIDS', ESP: 'XTI KIDS' };
const casaDe = m => m.replace(/ (WEAR|ACCESORIOS|KIDS|UNDERWEAR|PENINSULA|CANARIAS)\b/g, '');

/** → {marca, segura}. `marca` vacía si no hay pistas. */
export function identificarMarca(textos, leidos, marcas) {
  const puntos = new Map();
  const suma = (m, p) => { if (marcas.includes(m)) puntos.set(m, (puntos.get(m) || 0) + p); };
  const deTexto = t => {
    const s = ` ${palabras(t)} `, hallado = new Set();
    // Primero los nombres largos: «XTI KIDS» no es «XTI», ni «US POLO ASSN» es «POLO»
    let resto = s;
    for (const m of [...marcas].sort((a, b) => b.length - a.length)) {
      const n = ` ${palabras(m)} `;
      if (n.length > 4 && resto.includes(n)) { hallado.add(m); resto = resto.split(n).join(' | '); }
    }
    for (const [m, re] of ALIAS) if (re.test(resto)) hallado.add(m);
    return hallado;
  };
  for (const { p, t } of textos) for (const m of deTexto(t)) suma(m, p);
  // Columna de marca de la proforma y códigos de modelo
  const n = leidos.length || 1, col = new Map(), cod = new Map();
  for (const a of leidos) {
    const x = XTI[palabras(a.marca).replace(/^\d+ /, '')];
    for (const m of x ? [x] : a.marca ? deTexto(a.marca) : []) col.set(m, (col.get(m) || 0) + 1);
    const c = norm(a.opcion || a.modelo), k = norm(a.modelo);
    for (const [m, re] of CODIGOS) if (re.test(c) || re.test(k)) cod.set(m, (cod.get(m) || 0) + 1);
  }
  for (const [m, x] of col) if (x / n > 0.3) suma(m, 12 * x / n);
  // Un catálogo grande puede llevar solo una parte con códigos reconocibles
  for (const [m, x] of cod) if (x / n > 0.3 || x >= 25) suma(m, Math.max(6, 12 * x / n));
  // Lo que apunta a la casa entera cuenta también para la marca concreta («KARL LAGERFELD» → «KARL LAGERFELD WEAR»)
  const orden = [...puntos].map(([m, p]) => [m, p + [...puntos].filter(([o]) => o !== m && casaDe(m) !== m && casaDe(m).startsWith(casaDe(o))).reduce((s, [, q]) => s + q, 0)])
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  if (!orden.length) return { marca: '', segura: false };
  let [marca, p] = orden[0];
  const rival = orden.find(([m]) => casaDe(m).split(' ')[0] !== casaDe(marca).split(' ')[0]);
  // Líneas con marca propia en Avelon
  const todo = textos.map(x => palabras(x.t)).join(' ');
  for (const [casa, re, linea] of [['KARL', /\bIKONIK\b/, 'KARL LAGERFELD IKONIK WEAR'], ['KARL', /\bJEANS\b/, 'KARL LAGERFELD JEANS WEAR'], ['GUESS', /\bATHLEISURE\b/, 'GUESS ATHLEISURE WEAR']]) {
    if (marca.startsWith(casa) && marcas.includes(linea) && re.test(todo)) { marca = linea; break; }
  }
  return { marca, segura: p >= 4 && p >= 1.5 * (rival?.[1] || 0) };
}
