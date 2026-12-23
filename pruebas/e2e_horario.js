// Kioscos: tarjeta "Horario del negocio" en Accesos y fecha del negocio en la página
const { chromium } = require('playwright');
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco 24', responsable: 'Ana', email: 'a@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const K = 'kiosco-24';
(async () => {
  const b = await chromium.launch(); let ok = 0, mal = 0; const errs = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  // reloj del navegador fijo a las 02:30 hora argentina de un martes
  const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 }, timezoneId: 'America/Argentina/Buenos_Aires' });
  const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message)); pg.on('dialog', d => d.accept());
  await pg.route(/script\.google\.com/, async r => { const res = S.pedir(JSON.parse(r.request().postData() || '{}')); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) }); });
  await pg.goto('http://localhost:8765/kioscos/app/?k=' + K); await pg.waitForTimeout(1500);
  await pg.fill('#pantallaIngreso input[type=password], #pantallaIngreso input', 'clave-ana'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(2000);
  await pg.evaluate(() => document.querySelector('#pestanias [data-vista="accesos"]').click()); await pg.waitForTimeout(1200);
  c('se ve la tarjeta de horario', await pg.isVisible('#tarjetaHorario'));
  c('arranca en medianoche y hora fija 08:00', await pg.inputValue('#formHorario [name=finDia]') === '0' && await pg.inputValue('#formHorario [name=horaIngreso]') === '8');
  c('la duración está oculta con hora fija', !(await pg.isVisible('[data-horario="horas"]')));
  await pg.selectOption('#formHorario [name=finDia]', '360');
  await pg.selectOption('#formHorario [name=sesion]', 'horas'); await pg.waitForTimeout(200);
  c('al elegir horas aparece la duración', await pg.isVisible('[data-horario="horas"]') && !(await pg.isVisible('[data-horario="hora"]')));
  c('la nota explica el día', /06:00/.test(await pg.textContent('#notaHorario')));
  await pg.click('#formHorario button[type=submit]'); await pg.waitForTimeout(1500);
  const ses = await pg.evaluate(() => JSON.parse(localStorage.getItem('kiosco_sesion@kiosco-24') || '{}').sesion);
  const h = S.pedir({ accion: 'leerConfiguracion', kiosco: K, sesion: ses }).datos.horario;
  c('se guardó en el kiosco', h.finDia === 360 && h.sesion === 'horas' && h.horasSesion === 12, h);
  // fecha del negocio en la página: a las 02:30 sigue siendo el día anterior
  const r = await pg.evaluate(() => { const real = Date.now; const t = Date.parse('2026-12-22T02:30:00-03:00'); Date.now = () => t; const f = fechaLocal(); Date.now = real; return [f, finDiaMin]; });
  c('a las 02:30 la página usa el día anterior', r[0] === '2026-12-21' && r[1] === 360, r);
  const r2 = await pg.evaluate(() => { const real = Date.now; const t = Date.parse('2026-12-22T07:00:00-03:00'); Date.now = () => t; const f = fechaLocal(); Date.now = real; return f; });
  c('a las 07:00 ya es el día nuevo', r2 === '2026-12-22', r2);
  c('queda guardado en el equipo', await pg.evaluate(() => localStorage.getItem('kiosco_findia')) === '360');
  c('sin errores en la página', errs.length === 0, errs);
  console.log(`${ok} ok, ${mal} mal`); await b.close(); process.exit(mal ? 1 : 0);
})();
