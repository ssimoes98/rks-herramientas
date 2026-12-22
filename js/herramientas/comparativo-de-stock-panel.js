// Panel interactivo del comparativo de stock: filtra por una o varias zonas y por una o varias tiendas
// (o marcas, familias…, según lo que traiga el informe) y descarga en Excel lo que se está viendo.

const sinTildes = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const ent = n => Math.round(n).toLocaleString('es-ES', { useGrouping: 'always' });
const signo = n => (n > 0 ? '+' : '') + ent(n);
const pct = v => (v === null ? '' : (v * 100).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' }) + ' %');

/**
 * Selector múltiple. Si todos los valores llevan un número («7», «Zona 4») se puede escribir la lista
 * («7, 35, 120»); si son textos (marcas, familias), lo que se escribe busca en la lista.
 */
function selector(el, { titulo, claves, ejemplo, alCambiar }) {
  const numeros = claves.map(k => (String(k).match(/\d+/g) || []));
  const conNumero = numeros.every(n => n.length === 1) && new Set(numeros.map(n => +n[0])).size === claves.length;
  const porNumero = new Map(conNumero ? claves.map((k, i) => [+numeros[i][0], k]) : []);
  const elegidas = new Set();
  const nota = el('span', { class: 'panel-nota', role: 'status' });
  const botones = new Map(claves.map(k => [k, el('button', {
    type: 'button', class: 'ficha', 'aria-pressed': 'false',
    onclick: () => { if (!elegidas.delete(k)) elegidas.add(k); if (conNumero) escribir(); nota.textContent = ''; pintar(); alCambiar(); },
  }, String(k))]));
  const caja = el('input', {
    type: conNumero ? 'text' : 'search', placeholder: conNumero ? ejemplo : 'Buscar en la lista…', 'aria-label': titulo, oninput: leer,
  });
  const escribir = () => { caja.value = claves.filter(k => elegidas.has(k)).map(k => String(k).match(/\d+/)[0]).join(', '); };
  const pintar = () => botones.forEach((b, k) => b.setAttribute('aria-pressed', String(elegidas.has(k))));
  function leer() {
    if (!conNumero) {
      const t = sinTildes(caja.value);
      botones.forEach((b, k) => { b.hidden = !!t && !sinTildes(k).includes(t); });
      return;
    }
    const pedidos = [...new Set((caja.value.match(/\d+/g) || []).map(Number))];
    elegidas.clear();
    pedidos.forEach(n => { if (porNumero.has(n)) elegidas.add(porNumero.get(n)); });
    const faltan = pedidos.filter(n => !porNumero.has(n));
    nota.textContent = faltan.length ? `No está en los informes: ${faltan.join(', ')}` : '';
    pintar();
    alCambiar();
  }
  return {
    elegidas,
    limpiar() { elegidas.clear(); caja.value = ''; nota.textContent = ''; botones.forEach(b => { b.hidden = false; }); pintar(); },
    nodo: el('div', { class: 'panel-filtro' }, el('strong', {}, titulo), caja, nota, el('div', { class: 'fichas' }, [...botones.values()])),
  };
}

/**
 * `filas`: [{ clave, grupo, n, o }] ya ordenadas (grupo = zona, o null si el informe no la trae).
 * `grupos`: zonas ordenadas. `fila(n, o)` devuelve las 12 columnas; `sumar` y `cero`, las del comparativo.
 * `excel({ filas, texto })` devuelve { nombre, blob } con las filas que se le pasan.
 */
export function crearPanel({ filas, grupos, dim, dimGrupo, anioN, anioO, fila, sumar, cero, excel }) {
  return ({ el, descargar }) => {
    const titulo = d => (/^zonas?$/i.test(d) ? 'Zonas' : d);
    const plural = n => (/tienda/i.test(dim) ? (n === 1 ? 'tienda' : 'tiendas') : (n === 1 ? 'fila' : 'filas'));
    const porGrupo = grupos.length ? selector(el, { titulo: titulo(dimGrupo), claves: grupos, ejemplo: 'Ej.: 4, 7', alCambiar: pintar }) : null;
    const porClave = selector(el, { titulo: dim, claves: filas.map(f => f.clave), ejemplo: 'Ej.: 7, 35, 120', alCambiar: pintar });
    const soloGrupos = porGrupo ? el('input', { type: 'checkbox', onchange: pintar }) : null;
    const resumen = el('div', { class: 'cifras' });
    const tabla = el('div', { class: 'tabla-scroll panel-tabla', tabindex: '0', role: 'region', 'aria-label': 'Tabla filtrada' });
    const error = el('div');
    const boton = el('button', { type: 'button', class: 'boton', onclick: bajar }, 'Descargar Excel de lo filtrado');
    const total = l => l.reduce((t, f) => ({ n: sumar(t.n, f.n), o: sumar(t.o, f.o) }), { n: cero(), o: cero() });

    /** Lo elegido se suma: las tiendas de las zonas marcadas más las tiendas sueltas. Sin nada elegido, todo. */
    function visibles() {
      const g = porGrupo?.elegidas, k = porClave.elegidas;
      return !g?.size && !k.size ? filas : filas.filter(f => g?.has(f.grupo) || k.has(f.clave));
    }
    function tr(etiqueta, { n, o }, clase) {
      return el('tr', { class: clase }, el('th', { scope: 'row' }, etiqueta), fila(n, o).map((v, i) => {
        const color = i >= 10 && v ? (v > 0 ? ' sube' : ' baja') : '';
        return el('td', { class: `num${i >= 8 ? ' fuerte' : ''}${color}` }, i === 11 ? pct(v) : i === 10 ? signo(v) : ent(v));
      }));
    }
    function pintar() {
      const lista = visibles(), t = total(lista), v = fila(t.n, t.o);
      const cifra = (nombre, valor, clase = '') => el('div', { class: 'cifra' }, el('span', {}, nombre), el('strong', { class: clase }, valor));
      const tono = v[10] > 0 ? 'sube' : v[10] < 0 ? 'baja' : '';
      resumen.replaceChildren(
        cifra(lista.length === filas.length ? 'Se ve todo' : 'Filtrado', `${ent(lista.length)} ${plural(lista.length)}`),
        cifra(`Stock total ${anioN}`, ent(v[8])), cifra(`Stock total ${anioO}`, ent(v[9])),
        cifra('Diferencia', `${signo(v[10])} uds.`, tono), cifra('Variación', pct(v[11]) || '—', tono));

      const cuerpo = [];
      if (porGrupo) {
        for (const g of grupos) {
          const suyas = lista.filter(f => f.grupo === g);
          if (!suyas.length) continue;
          const todas = filas.filter(f => f.grupo === g).length;
          const cuantas = suyas.length === todas ? `${todas}` : `${suyas.length} de ${todas}`;
          cuerpo.push(tr(`${g} (${cuantas} ${plural(todas)})`, total(suyas), 'grupo-fila'));
          if (!soloGrupos.checked) cuerpo.push(...suyas.map(f => tr(String(f.clave), f)));
        }
      } else cuerpo.push(...lista.map(f => tr(String(f.clave), f)));
      cuerpo.push(tr('Total', t, 'total-fila'));

      const bloques = [['Uds. pendientes', 2], ['Uds. dispuestas', 2], ['Uds. vendidas', 2], ['Uds. stock', 2], ['Uds. STOCK TOTAL', 4]];
      tabla.replaceChildren(el('table', {},
        el('thead', {},
          el('tr', {}, el('th', { rowspan: 2, scope: 'col' }, porGrupo ? `${titulo(dimGrupo)} / ${dim}` : dim), bloques.map(([b, c]) => el('th', { colspan: c, scope: 'colgroup' }, b))),
          el('tr', {}, bloques.flatMap(([, c]) => [anioN, anioO, 'Dif. uds.', 'Var. %'].slice(0, c).map(x => el('th', { class: 'num', scope: 'col' }, x))))),
        el('tbody', {}, cuerpo)));
      error.replaceChildren();
    }
    function textoFiltro() {
      const partes = [...grupos.filter(g => porGrupo.elegidas.has(g)).map(String),
        ...filas.filter(f => porClave.elegidas.has(f.clave)).map(f => (/tienda/i.test(dim) ? `T${f.clave}` : String(f.clave)))];
      if (!partes.length) return '';
      return partes.length <= 6 ? partes.join(', ') : `${visibles().length} ${plural(2)}`;
    }
    async function bajar() {
      boton.disabled = true;
      try {
        const { nombre, blob } = await excel({ filas: visibles(), texto: textoFiltro() });
        descargar(blob, nombre);
      } catch (e) {
        console.error(e);
        error.replaceChildren(el('div', { class: 'mensaje error' }, `No se ha podido sacar el Excel: ${e.message}`));
      } finally { boton.disabled = false; }
    }

    const nodo = el('section', { class: 'panel' },
      el('h2', {}, 'Panel para filtrar'),
      el('p', { class: 'panel-ayuda' }, porGrupo
        ? 'Elige una o varias zonas y salen todas sus tiendas. También puedes añadir tiendas sueltas: se suman a las zonas marcadas. Sin nada elegido, sale todo.'
        : 'Escribe o pulsa uno o varios valores. Sin nada elegido, sale todo.'),
      el('div', { class: 'panel-filtros' }, porGrupo?.nodo, porClave.nodo),
      el('div', { class: 'acciones' }, boton,
        el('button', { type: 'button', class: 'boton secundario', onclick: () => { porGrupo?.limpiar(); porClave.limpiar(); pintar(); } }, 'Quitar filtros'),
        soloGrupos ? el('label', { class: 'opcion check' }, soloGrupos, el('span', {}, 'Ver solo el total de cada zona')) : null),
      error, resumen, tabla);
    pintar();
    return nodo;
  };
}
