// Comparativo de stock: dos informes de stock (año actual y anterior) por tienda, marca, familia…
// Pasado a la web desde la skill «comparativo-de-stock» (mismo cálculo y mismo formato que su script).
// Además entiende los informes agrupados (p. ej. Zonas > Nº Tienda), sin contar dos veces los subtotales.
import { crearPanel } from './comparativo-de-stock-panel.js';
import { leerLibro, hojaAMatriz, normalizar, aNumero, nuevoLibro, libroABlob, nombreArchivo } from '../comun/excel.js';

const BUSCADAS = { pend: 'udspendts', disp: 'udsdispuestas', vend: 'udsvend', stock: 'udsstock' };
const NOMBRES = { pend: 'Uds. Pendts.', disp: 'Uds. Dispuestas', vend: 'Uds. Vend.', stock: 'Uds. Stock.' };
const CLAVES = Object.keys(BUSCADAS);

const FUENTE = 'Arial';
const NAVY = 'FF1F3864', MEDIO = 'FF305496', CLARO = 'FFD9E1F2', BANDA = 'FFEEF3FA';
const fino = { style: 'thin', color: { argb: 'FFD0D0D0' } };
const BORDES = { left: fino, right: fino, top: fino, bottom: fino };
const relleno = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

const norm = s => String(s ?? '').replace(/[\s.]/g, '').toLowerCase();
const vacio = v => v === null || v === undefined || String(v).trim() === '';
const cero = () => ({ pend: 0, disp: 0, vend: 0, stock: 0 });
const sumar = (a, b) => { for (const k of CLAVES) a[k] += b[k]; return a; };
const total = datos => [...datos.values()].reduce(sumar, cero());
const stockTotal = v => v.stock + v.pend;
const cuadran = (a, b) => CLAVES.every(k => Math.abs(a[k] - b[k]) < 0.5);
const clave = v => (typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : v);

const ent = n => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
const signo = n => (n > 0 ? '+' : '') + ent(n);
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

/** El año es el último 20XX del nombre del archivo. */
const anioDe = nombre => (nombre.match(/20\d{2}/g) || []).pop() || '';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Día y mes del nombre del archivo («16 SEPTIEMBRE», «26.11», «16-09») como dd-mm. */
function diaMes(nombre) {
  const t = normalizar(nombre);
  const p = n => String(n).padStart(2, '0');
  const conMes = t.match(new RegExp(`(?:^|\\D)(\\d{1,2})\\s*(?:de\\s+)?(${MESES.join('|')})`));
  if (conMes) return `${p(conMes[1])}-${p(MESES.indexOf(conMes[2]) + 1)}`;
  const m = t.match(/(?:^|\D)(\d{1,2})[.\-_](\d{1,2})(?!\d)/);
  return m && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12 ? `${p(m[1])}-${p(m[2])}` : '';
}

/**
 * Lee un informe de stock. Si solo trae una columna de dimensión, va por ella. Si viene agrupado
 * (una columna por nivel, con una fila de subtotal por grupo), suma solo las filas de detalle:
 * `datos` va por el detalle (p. ej. Nº Tienda), `porGrupo` por el grupo (p. ej. Zonas) y
 * `grupoDe` dice a qué grupo pertenece cada detalle (null si alguno está en varios grupos).
 */
