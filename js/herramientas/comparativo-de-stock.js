// Comparativo de stock: dos informes de stock de Avelon (temporada actual y anterior) con filtros de regional, zona,
// tienda, familia, marca y sección. Cálculo de la skill «comparativo-de-stock» con el diseño del «comparable interactivo».
import { leerLibro, normalizar, nombreArchivo } from '../comun/excel.js';
import { METRICAS, NOMBRES, leerInforme, crearModelo, calcular, columnas, temporadaDe, anioTemporada, anioDe, diaMes } from './comparativo-de-stock-modelo.js';
import { excelInteractivo } from './comparativo-de-stock-excel.js';
import { crearPanel } from './comparativo-de-stock-panel.js';
import { REGIONALES } from './datos/zonas-tiendas.js';

const ent = n => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
const signo = n => (n > 0 ? '+' : '') + ent(n);
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

// El nombre de cada regional se guarda solo en el navegador de quien lo escribe (el código de la web es público).
const MEMORIA = 'rks-stock-regional-';
const recordar = (i, v) => { try { if (v) localStorage.setItem(MEMORIA + i, v); else localStorage.removeItem(MEMORIA + i); } catch { /* sin memoria */ } };
const recordado = i => { try { return localStorage.getItem(MEMORIA + i) || ''; } catch { return ''; } };

