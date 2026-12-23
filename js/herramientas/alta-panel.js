// Pantalla de revisión del alta: una ficha por modelo, con sus colores, antes de generar el XML.
import { SECCIONES, FAMILIAS, TACONES, MATERIALES, CORTES, PERIODOS, CATEGORIAS, SUBTEMPORADAS, COLORES, NA, norm, sinSignos, periodoDe, claseDe, taconDe, corteDe, pvp95, marcaPara } from './alta-reglas.js';
import { claveModelo, tallasYEan, validar } from './alta-cruce.js';
import { CAMPOS } from './alta-lector.js';
import { generar, sinPrecio } from './alta-salida.js';

const POR_PAGINA = 25;
const limpio = s => s.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
const corto = v => (v === NA ? '(sin asignar)' : String(v).trim());
const CAMPOS_MODELO = [['Marca', 'Marca'], ['Seccion', 'Sección'], ['Familia', 'Familia'], ['Tacon', 'Tacón'], ['Corte', 'Corte'], ['Categoria', 'Categoría'], ['Periodo', 'Periodo'], ['Subtemporada', 'Subtemporada']];

function lienzo(ancho, alto) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(ancho, alto);
  return Object.assign(document.createElement('canvas'), { width: ancho, height: alto });
}
const aJpg = c => (c.convertToBlob ? c.convertToBlob({ type: 'image/jpeg', quality: 0.88 }) : new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.88)));