function leerInforme(libro, archivo) {
  let filas = null, h = -1, hoja = '';
  for (const n of libro.SheetNames) {
    filas = hojaAMatriz(libro.Sheets[n]);
    h = filas.findIndex(r => (r || []).some(c => norm(c) === BUSCADAS.stock));
    if (h >= 0) { hoja = n; break; }
  }
  if (h < 0) throw new Error(`En «${archivo}» no encuentro la columna «Uds. Stock.». Tiene que ser la exportación de stock de Avelon, sin tocar.`);
  const cab = filas[h].map(norm);
  const idx = Object.fromEntries(CLAVES.map(k => [k, cab.indexOf(BUSCADAS[k])]));
  const faltan = CLAVES.filter(k => idx[k] < 0).map(k => `«${NOMBRES[k]}»`);
  if (faltan.length) throw new Error(`En «${archivo}» falta la columna ${faltan.join(', ')}.`);

  // Columnas de dimensión: las que van antes de la primera de datos.
  const primera = Math.max(1, cab.findIndex(c => c === 'partidas' || c.startsWith('uds')));
  const titulos = filas[h].slice(0, primera).filter(c => !vacio(c)).map(c => String(c).replace(/\s+/g, ' ').trim());
  if (!titulos.length) throw new Error(`En «${archivo}» la primera columna no tiene título (tendría que ser Nº Tienda, Marca, Familia…).`);

  const lineas = [];
  let totalFichero = null;
  for (const r of filas.slice(h + 1)) {
    const cols = [];
    for (let c = 0; c < primera; c++) if (!vacio(r[c])) cols.push(c);
    if (!cols.length) continue;
    const vals = Object.fromEntries(CLAVES.map(k => [k, aNumero(r[idx[k]])]));
    if (String(r[cols[0]]).toLowerCase().includes('total')) { totalFichero = vals; continue; }
    lineas.push({ cols, r, vals });
  }
  if (!lineas.length) throw new Error(`«${archivo}» no tiene ninguna línea de stock.`);

  const niveles = [...new Set(lineas.flatMap(l => l.cols))].sort((a, b) => a - b);
  const colGrupo = niveles[0], colDetalle = niveles[niveles.length - 1];
  const agrupado = niveles.length > 1;
  const datos = new Map(), porGrupo = new Map(), subtotales = cero();
  let grupoDe = agrupado ? new Map() : null;
  const anotar = (mapa, k, vals) => { if (!mapa.has(k)) mapa.set(k, cero()); sumar(mapa.get(k), vals); };
  let grupo = null;
  for (const { cols, r, vals } of lineas) {
    if (cols.includes(colGrupo)) grupo = clave(r[colGrupo]);
    if (agrupado && !cols.includes(colDetalle)) { // fila de subtotal
      if (cols.includes(colGrupo)) sumar(subtotales, vals);
      continue;
    }
    const k = clave(r[colDetalle]);
    anotar(datos, k, vals);
    if (!agrupado) continue;
    anotar(porGrupo, grupo, vals);
    if (grupoDe?.has(k) && grupoDe.get(k) !== grupo) grupoDe = null;
    grupoDe?.set(k, grupo);
  }
  // Se comprueba contra el Total General; si el informe no lo trae, contra los subtotales de los grupos.
  const control = totalFichero || (agrupado && stockTotal(subtotales) ? subtotales : null);
  return {
    // El título es el del nivel que de verdad trae filas (puede haber columnas de niveles sin desplegar).
    dim: titulos[Math.min(niveles.length, titulos.length) - 1], dimGrupo: agrupado ? titulos[0] : null, datos, porGrupo, grupoDe, control,
    hoja, primeraHoja: hoja === libro.SheetNames[0],
  };
}

const esNumerica = k => /^\d+\.?\d*$|^\.\d+$/.test(String(k));
function ordenar(a, b) {
  const na = esNumerica(a), nb = esNumerica(b);
  if (na && nb) return Number(a) - Number(b);
  if (na !== nb) return na ? -1 : 1;
  const ta = String(a), tb = String(b);
  return ta < tb ? -1 : ta > tb ? 1 : 0;
}

/** «Zona 2» antes que «Zona 10»; lo demás, como `ordenar`. */
function ordenarGrupos(a, b) {
  const na = String(a).match(/^\D+(\d+)$/), nb = String(b).match(/^\D+(\d+)$/);
  if (na && nb) return na[1] - nb[1];
  if (!!na !== !!nb && typeof a === 'string' && typeof b === 'string') return na ? -1 : 1;
  return ordenar(a, b);
}

