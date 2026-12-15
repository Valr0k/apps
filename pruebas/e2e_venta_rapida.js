// Venta rápida del kiosco: con un servidor lento, se confirma al instante y llega igual al servidor
const { chromium } = require('playwright');
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
let ok = 0, mal = 0; const c = (t, v, x) => { v ? ok++ : (mal++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 1000 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  let demora = 0, ventasServidor = 0;
  await pg.route(/script\.google\.com/, async r => {
    const q = JSON.parse(r.request().postData() || '{}');
    if (demora) await new Promise(ok => setTimeout(ok, demora));
    const res = S.pedir(q); if (q.accion === 'registrarVenta' && res.ok) ventasServidor++;
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) });
  });
  await pg.goto('http://localhost:8765/kioscos/app/?k=kiosco-ana'); await pg.waitForTimeout(1500);
  await pg.fill('#pantallaIngreso input[type=password], #pantallaIngreso input', 'clave-ana'); await pg.keyboard.press('Enter');
  await pg.waitForTimeout(2000);
  await pg.click('#pestanias [data-vista="vender"]'); await pg.waitForTimeout(1500);
  demora = 2500;   // servidor lento
  const vender = async (producto, precio) => {
    await pg.fill('#formItemVenta [name=producto]', producto); await pg.keyboard.press('Enter'); await pg.waitForTimeout(200);
    const pr = await pg.$('#formItemVenta [name=precio]'); if (pr && precio) { await pr.fill(String(precio)); await pg.keyboard.press('Enter'); await pg.waitForTimeout(200); }
    await pg.click('[data-medio-admin="Efectivo"]').catch(() => {});
    const t0 = Date.now(); await pg.click('#botonRegistrarVentaAdmin');
    await pg.waitForFunction(() => /Venta registrada/.test(document.body.innerText), null, { timeout: 8000 });
    return Date.now() - t0;
  };
  const ms = await vender('Alfajor rápido', 900);
  c('la venta se confirma al instante (< 800 ms con servidor de 2,5 s)', ms < 800, ms);
  c('no aparece el aviso de "por subir"', !(await pg.evaluate(() => { const e = document.getElementById('estadoRed'); return e && e.offsetParent && /por subir/.test(e.textContent); })));
  await pg.waitForTimeout(4500);
  c('la venta llegó al servidor', ventasServidor === 1, ventasServidor);
  c('la cola quedó vacía', await pg.evaluate(() => !(localStorage.getItem(Object.keys(localStorage).find(k => /kiosco_cola/.test(k)) || '') || '').includes('registrarVenta')));
  // dos ventas seguidas: las dos llegan, en orden
  await vender('Chicle', 300); await vender('Agua', 1200);
  await pg.waitForTimeout(8000);
  c('dos ventas seguidas llegan al servidor', ventasServidor === 3, ventasServidor);
  const lineas = S.pedir({ accion: 'misVentas', kiosco: 'kiosco-ana', sesion: await pg.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /kiosco_sesion/.test(k)))).sesion) });
  c('el servidor tiene las 3 ventas', lineas.ok && ['Alfajor rápido', 'Chicle', 'Agua'].every(n => JSON.stringify(lineas.datos).includes(n)), lineas.datos && lineas.datos.length);
  c('sin errores de página', !errs.length, errs);
  await b.close(); console.log(`\n${ok} ok, ${mal} mal`);
})();
