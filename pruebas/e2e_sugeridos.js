// Kioscos: productos sugeridos (catálogo base) y código desconocido que está en el catálogo
const { chromium } = require('playwright');
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const CAT = [['7790895000997', 'GASEOSA COCA-COLA', 'COCA COLA', '500 ml', 'Bebidas', 1500], ['77949677', 'CHOC. KINDER X4', 'KINDER', '50 g', 'Golosinas', 3790], ['7790040133587', 'ALF.AGUILA MINITORTA CLAS', 'AGUILA', '69 g', 'Golosinas', 2380], ['7622300742584', 'ALF.TERRABUSI CHOC', 'TERRABUSI', '300 g', 'Golosinas', 8750]];
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 1000 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/script\.google\.com/, async r => { const q = JSON.parse(r.request().postData() || '{}'); const res = q.accion === 'catalogoBase' ? { ok: true, datos: CAT } : S.pedir(q); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) }); });
  await pg.goto('http://localhost:8765/kioscos/app/?k=kiosco-ana'); await pg.waitForTimeout(1500);
  if (await pg.locator('#pantallaIngreso input').first().isVisible().catch(() => false)) { await pg.fill('#pantallaIngreso input', 'clave-ana'); await pg.keyboard.press('Enter'); }
  await pg.waitForTimeout(2000);
  const ses = (await pg.evaluate(() => JSON.parse(localStorage.getItem('kiosco_sesion@kiosco-ana') || '{}'))).sesion;
  S.pedir({ accion: 'importarProductos', kiosco: 'kiosco-ana', sesion: ses, filas: [{ nombre: 'Coca 500', precio: 1500, stock: 10, codigo: '7790895000997' }] });
  await pg.reload(); await pg.waitForTimeout(2000);
  // 1) código desconocido en la venta, que sí está en el catálogo
  await pg.click('#pestanias [data-vista="vender"]'); await pg.waitForTimeout(300);
  await pg.mouse.click(5, 900); await pg.keyboard.type('7622300742584', { delay: 5 }); await pg.keyboard.press('Enter'); await pg.waitForTimeout(800);
  console.log('manual:', await pg.evaluate(() => cargarCatalogoBase().then(x => x.length).catch(e => 'ERR ' + e.message)));
  console.log('dbg:', await pg.evaluate(() => [esAdmin(), catalogoBaseCache && catalogoBaseCache.length, typeof buscarEnCatalogoBase]));
  console.log('propuesta:', (await pg.textContent('#avisos')).replace(/\s+/g, ' ').slice(0, 160));
  await pg.click('#avisos .aviso button'); await pg.waitForTimeout(400);
  console.log('form stock:', await pg.evaluate(() => { const f = document.getElementById('formProducto').elements; return [f.nombre.value, f.codigo.value, f.categoria.value].join(' | '); }));
  // 2) productos sugeridos
  await pg.click('#botonSugeridos'); await pg.waitForTimeout(600);
  console.log('rubros:', (await pg.textContent('#sugRubros')).replace(/\s+/g, ' ').trim());
  await pg.check('#sugPrecio'); await pg.click('#sugCargar'); await pg.waitForTimeout(1500);
  const prods = await pg.evaluate(() => datos.productos.map(p => p.nombre + ' [' + p.codigo + '] $' + p.precio + ' ' + p.categoria));
  console.log('productos:', prods.join(' ; '));
  console.log('errores:', errs); await b.close();
})();
