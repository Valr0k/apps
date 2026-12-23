// Kioscos: filtro por horario en Ventas
const { chromium } = require('playwright');
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco H', responsable: 'Ana', email: 'a@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const K = 'kiosco-h';
const ses = S.pedir({ accion: 'ingresar', kiosco: K, clave: 'clave-ana' }).datos.sesion;
// ventas de hoy (o ayer) a las 02:00, 09:00, 15:00 y 21:00 hora argentina, todas en el pasado y en el mismo día
const hoyAR = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
let base = Date.parse(hoyAR + 'T00:00:00-03:00'); if (base + 21.5 * 3600e3 > Date.now()) base -= 864e5;
[[2, 100], [9, 1000], [15, 200], [21, 50]].forEach(([h, p]) => S.pedir({ accion: 'registrarVenta', kiosco: K, sesion: ses, datos: { ticket: 'h' + h, medio: 'Efectivo', items: [{ producto: 'Prod ' + h, cantidad: 1, precio: p }], momento: base + h * 3600e3 + 60e3 } }));
const dia = new Date(base + 12 * 3600e3 - 3 * 3600e3).toISOString().slice(0, 10);
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 }, timezoneId: 'America/Argentina/Buenos_Aires' });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.route(/script\.google\.com/, async r => { const res = S.pedir(JSON.parse(r.request().postData() || '{}')); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) }); });
  await pg.goto('http://localhost:8765/kioscos/app/?k=' + K); await pg.waitForTimeout(1500);
  await pg.fill('#pantallaIngreso input[type=password]', 'clave-ana'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(2000);
  if (dia.slice(0, 7) !== hoyAR.slice(0, 7)) { await pg.selectOption('#filtroMes', dia.slice(0, 7)).catch(() => {}); await pg.waitForTimeout(1500); }
  await pg.evaluate(() => document.querySelector('#pestanias [data-vista="ventas"]').click()); await pg.waitForTimeout(800);
  await pg.selectOption('#filtroDiaVentas', dia); await pg.waitForTimeout(300);
  const total = async () => (await pg.textContent('#indicadoresVentas')).replace(/\s+/g, ' ');
  const filas = async () => pg.locator('#tablaVentas tbody tr').count();
  c('todo el día: 4 ventas', await filas() === 4, await filas());
  await pg.selectOption('#filtroHorario', '06:00-12:00'); await pg.waitForTimeout(200);
  c('mañana: solo la de las 9', await filas() === 1 && /Prod 9/.test(await pg.textContent('#tablaVentas')) && /1 ventas/.test(await total()), await total());
  await pg.selectOption('#filtroHorario', '18:00-24:00'); await pg.waitForTimeout(200);
  c('noche: solo la de las 21', await filas() === 1 && /Prod 21/.test(await pg.textContent('#tablaVentas')));
  await pg.selectOption('#filtroHorario', '00:00-06:00'); await pg.waitForTimeout(200);
  c('madrugada: solo la de las 2', await filas() === 1 && /Prod 2\b/.test(await pg.textContent('#tablaVentas')));
  c('desde/hasta ocultos con franja fija', !(await pg.isVisible('#horarioDesde')));
  await pg.selectOption('#filtroHorario', 'otro'); await pg.waitForTimeout(200);
  c('elegir horas muestra desde/hasta', await pg.isVisible('#horarioDesde') && await pg.isVisible('#horarioHasta'));
  await pg.fill('#horarioDesde', '14:00'); await pg.fill('#horarioHasta', '03:00'); await pg.locator('#horarioHasta').dispatchEvent('change'); await pg.waitForTimeout(200);
  c('14 a 03 (pasa la medianoche): 15, 21 y 2', await filas() === 3, await filas());
  await pg.fill('#horarioDesde', '08:00'); await pg.fill('#horarioHasta', '16:00'); await pg.locator('#horarioHasta').dispatchEvent('change'); await pg.waitForTimeout(200);
  c('08 a 16: 9 y 15, total $1.200', await filas() === 2 && /1\.200/.test(await total()), await total());
  await pg.selectOption('#filtroHorario', ''); await pg.waitForTimeout(200);
  c('volver a todo el día', await filas() === 4);
  c('sin errores', errs.filter(e => !/arcaConfPublica/.test(e)).length === 0, errs);
  console.log(`${ok} ok, ${mal} mal`); await b.close(); process.exit(mal ? 1 : 0);
})();
