// Kioscos: modo de caja, conteo de efectivo (admin y empleado), tabla de conteos y período en Ventas
const { chromium } = require('playwright');
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const K = 'kiosco-ana';
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const abrir = async () => { const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
    await pg.route(/script\.google\.com/, async r => { const res = S.pedir(JSON.parse(r.request().postData() || '{}')); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) }); }); return pg; };
  const entrar = async (pg, clave) => { await pg.goto('http://localhost:8765/kioscos/app/?k=' + K); await pg.waitForTimeout(1500);
    if (await pg.locator('#pantallaIngreso input').first().isVisible().catch(() => false)) { await pg.fill('#pantallaIngreso input[type=password], #pantallaIngreso input', clave); await pg.keyboard.press('Enter'); }
    await pg.waitForTimeout(1800); };
  const ir = (pg, v) => pg.evaluate(v => document.querySelector(`#pestanias [data-vista="${v}"]`).click(), v);
  // admin
  const pa = await abrir(); await entrar(pa, 'clave-ana');
  const ses = await pa.evaluate(() => JSON.parse(localStorage.getItem('kiosco_sesion@kiosco-ana') || '{}').sesion);
  S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, datos: { usuarios: [{ nombre: 'Lucía', rol: 'empleado', clave: '1111' }, { nombre: 'Martín', rol: 'gerente', clave: '2222' }] } });
  const A = (accion, extra) => S.pedir(Object.assign({ accion, kiosco: K, sesion: ses }, extra));
  A('registrarVenta', { datos: { ticket: 'v1', medio: 'Efectivo', items: [{ producto: 'Coca', cantidad: 2, precio: 1500 }] } });
  A('registrarVenta', { datos: { ticket: 'v2', medio: 'Mercado Pago', items: [{ producto: 'Alfajor', cantidad: 1, precio: 900 }] } });
  await ir(pa, 'caja'); await pa.waitForTimeout(800);
  c('arranca en modo cierre', await pa.isVisible('[data-modo-caja="cierre"].activo') && await pa.isVisible('#formCierreAuto'));
  await pa.click('[data-modo-caja="conteo"]'); await pa.waitForTimeout(800);
  c('cambia a conteo y abre el conteo', await pa.isVisible('[data-modo-caja="conteo"].activo') && await pa.isVisible('#formConteoAdmin') && !(await pa.isVisible('#formCierreAuto')));
  c('el modo queda guardado en el kiosco', A('listarTodo').datos.modoCaja === 'conteo');
  await pa.click('#formConteoAdmin button[type=submit]'); await pa.waitForTimeout(300);
  c('sin los dos montos no se registra', A('listarTodo').datos.conteos.length === 0);
  await pa.fill('#formConteoAdmin [name=cajaInicial]', '2000'); await pa.fill('#formConteoAdmin [name=monto]', '2900');
  await pa.click('#formConteoAdmin button[type=submit]'); await pa.waitForTimeout(2500);
  const tabla = await pa.textContent('#tablaConteos');
  c('el conteo aparece en la tabla', /Ana/.test(tabla) && /2\.900/.test(tabla), tabla.slice(0, 300));
  // primer conteo: arrancó con la misma caja (2000); vendido en efectivo 3000 → debería separar 3000; separó 2900 → faltan 100
  c('cuentas del conteo: faltan $100', /Faltan\s*\$\s*100/.test(tabla), tabla.slice(0, 400));
  c('recuadros del mes', /Vendido en efectivo/.test(await pa.textContent('#indicadoresConteos')) && /900/.test(await pa.textContent('#indicadoresConteos')));
  await pa.click('[data-sub-caja="cierre"]'); await pa.waitForTimeout(300);
  c('el selector vuelve a mostrar el cierre', await pa.isVisible('#formCierreAuto') && !(await pa.isVisible('#formConteoAdmin')));
  // empleado en modo conteo
  const eq = S.pedir({ accion: 'autorizarEquipo', kiosco: K, claveAdmin: 'clave-ana', nombre: 'Caja' }).datos.equipo;
  const pe = await abrir();
  await pe.goto('http://localhost:8765/kioscos/app/?k=' + K); await pe.evaluate(e => localStorage.setItem('kiosco_equipo@kiosco-ana', JSON.stringify(e)), eq);
  await pe.evaluate(e => localStorage.setItem('kiosco_equipo', JSON.stringify(e)), eq);
  await entrar(pe, '1111');
  const rolE = await pe.evaluate(() => (JSON.parse(localStorage.getItem('kiosco_sesion@kiosco-ana') || '{}')).rol);
  c('la empleada entró', rolE === 'empleado', rolE);
  await pe.waitForTimeout(800);
  c('ve la solapa "Conteo de efectivo"', await pe.isVisible('#botonVistaConteo'));
  c('caja inicial del turno = la del conteo', /2\.000/.test(await pe.textContent('#cajaInicialEmpleado')) && /conteo/.test(await pe.textContent('#notaCajaEmpleado')));
  await ir(pe, 'conteo'); await pe.waitForTimeout(400);
  await pe.fill('#formConteoEmpleado [name=cajaInicial]', '1500'); await pe.fill('#formConteoEmpleado [name=monto]', '500');
  await pe.click('#formConteoEmpleado button[type=submit]'); await pe.waitForTimeout(1500);
  c('la empleada registra su conteo', A('listarTodo').datos.conteos.length === 2);
  // gerente en modo conteo: ve el conteo en lugar del cierre
  const pg2 = await abrir();
  await pg2.goto('http://localhost:8765/kioscos/app/?k=' + K); await pg2.evaluate(e => { localStorage.setItem('kiosco_equipo@kiosco-ana', JSON.stringify(e)); localStorage.setItem('kiosco_equipo', JSON.stringify(e)); }, eq);
  await entrar(pg2, '2222');
  await ir(pg2, 'caja'); await pg2.waitForTimeout(1200);
  c('el gerente ve "Conteo de efectivo" en el menú', /Conteo de efectivo/.test(await pg2.textContent('#pestanias [data-vista="caja"]')));
  c('el gerente ve el conteo y no el cierre', await pg2.isVisible('#formConteoAdmin') && !(await pg2.isVisible('#formCierreAuto')) && !(await pg2.isVisible('#tablaConteos')) && !(await pg2.isVisible('#interruptorModoCaja')));
  await pg2.fill('#formConteoAdmin [name=cajaInicial]', '1500'); await pg2.fill('#formConteoAdmin [name=monto]', '0');
  await pg2.click('#formConteoAdmin button[type=submit]'); await pg2.waitForTimeout(1500);
  c('el gerente registra su conteo', A('listarTodo').datos.conteos.length === 3);
  // período en Ventas (admin)
  await pa.reload(); await pa.waitForTimeout(2500); await ir(pa, 'ventas'); await pa.waitForTimeout(1000);
  const opc = await pa.$$eval('#filtroDiaVentas option', o => o.map(x => x.textContent));
  c('el período ofrece los conteos', /desde el último conteo/.test(opc[0]) && opc.filter(o => /^Conteo /.test(o)).length === 3, opc);
  const valor = await pa.$$eval('#filtroDiaVentas option', o => o.find(x => /Conteo .*Ana/.test(x.textContent)).value);
  await pa.selectOption('#filtroDiaVentas', valor); await pa.waitForTimeout(1200);
  const tv = await pa.textContent('#tablaVentas');
  c('ventas del conteo de Ana', /Coca/.test(tv) && /Alfajor/.test(tv), tv.slice(0, 200));
  // segundo conteo arrancó con 2000 (lo que quedó en el primero), sin ventas: debería separar 500 → justo
  await ir(pa, 'caja'); if (await pa.$('[data-sub-caja="conteo"]')) await pa.click('[data-sub-caja="conteo"]'); await pa.waitForTimeout(400);
  c('abajo se ven los conteos', await pa.isVisible('#tablaConteos'));
  c('segundo conteo justo (arrancó con lo que quedó)', /✓ Justo/.test(await pa.textContent('#tablaConteos')));
  c('el conteo del gerente figura en la tabla', /Martín/.test(await pa.textContent('#tablaConteos')));
  // volver a modo cierre: la empleada ya no ve la solapa
  await pa.click('[data-modo-caja="cierre"]'); await pa.waitForTimeout(800);
  await pe.reload(); await pe.waitForTimeout(2500);
  c('en modo cierre la solapa de conteo se oculta', !(await pe.isVisible('#botonVistaConteo')));
  await pg2.reload(); await pg2.waitForTimeout(2500); await ir(pg2, 'caja'); await pg2.waitForTimeout(1200);
  c('en modo cierre el gerente vuelve a ver el cierre', await pg2.isVisible('#formCierreAuto') && !(await pg2.isVisible('#formConteoAdmin')) && /Cierre de caja/.test(await pg2.textContent('#pestanias [data-vista="caja"]')));
  c('sin errores de JavaScript', errs.length === 0, errs);
  await b.close();
  console.log(ok + ' ok, ' + mal + ' mal');
})();
