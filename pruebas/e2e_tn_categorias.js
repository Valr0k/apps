// Tiendanube: categorías con subcategoría al exportar (Indumentaria y Calzado)
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errores = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 400)); } };
  const exportar = async demo => {
    const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage();
    p.on('pageerror', e => errores.push(e.message));
    await p.goto('http://localhost:8765/vestuario/index.html?demo=' + demo); await p.waitForTimeout(1000);
    await p.evaluate(() => document.querySelector('[data-vista="stock"]').click()); await p.waitForTimeout(400);
    const [d] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => document.querySelector('[data-accion="exportar-tiendanube"]').click())]);
    const txt = fs.readFileSync(await d.path(), 'utf8'); const nombre = d.suggestedFilename(); await ctx.close();
    const filas = txt.replace(/^\uFEFF/, '').split('\r\n').map(l => l.split(','));
    const iCat = filas[0].indexOf('Categorías'), iNom = filas[0].indexOf('Nombre'), iMarca = filas[0].indexOf('Marca');
    return { nombre, filas: filas.slice(1).filter(f => f[iNom]).map(f => ({ nombre: f[iNom], cat: f[iCat], marca: f[iMarca] })) };
  };
  const ind = await exportar('1');
  c('archivo de productos (hay más que camisetas)', ind.nombre === 'productos-tiendanube.csv', ind.nombre);
  c('camisetas con subcategoría por liga', ind.filas.some(f => /^Camisetas > \S/.test(f.cat)), ind.filas.map(f => f.cat));
  c('short, buzo y jean en su categoría', ['Shorts', 'Buzos', 'Pantalones'].every(k => ind.filas.some(f => f.cat.startsWith(k))), ind.filas.map(f => f.cat));
  c('las prendas no camiseta tienen nombre', ind.filas.every(f => f.nombre.trim()), ind.filas);
  const calz = await exportar('calzado');
  c('calzado con subcategoría por marca', calz.filas.some(f => /^Calzado > \S/.test(f.cat)), calz.filas.map(f => f.cat));
  c('calzado: marca del producto', calz.filas.some(f => f.marca && f.marca !== 'Pasos Calzados'), calz.filas.map(f => f.marca));
  c('sin errores', errores.length === 0, errores);
  console.log(`${ok} ok, ${mal} mal`); await b.close(); process.exit(mal ? 1 : 0);
})();
