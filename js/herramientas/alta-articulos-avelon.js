// Alta de artículos: de lo que manda el proveedor al Excel maestro y el XML que se importa en Avelon.
import base from './datos/base-altas.js';
import { leerTodo, extraer, casarFotos } from './alta-lector.js';
import { prepararBase, proponer } from './alta-cruce.js';
import { identificarMarca } from './alta-marca.js';
import { panelAlta } from './alta-panel.js';

const ref = prepararBase(base);
// La primera versión guardaba aquí un archivo de referencia con costes: ya no se usa
try { indexedDB.deleteDatabase('rks-altas'); } catch { /* sin almacenamiento */ }
const limpio = s => s.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim();

export default {
  descripcion: 'Sube lo que manda el proveedor (proforma, fotos, listas de EAN) y revisa los artículos en pantalla. Te devuelve el Excel maestro, el XML para importar en Avelon y la carpeta de fotos.',
  instrucciones: [
    'La <strong>proforma o el pedido</strong> en Excel (es lo mejor) o en PDF. También puedes subir el ZIP tal como lo manda el proveedor.',
    'Las <strong>fotos</strong>, con el código del modelo en el nombre. Si el Excel ya las trae dentro, también las usa.',
    'La <strong>lista de códigos EAN</strong>, si viene en un archivo aparte.',
    'Si solo tienes un catálogo o papel, rellena la <a href="plantillas/Plantilla%20alta%20de%20articulos.xlsx" download>plantilla de alta</a> y súbela con las fotos.',
    'La marca, si es de mujer, hombre o niño, la familia y las tallas <strong>las pone la herramienta</strong>. Después lo revisas todo en pantalla.',
  ],
  entradas: [
    { id: 'material', etiqueta: 'Material del proveedor', ayuda: 'Excel, PDF, ZIP y fotos: todo junto', acepta: '.xlsx,.xls,.xlsm,.csv,.pdf,.zip,image/*', multiple: true },
    { id: 'fotos', etiqueta: 'Carpeta de fotos', ayuda: 'Solo si las fotos están en una carpeta', carpeta: true, multiple: true, obligatorio: false },
  ],
  opciones: [
    { id: 'temporada', etiqueta: 'Temporada', tipo: 'select', defecto: 'I27', valores: ['I27', 'V28', 'I28', 'V27'].map(v => ({ valor: v, texto: v })) },
  ],
  async ejecutar({ archivos, opciones, avisar }) {
    const { tablas, fotos, avisos, textos } = await leerTodo([...(archivos.material || []), ...(archivos.fotos || [])], avisar);
    if (!tablas.length) {
      throw new Error(`${avisos.join(' ')} ${fotos.length ? `He encontrado ${fotos.length} fotos, pero ninguna tabla con modelos y precios. ` : ''}Pide el pedido en Excel o rellena la plantilla de alta (el enlace está arriba).`.trim());
    }
    const op = { marca: '', marcaSegura: false, temporada: opciones.temporada, subtemporada: '', obs: '', nombre: '', nombrePropio: false, carpeta: '' };
    const ponerMarca = (marca, segura) => {
      op.marca = marca; op.marcaSegura = segura;
      if (!op.nombrePropio) op.nombre = limpio(`${marca} ${op.temporada}`);
      op.carpeta = limpio(`Imagenes ${marca} ${op.temporada}`);
    };
    const estado = { ref, op, tablas, arts: [] };
    let casadas = null, subrayados = 0, elegida = false;
    estado.recalcular = () => {
      const { arts } = extraer(tablas);
      if (!elegida) { const m = identificarMarca(textos, arts, ref.marcas); ponerMarca(m.marca, m.segura); }
      casadas = casarFotos(arts, fotos, tablas);
      estado.arts = proponer(arts, op, ref);
      // Lo subrayado en un PDF es lo que se ha elegido: el resto se queda fuera (se puede volver a incluir)
      subrayados = estado.arts.filter(a => a.leido.resaltada === 'subrayado').length;
      if (subrayados === estado.arts.length) subrayados = 0;
      if (subrayados) estado.arts.forEach(a => { if (!a.leido.resaltada) a.incluir = false; });
      return estado.arts;
    };
    estado.cambiarMarca = m => { elegida = true; ponerMarca(m, true); return estado.recalcular(); };
    avisar('Preparando las fichas…');
    await new Promise(r => setTimeout(r));
    const arts = estado.recalcular();
    if (!arts.length) throw new Error('He encontrado la tabla, pero ninguna fila con un modelo. Revisa que el Excel sea la proforma o el pedido.');
    if (subrayados) avisos.push(`El PDF trae ${subrayados} artículos subrayados: he marcado solo esos para crear. Los demás están en «fuera», por si falta alguno.`);
    const n = f => arts.filter(f).length;
    if (!op.marca) avisos.push('No he podido identificar la marca. Elígela abajo y se rellenan las fichas.');
    else if (!op.marcaSegura) avisos.push(`Creo que es ${op.marca}, pero no está claro en los archivos. Compruébala abajo.`);
    if (fotos.length && casadas.sinUsar) avisos.push(`${casadas.sinUsar} de las ${fotos.length} fotos no las he usado (otras vistas u otros modelos).`);
    if (n(a => a.incluir) > 200 && !n(a => a.Uds > 0)) avisos.push('Parece un catálogo entero. Elige abajo qué modelos se crean: puedes pegar la lista o usar los filtros.');
    const publico = [['mujer', n(a => /MUJER|^MODA/.test(a.Familia))], ['hombre', n(a => /HOMBRE|^MAN$/.test(a.Familia))], ['niño', n(a => a.Familia === 'KIDS')], ['sin identificar', n(a => !a.Familia)]].filter(x => x[1]).map(([t, x]) => `${x} de ${t}`.replace('de sin', 'sin')).join(', ');
    return {
      mensaje: `He leído ${arts.length} artículos (${new Set(arts.map(a => a.Style)).size} modelos)${op.marca ? ` de ${op.marca}` : ''}: ${publico}. ${n(a => a.foto)} tienen foto. Revísalos abajo antes de generar.`,
      avisos,
      panel: panelAlta(estado),
    };
  },
};