/** Deja la foto en JPG, con fondo blanco, como mucho a `max` píxeles y volteada si hace falta. */
export async function prepararFoto(blob, { voltear = false, max = 1000 } = {}) {
  const img = await createImageBitmap(blob);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  // Lienzo fuera de pantalla: el normal se frena si la pestaña está en segundo plano
  const c = lienzo(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  if (voltear) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(img, 0, 0, c.width, c.height);
  img.close?.();
  const j = await aJpg(c);
  return { datos: new Uint8Array(await j.arrayBuffer()), ancho: c.width, alto: c.height };
}

export function panelAlta(estado) {
  return ({ el, descargar }) => {
    const { ref, op } = estado;
    const medias = a => !!ref.fichas.get(a.Marca)?.h;
    const ver = { filtro: 'todos', texto: '', pagina: 0 };
    let bloqueos = new Map(), cambios = false;
    const urls = new Map();
    const valoresDe = c => ({ Marca: ref.marcas, Seccion: SECCIONES, Familia: FAMILIAS, Tacon: TACONES, Corte: CORTES, Categoria: CATEGORIAS, Periodo: PERIODOS, Subtemporada: SUBTEMPORADAS, Material: MATERIALES, Color: COLORES }[c]);

    const raiz = el('section', { class: 'alta' });
    const resumen = el('div', { class: 'alta-resumen' });
    const lista = el('div', { class: 'alta-lista' });
    const paginas = el('div', { class: 'alta-paginas' });
    const pie = el('div', { class: 'panel' });

    function selector(valor, campo, alCambiar, extra = {}) {
      const vs = valoresDe(campo);
      const s = el('select', { ...extra, onchange: e => alCambiar(e.target.value) },
        valor ? null : el('option', { value: '' }, '— elegir —'),
        valor && !vs.includes(valor) ? el('option', { value: valor }, corto(valor)) : null,
        vs.map(v => el('option', { value: v }, corto(v))));
      s.value = valor || '';
      s.classList.toggle('falta', !valor);
      return s;
    }
    const grupos = () => {
      const g = new Map();
      for (const a of estado.arts) { const k = claveModelo(a); if (!g.has(k)) g.set(k, []); g.get(k).push(a); }
      return [...g.values()];
    };
    const problema = a => a.incluir && (bloqueos.has(a) || !a.foto || sinPrecio(a));
    const filtros = {
      todos: () => true, incluidos: a => a.incluir, pendientes: a => a.incluir && !a.revisado, fallos: problema,
      sinfoto: a => a.incluir && (!a.foto || a.foto.otroColor), avisos: a => a.incluir && a.Nota.length > 0, fuera: a => !a.incluir,
    };
    const visibles = () => {
      const t = norm(ver.texto);
      return grupos().filter(l => l.some(filtros[ver.filtro]) && (!t || l.some(a => norm(`${a.Style}${a.Color}${a.Descr}${a.Seccion}${a.tipo}`).includes(t))));
    };
    const afectados = () => visibles().flat().filter(a => ver.filtro === 'fuera' || a.incluir || ver.filtro === 'todos');

    function cambiarModelo(l, campo, v) {
      cambios = true;
      for (const a of l) {
        a[campo] = v;
        if (campo === 'Seccion') {
          a.Periodo = periodoDe(v, op.temporada);
          const cl = claseDe(v);
          a.Tacon = cl === 'calzado' ? (a.Tacon && a.Tacon !== NA ? a.Tacon : taconDe(a.tipo, v)) : NA;
          a.Corte = corteDe(a.tipo, v);
          if (cl === 'ropa' || cl === 'intimo') a.Material = 'TEXTIL';
        }
        if (campo === 'Familia' && v === 'KIDS' && !/^NIÑ/.test(a.Categoria)) a.Categoria = '';
      }
    }

    // ---------- fotos ----------
    const mirador = new IntersectionObserver(es => es.forEach(async e => {
      if (!e.isIntersecting) return;
      mirador.unobserve(e.target);
      const a = e.target._art;
      try {
        if (!urls.has(a.foto.leer)) urls.set(a.foto.leer, URL.createObjectURL(await a.foto.leer()));
        e.target.src = urls.get(a.foto.leer);
      } catch { e.target.replaceWith(el('span', { class: 'alta-nofoto' }, 'Foto ilegible')); }
    }), { rootMargin: '300px' });
    function foto(a, repintar) {
      const caja = el('div', { class: 'alta-foto' });
      if (a.foto) {
        const img = el('img', { alt: `${a.Style} ${a.Color}`, class: a.Voltear ? 'volteada' : '' });
        img._art = a;
        img.addEventListener('click', () => ampliar(a));
        mirador.observe(img);
        caja.append(img);
      } else caja.append(el('span', { class: 'alta-nofoto' }, 'Sin foto'));
      const input = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => {
        const f = input.files[0];
        if (f) { a.foto = { nombre: f.name, leer: async () => f, fuente: 'a mano' }; a.Voltear = false; quitarNotaFoto(a); repintar(); }
      } });
      const otras = a.otrasFotos || [];
      caja.append(el('div', { class: 'alta-foto-bot' },
        a.foto ? el('button', { type: 'button', title: 'Voltear: la punta tiene que mirar a la derecha', onclick: () => { a.Voltear = !a.Voltear; repintar(); } }, '⇄') : null,
        otras.length > 1 ? el('button', { type: 'button', title: 'Probar otra foto de este modelo', onclick: () => {
          const i = otras.findIndex(o => o.leer === a.foto?.leer);
          a.foto = { ...otras[(i + 1) % otras.length] }; quitarNotaFoto(a); repintar();
        } }, 'Otra') : null,
        el('button', { type: 'button', title: 'Subir la foto', onclick: () => input.click() }, 'Subir'), input));
      return caja;
    }
    const quitarNotaFoto = a => { cambios = true; a.Nota = a.Nota.filter(n => !/foto/i.test(n)); };
    function ampliar(a) {
      const d = el('dialog', { class: 'alta-grande', onclick: () => d.close(), onclose: () => d.remove() },
        el('img', { src: urls.get(a.foto.leer), class: a.Voltear ? 'volteada' : '', alt: '' }), el('p', {}, `${a.Style} · ${a.Color} · ${a.foto.nombre}`));
      document.body.append(d);
      d.showModal();
    }

    // ---------- ficha de un modelo ----------
    function ficha(l) {
      const a0 = l[0];
      const caja = el('article', { class: 'alta-ficha' });
      const repintar = () => { actualizar(); caja.replaceWith(ficha(l)); };
      const fallos = [...new Set(l.flatMap(a => bloqueos.get(a) || []))];
      const activo = l.some(a => a.incluir);
      caja.classList.toggle('fuera', !activo);
      caja.classList.toggle('mal', activo && fallos.length > 0);
      const casilla = el('input', { type: 'checkbox', checked: activo, 'aria-label': `Incluir ${a0.Style}`, onchange: e => { cambios = true; l.forEach(a => { a.incluir = e.target.checked; }); repintar(); } });
      caja.append(el('header', {},
        el('label', { class: 'alta-inc' }, casilla),
        el('input', { class: 'alta-style', type: 'text', value: a0.Style, 'aria-label': 'Style', onchange: e => { cambios = true; l.forEach(a => { a.Style = sinSignos(e.target.value).toUpperCase(); }); repintar(); } }),
        el('span', { class: 'alta-origen' }, [...new Set(l.map(a => a.DescrProveedor).filter(Boolean))].length > 1 ? `${l.length} colores` : ''),
        !activo ? null : a0.revisado ? el('span', { class: 'etiqueta' }, 'Confirmado')
          : el('button', { type: 'button', class: 'boton mini', onclick: () => { cambios = true; l.forEach(a => { a.revisado = true; }); repintar(); } }, 'Confirmar')));
      if (a0.tipo) caja.append(el('p', { class: 'alta-tipo' }, a0.tipo));
      if (activo) {
        caja.append(el('div', { class: 'alta-campos' }, CAMPOS_MODELO.map(([c, t]) => el('label', {}, el('span', {}, t),
          selector(a0[c], c, v => { cambiarModelo(l, c, v); repintar(); })))));
      }
      const num = (a, c) => el('input', { type: 'text', inputmode: 'decimal', class: a[c] > 0 ? 'num' : 'num falta', value: a[c] ? a[c].toFixed(2).replace('.', ',') : '', 'aria-label': c, onchange: e => {
        cambios = true;
        const v = Number(e.target.value.replace(/\s|€/g, '').replace(',', '.')) || 0;
        a[c] = c === 'PVP' ? pvp95(v) : Math.round(v * 100) / 100;
        if (c === 'PVP') a.PVPorigen = 'a mano';
        repintar();
      } });
      // Los colores que no se crean quedan plegados al final
      const plegados = activo && l.some(a => !a.incluir) ? el('details', { class: 'alta-mas' }, el('summary', {}, `${l.filter(a => !a.incluir).length} colores fuera`)) : null;
      for (const a of l) {
        const { filas, fuera } = tallasYEan(a, medias(a));
        const ok = filas.filter(f => f.estado === 'OK').length, mal = filas.filter(f => !['OK', 'sin EAN', 'continuidad'].includes(f.estado)).length;
        (a.incluir || !plegados ? caja : plegados).append(el('div', { class: a.incluir ? 'alta-color' : 'alta-color fuera' },
          el('input', { type: 'checkbox', checked: a.incluir, 'aria-label': `Incluir ${a.Descr}`, onchange: e => { cambios = true; a.incluir = e.target.checked; repintar(); } }),
          foto(a, repintar),
          el('div', { class: 'alta-datos' },
            el('label', {}, el('span', {}, 'Color'), selector(a.Color, 'Color', v => { cambios = true; a.Color = v; a.Nota = a.Nota.filter(n => !/color sin reconocer|ya lo tiene/i.test(n)); repintar(); })),
            el('label', { class: 'ancho' }, el('span', {}, 'Descr (color del proveedor)'), el('input', { type: 'text', value: a.Descr, onchange: e => { cambios = true; a.Descr = sinSignos(e.target.value).toUpperCase(); repintar(); } })),
            el('label', {}, el('span', {}, 'Material'), selector(a.Material, 'Material', v => { cambios = true; a.Material = v; a.FuenteMaterial = 'a mano'; repintar(); })),
            el('label', { class: 'corto' }, el('span', {}, 'Coste'), num(a, 'Coste')),
            el('label', { class: 'corto' }, el('span', {}, 'PVP'), num(a, 'PVP')),
            el('details', { class: 'alta-ean' },
              el('summary', {}, a.Continuidad ? 'EAN en blanco (continuidad)' : `EAN ${ok} de ${filas.length}`, mal ? el('b', { class: 'rojo' }, ` · ${mal} con problema`) : null, a.Uds ? ` · ${a.Uds} uds` : ''),
              el('p', {}, filas.map(f => `${f.talla}: ${f.ean || '—'}${['OK', 'sin EAN', 'continuidad'].includes(f.estado) ? '' : ` (${f.estado})`}`).join(' · ')),
              fuera.length ? el('p', {}, `Tallas del proveedor que no usamos: ${fuera.join(', ')}`) : null),
            a.Nota.length ? el('ul', { class: 'alta-notas' }, a.Nota.map(n => el('li', {}, n))) : null)));
      }
      if (plegados) caja.append(plegados);
      if (activo && fallos.length) caja.append(el('p', { class: 'alta-fallos' }, fallos.join(' · ')));
      return caja;
    }

    // ---------- resumen, filtros y acciones ----------
    function actualizar() {
      bloqueos = validar(estado.arts);
      const inc = estado.arts.filter(a => a.incluir);
      const dato = (n, t, f, malo) => el('button', { type: 'button', class: `alta-dato${ver.filtro === f ? ' activo' : ''}${malo && n ? ' malo' : ''}`, onclick: () => { ver.filtro = f; ver.pagina = 0; pintar(); } }, el('strong', {}, String(n)), t);
      resumen.replaceChildren(
        dato(estado.arts.length, 'leídos', 'todos'), dato(inc.length, 'a crear', 'incluidos'), dato(inc.filter(a => !a.revisado).length, 'por confirmar', 'pendientes', true),
        dato(inc.filter(problema).length, 'con fallos', 'fallos', true), dato(inc.filter(filtros.sinfoto).length, 'sin foto propia', 'sinfoto', true),
        dato(inc.filter(a => a.Nota.length).length, 'con avisos', 'avisos'), dato(estado.arts.length - inc.length, 'fuera', 'fuera'));
      pintarPie(inc);
    }
    function pintar() {
      actualizar();
      const v = visibles(), total = Math.max(1, Math.ceil(v.length / POR_PAGINA));
      ver.pagina = Math.min(ver.pagina, total - 1);
      lista.replaceChildren(...(v.length ? v.slice(ver.pagina * POR_PAGINA, (ver.pagina + 1) * POR_PAGINA).map(ficha) : [el('p', { class: 'vacio' }, 'No hay modelos con este filtro.')]));
      const ir = d => { ver.pagina += d; pintar(); raiz.scrollIntoView({ behavior: 'smooth' }); };
      paginas.replaceChildren(...(total > 1 ? [
        el('button', { type: 'button', class: 'boton secundario', disabled: ver.pagina === 0, onclick: () => ir(-1) }, 'Anterior'),
        el('span', { class: 'estado' }, `Página ${ver.pagina + 1} de ${total} · ${v.length} modelos`),
        el('button', { type: 'button', class: 'boton secundario', disabled: ver.pagina >= total - 1, onclick: () => ir(1) }, 'Siguiente')] : []));
    }
    const accion = (t, f, titulo) => el('button', { type: 'button', class: 'boton secundario mini', title: titulo || null, onclick: () => { cambios = true; f(); ver.pagina = 0; pintar(); } }, t);
    const soloEstos = f => { estado.arts.forEach(a => { a.incluir = !!f(a); }); ver.filtro = 'incluidos'; };

    function barra() {
      const hay = f => { const n = estado.arts.filter(f).length; return n > 0 && n < estado.arts.length; };
      const pegar = el('textarea', { rows: 3, placeholder: 'Un modelo por línea (o modelo y color)', 'aria-label': 'Modelos que se quieren crear' });
      const aviso = el('span', { class: 'estado' });
      const campo = el('select', { 'aria-label': 'Campo', onchange: () => ponerValores() }, [...CAMPOS_MODELO, ['Material', 'Material']].map(([c, t]) => el('option', { value: c }, t)));
      const valor = el('select', { 'aria-label': 'Valor' });
      const ponerValores = () => valor.replaceChildren(...valoresDe(campo.value).map(v => el('option', { value: v }, corto(v))));
      ponerValores();
      return el('div', { class: 'panel' },
        el('h2', {}, 'Revisa los artículos'),
        el('p', { class: 'estado' }, 'Marca, público, familia y tallas van puestos según el pedido y nuestras reglas. Mira cada modelo, corrige lo que no cuadre y confírmalo. Pincha en un número para filtrar.'),
        pedido(),
        resumen,
        el('div', { class: 'alta-barra' },
          el('input', { type: 'search', placeholder: 'Buscar modelo, color, sección…', 'aria-label': 'Buscar', oninput: e => { ver.texto = e.target.value; ver.pagina = 0; pintar(); } }),
          accion('Confirmar los que se ven', () => afectados().forEach(a => { if (a.incluir) a.revisado = true; }), 'Marca como revisados todos los modelos del filtro actual'),
          accion('Quitar los que se ven', () => afectados().forEach(a => { a.incluir = false; })),
          accion('Incluir los que se ven', () => visibles().flat().forEach(a => { a.incluir = true; })),
          hay(a => a.leido.resaltada) ? accion(`Crear solo los resaltados (${estado.arts.filter(a => a.leido.resaltada).length})`, () => soloEstos(a => a.leido.resaltada), 'Los que vienen subrayados en el PDF o con otro color de fondo en el Excel') : null,
          hay(a => a.Uds > 0) ? accion(`Crear solo los que tienen cantidad (${estado.arts.filter(a => a.Uds > 0).length})`, () => soloEstos(a => a.Uds > 0)) : null),
        el('details', { class: 'alta-mas' }, el('summary', {}, 'Crear solo una lista de modelos'),
          el('p', { class: 'estado' }, 'Útil cuando el proveedor manda el catálogo entero: pega aquí los que se han elegido.'), pegar,
          el('div', { class: 'acciones' }, accion('Crear solo estos', () => {
            const l = pegar.value.split(/\n/).map(x => x.trim()).filter(Boolean).map(x => ({ x, n: norm(x) }));
            if (!l.length) { aviso.textContent = 'Pega primero la lista.'; return; }
            const hallados = new Set();
            soloEstos(a => l.filter(({ n }) => {
              const m = norm(a.leido.modelo) + norm(a.leido.tejido), corto1 = norm(a.leido.modelo);
              const si = n === m || n === corto1 || n === norm(a.Style) || n === norm(a.leido.opcion) || (n.startsWith(corto1) && corto1.length > 3 && [a.leido.codcolor, a.leido.color, `${a.leido.codcolor}${a.leido.color}`, a.Color].some(c => c && n === corto1 + norm(c)));
              if (si) hallados.add(n);
              return si;
            }).length);
            const no = l.filter(({ n }) => !hallados.has(n));
            aviso.textContent = no.length ? `No encuentro ${no.length}: ${no.slice(0, 12).map(x => x.x).join(', ')}${no.length > 12 ? '…' : ''}` : 'Encontrados todos.';
          }), aviso)),
        el('details', { class: 'alta-mas' }, el('summary', {}, 'Cambiar un dato a todos los que se ven'),
          el('div', { class: 'alta-barra' }, campo, valor, accion('Aplicar', () => {
            for (const l of visibles()) { const x = l.filter(a => a.incluir); if (!x.length) continue; if (campo.value === 'Material') x.forEach(a => { a.Material = valor.value; }); else cambiarModelo(l, campo.value, valor.value); }
          }))),
        estado.arts.some(a => !(a.PVP > 0) && a.Coste > 0) ? sinPvp() : null,
        columnas());
    }
    /** Datos de todo el pedido: la marca identificada (se puede corregir), subtemporada, observación y nombre. */
    function pedido() {
      const marca = el('select', { onchange: () => {
        if (cambios && !confirm('Al cambiar la marca se vuelven a proponer todas las fichas y se pierden los cambios hechos. ¿Seguir?')) { marca.value = op.marca; return; }
        estado.cambiarMarca(marca.value); cambios = false; montar();
      } }, op.marca ? null : el('option', { value: '' }, '— elegir —'), ref.marcas.map(m => el('option', { value: m }, m)));
      marca.value = op.marca;
      marca.classList.toggle('falta', !op.marcaSegura);
      const sub = el('select', { onchange: () => { cambios = true; op.subtemporada = sub.value; estado.arts.forEach(a => { a.Subtemporada = sub.value; }); sub.classList.remove('falta'); pintar(); } },
        op.subtemporada ? null : el('option', { value: '' }, '— elegir —'), SUBTEMPORADAS.map(v => el('option', { value: v }, v === NA ? 'Ninguna' : v)));
      sub.value = op.subtemporada;
      sub.classList.toggle('falta', !op.subtemporada);
      const texto = (valor, ejemplo, f) => el('input', { type: 'text', value: valor, placeholder: ejemplo, onchange: e => f(e.target.value.trim()) });
      return el('div', { class: 'alta-campos' },
        el('label', {}, el('span', {}, op.marcaSegura ? 'Marca identificada' : op.marca ? 'Marca: compruébala' : 'Marca: elígela'), marca),
        el('label', {}, el('span', {}, 'Subtemporada'), sub),
        el('label', {}, el('span', {}, 'Observación (opcional)'), texto(op.obs, 'Grupo A, número de pedido…', v => { op.obs = v; estado.arts.forEach(a => { a.Obs = v; }); })),
        el('label', {}, el('span', {}, 'Nombre de los archivos'), texto(op.nombre, '', v => { op.nombre = limpio(v) || op.nombre; op.nombrePropio = !!v; })));
    }
    /** El margen no se guarda en la web: lo escribe quien hace el alta. */
    function sinPvp() {
      const margen = el('input', { type: 'text', inputmode: 'decimal', class: 'num', placeholder: '2,5', 'aria-label': 'Margen' });
      return el('details', { class: 'alta-mas', open: true }, el('summary', {}, `Hay ${estado.arts.filter(a => !(a.PVP > 0) && a.Coste > 0).length} artículos sin PVP en la proforma`),
        el('div', { class: 'alta-barra' }, el('span', {}, 'Calcularlo: coste ×'), margen, accion('Poner PVP', () => {
          const k = Number(margen.value.replace(',', '.')) || 0;
          if (k <= 1 || k > 10) return;
          for (const a of estado.arts) if (a.Coste > 0 && (!(a.PVP > 0) || a._calculado)) {
            a.PVP = pvp95(a.Coste * k); a.PVPorigen = `coste × ${String(k).replace('.', ',')}`; a._calculado = true;
            a.Nota = a.Nota.filter(n => !/PVP/.test(n)); a.Nota.push('PVP calculado con el margen');
          }
        })));
    }
    /** Columnas detectadas en cada tabla, por si alguna se ha leído mal. */
    function columnas() {
      const cambiosCol = [];
      return el('details', { class: 'alta-mas' }, el('summary', {}, 'Columnas que he leído de cada archivo'),
        estado.tablas.map(t => {
          const papel = el('select', { 'aria-label': 'Uso de la tabla', onchange: e => { t.papel = e.target.value; cambiosCol.push(1); } },
            [['articulos', 'Trae los artículos'], ['ean', 'Solo aporta los EAN'], ['datos', 'Solo completa datos'], ['ignorar', 'No usar']].map(([v, x]) => el('option', { value: v }, x)));
          papel.value = t.papel;
          const de = c => Object.entries(t.campos).find(([, l]) => l.includes(c))?.[0] || '';
          return el('div', { class: 'alta-tabla' }, el('p', {}, el('strong', {}, t.archivo), ` › ${t.hoja} · ${t.datos.length} filas `, papel),
            el('div', { class: 'alta-campos' }, t.cols.filter(k => k.cab || k.ej).slice(0, 60).map(k => {
              const s = el('select', { onchange: e => {
                for (const c of Object.keys(t.campos)) { t.campos[c] = t.campos[c].filter(x => x !== k.c); if (!t.campos[c].length) delete t.campos[c]; }
                if (e.target.value) t.campos[e.target.value] = ['tipo', 'genero', 'material'].includes(e.target.value) ? [...(t.campos[e.target.value] || []), k.c] : [k.c];
              } }, CAMPOS.map(([v, x]) => el('option', { value: v }, x)));
              s.value = t.tallas.some(x => x[0] === k.c) ? '' : de(k.c);
              return el('label', {}, el('span', { title: k.ej }, `${k.cab || '(sin título)'}${k.ej ? ` · ${k.ej}` : ''}`), s);
            })));
        }),
        el('div', { class: 'acciones' }, el('button', { type: 'button', class: 'boton secundario', onclick: () => {
          if (cambios && !confirm('Se vuelven a leer los archivos y se pierden los cambios hechos en las fichas. ¿Seguir?')) return;
          estado.recalcular(); cambios = false; montar();
        } }, 'Volver a leer con estas columnas')));
    }
    let miradas = false;
    function pintarPie(inc) {
      const conFallo = inc.filter(a => bloqueos.has(a));
      const sinFoto = inc.filter(a => !a.foto), sinPre = inc.filter(sinPrecio);
      const sinSub = inc.some(a => !a.Subtemporada);
      const linea = el('span', { class: 'estado' });
      const reg = el('div', { class: 'registro' });
      const boton = el('button', { type: 'button', class: 'boton', disabled: !inc.length || conFallo.length > 0 || sinSub || !miradas, onclick: async () => {
        boton.disabled = true; linea.textContent = 'Generando…'; reg.textContent = '';
        try {
          const { blob, resumen: r } = await generar(inc, { nombre: op.nombre, carpeta: op.carpeta, medias, ref }, prepararFoto, t => { linea.textContent = t; });
          descargar(blob, `${op.nombre}.zip`);
          cambios = false;
          linea.textContent = 'Descargado.';
          reg.textContent = r.map(x => `${x.nombre}: ${x.articulos} artículos, ${x.items} líneas en el XML, ${x.conFoto} con foto.\nMaestro: ${x.ok} correctos, ${x.revisar} para revisar, ${x.problema} con problema.\nEAN: ${x.ean} correctos, ${x.sinEan} sin código, ${x.eanMal} con problema (van en blanco).${x.sinFoto.length ? `\nSin foto, no van en el XML: ${x.sinFoto.join(', ')}` : ''}`).join('\n\n');
        } catch (e) { console.error(e); linea.textContent = `No se ha podido generar: ${e.message}`; }
        boton.disabled = false;
      } }, 'Generar maestro y XML');
      const motivo = !inc.length ? 'No hay ningún artículo marcado.' : sinSub ? 'Falta elegir la subtemporada, arriba.' : conFallo.length ? `Quedan ${conFallo.length} artículos por completar o confirmar.` : !miradas ? 'Falta marcar que has mirado las fotos.' : 'Listo.';
      linea.textContent = motivo;
      pie.replaceChildren(...[el('h2', {}, 'Generar'),
        sinFoto.length ? el('div', { class: 'mensaje aviso' }, `Artículos sin foto: ${sinFoto.length}. Salen en el maestro, pero no en el XML. En Avelon la foto solo entra al crear el artículo.`) : null,
        sinPre.length ? el('div', { class: 'mensaje aviso' }, `Artículos sin coste o sin PVP: ${sinPre.length}. Irán a cero, y en rojo en el maestro.`) : null,
        el('label', { class: 'opcion check', style: 'margin-top:12px' }, el('input', { type: 'checkbox', checked: miradas, onchange: e => { miradas = e.target.checked; pintarPie(estado.arts.filter(a => a.incluir)); } }),
          el('span', {}, 'He mirado las fotos: cada una es de su color y la punta mira a la derecha.')),
        el('div', { class: 'acciones' }, boton, linea), reg,
        el('p', { class: 'estado' }, `Se descarga un ZIP. Descomprímelo entero en la carpeta de creación de la marca (el XML busca las fotos en «${op.carpeta}», a su lado) y después importa el XML en Avelon.`)].filter(Boolean));
    }
    function montar() {
      raiz.replaceChildren(barra(), lista, paginas, pie);
      pintar();
    }
    const alSalir = e => { if (raiz.isConnected && cambios) e.preventDefault(); else if (!raiz.isConnected) { removeEventListener('beforeunload', alSalir); urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); } };
    addEventListener('beforeunload', alSalir);
    montar();
    return raiz;
  };
}
