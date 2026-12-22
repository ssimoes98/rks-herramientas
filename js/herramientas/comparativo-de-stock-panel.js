// Panel interactivo del comparativo de stock, con el diseño del «comparable interactivo» de RKS: seis filtros en los que
// se pueden marcar varios valores a la vez, tarjetas y una sola tabla.
import { calcular, columnas, disponibles, nombreTienda } from './comparativo-de-stock-modelo.js';
import { repartoFiltros } from './comparativo-de-stock-excel.js';

const sinTildes = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const ent = n => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
const uds = n => (n === null ? '' : Math.round(n) === 0 ? '-' : ent(n));
const signo = n => (n > 0 ? '+' : '') + ent(n);
const dec = (v, sg) => v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: sg ? 'exceptZero' : 'auto' });
const pct = (v, sg = false) => (v === null ? '' : `${dec(v * 100, sg)} %`);
const pp = v => (v === null ? '' : `${dec(v, true)} pp`);
const FORMATO = [...Array(10).fill(uds), signo, v => pct(v, true), v => pct(v), v => pct(v), pp];
const SEMAFORO = new Set([10, 11, 14]), INICIO = new Set([0, 2, 4, 6, 8, 12]);
const PLURAL = { regional: 'regionales', zona: 'zonas', tienda: 'tiendas', familia: 'familias', marca: 'marcas', seccion: 'secciones' };
const tono = v => (v > 0 ? ' sube' : v < 0 ? ' baja' : '');

