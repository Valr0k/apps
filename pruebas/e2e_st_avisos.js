// Servicio técnico en el navegador: mail y checklist al ingresar, aviso al cambiar estado, firma y control de salida
const { chromium } = require('playwright');
const { crear } = require('./sim_tec');
const URL = 'http://localhost:8765/telefonos/admin.html?n=taller';
(async () => {
  const S = crear(); S.alta('taller', 'clave-dueno-1');
  const mails = []; S.ctx.MailApp = { sendEmail: o => mails.push(o), getRemainingDailyQuota: () => 100 };
  const b = await chromium.launch(); let ok = 0, mal = 0; const errores = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const pg = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage();
  pg.on('pageerror', e => errores.push(e.message));
  await pg.route(/script\.google\.com/, async r => { let q = {}; try { q = JSON.parse(r.request().postData() || '{}'); } catch (e) {} await r.fulfill({ contentType: 'application/json', body: JSON.stringify(S.post(q)) }); });
  await pg.route(/googletagmanager|facebook|dolarapi|accounts\.google|apis\.google/, r => r.abort());
  await pg.goto(URL); await pg.waitForTimeout(600); await pg.fill('#form-login input[type=password]', 'clave-dueno-1'); await pg.click('#btn-login'); await pg.waitForTimeout(1200);
  await pg.click('.tabs button[data-vista="st"]'); await pg.waitForTimeout(800);
  await pg.click('button[data-st="nueva"]'); await pg.waitForTimeout(300);
  c('el formulario pide el mail (opcional)', await pg.isVisible('#st-form [name=email]'));
  c('el formulario trae la prueba al recibirlo', await pg.locator('[data-check="ingreso"] select').count() >= 8);
  const f = '#st-form ';
  await pg.fill(f + '[name=cliente]', 'Carla Pérez'); await pg.fill(f + '[name=telefono]', '11 5555-1234'); await pg.fill(f + '[name=email]', 'carla@gmail.com');
  await pg.fill(f + '[name=marca]', 'Samsung'); await pg.fill(f + '[name=modelo]', 'A54'); await pg.fill(f + '[name=imei]', '490154203237518'); await pg.fill(f + '[name=falla]', 'No carga');
  await pg.selectOption('[data-check="ingreso"] select[data-item="Enciende"]', 'ok'); await pg.selectOption('[data-check="ingreso"] select[data-item="Carga"]', 'falla');
  await pg.click(f + 'button[type=submit]'); await pg.waitForTimeout(900);
  const det = await pg.textContent('.st-detalle');
  c('el detalle muestra la prueba al recibirlo', /✓ Enciende/.test(det) && /✗ Carga/.test(det), det.slice(0, 400));
  // firma
  c('aparece el recuadro de firma', await pg.isVisible('#st-firma-caja'));
  await pg.click('#st-firma-caja summary'); await pg.waitForTimeout(200);
  const box = await pg.locator('#st-firma').boundingBox();
  await pg.mouse.move(box.x + 30, box.y + 60); await pg.mouse.down();
  for (let i = 0; i < 30; i++) await pg.mouse.move(box.x + 30 + i * 12, box.y + 60 + Math.sin(i / 2) * 30);
  await pg.mouse.up(); await pg.click('#st-firma-guardar'); await pg.waitForTimeout(800);
  c('firma guardada', /firmó la conformidad/.test(await pg.textContent('.st-detalle')));
  await pg.evaluate(() => { window.print = () => {}; });
  await pg.click('#st-imp-ingreso'); await pg.waitForTimeout(800);
  const doc = await pg.evaluate(() => (document.getElementById('st-print') || {}).srcdoc || '');
  c('el comprobante de ingreso trae la firma y la prueba', /<img src="data:image\/png;base64,/.test(doc) && /Prueba al recibirlo/.test(doc), doc.slice(0, 200));
  // cambio de estado → aviso
  await pg.click('[data-estado="Listo para retirar"]'); await pg.waitForTimeout(900);
  const av = await pg.textContent('.st-avisar').catch(() => '');
  c('al cambiar de estado aparece el aviso con mail enviado y WhatsApp', /ya le mandamos un mail a carla@gmail\.com/.test(av) && await pg.isVisible('.st-avisar a[href*="wa.me"]'), av);
  c('se mandó el mail', mails.length === 1 && /Listo para retirar/.test(mails[0].subject));
  // control de salida (abierto en Listo para retirar)
  c('control de salida abierto en "Listo para retirar"', await pg.isVisible('[data-check="salida"]'));
  await pg.selectOption('[data-check="salida"] select[data-item="Carga"]', 'ok'); await pg.click('#st-salida-guardar'); await pg.waitForTimeout(800);
  c('control de salida guardado', /✓ Carga/.test(await pg.textContent('.st-salida summary')), await pg.textContent('.st-salida summary'));
  // ajustes
  await pg.click('button[data-st="ajustes"]').catch(() => {}); await pg.waitForTimeout(400);
  const hayAj = await pg.$('#st-conf [name=avisosMail]');
  c('ajustes: opción de avisos por mail', !!hayAj);
  c('sin errores de página', errores.length === 0, errores);
  console.log(`${ok} ok, ${mal} mal`); await b.close(); process.exit(mal ? 1 : 0);
})();
