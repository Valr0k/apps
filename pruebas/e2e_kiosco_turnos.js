// Kioscos: Ventas por período (turno actual, cierres anteriores, días) y resumen con "Resultado del mes"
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
  const pg = await b.newPage({ viewport: { width: 1200, height: 1000 } }); pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/script\.google\.com/, async r => { const res = S.pedir(JSON.parse(r.request().postData() || '{}')); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) }); });
  await pg.goto('http://localhost:8765/kioscos/app/?k=kiosco-ana'); await pg.waitForTimeout(1500);
  if (await pg.locator('#pantallaIngreso input').first().isVisible().catch(() => false)) { await pg.fill('#pantallaIngreso input[type=password], #pantallaIngreso input', 'clave-ana'); await pg.keyboard.press('Enter'); }
  await pg.waitForTimeout(1800);
  const ses = await pg.evaluate(() => JSON.parse(localStorage.getItem('kiosco_sesion@kiosco-ana') || '{}').sesion);
  const P = o => S.pedir(Object.assign({ kiosco: 'kiosco-ana', sesion: ses }, o));
  // turno 1: dos ventas, cierre; turno 2: una venta
  P({ accion: 'registrarVenta', datos: { ticket: 'a1', medio: 'Efectivo', items: [{ producto: 'Coca 500', cantidad: 2, precio: 1500 }] } });
  P({ accion: 'registrarVenta', datos: { ticket: 'a2', medio: 'Mercado Pago', items: [{ producto: 'Alfajor', cantidad: 1, precio: 900 }] } });
  let r = P({ accion: 'enviarCierre', datos: { id: 'cierre-1', turno: 'Mañana', fondoSiguiente: 5000, efectivoResto: 0 } });
  c('cierre registrado', r && !r.error, r);
  P({ accion: 'registrarVenta', datos: { ticket: 'b1', medio: 'Efectivo', items: [{ producto: 'Chicle', cantidad: 3, precio: 500 }] } });
  // backend
  const actual = P({ accion: 'ventasPorTurno', cierre: '' }), viejo = P({ accion: 'ventasPorTurno', cierre: 'cierre-1' });
  const lineas = x => (x && (x.datos || x.resultado || x)) || [];
  const tk = x => [...new Set((Array.isArray(lineas(x)) ? lineas(x) : []).map(v => v.ticket))].sort().join(',');
  c('turno actual: solo lo vendido después del cierre', tk(actual) === 'b1', actual);
  c('turno del cierre: lo vendido antes', tk(viejo) === 'a1,a2', viejo);
  c('cierre inexistente avisa', /No encontramos/.test(JSON.stringify(P({ accion: 'ventasPorTurno', cierre: 'nada' }))));
  // página
  await pg.reload(); await pg.waitForTimeout(2200);
  await pg.evaluate(() => document.querySelector('#pestanias [data-vista="ventas"]').click()); await pg.waitForTimeout(1200);
  const opciones = await pg.$$eval('#filtroDiaVentas option', o => o.map(x => x.textContent));
  c('el período ofrece turno actual, el cierre y los días', /Turno actual/.test(opciones[0]) && opciones.some(o => /^Cierre .*Ana \(Mañana\)/.test(o)) && opciones.includes('Todo el mes'), opciones);
  c('arranca en el turno actual', (await pg.inputValue('#filtroDiaVentas')) === 't:');
  let txt = await pg.textContent('#tablaVentas');
  c('turno actual muestra solo la venta nueva', /Chicle/.test(txt) && !/Coca/.test(txt), txt.slice(0, 200));
  await pg.selectOption('#filtroDiaVentas', 't:cierre-1'); await pg.waitForTimeout(1200);
  txt = await pg.textContent('#tablaVentas');
  c('el cierre anterior muestra sus ventas', /Coca/.test(txt) && /Alfajor/.test(txt) && !/Chicle/.test(txt), txt.slice(0, 200));
  c('totales del turno', /3\.900/.test(await pg.textContent('#indicadoresVentas')));
  await pg.selectOption('#filtroDiaVentas', ''); await pg.waitForTimeout(500);
  txt = await pg.textContent('#tablaVentas');
  c('todo el mes muestra todo', /Coca/.test(txt) && /Chicle/.test(txt));
  // resumen
  await pg.evaluate(() => document.querySelector('#pestanias [data-vista="resumen"]').click()); await pg.waitForTimeout(800);
  const res = await pg.textContent('#indicadoresResumen');
  c('resultado del mes destacado', /Resultado del mes/.test(res) && await pg.isVisible('.rs-resultado:not(.mal)'));
  c('sin cigarrillos si no vende', !/Cigarrillos/.test(res), res.slice(0, 300));
  // cierre sin monto precargado
  await pg.evaluate(() => document.querySelector('#pestanias [data-vista="caja"]').click()); await pg.waitForTimeout(800);
  c('"Monto que separás" ya no viene con 10000', (await pg.inputValue('#formCierreAuto [name=fondoSiguiente]')) === '');
  c('sin errores de JavaScript', errs.length === 0, errs);
  await b.close();
  console.log(ok + ' ok, ' + mal + ' mal');
})();
