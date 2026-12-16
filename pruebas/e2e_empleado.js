// Pantallas del perfil empleado: Tecnología (panel con el backend simulado) e Indumentaria (demo "Ver como empleado")
const { chromium } = require('playwright');
const vm = require('vm');
const { crear } = require('./sim_tec');
const RAIZ = 'http://localhost:8765/';
(async () => {
  const S = crear(); S.alta('taller', 'clave-dueno-1');
  vm.runInContext(`(function(){ seleccionarNegocio(leerNegocios().find(x => x.slug === 'taller')); const h = libro().getSheetByName(HOJA_STOCK) || libro().insertSheet(HOJA_STOCK);
    if (h.getLastRow() < 1) h.appendRow(COLUMNAS); if (!libro().getSheetByName(HOJA_HISTORIAL)) libro().insertSheet(HOJA_HISTORIAL);
    const fila = o => COLUMNAS.map(k => o[k] === undefined ? '' : o[k]);
    h.appendRow(fila({ id: 'A1', clave: 'x1', tipo: 'Nuevo', marca: 'Samsung', modelo: 'Galaxy A54', capacidad_gb: 128, color: 'Negro', precio_proveedor: 200, precio_venta: 280, cantidad: 2, disponible: 'SI', categoria: 'Android' })); })()`, S.ctx);
  const P = o => S.post(Object.assign({ negocio: 'taller', equipo: 'pc' }, o));
  const D = P({ accion: 'ingresar', clave: 'clave-dueno-1' }).sesion;
  P({ accion: 'stTecnicos', clave: D, lista: [{ nombre: 'Lean', clave: 'tecnico-123' }, { nombre: 'Caro', clave: 'empleado-123', rol: 'empleado' }] });
  const b = await chromium.launch(); let ok = 0, mal = 0; const errores = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const pagina = async () => { const pg = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage(); pg.on('pageerror', e => errores.push(e.message));
    await pg.route(/script\.google\.com/, async rr => { let q = {}; try { q = JSON.parse(rr.request().postData() || '{}'); } catch (e) {} await rr.fulfill({ contentType: 'application/json', body: JSON.stringify(S.post(q)) }); });
    await pg.route(/googletagmanager|facebook|dolarapi|accounts\.google|apis\.google/, rr => rr.abort()); return pg; };

  // ── Tecnología: el dueño ve el perfil en Ajustes ──
  let pg = await pagina();
  await pg.goto(RAIZ + 'telefonos/admin.html?n=taller'); await pg.waitForTimeout(500);
  await pg.fill('#form-login input[type=password]', 'clave-dueno-1'); await pg.click('#btn-login'); await pg.waitForTimeout(1000);
  await pg.click('.tabs button[data-vista="st"]'); await pg.waitForTimeout(800);
  await pg.click('#st-ajustes-btn'); await pg.waitForTimeout(500);
  c('Ajustes lista técnicos y empleados con su perfil', await pg.$$eval('.st-tec-fila .t-rol', s => s.map(x => x.value).join(',')) === 'tecnico,empleado');
  // ── Tecnología: entra el empleado ──
  pg = await pagina();
  await pg.goto(RAIZ + 'telefonos/admin.html?n=taller'); await pg.waitForTimeout(500);
  await pg.fill('#form-login input[type=password]', 'empleado-123'); await pg.click('#btn-login'); await pg.waitForTimeout(1200);
  const tabs = await pg.$$eval('.tabs button', bs => bs.filter(x => !x.hidden).map(x => x.dataset.vista).join(','));
  c('empleado ve Stock, Cuentas y Servicio técnico', tabs === 'stock,cuentas,st', tabs);
  c('título con su nombre', /Caro/.test(await pg.textContent('#titulo-tienda')));
  await pg.click('details.producto summary'); await pg.waitForTimeout(200);
  const txt = await pg.textContent('#lista-stock');
  c('stock sin costo y sin cambiar precio', !/Costo/.test(txt) && !/Cambiar precio/.test(txt) && /Vendí 1/.test(txt), txt.slice(0, 200));
  c('sin importar ni Tiendanube', await pg.isHidden('#btn-importar') && await pg.isHidden('#btn-tiendanube'));
  await pg.click('.tabs button[data-vista="st"]'); await pg.waitForTimeout(800);
  c('servicio técnico sin caja, reportes ni ajustes', await pg.isHidden('#st-ajustes-btn') && (await pg.$('#st-caja-btn') ? await pg.isHidden('#st-caja-btn') : true) && (await pg.$('#st-reportes-btn') ? await pg.isHidden('#st-reportes-btn') : true));

  // ── Indumentaria: demo, ver como empleado ──
  pg = await pagina();
  await pg.goto(RAIZ + 'vestuario/index.html?demo=1#conexion'); await pg.waitForTimeout(800);
  c('demo ofrece ver como empleado', !!(await pg.$('[data-accion="demo-rol"]')));
  await pg.click('[data-accion="demo-rol"]'); await pg.waitForTimeout(1200);
  const nav = await pg.$$eval('#nav a', as => as.filter(a => getComputedStyle(a).display !== 'none').map(a => a.dataset.vista).join(','));
  c('empleado: menú sin resumen, gastos ni marca', nav === 'ventas,stock,clientes,conexion', nav);
  await pg.goto(RAIZ + 'vestuario/index.html?demo=1#resumen'); await pg.waitForTimeout(800);
  c('el resumen lo manda a ventas', (await pg.evaluate(() => location.hash)) === '#ventas');
  await pg.goto(RAIZ + 'vestuario/index.html?demo=1#stock'); await pg.waitForTimeout(800);
  const cab = await pg.$$eval('thead th', ths => ths.filter(t => getComputedStyle(t).display !== 'none').map(t => t.textContent.trim()).join('|'));
  c('stock sin Costo ni Margen', !/Costo|Margen/.test(cab) && /Precio/.test(cab), cab);
  c('sin botón de nuevo producto', await pg.isHidden('[data-accion="nuevo-producto"]'));
  await pg.goto(RAIZ + 'vestuario/index.html?demo=1#conexion'); await pg.waitForTimeout(800);
  await pg.click('[data-accion="demo-rol"]'); await pg.waitForTimeout(1200);
  await pg.goto(RAIZ + 'vestuario/index.html?demo=1#resumen'); await pg.waitForTimeout(800);
  c('vuelve a dueño y ve el resumen', (await pg.evaluate(() => location.hash)) === '#resumen' && await pg.isVisible('#nav a[data-vista="gastos"]'));
  c('sin errores de JavaScript', errores.length === 0, errores);
  await b.close();
  console.log(ok + ' ok, ' + mal + ' mal');
})();
