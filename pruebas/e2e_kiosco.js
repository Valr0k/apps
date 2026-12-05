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
  await pg.route(/cdn\.jsdelivr/, r => r.continue());
  await pg.goto('http://localhost:8765/kioscos/app/?k=kiosco-ana');
  await pg.waitForTimeout(1500);
  await pg.screenshot({ path: '/tmp/k0.png' });
  const vis = async sel => pg.locator(sel).first().isVisible().catch(() => false);
  if (await vis('#pantallaIngreso input')) { await pg.fill('#pantallaIngreso input[type=password], #pantallaIngreso input', 'clave-ana'); await pg.keyboard.press('Enter'); }
  await pg.waitForTimeout(2000);
  // importar no (necesita CDN) → cargar productos por API
  console.log('ls', await pg.evaluate(() => Object.keys(localStorage).join(','))); console.log('imp', JSON.stringify(S.pedir({ accion: 'importarProductos', kiosco: 'kiosco-ana', sesion: (await pg.evaluate(() => JSON.parse(localStorage.getItem('kiosco_sesion@kiosco-ana') || '{}'))).sesion, filas: [{ nombre: 'Coca 500', precio: 1500, stock: 10, codigo: '7790895000997' }] })));
  await pg.click('#pestanias [data-vista="vender"]').catch(e => errs.push('nav ' + e.message));
  await pg.reload(); await pg.waitForTimeout(2000);
  await pg.click('#pestanias [data-vista="vender"]').catch(e => errs.push('nav2 ' + e.message));
  await pg.fill('#formItemVenta [name=producto]', '7790895000997'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(300);
  await pg.click('[data-medio-admin="Fiado"]'); await pg.fill('#clienteFiado', 'Don José');
  await pg.screenshot({ path: '/tmp/k05.png' }); console.log(await pg.evaluate(() => JSON.stringify(ventaAdmin)).catch(e=>e.message), await pg.textContent('#infoProductoVenta').catch(()=>'')); await pg.click('#botonRegistrarVentaAdmin', { timeout: 3000 }).catch(e => errs.push('reg')); await pg.waitForTimeout(1500);
  await pg.click('#botonVerFiados'); await pg.waitForTimeout(1200);
  await pg.screenshot({ path: '/tmp/k1.png', fullPage: false });
  const texto = await pg.textContent('#listaFiados');
  console.log('fiados:', texto.replace(/\s+/g, ' ').trim());
  console.log('errores:', errs);
  await b.close();
})();
