const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const movs = []; const llegaron = [];
  await pg.route(/script\.google\.com/, async route => {
    const q = JSON.parse(route.request().postData() || '{}'); llegaron.push(q.accion + (q.clave ? '' : '(sin clave)'));
    let r = { ok: true };
    if (q.accion === 'ingresar') r = { ok: true, config: { MARGEN_USD: 10 }, negocio: {} };
    if (q.accion === 'stock') r = { ok: true, items: [], imagenes: {} };
    if (q.accion === 'cuentas') r = { ok: true, movimientos: movs };
    if (q.accion === 'cuentaMovimiento') { if (!movs.some(m => m.id === q.datos.id)) movs.push(q.datos); r = { ok: true, movimientos: movs }; }
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(r) });
  });
  await pg.goto('http://localhost:8765/telefonos/admin.html'); await pg.waitForTimeout(800);
  const neg = await pg.evaluate(() => NEGOCIO);
  await pg.evaluate(n => localStorage.setItem('catalogo_clave_' + n, 'clave123'), neg);
  await pg.reload(); await pg.waitForTimeout(500);
  console.log('app visible:', await pg.isVisible('#app'));
  await pg.waitForTimeout(1200);
  await pg.evaluate(() => document.querySelector('#form-cuenta').closest('section,div').classList.remove('oculto'));
  await ctx.setOffline(true);
  await pg.evaluate(() => { const f = document.getElementById('form-cuenta'); f.cliente.value = 'Juan'; f.tipo.value = 'venta'; f.monto.value = '5000'; f.requestSubmit(); });
  await pg.waitForTimeout(800);
  const cola = await pg.evaluate(() => colaTec());
  console.log('sin red → cola:', cola.length, 'clave guardada en cola:', !!(cola[0] && cola[0].clave), '| servidor:', movs.length, '| pill:', await pg.textContent('#estado-red').catch(() => '-'));
  await ctx.setOffline(false); await pg.waitForTimeout(2500);
  console.log('con red → cola:', (await pg.evaluate(() => colaTec())).length, '| servidor:', movs.map(m => m.cliente + ' ' + m.monto).join(','), '| pill:', await pg.$('#estado-red') ? 'visible' : 'oculta');
  console.log('pedidos:', llegaron.join(' '), '| errores', errs); await b.close();
})();
