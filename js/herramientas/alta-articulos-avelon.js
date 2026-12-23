// Alta de artículos: de lo que manda el proveedor al Excel maestro y el XML que se importa en Avelon.
import { FAMILIAS, SUBTEMPORADAS, NA, norm } from './alta-reglas.js';
import { leerTodo, extraer, casarFotos } from './alta-lector.js';
import { prepararReferencia, proponer, referenciaDeXml } from './alta-cruce.js';
import { panelAlta } from './alta-panel.js';

// ---------- archivo de referencia: se guarda solo en este navegador ----------
const bd = () => new Promise((ok, mal) => {
  const r = indexedDB.open('rks-altas', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('datos');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => mal(r.error);
});
async function guardar(v) {
  const b = await bd();
  await new Promise((ok, mal) => { const t = b.transaction('datos', 'readwrite'); t.objectStore('datos').put(v, 'referencia'); t.oncomplete = ok; t.onerror = () => mal(t.error); });
  b.close();
}
async function cargar() {
  const b = await bd();
  const v = await new Promise((ok, mal) => { const r = b.transaction('datos').objectStore('datos').get('referencia'); r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  b.close();
  return v;
}
let datosRef = null, ref = null;

/** Admite el ZIP de referencia o un XML de catálogo exportado de Avelon, que se suma a la referencia que ya hay. */
async function subirReferencia(archivos) {
  let datos = datosRef;
  for (const f of archivos) {
    if (/\.xml$/i.test(f.name)) {
      if (!datos) throw new Error('Sube primero el archivo «Referencia altas RKS.zip». El XML de Avelon solo sirve para ampliarlo.');
      const { arts, eans } = referenciaDeXml(await f.text());
      if (!arts.length) throw new Error(`«${f.name}» no es un catálogo de Avelon.`);
      const k = a => a.slice(0, 4).join('|'), nuevos = new Set(arts.map(k));
      datos = { ...datos, arts: [...arts, ...datos.arts.filter(a => !nuevos.has(k(a)))], eans: [...new Set([...datos.eans, ...eans])] };
      continue;
    }
    let json = null;
    try { json = JSON.parse(await (await JSZip.loadAsync(f)).file('referencia.json').async('string')); } catch { /* no es el archivo */ }
    if (json?.tipo !== 'referencia-altas-rks') throw new Error(`«${f.name}» no es el archivo de referencia. Pide a Producto «Referencia altas RKS.zip».`);
    datos = json;
  }
  await guardar(datos);
  datosRef = datos;
  ref = prepararReferencia(datos);
}

const herramienta = {
  descripcion: 'Sube lo que manda el proveedor (proforma, fotos, listas de EAN) y revisa los artículos en pantalla. Te devuelve el Excel maestro, el XML para importar en Avelon y la carpeta de fotos.',
  instrucciones: [
    'La <strong>proforma o el pedido</strong> en Excel (es lo mejor) o en PDF. También puedes subir el ZIP tal como lo manda el proveedor.',
    'Las <strong>fotos</strong>, con el código del modelo en el nombre. Si el Excel ya las trae dentro, también las usa.',
    'La <strong>lista de códigos EAN</strong>, si viene en un archivo aparte.',
    'Si solo tienes un catálogo o papel, rellena la <a href="plantillas/Plantilla%20alta%20de%20articulos.xlsx" download>plantilla de alta</a> y súbela con las fotos.',
    'La primera vez en cada ordenador hace falta el archivo <strong>Referencia altas RKS.zip</strong>, que da Producto. Se queda guardado en tu navegador.',
  ],
  entradas: [],
  opciones: [],
  async preparar() {
    if (!ref) {
      try { datosRef = await cargar(); if (datosRef) ref = prepararReferencia(datosRef); } catch (e) { console.error(e); }
    }
    const fecha = ref?.fecha?.split('-').reverse().join('/');
    this.entradas = [
      { id: 'material', etiqueta: 'Material del proveedor', ayuda: 'Excel, PDF, ZIP y fotos: todo junto', acepta: '.xlsx,.xls,.xlsm,.csv,.pdf,.zip,image/*', multiple: true },
      { id: 'fotos', etiqueta: 'Carpeta de fotos', ayuda: 'Solo si las fotos están en una carpeta', carpeta: true, multiple: true, obligatorio: false },
      { id: 'referencia', etiqueta: 'Referencia de Avelon', acepta: '.zip,.xml', multiple: true, obligatorio: false, alPoner: subirReferencia,
        ayuda: ref ? `<strong>Guardada, del ${fecha}</strong> (${ref.n.toLocaleString('es-ES')} artículos). Súbela otra vez solo para actualizarla.` : '<strong>Falta: súbela para empezar.</strong> Archivo «Referencia altas RKS.zip»' },
    ];
    this.opciones = [
      { id: 'marca', etiqueta: 'Marca (como en Avelon)', tipo: 'texto', lista: ref?.marcas || [], ejemplo: 'Empieza a escribir y elige' },
      { id: 'temporada', etiqueta: 'Temporada', tipo: 'select', defecto: 'I27', valores: ['I27', 'V28', 'I28', 'V27'].map(v => ({ valor: v, texto: v })) },
      { id: 'subtemporada', etiqueta: 'Subtemporada', tipo: 'select', defecto: '', valores: [{ valor: '', texto: 'La habitual de la marca' }, ...SUBTEMPORADAS.map(v => ({ valor: v, texto: v === NA ? 'Ninguna' : v }))] },
      { id: 'publico', etiqueta: 'Para quién es', tipo: 'select', defecto: '', valores: [{ valor: '', texto: 'Lo que diga la proforma' }, { valor: 'M', texto: 'Mujer' }, { valor: 'H', texto: 'Hombre' }, { valor: 'K', texto: 'Niños' }] },
      { id: 'familia', etiqueta: 'Familia', tipo: 'select', defecto: '', valores: [{ valor: '', texto: 'Automática' }, ...FAMILIAS.map(v => ({ valor: v, texto: v }))] },
      { id: 'medias', etiqueta: 'Medias tallas', tipo: 'select', defecto: 'auto', valores: [{ valor: 'auto', texto: 'Según la marca' }, { valor: 'no', texto: 'No' }, { valor: 'si', texto: 'Sí' }] },
      { id: 'obs', etiqueta: 'Observación (opcional)', tipo: 'texto', ejemplo: 'Grupo A, número de pedido…' },
      { id: 'nombre', etiqueta: 'Nombre de los archivos (opcional)', tipo: 'texto', ejemplo: 'SKECHERS PRECO I27' },
    ];
  },
  async ejecutar({ archivos, opciones, avisar }) {
    if (!ref) throw new Error('Falta la referencia de Avelon. Sube el archivo «Referencia altas RKS.zip» en su recuadro; pídeselo a Producto si no lo tienes.');
    const marca = ref.marcas.find(m => norm(m) === norm(opciones.marca));
    if (!marca) throw new Error(opciones.marca ? `La marca «${opciones.marca}» no está en Avelon con ese nombre. Elígela de la lista.` : 'Escribe la marca y elígela de la lista.');
    const { tablas, fotos, avisos } = await leerTodo([...(archivos.material || []), ...(archivos.fotos || [])], avisar);
    if (!tablas.length) {
      throw new Error(`${avisos.join(' ')} ${fotos.length ? `He encontrado ${fotos.length} fotos, pero ninguna tabla con modelos y precios. ` : ''}Pide el pedido en Excel o rellena la plantilla de alta (el enlace está arriba).`.trim());
    }
    const limpio = s => s.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();
    const nombre = limpio(opciones.nombre) || `${marca} ${opciones.temporada}`;
    const op = {
      marca, temporada: opciones.temporada, subtemporada: opciones.subtemporada, publico: opciones.publico, familia: opciones.familia, medias: opciones.medias,
      obs: opciones.obs.trim(), nombre, carpeta: limpio(`Imagenes ${marca} ${opciones.temporada}`),
    };
    const estado = { ref, op, tablas, arts: [] };
    let casadas = null, subrayados = 0;
    estado.recalcular = () => {
      const { arts } = extraer(tablas);
      casadas = casarFotos(arts, fotos, tablas);
      estado.arts = proponer(arts, op, ref);
      // Lo subrayado en un PDF es lo que se ha elegido: el resto se queda fuera (se puede volver a incluir)
      subrayados = estado.arts.filter(a => a.leido.resaltada === 'subrayado').length;
      if (subrayados === estado.arts.length) subrayados = 0;
      if (subrayados) estado.arts.forEach(a => { if (!a.leido.resaltada) a.incluir = false; });
      return estado.arts;
    };
    avisar('Cruzando con lo que ya hay en Avelon…');
    await new Promise(r => setTimeout(r));
    const arts = estado.recalcular();
    if (!arts.length) throw new Error('He encontrado la tabla, pero ninguna fila con un modelo. Revisa que el Excel sea la proforma o el pedido.');
    if (subrayados) avisos.push(`El PDF trae ${subrayados} artículos subrayados: he marcado solo esos para crear. Los demás están en «fuera», por si falta alguno.`);
    const n = f => arts.filter(f).length, ya = n(a => a.yaCreado);
    if (ya) avisos.push(`${ya} artículos ya están creados en Avelon en ${op.temporada}: los he dejado fuera.`);
    if (fotos.length && casadas.sinUsar) avisos.push(`${casadas.sinUsar} de las ${fotos.length} fotos no las he usado (otras vistas u otros modelos).`);
    if (n(a => a.incluir) > 200 && !n(a => a.Uds > 0)) avisos.push('Parece un catálogo entero. Elige abajo qué modelos se crean: puedes pegar la lista o usar los filtros.');
    return {
      mensaje: `He leído ${arts.length} artículos (${new Set(arts.map(a => a.Style)).size} modelos). ${n(a => a.enAvelon !== 'NO')} son de modelos que ya existían en Avelon y ${n(a => a.foto)} tienen foto. Revísalos abajo antes de generar.`,
      avisos,
      panel: panelAlta(estado),
    };
  },
};
export default herramienta;
