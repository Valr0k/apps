// Landing /servicio-tecnico/: carga sin errores, recursos ok, registro como app telefonos con ref
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [], faltan = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  for (const w of [1280, 390]) {
    const pg = await b.newPage({ viewport: { width: w, height: 900 } }); pg.on('pageerror', e => errs.push(e.message));
    pg.on('response', r => { if (r.url().startsWith('http://localhost') && r.status() >= 400) faltan.push(r.url()); });
    let pedido = null;
    await pg.route(/script\.google\.com/, async r => { pedido = JSON.parse(r.request().postData() || '{}'); await r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
    await pg.route(/googletagmanager|facebook|cloudflare/, r => r.abort());
    await pg.goto('http://localhost:8765/servicio-tecnico/?ref=abc123'); await pg.waitForTimeout(1500);
    await pg.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); } });
    c(w + ': título y 12 funciones', /servicio técnico/i.test(await pg.title()) && (await pg.$$('.func article')).length === 12);
    c(w + ': video con su archivo', await pg.evaluate(() => document.querySelector('video').readyState >= 1 || !!document.querySelector('video').currentSrc));
    await pg.fill('#form [name=nombre]', 'Juan'); await pg.fill('#form [name=negocio]', 'Fix Juan'); await pg.fill('#form [name=email]', 'juan@mail.com');
    await pg.waitForTimeout(3200); await pg.click('#enviar'); await pg.waitForTimeout(800);
    c(w + ': registra la app telefonos con el código del vendedor', pedido && pedido.app === 'telefonos' && pedido.ref === 'abc123', pedido);
    await pg.screenshot({ path: `/tmp/landing-st-${w}.png`, fullPage: false });
    await pg.close();
  }
  c('sin recursos faltantes', faltan.length === 0, faltan);
  c('sin errores de página', errs.length === 0, errs);
  console.log(`\n${ok} ok, ${mal} mal`); await b.close();
})();