export default {
  descripcion: 'Compara el stock de dos temporadas con filtros de regional, zona, tienda, familia, marca y sección: pendientes, dispuestas, vendidas, stock y stock total (stock + pendientes). Sale un panel para usar aquí mismo y un Excel interactivo de una sola hoja.',
  instrucciones: [
    'Saca de Avelon el <b>informe de stock</b> de cada temporada, con los mismos niveles los dos.',
    'Pon la <b>temporada en el nombre</b> de cada archivo: «V27 A FECHA.xlsx», «V26 A FECHA.xlsx». De ahí salen los títulos.',
    'Con <b>Zonas › Nº Tienda</b> puedes filtrar por regional, zona y tienda. Para filtrar también por familia, marca y sección, sácalo por <b>Nº Tienda › Familia › Marca › Sección</b> (con Zonas delante, si puedes).',
    'Tienen que venir <code>Uds. Pendts.</code>, <code>Uds. Dispuestas</code>, <code>Uds. Vend.</code> y <code>Uds. Stock.</code>. El resto de columnas da igual.',
    'La herramienta comprueba que la suma cuadra con el <b>Total General</b> de cada informe y avisa si no.',
  ],
  entradas: [
    { id: 'nuevo', etiqueta: 'Stock de la temporada actual', ayuda: 'Ej.: V27 A FECHA.xlsx' },
    { id: 'viejo', etiqueta: 'Stock de la temporada anterior', ayuda: 'Ej.: V26 A FECHA.xlsx' },
  ],
  opciones: [
    { id: 'tempNueva', etiqueta: 'Temporada actual (si no va en el nombre)', tipo: 'texto', ejemplo: 'Ej.: V27' },
    { id: 'tempVieja', etiqueta: 'Temporada anterior (si no va en el nombre)', tipo: 'texto', ejemplo: 'Ej.: V26' },
    ...REGIONALES.map((z, i) => ({ id: `regional${i}`, etiqueta: `Regional de las zonas ${z.join(', ')}`, tipo: 'texto', ejemplo: 'Nombre (se recuerda en este navegador)', defecto: recordado(i) })),
  ],

  async ejecutar({ archivos, opciones = {}, avisar }) {
    const { nuevo, viejo } = archivos;
    const temporada = (escrita, a) => String(escrita || '').trim().toUpperCase() || temporadaDe(a.name) || anioDe(a.name);
    const act = temporada(opciones.tempNueva, nuevo), ant = temporada(opciones.tempVieja, viejo);
    if (!act || !ant) throw new Error(`No sé de qué temporada es «${(act ? viejo : nuevo).name}»: el nombre no la lleva. Escríbela en su casilla de abajo.`);
    if (act === ant) throw new Error(`Los dos archivos salen como ${act}. Revisa que no sean el mismo o escribe las temporadas en las casillas de abajo.`);
    const regionales = REGIONALES.map((_, i) => String(opciones[`regional${i}`] || '').trim());
    regionales.forEach((v, i) => recordar(i, v));

    const leer = async a => {
      avisar(`Leyendo ${a.name}…`);
      const R = leerInforme(await leerLibro(a, { fechas: false }), a.name);
      avisar(`  ${R.dims.map(d => d.titulo).join(' › ')}: ${ent(R.lineas.length)} líneas.`);
      return R;
    };
    const N = await leer(nuevo), O = await leer(viejo);
    const niveles = R => R.dims.map(d => d.titulo).join(' › ');
    if (normalizar(niveles(N)) !== normalizar(niveles(O))) {
      throw new Error(`Los dos informes no están agrupados igual: «${nuevo.name}» va por ${niveles(N)} y «${viejo.name}» por ${niveles(O)}. Saca los dos igual.`);
    }

    const avisos = [], totales = new Map();
    for (const [R, a, t] of [[N, nuevo, act], [O, viejo, ant]]) {
      const s = [0, 1, 2, 3].map(i => R.lineas.reduce((x, l) => x + l.v[i], 0));
      const mal = R.control ? METRICAS.map((k, i) => i).filter(i => Math.abs(s[i] - R.control[i]) >= 0.5) : [];
      totales.set(R, { s, cuadra: !R.control ? 'Sin Total General' : mal.length ? '<b>NO</b>' : 'Sí' });
      if (!R.control) avisos.push(`«${a.name}» no trae la fila «Total General»: no se ha podido comprobar que la suma cuadra.`);
      if (mal.length) avisos.unshift(`¡Ojo! ${t} NO cuadra con el Total General de «${a.name}»: ${mal.map(i => `${NOMBRES[METRICAS[i]]} suma ${ent(s[i])} y el informe dice ${ent(R.control[i])}`).join('; ')}. No lo uses sin revisarlo.`);
      if (!R.primeraHoja) avisos.push(`En «${a.name}» se ha usado la hoja «${R.hoja}», que no es la primera.`);
    }
    if (anioTemporada(act) < anioTemporada(ant)) avisos.push(`La temporada actual es ${act} y la anterior ${ant}: puede que los archivos estén al revés.`);
    const dN = diaMes(nuevo.name), dO = diaMes(viejo.name);
    if (dN && dO && dN !== dO) avisos.push(`Los informes son de días distintos (${dN} y ${dO}): lo suyo es comparar la misma fecha.`);

    const modelo = crearModelo(O, N, { regionales });
    avisos.push(...modelo.avisos);
    const subtitulo = `${dN && dN === dO ? `Stock a ${dN} · ` : ''}Uds. según Avelon · Stock total = stock + pendientes · %V/C = vendidas / dispuestas`;
    const nombreBase = nombreArchivo(`Comparativo stock ${act} vs ${ant}${dN ? ` ${dN}` : ''}`);
    const excel = async (sel, vista) => ({ nombre: `${nombreBase}.xlsx`, blob: await excelInteractivo(modelo, { ant, act, subtitulo, sel, vista }) });
    avisar('Montando el Excel interactivo…');
    const descarga = await excel({}, modelo.inicial);

    const { total, items } = calcular(modelo, {}, modelo.inicial);
    const T = columnas(total);
    const detalle = items.filter(it => it.tipo !== 'g').map(it => ({ k: it.etiqueta, d: columnas(it.s)[10] }));
    const bajan = detalle.filter(x => x.d < 0).sort((a, b) => a.d - b.d), suben = detalle.filter(x => x.d > 0).sort((a, b) => b.d - a.d);
    const lista = l => l.slice(0, 5).map(x => `${esc(x.k)} (${signo(x.d)})`).join(', ') || '—';
    const tr = (t, R) => { const { s, cuadra } = totales.get(R); return `<tr><td>${esc(t)}</td>${s.map(x => `<td class="num">${ent(x)}</td>`).join('')}<td class="num"><b>${ent(s[0] + s[3])}</b></td><td>${cuadra}</td></tr>`; };
    const pct = T[11] === null ? '' : ` (${(T[11] * 100).toLocaleString('es-ES', { maximumFractionDigits: 1, signDisplay: 'exceptZero' })} %)`;
    return {
      mensaje: `${act} vs ${ant} · stock total ${ent(T[9])} uds. en ${act} y ${ent(T[8])} en ${ant} · ${signo(T[10])} uds.${pct}`,
      avisos,
      descargas: [descarga],
      panel: crearPanel({ modelo, ant, act, subtitulo, excel }),
      resumenHtml: `<table><thead><tr><th>Temporada</th><th class="num">Pendientes</th><th class="num">Dispuestas</th><th class="num">Vendidas</th>
        <th class="num">Stock</th><th class="num">Stock total</th><th>¿Cuadra con Avelon?</th></tr></thead><tbody>${tr(act, N)}${tr(ant, O)}</tbody></table>
        <p><b>${ent(bajan.length)}</b> bajan y <b>${ent(suben.length)}</b> suben.<br>Mayores caídas: ${lista(bajan)}.<br>Mayores subidas: ${lista(suben)}.</p>`,
    };
  },
};
