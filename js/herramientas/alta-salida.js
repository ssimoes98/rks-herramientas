// Genera lo que se importa en Avelon: XML, Excel maestro y carpeta de fotos (mismo formato que el generador del robot de Producto).
import { NA, norm, sinSignos, SECCIONES, FAMILIAS, MATERIALES, TACONES, CORTES, CATEGORIAS, PERIODOS, COLORES } from './alta-reglas.js';
import { tallasYEan } from './alta-cruce.js';

const CABECERA = `<?xml version="1.0" encoding="utf-8"?>
<Catalog>
  <Supplier>Avelon</Supplier>
  <GroupInfo>
    <Group1>Sección</Group1>
    <Group2>Familia</Group2>
    <Group3>Material</Group3>
    <Group4>Tacón</Group4>
    <Group5>Corte</Group5>
    <Group6>Categoría</Group6>
    <Group7>Periodo venta</Group7>
    <Group8>Subtemporada</Group8>
    <Group14>VENTA PROMO RKS</Group14>
  </GroupInfo>
  <SupplierInfoNames>
    <SupplierInfo1>Descr</SupplierInfo1>
    <SupplierInfo2>Desc.fab</SupplierInfo2>
    <SupplierInfo3>Cod.Alfa</SupplierInfo3>
    <SupplierInfo4>Observ</SupplierInfo4>
    <SupplierInfo5>Horma</SupplierInfo5>
    <SupplierInfo6>Referencia Proveedor</SupplierInfo6>
    <SupplierInfo7 />
    <SupplierInfo8 />
  </SupplierInfoNames>
`;
// eslint-disable-next-line no-control-regex
const esc = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const nodo = (n, v) => (v ? `<${n}>${esc(v)}</${n}>` : `<${n} />`);

function nombreFoto(a) {
  const base = (a.Modelo || a.Style).replace(/ /g, '-').replace(/[^A-Za-z0-9_-]/g, '');
  return `${a.Temporada === 'V27' ? '' : `${a.Temporada}-`}${base}_${norm(a.Color).replace(/[^A-Z]/g, '')}`;
}

function itemXml(a, talla, ean, carpeta) {
  return `  <Item>
    ${nodo('EAN', ean)}
    <Style>${esc(a.Style)}</Style>
    <Brand>${esc(a.Marca)}</Brand>
    <Color>${esc(a.Color)}</Color>
    <Season>${a.Temporada}</Season>
    <Size>${esc(talla)}</Size>
    <PurchasePrice>${Number(a.Coste).toFixed(2)}</PurchasePrice>
    <RetailPrice>${Number(a.PVP).toFixed(2)}</RetailPrice>
    <Group1>${esc(a.Seccion)}</Group1>
    <Group2>${esc(a.Familia)}</Group2>
    <Group3>${esc(a.Material)}</Group3>
    <Group4>${esc(a.Tacon)}</Group4>
    <Group5>${esc(a.Corte)}</Group5>
    <Group6>${esc(a.Categoria)}</Group6>
    <Group7>${esc(a.Periodo)}</Group7>
    <Group8>${esc(a.Subtemporada)}</Group8>
    <Group14>${NA}</Group14>
    <SupplierInfo1>${esc(sinSignos(a.Descr))}</SupplierInfo1>
    <SupplierInfo2 />
    <SupplierInfo3 />
    ${nodo('SupplierInfo4', a.Obs)}
    <SupplierInfo5 />
    <SupplierInfo6>${esc(a.Modelo)}</SupplierInfo6>
    <SupplierInfo7 />
    <SupplierInfo8 />
    <Formula />
    <PhotoPath>${esc(carpeta)}\\${esc(a.Foto)}</PhotoPath>
  </Item>
`;
}

/** Estado de un artículo en el maestro. */
export const sinPrecio = a => !(a.Coste > 0) || !(a.PVP > 0);
const ORIGEN_OK = ['proforma', 'redondeado a ,95'];

/**
 * arts: fichas incluidas. op: {nombre, carpeta, medias, ref}. prepararFoto(blob, {voltear, max}) → {datos, ancho, alto}.
 * Devuelve {zip, resumen}.
 */
