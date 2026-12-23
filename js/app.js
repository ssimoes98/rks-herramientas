import { catalogo, grupos } from './herramientas/indice.js';

const app = document.getElementById('app');

// ---------- utilidades de interfaz ----------
function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') nodo.className = v;
    else if (k.startsWith('on')) nodo.addEventListener(k.slice(2), v);
    else if (k === 'html') nodo.innerHTML = v;
    else nodo.setAttribute(k, v === true ? '' : v);
  }
  for (const h of hijos.flat()) {
    if (h === null || h === undefined || h === false) continue;
    nodo.append(h instanceof Node ? h : document.createTextNode(String(h)));
  }
  return nodo;
}

function tamano(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: nombre });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// ---------- portada ----------
function pintarPortada() {
  document.title = 'Herramientas RKS';
  const activas = catalogo.filter(h => h.cargar).length;

  const buscador = el('input', {
    type: 'search',
    placeholder: 'Buscar herramienta…',
    'aria-label': 'Buscar herramienta',
    oninput: e => filtrar(e.target.value),
  });

  const bloques = grupos.map(grupo => {
    const items = catalogo.filter(h => h.grupo === grupo);
    if (!items.length) return null;
    return el('section', { class: 'grupo', 'data-grupo': grupo },
      el('h2', {}, grupo),
      el('div', { class: 'rejilla' }, items.map(tarjeta)),
    );
  });

  const vacio = el('p', { class: 'vacio', hidden: true }, 'No hay ninguna herramienta con ese nombre.');

  app.replaceChildren(
    el('section', { class: 'intro' },
      el('h1', {}, '¿Qué necesitas hacer?'),
      el('p', {},
        'Elige la herramienta, sube los Excel que te pida y descarga el resultado. ',
        'Todo se hace en tu navegador: los archivos no se envían a ningún sitio.'),
    ),
    el('div', { class: 'buscador' }, buscador),
    ...bloques,
    vacio,
  );

  function filtrar(texto) {
    const t = texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    let alguna = false;
    app.querySelectorAll('.grupo').forEach(g => {
      let visibles = 0;
      g.querySelectorAll('.tarjeta').forEach(c => {
        const ok = !t || c.dataset.buscar.includes(t);
        c.hidden = !ok;
        if (ok) visibles++;
      });
      g.hidden = visibles === 0;
      if (visibles) alguna = true;
    });
    vacio.hidden = alguna;
  }

  if (!activas) {
    app.querySelector('.intro').append(
      el('div', { class: 'mensaje aviso' }, 'Estamos pasando las herramientas a la web. Pronto estarán disponibles.'),
    );
  }
}

function tarjeta(h) {
  const buscar = `${h.nombre} ${h.resumen} ${h.grupo}`.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (h.cargar) {
    return el('a', { class: 'tarjeta', href: `#/${h.id}`, 'data-buscar': buscar },
      el('span', { class: 'etiqueta' }, 'Disponible'),
      el('h3', {}, h.nombre),
      el('p', {}, h.resumen),
    );
  }
  return el('div', { class: 'tarjeta inactiva', 'data-buscar': buscar, 'aria-disabled': 'true' },
    el('span', { class: 'etiqueta gris' }, 'Próximamente'),
    el('h3', {}, h.nombre),
    el('p', {}, h.resumen),
  );
}

