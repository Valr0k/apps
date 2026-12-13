// Kioscos: stock en dos secciones (categorías y productos) con búsqueda
const { chromium } = require('playwright');
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  for (const [w, h] of [[1200, 1000], [390, 844]]) {
    const pg = await b.newPage({ viewport: { width: w, height: h } }); pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/script\.google\.com/, async r => { const res = S.pedir(JSON.parse(r.request().postData() || '{}')); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) }); });
    await pg.goto('http://localhost:8765/kioscos/app/?k=kiosco-ana'); await pg.waitForTimeout(1500);
    if (await pg.locator('#pantallaIngreso input').first().isVisible().catch(() => false)) { await pg.fill('#pantallaIngreso input[type=password], #pantallaIngreso input', 'clave-ana'); await pg.keyboard.press('Enter'); }
    await pg.waitForTimeout(1800);
    if (w === 1200) {
      const ses = await pg.evaluate(() => JSON.parse(localStorage.getItem('kiosco_sesion@kiosco-ana') || '{}').sesion);
      S.pedir({ accion: 'importarProductos', kiosco: 'kiosco-ana', sesion: ses, modo: 'sumar', filas: [
        { nombre: 'Coca Cola 500', categoria: 'BEBIDAS', precio: 1500, stock: 10, codigo: '7790895000997' }, { nombre: 'Sprite 500', categoria: 'BEBIDAS', precio: 1400, stock: 0 },
        { nombre: 'Alfajor Jorgito', categoria: 'GOLOSINAS', precio: 900, stock: 2 }, { nombre: 'Chicle Beldent', categoria: 'GOLOSINAS', precio: 500, stock: 30 },
        { nombre: 'Marlboro 20', categoria: 'PUCHOS', precio: 4500, stock: 15 }] });
      await pg.reload(); await pg.waitForTimeout(2000);
    }
    await pg.evaluate(() => document.querySelector('#pestanias [data-vista="stock"]').click()); await pg.waitForTimeout(500);
    const cats = await pg.$$eval('#listaCategoriasStock button', bs => bs.map(b => b.textContent.replace(/\s+/g, ' ').trim()));
    c(w + 'px: categorías con cantidades y sin stock', cats[0].startsWith('Todas') && cats.some(x => /BEBIDAS.*1.*2/.test(x)) && cats.length === 4, cats);
    await pg.click('[data-cat-stock="BEBIDAS"]'); await pg.waitForTimeout(300);
    c(w + 'px: tocar una categoría filtra los productos', (await pg.$$('.lista-prod li')).length === 2 && /Productos · BEBIDAS/.test(await pg.textContent('#tituloListaProductos')));
    await pg.click('[data-cat-stock=""]'); await pg.fill('#buscarProducto', 'alfa'); await pg.waitForTimeout(300);
    c(w + 'px: buscar por nombre', (await pg.$$('.lista-prod li')).length === 1 && /Jorgito/.test(await pg.textContent('.lista-prod')));
    await pg.fill('#buscarProducto', '7790895'); await pg.waitForTimeout(300);
    c(w + 'px: buscar por código de barras', /Coca Cola/.test(await pg.textContent('.lista-prod')));
    await pg.fill('#buscarProducto', ''); await pg.fill('#buscarCategoria', 'gol'); await pg.waitForTimeout(300);
    c(w + 'px: buscar categoría', (await pg.$$('#listaCategoriasStock button')).length === 1);
    await pg.fill('#buscarCategoria', ''); await pg.selectOption('#filtroStock', 'poco'); await pg.waitForTimeout(300);
    c(w + 'px: filtro poco stock', (await pg.$$('.lista-prod li')).length === 1);
    await pg.selectOption('#filtroStock', ''); await pg.click('[data-cat-stock="GOLOSINAS"]'); await pg.click('#botonNuevoProducto'); await pg.waitForTimeout(500);
    c(w + 'px: + Agregar producto lleva al formulario con la categoría elegida', await pg.inputValue('#formProducto [name=categoria]') === 'GOLOSINAS');
    await pg.click('[data-cat-stock=""]');
    await pg.click('.lista-prod [data-editar="productos"]'); await pg.waitForTimeout(500);
    c(w + 'px: Editar carga el producto en el formulario', (await pg.inputValue('#formProducto [name=nombre]')).length > 0);
    await pg.evaluate(() => scrollTo(0, 0)); await pg.screenshot({ path: `/tmp/kstock-${w}.png`, fullPage: w < 500 ? false : false });
    await pg.close();
  }
  c('sin errores de página', errs.length === 0, errs);
  console.log(`\n${ok} ok, ${mal} mal`); await b.close();
})();