export async function generar(arts, op, prepararFoto, avisar = () => {}) {
  const ExcelJS = globalThis.ExcelJS, JSZip = globalThis.JSZip;
  const zip = new JSZip();
  const nombres = new Set(), hechas = new Map();
  const cola = [...arts];
  // De ocho en ocho: comprimir una a una se eterniza si la pestaña está en segundo plano
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let a = cola.shift(); a; a = cola.shift()) {
      a._mini = null;
      if (!a.foto) continue;
      try {
        const blob = await a.foto.leer();
        const [base, mini] = await Promise.all([1000, 80].map(max => prepararFoto(blob, { voltear: a.Voltear, max })));
        a._mini = mini;
        hechas.set(a, base);
      } catch (e) { console.error(e); }
      if (hechas.size % 20 === 0) avisar(`Fotos: ${hechas.size} de ${arts.length}`);
    }
  }));
  for (const a of arts) {
    a.Foto = '';
    const base = hechas.get(a);
    if (!base) continue;
    const raiz = nombreFoto(a);
    let final = `${raiz}.jpg`;
    for (let i = 2; nombres.has(final.toLowerCase()); i++) final = `${raiz}-${i}.jpg`;
    nombres.add(final.toLowerCase());
    a.Foto = final;
    a._pequena = Math.max(base.ancho, base.alto) < 300;
    zip.file(`${op.carpeta}/${final}`, base.datos, { compression: 'STORE' });
  }
  const usados = new Set();
  const resumen = [];
  // La ropa interior va en su propio XML y maestro
  const grupos = [['', arts.filter(a => !/^UNDERWEAR/.test(a.Familia))], [' UNDERWEAR', arts.filter(a => /^UNDERWEAR/.test(a.Familia))]].filter(g => g[1].length);
  for (const [suf, lista] of grupos) {
    const nombre = grupos.length > 1 || (suf && !/UNDERWEAR/i.test(op.nombre)) ? `${op.nombre}${suf}` : op.nombre;
    const partes = [], filasEan = [];
    for (const a of lista) {
      a._eanMal = false;
      const { filas } = tallasYEan(a, op.medias(a));
      a._tallas = filas.map(f => f.talla);
      if (!a.Foto) continue;
      for (const f of filas) {
        if (f.estado === 'OK' && usados.has(f.ean)) f.estado = 'repetido';
        if (f.ean) usados.add(f.ean);
        const bien = ['OK', 'sin EAN', 'continuidad'].includes(f.estado);
        if (!bien) a._eanMal = true;
        filasEan.push([a.Modelo, a.Style, a.Color, f.talla, f.ean, f.estado]);
        partes.push(itemXml(a, f.talla, bien ? f.ean : '', op.carpeta));
      }
    }
    const xml = `${CABECERA}${partes.join('')}</Catalog>\n`;
    zip.file(`${nombre} IMPORTAR.xml`, `\uFEFF${xml.replace(/\r?\n/g, '\r\n')}`);
    avisar(`Montando el maestro de ${nombre}…`);
    const libro = maestro(ExcelJS, lista, filasEan, op.ref);
    zip.file(`MAESTRO ${nombre}.xlsx`, await libro.xlsx.writeBuffer(), { compression: 'STORE' });
    const cuenta = e => filasEan.filter(f => f[5] === e).length;
    resumen.push({
      nombre, articulos: lista.length, items: partes.length, conFoto: lista.filter(a => a.Foto).length,
      ok: lista.filter(a => a._estado === 'OK').length, revisar: lista.filter(a => a._estado === 'REVISAR').length, problema: lista.filter(a => a._estado === 'PROBLEMA').length,
      ean: cuenta('OK'), sinEan: cuenta('sin EAN') + cuenta('continuidad'), eanMal: filasEan.length - cuenta('OK') - cuenta('sin EAN') - cuenta('continuidad'),
      sinFoto: lista.filter(a => !a.Foto).map(a => `${a.Style} ${a.Color}`),
    });
  }
  return { blob: await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), resumen };
}

const COLS = ['Foto', 'Marca', 'Modelo', 'Style', 'Descripción proveedor', 'Coste', 'PVP', 'Origen PVP', 'Uds', 'Familia', 'Categoría',
  'Temporada', 'Subtemporada', 'Sección', 'Tacón', 'Altura est.', 'Material', 'Fuente material', 'Corte', 'Color', 'Descr',
  'Periodo', 'Tallas', 'Confianza', 'En Avelon', 'Nota', 'Archivo foto', 'ESTADO'];
