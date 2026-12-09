const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const item = { id: 'e1', modelo: 'iPhone 15', capacidad_gb: 128, color: 'Negro', cantidad: 2, precio_venta: 900, disponible: 'SI', tipo: 'Nuevo', marca: 'Apple', categoria: 'iPhone' };
  await pg.route(/script\.google\.com/, async route => {
    const q = JSON.parse(route.request().postData() || '{}'); let r = { ok: true };
    if (q.accion === 'ingresar') r = { ok: true, config: { MARGEN_USD: 10 }, negocio: {} };
    if (q.accion === 'stock') r = { ok: true, items: [item], imagenes: {} };
    if (q.accion === 'cuentas') r = { ok: true, movimientos: [] };
    if (q.accion === 'editar') item.cantidad = q.cambios.cantidad;
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(r) });
  });
  await pg.goto('http://localhost:8765/telefonos/admin.html?n=prueba'); await pg.waitForTimeout(500);
  await pg.fill('#clave', 'clave123'); await pg.press('#clave', 'Enter'); await pg.waitForTimeout(1000);
  await pg.click('[data-vista="stock"]'); await pg.waitForTimeout(800);
await pg.$eval('[data-acc="vendido"]', x => x.click()); await pg.waitForTimeout(800);
  console.log('oferta:', await pg.isVisible('#oferta-cuenta'));
  await pg.click('#oferta-cuenta .btn'); await pg.waitForTimeout(500);
  console.log('cuentas visible:', await pg.isVisible('#vista-cuentas'), '| form:', await pg.evaluate(() => { const f = document.getElementById('form-cuenta'); return [f.tipo.value, f.monto.value, f.detalle.value, document.activeElement.name].join(' / '); }));
  console.log('errores', errs); await b.close();
})();