// ---------- página de una herramienta ----------
async function pintarHerramienta(ficha) {
  document.title = `${ficha.nombre} · Herramientas RKS`;
  app.replaceChildren(el('p', { class: 'estado' }, 'Cargando…'));

  let modulo;
  try {
    modulo = (await ficha.cargar()).default;
    // Algunas herramientas preparan sus entradas al abrirse (p. ej. con lo guardado en este navegador).
    if (modulo.preparar) await modulo.preparar();
  } catch (e) {
    console.error(e);
    app.replaceChildren(
      el('a', { class: 'volver', href: '#/' }, '← Todas las herramientas'),
      el('div', { class: 'mensaje error' }, 'No se ha podido cargar esta herramienta. Recarga la página.'),
    );
    return;
  }

  const archivos = {};
  const zonas = (modulo.entradas || []).map(entrada => zonaArchivo(entrada, archivos, comprobar));
  const valores = {};
  const controles = (modulo.opciones || []).map(op => control(op, valores));

  const boton = el('button', { class: 'boton', disabled: true, onclick: ejecutar }, 'Generar');
  const estado = el('span', { class: 'estado' });
  const registro = el('div', { class: 'registro' });
  const resultado = el('div');

  app.replaceChildren(
    el('a', { class: 'volver', href: '#/' }, '← Todas las herramientas'),
    el('div', { class: 'cabecera-h' },
      el('h1', {}, ficha.nombre),
      el('p', {}, modulo.descripcion || ficha.resumen),
    ),
    modulo.instrucciones?.length
      ? el('section', { class: 'panel' },
          el('h2', {}, 'Qué necesitas'),
          el('ol', { class: 'pasos' }, modulo.instrucciones.map(p => el('li', { html: p }))))
      : null,
    el('section', { class: 'panel' },
      el('h2', {}, 'Archivos'),
      el('div', { class: 'entradas' }, zonas),
      controles.length ? el('div', { class: 'opciones' }, controles) : null,
      el('div', { class: 'acciones' }, boton, estado),
      registro,
    ),
    resultado,
  );

  function comprobar() {
    const faltan = (modulo.entradas || []).filter(e => e.obligatorio !== false && !(archivos[e.id]?.length));
    boton.disabled = faltan.length > 0;
    estado.textContent = faltan.length ? `Falta: ${faltan.map(e => e.etiqueta).join(', ')}` : 'Listo para generar.';
  }
  comprobar();

  async function ejecutar() {
    boton.disabled = true;
    registro.textContent = '';
    resultado.replaceChildren();
    estado.textContent = 'Trabajando…';
    const avisar = texto => { registro.textContent += `${texto}\n`; registro.scrollTop = registro.scrollHeight; };
    const entrada = {};
    for (const e of modulo.entradas || []) {
      const lista = archivos[e.id] || [];
      entrada[e.id] = e.multiple ? lista : lista[0];
    }
    const t0 = performance.now();
    try {
      const r = await modulo.ejecutar({ archivos: entrada, opciones: { ...valores }, avisar });
      const segundos = ((performance.now() - t0) / 1000).toFixed(1);
      estado.textContent = `Hecho en ${segundos} s.`;
      resultado.replaceChildren(pintarResultado(r));
      // Panel interactivo propio de la herramienta (opcional).
      if (r?.panel) resultado.append(r.panel({ el, descargar }));
    } catch (e) {
      console.error(e);
      estado.textContent = '';
      resultado.replaceChildren(el('div', { class: 'mensaje error' }, e.message || String(e)));
    } finally {
      comprobar();
      if (!boton.disabled) estado.textContent ||= 'Listo para generar.';
    }
  }
}

function zonaArchivo(entrada, archivos, alCambiar) {
  const nombres = el('span', { class: 'nombres' });
  const input = el('input', {
    type: 'file',
    accept: entrada.carpeta ? null : (entrada.acepta || '.xlsx,.xls,.xlsm,.csv'),
    multiple: entrada.multiple || entrada.carpeta || false,
    webkitdirectory: entrada.carpeta || false,
    'aria-label': entrada.etiqueta,
    onchange: () => poner([...input.files]),
  });
  const zona = el('label', { class: 'zona' },
    el('strong', {}, entrada.etiqueta, entrada.obligatorio === false ? '' : el('span', { class: 'obligatorio' }, ' *')),
    entrada.ayuda ? el('span', { class: 'ayuda', html: entrada.ayuda }) : null,
    el('span', { class: 'ayuda' }, entrada.carpeta ? 'Arrastra la carpeta aquí o haz clic para elegirla'
      : entrada.multiple ? 'Arrastra los archivos aquí o haz clic' : 'Arrastra el archivo aquí o haz clic'),
    nombres,
    input,
  );
  ['dragenter', 'dragover'].forEach(t => zona.addEventListener(t, e => { e.preventDefault(); zona.classList.add('encima'); }));
  ['dragleave', 'drop'].forEach(t => zona.addEventListener(t, () => zona.classList.remove('encima')));
  zona.addEventListener('drop', async e => {
    e.preventDefault();
    if (entrada.carpeta) {
      const entradas = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
      nombres.textContent = 'Leyendo carpeta…';
      poner(await leerEntradas(entradas));
      return;
    }
    const lista = [...e.dataTransfer.files];
    poner(entrada.multiple ? lista : lista.slice(0, 1));
  });
  async function poner(lista) {
    // Archivos que la herramienta guarda en el momento (no esperan a «Generar»).
    if (entrada.alPoner) {
      if (!lista.length) return;
      nombres.textContent = 'Guardando…';
      try { await entrada.alPoner(lista); pintar(); } catch (e) { console.error(e); nombres.textContent = e.message; }
      return;
    }
    archivos[entrada.id] = lista;
    zona.classList.toggle('llena', lista.length > 0);
    nombres.textContent = entrada.carpeta
      ? (lista.length ? `${lista.length.toLocaleString('es-ES')} archivos` : '')
      : lista.map(f => `${f.name} (${tamano(f.size)})`).join(' · ');
    alCambiar();
  }
  return zona;
}

