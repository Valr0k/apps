// Lector de código de barras en el kiosco: agrega solo, suma si se repite, avisa si no existe
const { chromium } = require('playwright');
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 1000 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/script\.google\.com/, async r => { const res = S.pedir(JSON.parse(r.request().postData() || '{}')); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) }); });
  await pg.goto('http://localhost:8765/kioscos/app/?k=kiosco-ana'); await pg.waitForTimeout(1500);
  if (await pg.locator('#pantallaIngreso input').first().isVisible().catch(() => false)) { await pg.fill('#pantallaIngreso input', 'clave-ana'); await pg.keyboard.press('Enter'); }
  await pg.waitForTimeout(2000);
  const ses = (await pg.evaluate(() => JSON.parse(localStorage.getItem('kiosco_sesion@kiosco-ana') || '{}'))).sesion;
  S.pedir({ accion: 'importarProductos', kiosco: 'kiosco-ana', sesion: ses, filas: [{ nombre: 'Coca 500', precio: 1500, stock: 10, codigo: '7790895000997' }] });
  await pg.reload(); await pg.waitForTimeout(2000);
  await pg.click('#pestanias [data-vista="vender"]'); await pg.waitForTimeout(300);
  const lector = async codigo => { await pg.keyboard.type(codigo, { delay: 5 }); await pg.keyboard.press('Enter'); await pg.waitForTimeout(300); };
  await pg.click('#formItemVenta [name=producto]'); await lector('7790895000997');            // con el cursor en Producto
  await pg.evaluate(() => document.activeElement.blur()); await pg.mouse.click(5, 900); await lector('7790895000997');   // sin cursor en ningún campo
  const items = await pg.evaluate(() => ventaAdmin.items.map(i => i.producto + ' x' + i.cantidad).join(', '));
  console.log('venta:', items);
  await pg.mouse.click(5, 900); await pg.keyboard.type('1234567890123', { delay: 5 }); await pg.keyboard.press('Enter'); await pg.waitForTimeout(100); console.log('campo:', await pg.inputValue('#formItemVenta [name=producto]'), await pg.evaluate(() => document.getElementById('avisos') ? document.getElementById('avisos').innerHTML.slice(0,200) : 'sin #avisos'));
  console.log('aviso:', (await pg.textContent('#avisos').catch(() => '')).trim().slice(0, 80), '| items:', await pg.evaluate(() => ventaAdmin.items.length));
  console.log('errores:', errs); await b.close();
})();
