// Modo sin conexión del kiosco: venta sin internet → queda en cola → al volver se sube una sola vez
const { chromium } = require('playwright');
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  let ventasServidor = 0;
  await pg.route(/script\.google\.com/, async r => {
    const q = JSON.parse(r.request().postData() || '{}'); const res = S.pedir(q);
    if (q.accion === 'registrarVenta' && res.ok && !(res.datos && res.datos.yaRegistrada)) ventasServidor++;
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) });
  });
  await pg.goto('http://localhost:8765/kioscos/app/?k=kiosco-ana'); await pg.waitForTimeout(1500);
  if (await pg.locator('#pantallaIngreso input').first().isVisible().catch(() => false)) { await pg.fill('#pantallaIngreso input', 'clave-ana'); await pg.keyboard.press('Enter'); }
  await pg.waitForTimeout(2000);
  const ses = (await pg.evaluate(() => JSON.parse(localStorage.getItem('kiosco_sesion@kiosco-ana') || '{}'))).sesion;
  S.pedir({ accion: 'importarProductos', kiosco: 'kiosco-ana', sesion: ses, filas: [{ nombre: 'Coca 500', precio: 1500, stock: 10, codigo: '7790895000997' }] });
  await pg.reload(); await pg.waitForTimeout(2000);
  await pg.click('#pestanias [data-vista="vender"]');
  // se corta internet
  await ctx.setOffline(true); await pg.waitForTimeout(300);
  await pg.fill('#formItemVenta [name=producto]', '7790895000997'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(300);
  await pg.click('[data-medio-admin="Efectivo"]').catch(()=>{}); await pg.click('#botonRegistrarVentaAdmin', { timeout: 5000 }).catch(async e => { console.log('btn', await pg.evaluate(() => JSON.stringify(ventaAdmin))); }); await pg.waitForTimeout(800);
  const cola1 = await pg.evaluate(() => (JSON.parse(localStorage.getItem('kiosco_cola@kiosco-ana') || '[]')).length);
  console.log('sin conexión → en cola:', cola1, '| cartel:', await pg.textContent('#estadoRed').catch(() => '-'), '| en servidor:', ventasServidor);
  await pg.reload().catch(() => {}); await pg.waitForTimeout(1500);   // abrir de nuevo sin internet (sin service worker en http: solo prueba la cola)
  // vuelve internet
  await ctx.setOffline(false); await pg.waitForTimeout(500);
  if (!(await pg.$('#estadoRed'))) { await pg.goto('http://localhost:8765/kioscos/app/?k=kiosco-ana'); }
  await pg.waitForTimeout(5000);
  const cola2 = await pg.evaluate(() => (JSON.parse(localStorage.getItem('kiosco_cola@kiosco-ana') || '[]')).length);
  console.log('con conexión → en cola:', cola2, '| en servidor:', ventasServidor);
  // el mismo ticket reenviado no se duplica
  const r2 = S.pedir({ accion: 'listarTodo', kiosco: 'kiosco-ana', sesion: ses });
  console.log('errores:', errs);
  await b.close();
})();
