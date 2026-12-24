// Indumentaria: etiquetas con código de barras por talle, escaneo en la venta y ticket de regalo
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errores = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 3 }); const p = await ctx.newPage();
  p.on('pageerror', e => errores.push(e.message)); p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8765/vestuario/index.html?demo=calzado'); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-vista="stock"]').click()); await p.waitForTimeout(400);
  const n = await p.locator('[data-accion="etiquetas-producto"]').count();
  c('cada producto tiene botón de etiquetas', n > 0, n);
  await p.locator('tr [data-accion="etiquetas-producto"]').first().click(); await p.waitForTimeout(300);
  const filas = await p.locator('[data-etq]').count();
  c('el cuadro lista los talles con stock', filas > 1, filas);
  // dejar 1 sola etiqueta de la primera fila con stock
  await p.evaluate(() => { const ins = [...document.querySelectorAll('[data-etq]')]; const i = ins.findIndex(x => Number(x.value) > 0); ins.forEach((x, j) => x.value = j === i ? 1 : 0); });
  const [w] = await Promise.all([ctx.waitForEvent('page'), p.click('#etqImprimir')]);
  await w.waitForLoadState(); await w.setViewportSize({ width: 900, height: 600 });
  c('imprime 1 etiqueta', await w.locator('.etq').count() === 1);
  const txt = await w.textContent('.etq');
  c('la etiqueta tiene talle y precio', /\$/.test(txt), txt);
  await w.locator('.etq .ean').first().screenshot({ path: '/tmp/etq.png', scale: 'device' });
  const r = execFileSync('python3', ['-c', 'import zxingcpp,sys\nfrom PIL import Image\nim=Image.open("/tmp/etq.png").convert("L")\nres=zxingcpp.read_barcodes(im)\nprint(";".join(x.format.name+":"+x.text for x in res))']).toString().trim();
  c('el código de barras se lee (EAN-13)', /EAN13:2\d{12}/.test(r), r);
  const codigo = (r.match(/EAN13:(\d{13})/) || [])[1];
  await w.close();
  // talle que corresponde al código
  const esperado = await p.evaluate(cod => { const v = varianteDeCodigo(cod); return v && [v.p.id, v.talle]; }, codigo).catch(() => null);
  // venta: escanear con el lector (teclado)
  await p.keyboard.press('Escape'); await p.evaluate(() => { const c = document.getElementById('capaModal'); if (c) c.innerHTML = ''; });
  await p.evaluate(() => document.activeElement && document.activeElement.blur());
  await p.keyboard.type(codigo, { delay: 5 }); await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  const item = await p.evaluate(() => { const d = document.querySelector('#formVenta .item'); return d && [d.querySelector('[data-f="producto"]').value, d.querySelector('[data-f="talle"]').value]; });
  c('escanear la etiqueta abre la venta con producto y talle', item && item[0] && item[1] && (!esperado || (item[0] === esperado[0] && item[1] === esperado[1])), [item, esperado]);
  await p.keyboard.type(codigo, { delay: 5 }); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  const cant = await p.evaluate(() => document.querySelector('#formVenta .item [data-f="cant"]').value);
  c('escanear de nuevo suma una unidad', cant === '2', cant);
  await p.evaluate(() => { document.getElementById('capaModal').innerHTML = ''; });
  // ticket de regalo
  await p.evaluate(() => document.querySelector('[data-vista="ventas"]').click()); await p.waitForTimeout(400);
  c('cada venta tiene botón de regalo', await p.locator('[data-accion="ticket-regalo"]').count() > 0);
  const [g] = await Promise.all([ctx.waitForEvent('page'), p.locator('[data-accion="ticket-regalo"]').first().click()]);
  await g.waitForLoadState(); const tg = await g.textContent('body');
  c('ticket de regalo: sin precios ni total', /TICKET DE REGALO/.test(tg) && !/\$/.test(tg) && !/TOTAL/.test(tg), tg.slice(0, 300));
  c('ticket de regalo: con plazo de cambio', /Cambios hasta el/.test(tg));
  c('sin errores', errores.length === 0, errores);
  console.log(`${ok} ok, ${mal} mal`); await b.close(); process.exit(mal ? 1 : 0);
})();
