// Precios visibles en el sitio normal; versión 2 (vendedores) sin precios
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0;
  const c = (t, v, x) => { v ? ok++ : (mal++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(/script\.google\.com|dolarapi|googletagmanager|facebook|challenges\.cloudflare/, r => r.abort());
  const p = await ctx.newPage(); const errores = []; p.on('pageerror', e => errores.push(e.message));
  const B = 'http://localhost:8765/';
  const precios = () => p.evaluate(() => [...document.querySelectorAll('[data-precio]')].filter(e => !e.hidden && e.offsetParent && /\$/.test(e.textContent)).length);
  const sinPrecioVisible = () => p.evaluate(() => !/\$\s?\d/.test(document.body.innerText));
  await p.goto(B); await p.waitForTimeout(600);
  c('inicio: 3 "desde" + 3 filas de planes', await precios() >= 4, await precios());
  c('inicio: tabla de planes visible', await p.evaluate(() => !!document.querySelector('#planes').offsetParent));
  c('inicio: nav con Planes', await p.evaluate(() => [...document.querySelectorAll('nav a')].some(a => a.textContent === 'Planes' && a.offsetParent)));
  await p.evaluate(() => document.querySelectorAll('.rubro, [role=tab]').length);
  for (const [u, app] of [['kioscos.html', 'kioscos'], ['camisetas.html', 'camisetas'], ['telefonos.html', 'telefonos'], ['zapaterias/', 'camisetas'], ['servicio-tecnico/', 'telefonos']]) {
    await p.goto(B + u); await p.waitForTimeout(500);
    const t = await p.evaluate(a => { const e = document.querySelector(`[data-precio="${a}"]`); return e && !e.hidden ? e.textContent : ''; }, app);
    c('precio en ' + u, /Después de la prueba: \$/.test(t), t);
    c('nota sin "te contamos los planes" en ' + u, await p.evaluate(() => !document.querySelector('.precio-nota .solo-v2').offsetParent));
  }
  // versión 2 con link de vendedor
  await p.goto(B + '?ref=juan01'); await p.waitForTimeout(600);
  c('v2: clase activa', await p.evaluate(() => document.documentElement.classList.contains('v2')));
  c('v2: sin precios en el inicio', await sinPrecioVisible());
  c('v2: sin sección Planes', await p.evaluate(() => !document.querySelector('#planes').offsetParent));
  c('v2: ref guardado', await p.evaluate(() => JSON.parse(localStorage.getItem('tadn_ref')).c === 'juan01'));
  for (const u of ['kioscos.html', 'camisetas.html', 'telefonos.html', 'zapaterias/', 'servicio-tecnico/']) {
    await p.goto(B + u); await p.waitForTimeout(500);
    c('v2 sigue al navegar: ' + u, await sinPrecioVisible() && await p.evaluate(() => !!document.querySelector('.precio-nota .solo-v2').offsetParent));
  }
  await p.goto(B + '?v=1'); await p.waitForTimeout(500);
  c('?v=1 vuelve a mostrar precios', await precios() >= 4);
  await p.goto(B + 'v2/?utm_source=wa'); await p.waitForTimeout(900);
  c('/v2/ redirige y oculta', /\?utm_source=wa&v=2$/.test(p.url()) && await sinPrecioVisible(), p.url());
  await p.goto(B + '?v=1'); await p.goto(B + 'socios.html'); await p.waitForTimeout(300);
  c('sin errores JS', !errores.length, errores);
  // celular
  const m = await b.newPage({ viewport: { width: 390, height: 800 } }); await m.route(/script\.google\.com|dolarapi|googletagmanager|facebook|challenges/, r => r.abort());
  await m.goto(B); await m.waitForTimeout(600);
  c('celular sin desborde', await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await b.close(); console.log(`\n${ok} ok, ${mal} mal`);
})();
