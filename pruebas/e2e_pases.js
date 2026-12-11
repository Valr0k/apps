// Las páginas guardan el pase de sesión (no la clave) y lo usan en los pedidos siguientes
const { chromium } = require('playwright');
const PASE = 'eyJzIjoidGVzdCJ9AAAAAAAAAAAAAAA.' + 'a'.repeat(64);
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const c = (t, v, x) => { v ? ok++ : (mal++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x))); };
  // ── Indumentaria ──
  let pg = await b.newPage(); const pedidos = [];
  await pg.route(/script\.google\.com/, async r => {
    const d = JSON.parse(r.request().postData() || '{}'); pedidos.push(d);
    const vacio = { productos: [], ventas: [], clientes: [], gastos: [], facturas: [], tiendanube: [] };
    let resp = { ok: false, error: 'clave' };
    if (d.accion === 'marca') resp = { ok: true, marca: {} };
    else if (d.clave === 'clave-real') resp = { ok: true, datos: vacio, marca: {}, sesion: PASE };
    else if (d.clave === PASE) resp = { ok: true, datos: vacio, marca: {} };
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(resp) });
  });
  await pg.route(/googletagmanager|facebook|dolarapi/, r => r.abort());
  await pg.goto('http://localhost:8765/vestuario/index.html?n=prueba-x#conexion'); await pg.waitForTimeout(1200);
  await pg.fill('#cxClave', 'clave-real'); await pg.click('#cxBoton'); await pg.waitForTimeout(1500);
  const guardado = await pg.evaluate(() => Object.keys(localStorage).map(k => localStorage.getItem(k)).join('\n'));
  c('Indumentaria: no queda la clave en el navegador', !guardado.includes('clave-real'));
  c('Indumentaria: queda el pase', guardado.includes(PASE));
  c('Indumentaria: manda el id de equipo', pedidos.some(p => p.equipo && p.equipo.length > 8));
  pedidos.length = 0; await pg.reload(); await pg.waitForTimeout(2000);
  c('Indumentaria: al volver usa el pase', pedidos.some(p => p.clave === PASE) && !pedidos.some(p => p.clave === 'clave-real'), pedidos.map(p => p.accion + ':' + String(p.clave).slice(0, 6)));
  await pg.close();
  // ── Tecnología ──
  pg = await b.newPage(); const ped2 = [];
  await pg.route(/script\.google\.com/, async r => {
    const d = JSON.parse(r.request().postData() || '{}'); ped2.push(d);
    let resp = { ok: false, error: 'Clave incorrecta' };
    if (d.clave === 'clave-real' || d.clave === PASE) resp = { ok: true, config: { MARGEN_USD: 10, MONEDA: 'US$' }, negocio: { slug: 'x', nombre: 'X' }, items: [], imagenes: {}, movimientos: [], sesion: d.clave === 'clave-real' ? PASE : undefined };
    await r.fulfill({ contentType: 'application/json', body: JSON.stringify(resp) });
  });
  await pg.route(/googletagmanager|facebook|dolarapi/, r => r.abort());
  await pg.goto('http://localhost:8765/telefonos/admin.html?n=prueba-x'); await pg.waitForTimeout(1000);
  await pg.evaluate(() => localStorage.setItem('catalogo_clave_prueba-x', 'clave-real'));   // como lo dejaba la versión anterior
  await pg.reload(); await pg.waitForTimeout(1800);
  const g2 = await pg.evaluate(() => Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k)).join('\n'));
  c('Tecnología: la clave vieja guardada se reemplaza por el pase', !g2.includes('clave-real') && g2.includes(PASE), g2.slice(0, 300));
  c('Tecnología: entró', await pg.evaluate(() => !document.getElementById('app').classList.contains('oculto')));
  ped2.length = 0; await pg.reload(); await pg.waitForTimeout(1800);
  c('Tecnología: al volver usa el pase', ped2.length && ped2.every(p => p.clave === PASE), ped2.map(p => p.accion));
  console.log(ok, 'ok', mal, 'mal'); await b.close();
})();