const ANCHOS = [12, 14, 16, 26, 22, 8, 8, 14, 6, 14, 12, 9, 13, 14, 13, 8, 12, 12, 11, 11, 24, 10, 8, 9, 7, 60, 30, 10];
const relleno = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${c}` } });

function maestro(ExcelJS, arts, filasEan, ref) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('MAESTRO', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
  const cab = ws.addRow(COLS);
  cab.eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = relleno('1F3864'); c.alignment = { wrapText: true }; });
  for (const a of arts) {
    const nota = [...a.Nota];
    if (!a.Foto) nota.push('SIN FOTO: no va en el XML');
    else if (a._pequena) nota.push('Foto pequeña: pedir una mejor antes de importar');
    if (a._eanMal) nota.push('EAN con problema: ver pestaña EAN');
    if (!(a.Coste > 0)) nota.push('SIN COSTE: pedir tarifa');
    a._estado = !a.Foto || sinPrecio(a) || a._eanMal ? 'PROBLEMA' : nota.length || !ORIGEN_OK.includes(a.PVPorigen) ? 'REVISAR' : 'OK';
    const t = a._tallas;
    const r = ws.addRow([null, a.Marca, a.Modelo, a.Style, a.DescrProveedor, a.Coste, a.PVP, a.PVPorigen, a.Uds || 0, a.Familia, a.Categoria, a.Temporada,
      a.Subtemporada, a.Seccion, a.Tacon, '', a.Material, a.FuenteMaterial, a.Corte, a.Color, sinSignos(a.Descr), a.Periodo, t.length > 1 ? `${t[0]}-${t[t.length - 1]}` : t[0] || '',
      'REVISADO', 'SIN COMPROBAR', nota.join(' | '), a.Foto, a._estado]);
    const color = { PROBLEMA: 'F8CBAD', REVISAR: 'FFF2CC', OK: 'C6EFCE' }[a._estado];
    for (let c = 1; c <= COLS.length; c++) r.getCell(c).fill = relleno(color);
    r.getCell(6).numFmt = '0.00'; r.getCell(7).numFmt = '0.00';
    if (a.Foto && a._mini?.ancho) {
      const id = wb.addImage({ buffer: a._mini.datos, extension: 'jpeg' });
      ws.addImage(id, { tl: { col: 0, row: r.number - 1 }, ext: { width: a._mini.ancho, height: a._mini.alto }, editAs: 'oneCell' });
      r.height = 62;
    }
  }
  const total = ws.addRow([null, 'TOTAL', null, null, null, null, null, null, arts.reduce((s, a) => s + (a.Uds || 0), 0)]);
  total.font = { bold: true };
  ANCHOS.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: arts.length + 1, column: COLS.length } };

  const vz = wb.addWorksheet('VALORES A ENLAZAR');
  vz.addRow(['Grupo', 'Valor que no está en nuestras listas']).font = { bold: true };
  const conocido = new Map();
  const campos = [['Sección', 'Seccion'], ['Familia', 'Familia'], ['Material', 'Material'], ['Tacón', 'Tacon'], ['Corte', 'Corte'], ['Categoría', 'Categoria'], ['Periodo', 'Periodo'], ['Color', 'Color'], ['Marca', 'Marca']];
  const listas = { Seccion: SECCIONES, Familia: FAMILIAS, Material: MATERIALES, Tacon: TACONES, Corte: CORTES, Categoria: CATEGORIAS, Periodo: PERIODOS, Color: COLORES, Marca: ref.marcas };
  for (const [, c] of campos) conocido.set(c, new Set(listas[c].map(x => x.trim())));
  const nuevos = new Set();
  for (const a of arts) for (const [g, c] of campos) if (a[c] !== NA && !conocido.get(c).has(String(a[c]).trim())) nuevos.add(`${g}|${a[c]}`);
  [...nuevos].sort().forEach(v => vz.addRow(v.split('|')));
  vz.addRow(['Temporada', [...new Set(arts.map(a => a.Temporada))].join(', ')]);
  vz.addRow(['Subtemporada', [...new Set(arts.map(a => a.Subtemporada))].join(', ')]);
  vz.getColumn(1).width = 16; vz.getColumn(2).width = 40;

  const et = wb.addWorksheet('EAN');
  et.addRow(['Modelo', 'Style', 'Color', 'Talla', 'EAN', 'Estado']).font = { bold: true };
  for (const f of filasEan) {
    const r = et.addRow(f);
    if (!['OK', 'sin EAN', 'continuidad'].includes(f[5])) for (let c = 1; c <= 6; c++) r.getCell(c).fill = relleno('F8CBAD');
  }
  [18, 30, 14, 8, 16, 20].forEach((w, i) => { et.getColumn(i + 1).width = w; });
  return wb;
}
