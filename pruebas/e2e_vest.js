const { chromium } = require('playwright');
const XLSX = require('/tmp/zx/xl/package/xlsx.js');
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
  ['Listado de stock'], [],
  ['Equipo', 'Temporada', 'Modelo', 'Costo', 'Precio venta', 'S', 'M', 'L', 'XL', 'EAN'],
  ['Boca Juniors', '2026', 'Titular', '$ 25.000', '45000', 2, 3, 1, '', '7791234567890'],
  ['River Plate', '2026', 'Suplente', 24000, 44000, 1, 1, 1, 1, ''],
]), 'Stock');
XLSX.writeFile(wb, '/tmp/camisetas.xlsx');
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/xlsx\.full\.min\.js/, r => r.fulfill({ path: '/tmp/zx/xl/package/dist/xlsx.full.min.js', contentType: 'application/javascript' }));
  await pg.route(/script\.google\.com/, r => r.abort());
  await pg.goto('http://localhost:8765/vestuario/index.html');
  await pg.waitForTimeout(1500);
  await pg.click('text=Usar sin conectar'); await pg.waitForTimeout(500);
  await pg.click('nav >> text=Stock').catch(async () => { await pg.click('text=Stock'); }); await pg.waitForTimeout(500);
  const btn = pg.locator('[data-accion="importar-productos"]');
  if (!(await btn.count())) { await pg.screenshot({ path: '/tmp/v0.png' }); console.log('sin botón', errs); await b.close(); return; }
  await btn.first().click();
  await pg.setInputFiles('.imp-caja input[type=file]', '/tmp/camisetas.xlsx');
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: '/tmp/v1.png', fullPage: true });
  await pg.click('.imp-ok'); await pg.waitForTimeout(800);
  console.log(await pg.textContent('.imp-salida'));
  console.log(await pg.evaluate(() => Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k).slice(0, 600)).join('\n')));
  console.log('errores', errs);
  await b.close();
})();
