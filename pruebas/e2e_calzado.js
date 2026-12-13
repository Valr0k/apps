// Demo de calzado: matriz, avisos de centrales, cambio, reserva vencida, saldo a favor, curvas
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0;
  const c = (t, v, x) => { v ? ok++ : (mal++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
  for (const ancho of [1280, 390]) {
    const p = await b.newPage({ viewport: { width: ancho, height: 860 } }); const errores = [];
    p.on('pageerror', e => errores.push(e.message)); p.on('dialog', d => d.accept());
    const U = 'http://localhost:8765/vestuario/index.html?demo=calzado';
    await p.goto(U); await p.waitForTimeout(900);
    const ir = v => p.evaluate(v => document.querySelector(`[data-vista="${v}"]`).click(), v).then(() => p.waitForTimeout(300));
    const L = () => p.evaluate(() => JSON.parse(localStorage.getItem('vestuario-datos-v1-demo-calzado')));
    c('marca de la demo', (await p.textContent('body')).includes('Pasos Calzados'));
    c('banner apunta a /zapaterias/', await p.evaluate(() => !!document.querySelector('a[href="../zapaterias/#probar"]')));
    c('la demo de camisetas no se pisa', await p.evaluate(() => localStorage.getItem('vestuario-datos-v1-demo') === null));
    await ir('stock');
    const txt = await p.textContent('main');
    c('stock muestra marca y artículo', txt.includes('Topper') && txt.includes('52110'), txt.slice(0, 200));
    c('aviso de talles centrales agotados', await p.evaluate(() => !!document.querySelector('.aviso-centrales')));
    await p.evaluate(() => document.querySelector('[data-accion="matriz-producto"]').click()); await p.waitForTimeout(300);
    const mz = await p.evaluate(() => { const t = document.querySelector('table.matriz'); return t && { filas: t.querySelectorAll('tbody tr').length, txt: t.textContent }; });
    c('matriz con colores + vendido + comprado', mz && mz.filas >= 3 && /Vendido/.test(mz.txt) && /Comprado/.test(mz.txt), mz);
    await p.evaluate(() => document.querySelector('[data-cerrar]').click());
    // producto nuevo con curva de dama
    await p.evaluate(() => document.querySelector('[data-accion="nuevo-producto"], #botonNuevoProducto, [data-accion="agregar-producto"]')?.click()); await p.waitForTimeout(300);
    const tieneForm = await p.$('#pTipo');
    if (tieneForm) {
      await p.selectOption('#pTipo', 'c:dama'); await p.waitForTimeout(200);
      const ts = await p.evaluate(() => [...document.querySelectorAll('#pTalles .talles-form label')].map(l => l.textContent.trim()));
      c('curva Dama 34–41 en la grilla', ts[0] && ts[0].includes('34') && ts.some(t => t.includes('41')), ts);
      c('campos de calzado visibles (marca, artículo)', await p.evaluate(() => [...document.querySelectorAll('.solo-calz')].some(e => e.offsetParent)));
      await p.evaluate(() => document.querySelector('[data-cerrar]').click());
    } else c('abre el form de producto', false);
    // cambio de talle
    await ir('ventas');
    const antes = await L(); const v0 = antes.ventas.find(v => v.estado === 'Entregada');
    await p.evaluate(id => document.querySelector(`[data-accion="cambio-venta"][data-id="${id}"]`).click(), v0.id); await p.waitForTimeout(300);
    c('modal de cambio', !!(await p.$('#formCambio')));
    await p.evaluate(() => document.querySelector('[data-guardar]').click()); await p.waitForTimeout(500);
    const desp = await L(); const v1 = desp.ventas.find(v => v.id === v0.id);
    c('cambio registrado en la venta', (v1.cambios || []).length === 1 && v1.items[0].talle !== v0.items[0].talle, v1);
    // saldo a favor
    await ir('clientes');
    c('chip de saldo a favor', (await p.textContent('main')).includes('a favor'));
    // reserva vencida devuelve stock
    const d = await L(); const r = d.ventas.find(v => v.estado === 'Reservada'); const it = r.items[0];
    const prod = d.productos.find(x => x.id === it.productoId); const stockAntes = Number(prod.talles[it.talle]) || 0;
    r.vence = '2020-01-01'; await p.evaluate(d => localStorage.setItem('vestuario-datos-v1-demo-calzado', JSON.stringify(d)), d);
    await p.reload(); await p.waitForTimeout(1200);
    const d2 = await L(); const r2 = d2.ventas.find(v => v.id === r.id); const p2 = d2.productos.find(x => x.id === it.productoId);
    c('reserva vencida', r2.estado === 'Reserva vencida', r2.estado);
    c('el par vuelve al stock', Number(p2.talles[it.talle]) === stockAntes + 1, [stockAntes, p2.talles[it.talle]]);
    // Mi marca
    await ir('marca');
    c('curvas editables en Mi marca', await p.evaluate(() => { const t = document.querySelector('#mmCurvas'); return t && t.offsetParent && /Dama: 34-41/.test(t.value); }));
    const ancho2 = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    c('sin desborde horizontal ' + ancho, ancho2);
    c('sin errores JS ' + ancho, !errores.length, errores);
    await p.evaluate(() => localStorage.clear()); await p.close();
  }
  // catálogo: talles agotados tachados (simulado con datos)
  const p = await b.newPage();
  await p.route('**/macros/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, marca: { nombre: 'Pasos', whatsapp: '5491100000000', curvas: [{ id: 'hombre', nombre: 'Hombre', talles: ['40', '41', '42'] }] }, version: '1',
    productos: [{ id: 'z', club: 'Running Pro', marcaProd: 'Fila', articulo: 'R-220', tipoTalle: 'c:hombre', precio: 89000, talles: { 'Gris · 40': 2, 'Gris · 42': 1 }, tallesActivos: ['Gris · 40', 'Gris · 41', 'Gris · 42'] }] }) }));
  await p.goto('http://localhost:8765/vestuario/catalogo.html?n=demo'); await p.waitForTimeout(900);
  const hay = await p.$('.tarjeta, [data-id], article');
  if (hay) {
    await hay.click(); await p.waitForTimeout(300);
    const t = await p.evaluate(() => ({ ag: [...document.querySelectorAll('.talle.agotado')].map(b => b.textContent), txt: document.querySelector('#detalle-cuerpo')?.textContent || '' }));
    c('catálogo: 41 tachado', t.ag.includes('41'), t);
    c('catálogo: dice Número y marca', /Número/.test(t.txt) && /Fila/.test(t.txt), t.txt.slice(0, 200));
  } else console.log('(catálogo sin tarjetas con este mock: lo reviso aparte)');
  await b.close(); console.log(`\n${ok} ok, ${mal} mal`);
})();