function fila(n, o) {
  const stN = stockTotal(n), stO = stockTotal(o), dif = stN - stO;
  return [n.pend, o.pend, n.disp, o.disp, n.vend, o.vend, n.stock, o.stock, stN, stO, dif, stO ? dif / stO : null];
}

function ponerHoja(libro, { nombreHoja, dim, N, O, claves, anioN, anioO, filtro = '' }) {
  const ws = libro.addWorksheet(nombreHoja || `Stock ${anioN} vs ${anioO}`, { views: [{ state: 'frozen', xSplit: 1, ySplit: 5, showGridLines: false }] });
  const poner = (f, c, valor, estilo) => { const x = ws.getCell(f, c); if (valor !== undefined) x.value = valor; Object.assign(x, estilo); return x; };
  const pie = { font: { name: FUENTE, italic: true, size: 8, color: { argb: 'FF808080' } } };
  poner(1, 1, `Comparativo de stock por ${dim.replaceAll('Nº ', '').toLowerCase()} — ${anioN} vs ${anioO}${filtro ? ` · ${filtro}` : ''}`, { font: { name: FUENTE, bold: true, size: 15, color: { argb: NAVY } } });
  poner(2, 1, `Stock total = Uds. stock + Uds. pendientes. Dif. = ${anioN} − ${anioO}. Verde = más uds., rojo = menos uds.`, pie);

  const FG = 4, FS = 5, F0 = 6;
  const blanco = { name: FUENTE, bold: true, color: { argb: 'FFFFFFFF' } };
  ws.mergeCells(FG, 1, FS, 1);
  poner(FG, 1, dim, { font: blanco, fill: relleno(NAVY), alignment: { horizontal: 'center', vertical: 'middle', wrapText: true }, border: BORDES });
  const bloques = [
    ['Uds. pendientes', [anioN, anioO]], ['Uds. dispuestas', [anioN, anioO]], ['Uds. vendidas', [anioN, anioO]],
    ['Uds. stock', [anioN, anioO]], ['Uds. STOCK TOTAL', [anioN, anioO, 'Dif. uds.', 'Var. %']],
  ];
  let col = 2;
  bloques.forEach(([nombre, subs], b) => {
    const ultimo = b === bloques.length - 1;
    ws.mergeCells(FG, col, FG, col + subs.length - 1);
    poner(FG, col, nombre, { font: blanco, fill: relleno(ultimo ? 'FFC00000' : (b % 2 === 0 ? MEDIO : NAVY)), alignment: { horizontal: 'center', vertical: 'middle' } });
    subs.forEach((s, j) => {
      ws.getCell(FG, col + j).border = BORDES;
      poner(FS, col + j, s, { font: { name: FUENTE, bold: true, size: 9 }, fill: relleno(ultimo ? 'FFF8CBAD' : CLARO), alignment: { horizontal: 'center' }, border: BORDES });
    });
    col += subs.length;
  });
  const ultimaCol = col - 1;

  const linea = (f, etiqueta, vals, { esTotal = false, banda = false } = {}) => {
    [etiqueta, ...vals].forEach((v, j) => {
      const x = poner(f, 1 + j, v === null ? '' : v, { border: BORDES, font: { name: FUENTE, bold: esTotal || j >= 9 }, alignment: { horizontal: 'center' } });
      if (banda && !esTotal) x.fill = relleno(BANDA);
      if (j >= 1) x.numFmt = j === 12 ? '+0.0%;-0.0%;0.0%' : j === 11 ? '+#,##0;-#,##0;0' : '#,##0';
      if ((j === 11 || j === 12) && v) {
        x.font = { name: FUENTE, bold: true, color: { argb: v > 0 ? 'FF006100' : 'FF9C0006' } };
        x.fill = relleno(v > 0 ? 'FFC6EFCE' : 'FFFFC7CE');
      }
    });
    if (esTotal) {
      const m = { style: 'medium', color: { argb: NAVY } };
      for (let c = 1; c <= ultimaCol; c++) ws.getCell(f, c).border = { left: fino, right: fino, top: m, bottom: m };
    }
  };
  claves.forEach((k, i) => linea(F0 + i, k, fila(N.get(k) || cero(), O.get(k) || cero()), { banda: i % 2 === 1 }));
  const ft = F0 + claves.length;
  linea(ft, 'Total', fila(total(N), total(O)), { esTotal: true });

  let nt = ft + 2;
  for (const k of claves) {
    if (!N.has(k)) poner(nt++, 1, `* ${k}: sin datos en ${anioN} (0 uds.)`, pie);
    if (!O.has(k)) poner(nt++, 1, `* ${k}: sin datos en ${anioO} (0 uds.)`, pie);
  }
  const codigos = claves.every(k => Number.isInteger(k));
  ws.getColumn(1).width = codigos ? 10 : Math.max(14, Math.min(40, Math.max(...claves.map(k => String(k).length)) + 2));
  for (let c = 2; c <= ultimaCol; c++) ws.getColumn(c).width = 11;
  ws.getRow(FG).height = 22;
}