export function crearPanel({ modelo, ant, act, subtitulo, excel }) {
  return ({ el, descargar }) => {
    const sel = Object.fromEntries(modelo.dims.map(d => [d.id, new Set()]));
    let vista = modelo.inicial;
    const etiqueta = (d, n) => (d.id === 'tienda' ? nombreTienda(d.valores[n]) : d.valores[n]);

    // ---------- filtros ----------
    const filtros = repartoFiltros(modelo.dims).map(d => (d.id ? filtro(d) : { nodo: el('div', { class: 'cmp-filtro' },
      el('span', { class: 'cmp-etiqueta' }, d.titulo), el('button', { type: 'button', class: 'cmp-celda vacia', disabled: true }, 'No viene en el informe')) }));
    function filtro(d) {
      const id = `cmp-${d.id.replace(/\W/g, '_')}`;
      const boton = el('button', { type: 'button', class: 'cmp-celda', 'aria-expanded': 'false', 'aria-controls': id, onclick: () => abrir(!caja.classList.contains('abierta')) });
      const buscar = el('input', { type: 'search', placeholder: d.id === 'tienda' ? 'Busca, o escribe varias: 7, 35, 401' : 'Buscar…', 'aria-label': `Buscar en ${d.titulo}`, oninput: listar, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); marcarBuscadas(); } } });
      const lista = el('div', { class: 'cmp-lista' });
      const caja = el('div', { class: 'cmp-desplegable', id, role: 'group', 'aria-label': d.titulo }, buscar,
        el('div', { class: 'cmp-acciones' },
          el('button', { type: 'button', onclick: marcarBuscadas }, 'Marcar las que se ven'),
          el('button', { type: 'button', onclick: () => { sel[d.id].clear(); buscar.value = ''; cambio(); } }, 'TODAS')), lista);
      const nodo = el('div', { class: 'cmp-filtro' }, el('span', { class: 'cmp-etiqueta' }, d.titulo), boton, caja);
      nodo.addEventListener('keydown', e => { if (e.key === 'Escape') { abrir(false); boton.focus(); } });
      let visibles = [];
      function abrir(si) {
        filtros.forEach(x => x.cerrar?.());
        if (!si) return;
        caja.classList.add('abierta'); boton.setAttribute('aria-expanded', 'true'); buscar.value = ''; listar(); buscar.focus();
      }
      /** «7, 35, 401» busca esas tiendas o zonas exactas; cualquier otro texto, lo que lo contenga. */
      function coincide() {
        const t = sinTildes(buscar.value);
        if (!t) return () => true;
        const partes = t.split(/[,;]+/).map(x => x.trim()).filter(Boolean);
        if ((d.id === 'tienda' || d.id === 'zona') && partes.length && partes.every(x => /^(t|z|zona)? ?\d+$/.test(x))) {
          const nums = new Set(partes.map(x => +x.match(/\d+/)[0]));
          return n => nums.has(+(d.valores[n].match(/\d+/) || [NaN])[0]);
        }
        return n => sinTildes(etiqueta(d, n)).includes(t);
      }
      function listar() {
        const ok = coincide();
        visibles = disponibles(modelo, sel, d.id).filter(ok);
        lista.replaceChildren(...visibles.map(n => el('label', {}, el('input', { type: 'checkbox', checked: sel[d.id].has(n), onchange: e => {
          if (e.target.checked) sel[d.id].add(n); else sel[d.id].delete(n);
          cambio(d.id);
        } }), el('span', {}, etiqueta(d, n)))));
        if (!visibles.length) lista.append(el('p', { class: 'cmp-nada' }, 'Nada con ese texto.'));
      }
      function marcarBuscadas() { visibles.forEach(n => sel[d.id].add(n)); cambio(); }
      return {
        nodo, dentro: x => nodo.contains(x),
        cerrar() { caja.classList.remove('abierta'); boton.setAttribute('aria-expanded', 'false'); },
        refrescar(origen) {
          const s = [...sel[d.id]].sort((a, b) => a - b).map(n => d.valores[n]);
          boton.textContent = !s.length ? 'TODAS' : s.join(', ').length <= 22 ? s.join(', ') : `${s.length} ${PLURAL[d.id] || 'elegidas'}`;
          boton.title = s.join(', ');
          boton.classList.toggle('activa', s.length > 0);
          if (caja.classList.contains('abierta') && origen !== d.id) listar();
        },
      };
    }

    // ---------- vista, tarjetas y tabla ----------
    const botonesVista = modelo.vistas.map(v => el('button', { type: 'button', onclick: () => { vista = v.id; pintar(); } }, v.titulo));
    const tarjetas = el('div', { class: 'cmp-tarjetas' });
    const tabla = el('div', { class: 'cmp-tabla', tabindex: '0', role: 'region', 'aria-label': 'Comparativo de stock' });
    const estado = el('span', { class: 'cmp-estado', role: 'status' });
    const boton = el('button', { type: 'button', class: 'boton', onclick: bajar }, 'Descargar Excel interactivo');

    function cambio(origen) {
      // Al cambiar regional o zona se quitan las zonas y tiendas marcadas que ya no caben.
      for (const id of ['zona', 'tienda']) {
        if (!sel[id]?.size) continue;
        const ok = new Set(disponibles(modelo, sel, id));
        for (const n of [...sel[id]]) if (!ok.has(n)) sel[id].delete(n);
      }
      filtros.forEach(x => x.refrescar?.(origen));
      pintar();
    }
    function tarjeta(titulo, a, n, esPct) {
      const dif = esPct ? (a === null || n === null ? null : (n - a) * 100) : n - a, v = a > 0 && n !== null ? n / a - 1 : null;
      const color = esPct || titulo === 'STOCK TOTAL' ? tono(dif) : '';
      const ver = x => (esPct ? pct(x) : ent(x));
      return el('div', { class: 'cmp-tarjeta' }, el('h3', {}, titulo), el('strong', {}, n === null ? '—' : ver(n)),
        el('dl', {}, el('dt', {}, ant), el('dd', {}, a === null ? '—' : ver(a)),
          el('dt', {}, 'Dif.'), el('dd', { class: color }, dif === null ? '—' : esPct ? pp(dif) : signo(dif)),
          el('dt', {}, 'Var.'), el('dd', { class: color }, v === null ? '—' : pct(v, true))));
    }
    const fila = (it, clase) => el('tr', { class: clase }, el('th', { scope: 'row' }, it.etiqueta), columnas(it.s).map((v, i) =>
      el('td', { class: `${INICIO.has(i) ? 'ini' : ''}${i === 8 || i === 9 ? ' fuerte' : ''}${SEMAFORO.has(i) && v ? tono(v) : ''}` }, FORMATO[i](v))));
    function pintar() {
      const { vista: v, total, items } = calcular(modelo, sel, vista);
      const T = columnas(total);
      botonesVista.forEach((b, i) => b.setAttribute('aria-pressed', String(modelo.vistas[i].id === vista)));
      tarjetas.replaceChildren(tarjeta('STOCK TOTAL', T[8], T[9]), tarjeta('STOCK EN TIENDA', T[6], T[7]), tarjeta('UDS. PENDIENTES', T[0], T[1]),
        tarjeta('UDS. VENDIDAS', T[4], T[5]), tarjeta('% V/C', T[12], T[13], true));
      const grupos = [['PENDIENTES', 2], ['DISPUESTAS', 2], ['VENDIDAS', 2], ['STOCK', 2], ['STOCK TOTAL', 4], ['% V/C', 3]];
      tabla.replaceChildren(items.length ? el('table', {},
        el('thead', {}, el('tr', {}, el('th', { rowspan: 2, scope: 'col' }, v.cabecera), grupos.map(([g, c]) => el('th', { colspan: c, scope: 'colgroup' }, g))),
          el('tr', {}, grupos.flatMap(([, c]) => [ant, act, ...(c === 4 ? ['Dif. uds.', 'Var. %'] : c === 3 ? ['Dif. pp'] : [])].map(x => el('th', { scope: 'col' }, x)))),
          fila({ etiqueta: 'TOTAL', s: total }, 'cmp-total')),
        el('tbody', {}, items.map(it => fila(it, it.tipo === 'g' ? 'cmp-grupo' : it.tipo === 'h' ? 'cmp-hija' : '')))) : el('p', { class: 'cmp-nada' }, 'No hay datos con estos filtros.'));
      const tiendas = items.filter(it => it.tipo === 'h').length;
      estado.textContent = tiendas ? `Se ven ${ent(tiendas)} ${tiendas === 1 ? 'tienda' : 'tiendas'} de ${ent(items.length - tiendas)} ${items.length - tiendas === 1 ? 'zona' : 'zonas'}` : `Se ven ${ent(items.length)} filas`;
    }
    async function bajar() {
      boton.disabled = true;
      const antes = estado.textContent;
      estado.textContent = 'Preparando el Excel…';
      await new Promise(r => setTimeout(r, 30));
      try {
        const { nombre, blob } = await excel(sel, vista);
        descargar(blob, nombre);
        estado.textContent = antes;
      } catch (e) {
        console.error(e);
        estado.textContent = `No se ha podido sacar el Excel: ${e.message}`;
      } finally { boton.disabled = false; }
    }

    const nodo = el('section', { class: 'cmp' },
      el('header', { class: 'cmp-banda' },
        el('h2', {}, `COMPARATIVO DE STOCK · ${act} vs ${ant} · RKS`),
        el('div', {}, el('p', {}, subtitulo),
          el('div', { class: 'cmp-temporadas' }, el('span', {}, 'Temporada anterior'), el('b', {}, ant), el('span', {}, 'Temporada actual'), el('b', {}, act)))),
      el('div', { class: 'cmp-filtros' }, filtros.map(x => x.nodo)),
      el('div', { class: 'cmp-barra' },
        el('div', { class: 'cmp-vistas', role: 'group', 'aria-label': 'Ver tabla por' }, el('span', { class: 'cmp-etiqueta' }, 'VER TABLA POR'), botonesVista),
        el('div', { class: 'cmp-botones' }, estado,
          el('button', { type: 'button', class: 'boton secundario', onclick: () => { Object.values(sel).forEach(s => s.clear()); cambio(); } }, 'Quitar filtros'), boton)),
      tarjetas, tabla);
    const fuera = e => {
      if (!nodo.isConnected) { document.removeEventListener('pointerdown', fuera); return; }
      filtros.forEach(x => { if (x.dentro && !x.dentro(e.target)) x.cerrar(); });
    };
    document.addEventListener('pointerdown', fuera);
    cambio();
    return nodo;
  };
}
