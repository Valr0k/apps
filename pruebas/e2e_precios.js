const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const conPanel of [false, true]) {
    const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/script\.google\.com/, r => conPanel ? r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, datos: { moneda: 'ARS', apps: { kioscos: { mensual: 50000, trimestral: 140000, anual: 500000 } } } }) }) : r.abort());
    await pg.route(/dolarapi/, r => r.abort());
    await pg.goto('http://localhost:8765/index.html'); await pg.waitForTimeout(1500);
    const t = await pg.$$eval('[data-precio]', xs => xs.filter(x => !x.hidden).map(x => x.textContent.replace(/\s+/g, ' ').trim()).slice(0, 3));
    console.log(conPanel ? 'con panel:' : 'sin panel:', JSON.stringify(t));
    await pg.close();
  }
  console.log('errores', errs); await b.close();
})();
