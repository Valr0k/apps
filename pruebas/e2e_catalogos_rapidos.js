// Catálogos públicos: abren con lo guardado en el equipo y se actualizan solos
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0;
  const c = (t, v, x) => { v ? ok++ : (mal++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
  // ── Indumentaria ──
  { const ctx = await b.newContext(); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    let precio = 50000, demora = 0, caido = false;
    await p.route(/script\.google\.com/, async r => { if (caido) return r.abort(); if (demora) await new Promise(o => setTimeout(o, demora));
      r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, marca: { nombre: 'Tienda X' }, productos: [{ id: 'a', club: 'Boca', liga: 'Liga AR', precio, talles: { M: 2 } }, { id: 'b', club: 'River', liga: 'Liga AR', precio: 40000, talles: { L: 1 } }] }) }); });
    await p.goto('http://localhost:8765/vestuario/catalogo.html?n=tienda-x'); await p.waitForTimeout(800);
    c('ves: primera visita carga', /50\.000/.test(await p.textContent('#grilla')));
    precio = 55000; demora = 2500;
    await p.reload(); await p.waitForTimeout(500);
    c('ves: segunda visita aparece al instante con lo guardado', /50\.000/.test(await p.textContent('#grilla')));
    await p.waitForTimeout(3000);
    c('ves: se actualiza sola con el precio nuevo', /55\.000/.test(await p.textContent('#grilla')));
    caido = true; await p.reload(); await p.waitForTimeout(800);
    c('ves: sin conexión muestra lo último', /55\.000/.test(await p.textContent('#grilla')));
    c('ves: sin errores', !errs.length, errs); await ctx.close(); }
  // ── Tecnología ──
  { const ctx = await b.newContext(); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    let precio = 900, demora = 0;
    await p.route(/script\.google\.com/, async r => { if (demora) await new Promise(o => setTimeout(o, demora));
      r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, tienda: { nombre: 'Celus' }, imagenes: {}, equipos: [{ id: 'e1', tipo: 'Celular', marca: 'Apple', modelo: 'iPhone 13', capacidad_gb: 128, color: 'Negro', estado: 'Nuevo', precio, cantidad: 1, actualizado: '2026-12-14', categoria: 'iPhone' }] }) }); });
    await p.goto('http://localhost:8765/telefonos/index.html?n=celus'); await p.waitForTimeout(900);
    const t1 = await p.textContent('body');
    c('tec: primera visita carga', /900/.test(t1), t1.slice(0, 200));
    precio = 950; demora = 2500;
    await p.reload(); await p.waitForTimeout(500);
    c('tec: segunda visita aparece al instante', /iPhone 13/.test(await p.textContent('body')) && /900/.test(await p.textContent('body')));
    await p.waitForTimeout(3000);
    c('tec: se actualiza sola', /950/.test(await p.textContent('body')));
    c('tec: sin errores', !errs.length, errs); await ctx.close(); }
  await b.close(); console.log(`\n${ok} ok, ${mal} mal`);
})();
