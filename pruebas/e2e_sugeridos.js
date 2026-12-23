// Kioscos: productos sugeridos (catálogo base) y código desconocido que está en el catálogo
const { chromium } = require('playwright');
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const CAT = [['7790895000997', 'GASEOSA COCA-COLA', 'COCA COLA', '500 ml', 'Bebidas', 1500], ['77949677', 'CHOC. KINDER X4', 'KINDER', '50 g', 'Golosinas', 3790], ['7790040133587', 'ALF.AGUILA MINITORTA CLAS', 'AGUILA', '69 g', 'Golosinas', 2380], ['7622300742584', 'ALF.TERRABUSI CHOC', 'TERRABUSI', '300 g', 'Golosinas', 8750]];
(async () => {
  const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 1000 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/script\.google\.com/, async r => { const q = JSON.parse(r.request().postData() || '{}'); const res = q.accion === 'catalogoBase' ? { ok: true, datos: CAT } : S.pedir(q); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) }); });
  await pg.goto('http://localhost:8765/kioscos/app/?k=kiosco-ana'); await pg.waitForTimeout(1500);
  if (await pg.locator('#pantallaIngreso input').first().isVisible().catch(() => false)) { await pg.fill('#pantallaIngreso input', 'clave-ana'); await pg.keyboard.press('Enter'); }
  await pg.waitForTimeout(2000);
  const ses = (await pg.evaluate(() => JSON.parse(localStorage.getItem('kiosco_sesion@kiosco-ana') || '{}'))).sesion;
  S.pedir({ accion: 'importarProductos', kiosco: 'kiosco-ana', sesion: ses, filas: [{ nombre: 'Coca 500', precio: 1500, stock: 10, codigo: '7790895000997' }] });
  await pg.reload(); await pg.waitForTimeout(2000);
  // código desconocido en la venta que sí está en el catálogo base: propone cargarlo al stock con sus datos
  let ok = 0, mal = 0; const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  await pg.evaluate(() => localStorage.removeItem('kiosco_catbase'));
  await pg.click('#pestanias [data-vista="vender"]'); await pg.waitForTimeout(300);
  await pg.mouse.click(5, 900); await pg.keyboard.type('7622300742584', { delay: 5 }); await pg.keyboard.press('Enter'); await pg.waitForTimeout(1200);
  const aviso = (await pg.textContent('#avisos')).replace(/\s+/g, ' ');
  c('avisa que el código no está en el stock pero sí en el catálogo', /TERRABUSI|Terrabusi/i.test(aviso), aviso.slice(0, 200));
  await pg.click('#avisos .aviso button'); await pg.waitForTimeout(500);
  const form = await pg.evaluate(() => { const f = document.getElementById('formProducto').elements; return { nombre: f.nombre.value, codigo: f.codigo.value, categoria: f.categoria.value }; });
  c('abre Stock con el producto precargado', /terrabusi/i.test(form.nombre) && form.codigo === '7622300742584', form);
  c('el código conocido (Coca) se vende directo', await (async () => { await pg.click('#pestanias [data-vista="vender"]'); await pg.waitForTimeout(300); await pg.mouse.click(5, 900); await pg.keyboard.type('7790895000997', { delay: 5 }); await pg.keyboard.press('Enter'); await pg.waitForTimeout(800); return /Coca/i.test(await pg.textContent('#vista-vender')); })());
  c('sin errores', errs.length === 0, errs);
  console.log(`${ok} ok, ${mal} mal`); await b.close(); process.exit(mal ? 1 : 0);
})();
