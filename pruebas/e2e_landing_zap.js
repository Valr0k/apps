// Landing /zapaterias/: carga sin errores, recursos, demo, registro con app camisetas, redirección /calzado/
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0;
  const c = (t, v, x) => { v ? ok++ : (mal++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
  for (const ancho of [1280, 390]) {
    const p = await b.newPage({ viewport: { width: ancho, height: 860 } }); const errores = [], rotos = []; let registro = null;
    p.on('pageerror', e => errores.push(e.message));
    p.on('response', r => { if (r.url().startsWith('http://localhost') && r.status() >= 400) rotos.push(r.url()); });
    await p.route(/script\.google\.com/, r => { registro = JSON.parse(r.request().postData() || '{}'); r.fulfill({ contentType: 'application/json', body: '{"ok":true,"mensaje":"listo"}' }); });
    await p.route(/googletagmanager|facebook|challenges\.cloudflare/, r => r.abort());
    await p.goto('http://localhost:8765/zapaterias/'); await p.waitForTimeout(800);
    c('título', /Zapaterías/.test(await p.title()));
    c('video cargado', await p.evaluate(() => new Promise(r => { const v = document.querySelector('video'); if (v.readyState >= 1) r(true); v.onloadedmetadata = () => r(true); v.onerror = () => r(false); setTimeout(() => r(v.readyState >= 1), 4000); })));
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } });
    await p.waitForTimeout(500);
    c('imágenes cargan', await p.evaluate(() => [...document.images].every(i => i.complete && i.naturalWidth > 0)), await p.evaluate(() => [...document.images].filter(i => !i.naturalWidth).map(i => i.src)));
    c('sin recursos rotos', !rotos.length, rotos);
    c('demo de calzado', await p.evaluate(() => !!document.querySelector('a[href="../vestuario/index.html?demo=calzado"]')));
    c('sin desborde', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await p.fill('[name=nombre]', 'Ana'); await p.fill('[name=negocio]', 'Calzados Ana'); await p.fill('[name=email]', 'ana@ejemplo.com'); await p.fill('[name=telefono]', '1155556666');
    await p.click('#enviar'); await p.waitForTimeout(1200);
    c('registro manda app camisetas', registro && registro.accion === 'registrar' && registro.app === 'camisetas', registro);
    c('sin errores JS', !errores.length, errores);
    await p.close();
  }
  const p = await b.newPage(); await p.goto('http://localhost:8765/calzado/?utm_source=x'); await p.waitForTimeout(600);
  c('/calzado/ redirige', /\/zapaterias\/\?utm_source=x/.test(p.url()), p.url());
  await p.goto('http://localhost:8765/index.html'); c('home enlaza zapaterías', await p.evaluate(() => document.querySelectorAll('a[href^="zapaterias/"]').length >= 2));
  await b.close(); console.log(`\n${ok} ok, ${mal} mal`);
})();
