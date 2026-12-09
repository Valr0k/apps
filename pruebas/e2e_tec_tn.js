const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const item = { id: 'e1', tipo: 'Nuevo', marca: 'Apple', categoria: 'iPhone', modelo: 'iPhone 15', capacidad_gb: 128, color: 'Negro', cantidad: 2, precio_venta: 900, disponible: 'SI' };
  let tn = { conectada: false }; const tandas = [];
  await pg.route(/script\.google\.com/, async route => {
    const q = JSON.parse(route.request().postData() || '{}'); let r = { ok: true };
    if (q.accion === 'ingresar') r = { ok: true, config: { MARGEN_USD: 10 }, negocio: {} };
    if (q.accion === 'config') r = { ok: true, config: {} };
    if (q.accion === 'stock') r = { ok: true, items: [item], imagenes: {} };
    if (q.accion === 'tiendanubeEstado') r = { ok: true, tiendanube: tn };
    if (q.accion === 'tiendanubeConectar') { tn = { conectada: true, tienda: q.datos.tienda, nombre: 'Mi tienda', cotizacion: Number(q.datos.cotizacion) }; r = { ok: true, tiendanube: tn }; }
    if (q.accion === 'tiendanubeSincronizar') { tandas.push(q); tn = Object.assign({}, tn, { ultima: Date.now(), resumen: q.productos.length + ' productos' }); r = { ok: true, hechas: q.productos.length, creadas: q.productos.length, errores: [], tiendanube: tn }; }
    route.fulfill({ contentType: 'application/json', body: JSON.stringify(r) });
  });
  await pg.goto('http://localhost:8765/telefonos/admin.html?n=prueba'); await pg.waitForTimeout(500);
  await pg.fill('#clave', 'clave123'); await pg.press('#clave', 'Enter'); await pg.waitForTimeout(1000);
  await pg.click('[data-vista="config"]'); await pg.waitForTimeout(800);
  await pg.fill('#form-tn [name=tienda]', '123'); await pg.fill('#form-tn [name=token]', 'x'.repeat(30)); await pg.fill('#form-tn [name=cotizacion]', '1200');
  await pg.click('#form-tn button'); await pg.waitForTimeout(800);
  await pg.click('#btn-tn-sync'); await pg.waitForTimeout(1200);
  console.log('tandas:', tandas.length, JSON.stringify(tandas[0] && { productos: tandas[0].productos, todas: tandas[0].todas, token: 'token' in tandas[0] }));
  console.log('panel:', (await pg.textContent('#panel-tn')).slice(0, 160)); console.log('errores', errs); await b.close();
})();
