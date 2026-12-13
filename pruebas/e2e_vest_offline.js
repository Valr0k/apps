// Indumentaria sin conexión: el cambio queda en el equipo y se sube solo al volver
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const servidor = { productos: [], ventas: [], clientes: [], gastos: [], facturas: [], tiendanube: [] }; let escrituras = 0;
  await pg.route(/script\.google\.com/, async route => {
    const q = JSON.parse(route.request().postData() || '{}');
    if (q.accion === 'escribir') { escrituras++; (q.ops || []).forEach(o => { const c = (servidor[o.col] = servidor[o.col] || []); const i = c.findIndex(x => x.id === (o.obj ? o.obj.id : o.id)); if (o.tipo === 'guardar') { if (i >= 0) c[i] = o.obj; else c.push(o.obj); } else if (i >= 0) c.splice(i, 1); }); }
    route.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, datos: servidor, marca: { nombre: 'X' }, arca: null }) });
  });
  await pg.goto('http://localhost:8765/vestuario/index.html?n=x#conexion'); await pg.waitForTimeout(600);
  await pg.fill('#cxClave', 'secreta123'); await pg.click('#cxBoton'); await pg.waitForTimeout(1200);
  await pg.goto('http://localhost:8765/vestuario/index.html?n=x#stock'); await pg.waitForTimeout(1200);
  await ctx.setOffline(true); await pg.waitForTimeout(300);
  await pg.click('[data-accion="nuevo-producto"]'); await pg.waitForTimeout(300);
  await pg.fill('#pClub', 'Boca'); await pg.fill('#pCosto', '100'); await pg.fill('#pPrecio', '200');
  await pg.$$eval('[data-talle]', xs => { xs[2].value = '3'; });
  await pg.click('[data-guardar]'); await pg.waitForTimeout(1200);
  const pend = await pg.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('vestuario-pendientes')) || '[]').length));
  console.log('sin red → pendientes:', pend, '| en servidor:', servidor.productos.length, '| estado:', (await pg.textContent('#estadoDatos')).trim());
  await ctx.setOffline(false); await pg.waitForTimeout(3000);
  const pend2 = await pg.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('vestuario-pendientes')).length);
  console.log('con red → claves de pendientes:', pend2, '| en servidor:', servidor.productos.map(p => p.club).join(','), '| estado:', (await pg.textContent('#estadoDatos')).trim());
  console.log('errores', errs); await b.close();
})();