/** Recorre carpetas soltadas con arrastrar y devuelve todos sus archivos. */
async function leerEntradas(entradas) {
  const salida = [];
  async function recorrer(entrada) {
    if (entrada.isFile) {
      salida.push(await new Promise((ok, mal) => entrada.file(ok, mal)));
    } else if (entrada.isDirectory) {
      const lector = entrada.createReader();
      let lote;
      do {
        lote = await new Promise((ok, mal) => lector.readEntries(ok, mal));
        for (const e of lote) await recorrer(e);
      } while (lote.length);
    }
  }
  for (const e of entradas) await recorrer(e);
  return salida;
}

function control(op, valores) {
  valores[op.id] = op.defecto ?? (op.tipo === 'check' ? false : '');
  if (op.tipo === 'check') {
    const c = el('input', { type: 'checkbox', checked: !!op.defecto, onchange: e => { valores[op.id] = e.target.checked; } });
    return el('label', { class: 'opcion check' }, c, el('span', {}, op.etiqueta));
  }
  let campo;
  if (op.tipo === 'select') {
    campo = el('select', { onchange: e => { valores[op.id] = e.target.value; } },
      op.valores.map(v => el('option', { value: v.valor, selected: v.valor === op.defecto }, v.texto)));
  } else {
    campo = el('input', {
      type: op.tipo === 'numero' ? 'number' : 'text',
      value: op.defecto ?? '',
      placeholder: op.ejemplo || '',
      list: op.lista ? `lista-${op.id}` : null,
      oninput: e => { valores[op.id] = e.target.value; },
    });
  }
  return el('label', { class: 'opcion' }, el('span', {}, op.etiqueta), campo,
    op.lista ? el('datalist', { id: `lista-${op.id}` }, op.lista.map(v => el('option', { value: v }))) : null);
}

function pintarResultado(r = {}) {
  const panel = el('section', { class: 'panel' }, el('h2', {}, 'Resultado'));
  if (r.mensaje) panel.append(el('div', { class: 'mensaje ok' }, r.mensaje));
  for (const a of r.avisos || []) panel.append(el('div', { class: 'mensaje aviso' }, a));
  const descargas = r.descargas || [];
  if (descargas.length) {
    panel.append(el('div', { class: 'descargas' }, descargas.map(d =>
      el('div', { class: 'descarga' },
        el('span', {}, `${d.nombre} · ${tamano(d.blob.size)}`),
        el('button', { class: 'boton', onclick: () => descargar(d.blob, d.nombre) }, 'Descargar'),
      ))));
  }
  if (r.resumenHtml) panel.append(el('div', { class: 'resumen tabla-scroll', html: r.resumenHtml }));
  return panel;
}

// ---------- rutas ----------
function rutaActual() {
  return decodeURIComponent(location.hash.replace(/^#\/?/, ''));
}

function pintar() {
  const id = rutaActual();
  const ficha = catalogo.find(h => h.id === id && h.cargar);
  if (ficha) pintarHerramienta(ficha);
  else pintarPortada();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', pintar);
pintar();