const corta = dim => dim.replaceAll('Nº ', '').toLowerCase();
/** Agrupa filas { grupo, n, o } y devuelve los mapas de cada año por grupo. */
function sumarGrupos(filas) {
  const N = new Map(), O = new Map();
  for (const f of filas) {
    if (!N.has(f.grupo)) { N.set(f.grupo, cero()); O.set(f.grupo, cero()); }
    sumar(N.get(f.grupo), f.n); sumar(O.get(f.grupo), f.o);
  }
  return { N, O };
}

export default {
  descripcion: 'Compara dos informes de stock del mismo día de dos años, por tienda, marca, familia o lo que traiga el informe: pendientes, dispuestas, vendidas, stock y stock total (stock + pendientes), con la diferencia en unidades y semáforo verde/rojo.',
  instrucciones: [
    'Saca de Avelon el <b>informe de stock</b> de cada año, a la misma fecha y <b>agrupado igual</b> los dos (por Nº Tienda, Marca, Familia…). La tabla sale por esa columna.',
    'Tienen que venir <code>Uds. Pendts.</code>, <code>Uds. Dispuestas</code>, <code>Uds. Vend.</code> y <code>Uds. Stock.</code>. El resto de columnas da igual.',
    'Pon el <b>año en el nombre</b> de cada archivo (p. ej. «STOCK A 16 SEPTIEMBRE 2026.xlsx»). Si no lo lleva, escríbelo abajo.',
    'Para poder <b>filtrar por zona</b>, saca los dos informes agrupados por <b>Zonas y dentro Nº Tienda</b>. Con eso vale para todo: no hace falta bajar también el de tienda.',
    'Al generar sale un <b>panel para filtrar</b> por una o varias zonas y tiendas, y un botón para descargar solo lo filtrado.',
    'La herramienta comprueba que la suma cuadra con el <b>Total General</b> de cada informe y avisa si no.',
  ],
  entradas: [
    { id: 'nuevo', etiqueta: 'Stock del año actual', ayuda: 'Ej.: STOCK A 16 SEPTIEMBRE 2026.xlsx' },
    { id: 'viejo', etiqueta: 'Stock del año anterior', ayuda: 'Ej.: STOCK A 16 SEPTIEMBRE 2025.xlsx' },
  ],
  opciones: [
    { id: 'anioNuevo', etiqueta: 'Año actual (si no va en el nombre)', tipo: 'texto', ejemplo: 'Ej.: 2026' },
    { id: 'anioViejo', etiqueta: 'Año anterior (si no va en el nombre)', tipo: 'texto', ejemplo: 'Ej.: 2025' },
  ],

  async ejecutar({ archivos, opciones = {}, avisar }) {
    const { nuevo, viejo } = archivos;
    const anioN = String(opciones.anioNuevo || '').trim() || anioDe(nuevo.name);
    const anioO = String(opciones.anioViejo || '').trim() || anioDe(viejo.name);
    if (!anioN || !anioO) throw new Error(`No sé de qué año es «${(anioN ? viejo : nuevo).name}»: el nombre no lleva el año. Escríbelo en su casilla de abajo.`);
    if (anioN === anioO) throw new Error(`Los dos archivos salen como ${anioN}. Revisa que no sean el mismo o escribe los años en las casillas de abajo.`);

    avisar(`Leyendo ${nuevo.name}…`);
    const A = leerInforme(await leerLibro(nuevo, { fechas: false }), nuevo.name);
    avisar(`  ${A.dim}: ${ent(A.datos.size)} filas.`);
    avisar(`Leyendo ${viejo.name}…`);
    const B = leerInforme(await leerLibro(viejo, { fechas: false }), viejo.name);
    avisar(`  ${B.dim}: ${ent(B.datos.size)} filas.`);
    if (normalizar(A.dim) !== normalizar(B.dim)) {
      throw new Error(`Los dos informes no están agrupados igual: «${nuevo.name}» va por ${A.dim} y «${viejo.name}» por ${B.dim}. Saca los dos igual.`);
    }

    const avisos = [];
    for (const [R, a, anio] of [[A, nuevo, anioN], [B, viejo, anioO]]) {
      const s = total(R.datos);
      if (!R.control) avisos.push(`«${a.name}» no trae la fila «Total General»: no se ha podido comprobar que la suma cuadra.`);
      else if (!cuadran(s, R.control)) {
        const mal = CLAVES.filter(k => Math.abs(s[k] - R.control[k]) >= 0.5).map(k => `${NOMBRES[k]} suma ${ent(s[k])} y el informe dice ${ent(R.control[k])}`);
        avisos.unshift(`¡Ojo! ${anio} NO cuadra con el Total General de «${a.name}»: ${mal.join('; ')}. No lo uses sin revisarlo.`);
      }
      if (!R.primeraHoja) avisos.push(`En «${a.name}» se ha usado la hoja «${R.hoja}», que no es la primera.`);
    }
    if (Number(anioN) < Number(anioO)) avisos.push(`El archivo del año actual es de ${anioN} y el del anterior de ${anioO}: puede que estén al revés.`);
    const dN = diaMes(nuevo.name), dO = diaMes(viejo.name);
    if (dN && dO && dN !== dO) avisos.push(`Los informes son de días distintos (${dN} y ${dO}): lo suyo es comparar la misma fecha.`);

    const claves = [...new Set([...A.datos.keys(), ...B.datos.keys()])].sort(ordenar);
    const dimCorta = corta(A.dim), dimGrupo = A.dimGrupo || B.dimGrupo;
    // Grupo (zona) de cada tienda: manda el informe del año actual, para comparar las mismas tiendas en los dos años.
    const conGrupos = !!dimGrupo && (!A.dimGrupo || !!A.grupoDe) && (!B.dimGrupo || !!B.grupoDe);
    const SIN = 'Sin zona';
    const grupoDe = k => (conGrupos ? A.grupoDe?.get(k) ?? B.grupoDe?.get(k) ?? SIN : null);
    const filas = claves.map(k => ({ clave: k, grupo: grupoDe(k), n: A.datos.get(k) || cero(), o: B.datos.get(k) || cero() }));
    if (conGrupos) {
      if (!A.dimGrupo || !B.dimGrupo) avisos.push(`Solo «${(A.dimGrupo ? nuevo : viejo).name}» trae ${corta(dimGrupo)}: se usa para los dos años.`);
      const cambian = claves.filter(k => A.grupoDe?.has(k) && B.grupoDe?.has(k) && A.grupoDe.get(k) !== B.grupoDe.get(k));
      if (cambian.length) avisos.push(`Han cambiado de ${corta(dimGrupo)} y salen con la de ${anioN} en los dos años: ${cambian.map(k => `${k} (de ${B.grupoDe.get(k)} a ${A.grupoDe.get(k)})`).join(', ')}.`);
    }
    const grupos = conGrupos ? [...new Set(filas.map(f => f.grupo))].sort(ordenarGrupos) : [];

    /** Excel con las filas pedidas: hoja por tienda (como la skill) y, si hay zonas, otra por zona. */
    const sacarExcel = async (lista, texto = '') => {
      const libro = nuevoLibro();
      const deFiltro = { filtro: texto, anioN, anioO };
      const enN = lista.filter(f => A.datos.has(f.clave)), enO = lista.filter(f => B.datos.has(f.clave));
      ponerHoja(libro, { ...deFiltro, dim: A.dim, claves: lista.map(f => f.clave), N: new Map(enN.map(f => [f.clave, f.n])), O: new Map(enO.map(f => [f.clave, f.o])) });
      let G = null;
      if (conGrupos) G = sumarGrupos(lista);
      else if (A.dimGrupo && B.dimGrupo && lista.length === filas.length) G = { N: A.porGrupo, O: B.porGrupo };
      if (G) ponerHoja(libro, { ...deFiltro, nombreHoja: nombreArchivo(`Por ${corta(dimGrupo)}`).slice(0, 31), dim: dimGrupo, claves: [...new Set([...G.N.keys(), ...G.O.keys()])].sort(ordenarGrupos), ...G });
      return {
        nombre: nombreArchivo(`Comparativo stock por ${dimCorta} ${dN ? dN + ' ' : ''}${anioN} vs ${anioO}${texto ? ' - ' + texto : ''}`) + '.xlsx',
        blob: await libroABlob(libro),
      };
    };
    avisar('Montando el Excel…');
    const { nombre, blob } = await sacarExcel(filas);

    const TN = total(A.datos), TO = total(B.datos), dif = stockTotal(TN) - stockTotal(TO);
    const difs = claves.map(k => ({ k, d: stockTotal(A.datos.get(k) || cero()) - stockTotal(B.datos.get(k) || cero()) }));
    const bajan = difs.filter(x => x.d < 0).sort((a, b) => a.d - b.d), suben = difs.filter(x => x.d > 0).sort((a, b) => b.d - a.d);
    const lista = l => l.slice(0, 5).map(x => `${esc(x.k)} (${signo(x.d)})`).join(', ') || '—';
    const cuadraTxt = R => !R.control ? 'Sin Total General' : cuadran(total(R.datos), R.control) ? 'Sí' : '<b>NO</b>';
    const tr = (anio, T, R) => `<tr><td>${esc(anio)}</td><td class="num">${ent(T.pend)}</td><td class="num">${ent(T.disp)}</td><td class="num">${ent(T.vend)}</td>
      <td class="num">${ent(T.stock)}</td><td class="num"><b>${ent(stockTotal(T))}</b></td><td>${cuadraTxt(R)}</td></tr>`;
    const pct = stockTotal(TO) ? ` (${(dif / stockTotal(TO) * 100).toLocaleString('es-ES', { maximumFractionDigits: 1, signDisplay: 'exceptZero' })} %)` : '';
    return {
      mensaje: `Comparativo por ${dimCorta} listo: ${ent(claves.length)} filas · stock total ${ent(stockTotal(TN))} uds. en ${anioN} y ${ent(stockTotal(TO))} en ${anioO} · ${signo(dif)} uds.${pct}`,
      avisos,
      descargas: [{ nombre, blob }],
      panel: crearPanel({ filas, grupos, dim: A.dim, dimGrupo, anioN, anioO, fila, sumar, cero, excel: ({ filas: l, texto }) => sacarExcel(l, texto) }),
      resumenHtml: `<table><thead><tr><th>Año</th><th class="num">Pendientes</th><th class="num">Dispuestas</th><th class="num">Vendidas</th>
        <th class="num">Stock</th><th class="num">Stock total</th><th>¿Cuadra?</th></tr></thead><tbody>${tr(anioN, TN, A)}${tr(anioO, TO, B)}</tbody></table>
        <p><b>${ent(bajan.length)}</b> bajan y <b>${ent(suben.length)}</b> suben.<br>Mayores caídas: ${lista(bajan)}.<br>Mayores subidas: ${lista(suben)}.</p>`,
    };
  },
};
