// ?interno=1: el equipo deja de cargar Analytics/Ads/Meta (queda guardado); ?interno=0 vuelve a contar
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errores = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x)); } };
  const ctx = await b.newContext(); const p = await ctx.newPage(); p.on('pageerror', e => errores.push(e.message));
  await ctx.route(/googletagmanager|facebook|connect\.facebook|script\.google|challenges\.cloudflare/, r => r.fulfill({ body: '' }));
  const medido = () => p.evaluate(() => !!document.querySelector('script[src*="googletagmanager"]') || typeof window.fbq === 'function');
  const base = 'http://localhost:8765/';
  await p.goto(base + 'index.html'); await p.waitForTimeout(2600);
  c('sin marcar: carga la medición', await medido());
  await p.goto(base + 'index.html?interno=1'); await p.waitForTimeout(2600);
  c('con ?interno=1 no carga nada', !(await medido()));
  c('muestra el aviso', /ya no cuenta/.test(await p.textContent('body')));
  for (const pag of ['kioscos.html', 'camisetas.html', 'telefonos.html', 'zapaterias/', 'servicio-tecnico/']) { await p.goto(base + pag); await p.waitForTimeout(2600); c(pag + ': sigue sin medir (guardado)', !(await medido())); }
  await p.goto(base + 'kioscos.html?interno=0'); await p.waitForTimeout(2600);
  c('?interno=0 vuelve a medir', await medido());
  c('sin errores', errores.length === 0, errores);
  console.log(`${ok} ok, ${mal} mal`); await b.close(); process.exit(mal ? 1 : 0);
})();
