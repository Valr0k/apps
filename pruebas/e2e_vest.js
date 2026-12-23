// Indumentaria: importar un Excel/CSV de camisetas a Stock (demo, sin servidor)
const { chromium } = require('playwright');
const fs = require('fs');
fs.writeFileSync('/tmp/camisetas.csv', 'Listado de stock\n\nEquipo,Temporada,Modelo,Costo,Precio venta,S,M,L,XL,EAN\nClub Prueba Uno,2026,Titular,"$ 25.000",45000,2,3,1,,7791234567890\nClub Prueba Dos,2026,Suplente,24000,44000,1,1,1,1,\n');
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0;
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const pg = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, r => r.abort());
  await pg.goto('http://localhost:8765/vestuario/index.html?demo=1'); await pg.waitForTimeout(1200);
  const L = () => pg.evaluate(() => JSON.parse(localStorage.getItem('vestuario-datos-v1-demo')));
  const antes = (await L()).productos.length;
  await pg.evaluate(() => document.querySelector('[data-vista="stock"]').click()); await pg.waitForTimeout(400);
  await pg.evaluate(() => document.querySelector('[data-accion="importar-productos"]').click()); await pg.waitForTimeout(300);
  await pg.setInputFiles('.imp-caja input[type=file]', '/tmp/camisetas.csv'); await pg.waitForTimeout(1500);
  c('reconoce las columnas', /Equipo|Club/i.test(await pg.textContent('.imp-caja')));
  await pg.click('.imp-ok'); await pg.waitForTimeout(1000);
  const d = await L();
  c('suma 2 productos', d.productos.length === antes + 2, [antes, d.productos.length]);
  const boca = d.productos.find(p => /Prueba Uno/.test(p.club) && p.temporada === '2026' && p.modelo === 'Titular' && Number(p.precio) === 45000);
  c('Producto nuevo con precio, costo y stock por talle', boca && Number(boca.costo) === 25000 && boca.talles.S === 2 && boca.talles.M === 3 && boca.talles.L === 1, boca);
  c('código de barras', boca && String(boca.codigo) === '7791234567890', boca && boca.codigo);
  c('sin errores', errs.length === 0, errs);
  console.log(`${ok} ok, ${mal} mal`); await b.close(); process.exit(mal ? 1 : 0);
})();
