// Indumentaria: categorías (remeras, pantalones, shorts…) en la carga, el stock y el catálogo público
const { chromium } = require('playwright');
const RAIZ = 'http://localhost:8765/vestuario/';
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errores = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const pg = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage(); pg.on('pageerror', e => errores.push(e.message));
  await pg.route(/googletagmanager|facebook|script\.google|dolarapi/, r => r.abort());
  await pg.goto(RAIZ + 'index.html?demo=1#stock'); await pg.waitForTimeout(800);
  const cats = await pg.$$eval('#stockCategoria option', o => o.map(x => x.textContent));
  c('stock filtra por categoría', cats.includes('Shorts') && cats.includes('Pantalones') && cats.includes('Camisetas'), cats);
  await pg.selectOption('#stockCategoria', 'Pantalones'); await pg.waitForTimeout(300);
  const filas = await pg.$$eval('tbody tr', t => t.map(x => x.textContent));
  c('solo los pantalones', filas.length === 1 && /Jean recto/.test(filas[0]) && /Levi/.test(filas[0]), filas);
  // carga de una remera: sin campos de camiseta, con marca
  await pg.click('[data-accion="nuevo-producto"]'); await pg.waitForTimeout(300);
  c('la categoría arranca con la del filtro', (await pg.inputValue('#pCategoria')) === 'Pantalones');
  c('la lista muestra todas las categorías', (await pg.$$eval('#pCategoriaSel option', o => o.map(x => x.value))).filter(v => ['Camisetas', 'Remeras', 'Buzos', 'Pantalones', 'Calzado'].includes(v)).length === 5);
  await pg.selectOption('#pCategoriaSel', '__otra'); c('"Otra" abre el campo para escribir', await pg.isVisible('#pCategoria'));
  await pg.selectOption('#pCategoriaSel', 'Remeras'); await pg.waitForTimeout(150);
  c('remera: sin liga, temporada, modelo ni versión', await pg.isHidden('#pLiga') && await pg.isHidden('#pTemporada') && await pg.isHidden('#pModelo') && await pg.isHidden('#pVersion'));
  c('remera: pide nombre y marca', (await pg.textContent('#pClubLabel')) === 'Nombre del producto' && await pg.isVisible('#pMarcaProd'));
  await pg.fill('#pClub', 'Remera oversize'); await pg.fill('#pMarcaProd', 'Nike'); await pg.fill('#pCosto', '8000'); await pg.fill('#pPrecio', '17000');
  const t = await pg.$$('[data-talle]'); await t[1].fill('4');
  await pg.click('[data-guardar]'); await pg.waitForTimeout(600);
  const guardado = await pg.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const v = JSON.parse(localStorage.getItem(k)); if (v && Array.isArray(v.productos)) return v.productos.find(p => p.club === 'Remera oversize'); } catch (e) {} } return null; });
  c('se guarda con su categoría y marca, sin datos de camiseta', guardado && guardado.categoria === 'Remeras' && guardado.marcaProd === 'Nike' && !guardado.modelo && !guardado.liga, guardado);
  // elegir "Calzado" cambia a una curva de números; volver a camisetas muestra los campos de camiseta
  await pg.click('[data-accion="nuevo-producto"]'); await pg.waitForTimeout(300);
  await pg.selectOption('#pCategoriaSel', 'Calzado'); await pg.waitForTimeout(150);
  c('Calzado elige una curva de números', (await pg.inputValue('#pTipo')).startsWith('c:'));
  const opsCalz = await pg.$$eval('#pTipo option', o => o.map(x => x.value));
  c('con Calzado solo se ofrecen curvas de calzado', opsCalz.length > 0 && opsCalz.every(v => v.startsWith('c:')), opsCalz);
  await pg.selectOption('#pCategoriaSel', 'Pantalones'); await pg.waitForTimeout(150);
  const opsPant = await pg.$$eval('#pTipo option', o => o.map(x => x.value));
  c('pantalones: números primero y sin curvas de calzado', opsPant[0] === 'numero' && !opsPant.some(v => v.startsWith('c:')) && (await pg.inputValue('#pTipo')) === 'numero', opsPant);
  await pg.selectOption('#pCategoriaSel', 'Medias'); await pg.waitForTimeout(150);
  c('medias: arranca en talle único', (await pg.inputValue('#pTipo')) === 'unico');
  await pg.selectOption('#pCategoriaSel', 'Camisetas'); await pg.waitForTimeout(150);
  c('Camisetas vuelve a talles de ropa y muestra club, liga y versión', (await pg.inputValue('#pTipo')) === 'adulto' && await pg.isVisible('#pLiga') && await pg.isVisible('#pVersion') && (await pg.textContent('#pClubLabel')) === 'Club o selección');
  await pg.click('[data-cerrar]');
  // talles por número para pantalones
  // catálogo público con categorías (respuesta simulada del servidor)
  const cat = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage(); cat.on('pageerror', e => errores.push(e.message));
  await cat.route(/googletagmanager|facebook|dolarapi/, r => r.abort());
  await cat.route(/script\.google\.com/, r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, marca: { nombre: 'Tienda X' }, productos: [
    { id: 'a', club: 'Boca Juniors', liga: 'Argentina', temporada: '2026', modelo: 'Titular', version: 'Hincha', tipoTalle: 'adulto', precio: 50000, talles: { M: 2 } },
    { id: 'b', club: 'Jean recto', categoria: 'Pantalones', marcaProd: "Levi's", tipoTalle: 'numero', precio: 49000, talles: { '40': 2 } },
    { id: 'c', club: 'Short', categoria: 'Shorts', marcaProd: 'Adidas', tipoTalle: 'adulto', precio: 18000, talles: { L: 1 } }] }) }));
  await cat.goto(RAIZ + 'catalogo.html?n=tienda-x'); await cat.waitForTimeout(1200);
  c('catálogo con filtro de categoría', await cat.isVisible('#categoria') && (await cat.$$eval('#categoria option', o => o.map(x => x.textContent).join(','))) === 'Todas las categorías,Camisetas,Pantalones,Shorts');
  await cat.selectOption('#categoria', 'Pantalones'); await cat.waitForTimeout(300);
  const txt = await cat.textContent('#grilla');
  c('el catálogo muestra solo pantalones, con marca y categoría', /Jean recto/.test(txt) && !/Boca/.test(txt) && /Levi's · Pantalones/.test(txt), txt.slice(0, 200));
  c('sin errores de JavaScript', errores.length === 0, errores);
  await b.close();
  console.log(ok + ' ok, ' + mal + ' mal');
})();
