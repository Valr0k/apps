// Indumentaria: ticket de la venta con el plazo de cambio
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errores = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', e => errores.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8765/vestuario/index.html?demo=calzado'); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-vista="ventas"]').click()); await p.waitForTimeout(400);
  const n = await p.locator('[data-accion="ticket-venta"]').count();
  c('cada venta tiene botón Ticket', n > 0, n);
  const [pop] = await Promise.all([ctx.waitForEvent('page'), p.locator('[data-accion="ticket-venta"]').first().click()]);
  await pop.waitForLoadState(); const txt = await pop.textContent('body');
  c('el ticket muestra el negocio y el total', /Pasos Calzados/.test(txt) && /TOTAL/.test(txt), txt.slice(0, 200));
  c('el ticket dice hasta cuándo se puede cambiar (30 días)', /Cambios hasta el \d\d\/\d\d\/\d{4} \(30 días/.test(txt), txt);
  c('aclara que no es factura', /no válido como factura/.test(txt));
  // la fecha límite = fecha de la primera venta + 30
  const D = await p.evaluate(() => JSON.parse(localStorage.getItem('vestuario-datos-v1-demo-calzado')));
  const claveMarca = await p.evaluate(() => Object.keys(localStorage).find(k => k.startsWith('vestuario-marca-v1') && k.includes('calzado')));
  const ticketDe = async () => { const [w] = await Promise.all([ctx.waitForEvent('page'), p.locator('[data-accion="ticket-venta"]').first().click()]); await w.waitForLoadState(); const t = await w.textContent('body'); await w.close(); return t; };
  const m = txt.match(/Cambios hasta el (\d\d)\/(\d\d)\/(\d{4})/);
  const fechas = D.ventas.map(v => v.fecha);
  const sumar = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  c('fecha límite = una venta + 30 días', m && fechas.some(f => sumar(f, 30) === `${m[3]}-${m[2]}-${m[1]}`), [m && m[0], fechas.slice(0, 3)]);
  // plazo 15 y plazo 0
  const conPlazo = async n => { await p.evaluate(([k, n]) => { const mm = JSON.parse(localStorage.getItem(k)); mm.plazoCambioDias = n; localStorage.setItem(k, JSON.stringify(mm)); }, [claveMarca, n]); await p.reload(); await p.waitForTimeout(900); await p.evaluate(() => document.querySelector('[data-vista="ventas"]').click()); await p.waitForTimeout(300); return ticketDe(); };
  c('plazo 15: lo respeta', /\(15 días/.test(await conPlazo(15)));
  c('plazo 0: sin leyenda', !/Cambios hasta/.test(await conPlazo(0)));
  c('sin errores', errores.length === 0, errores);
  console.log(`${ok} ok, ${mal} mal`); await b.close(); process.exit(mal ? 1 : 0);
})();
