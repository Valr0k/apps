// ST: factura ARCA en pantalla, link de consulta, página pública orden.html, sin retirar y registro CABA
const { chromium } = require('playwright');
const vm = require('vm');
const { crear } = require('./sim_tec');
const BASE = 'http://localhost:8765/telefonos/';
(async () => {
  const S = crear(); S.alta('taller', 'clave-dueno-1');
  vm.runInContext(`var FACTURAS_SIM = 0; leerStock = () => []; editarEquipo = () => ({ ok: true });
    stArcaConf_ = () => ({ cuit: '20111111112', cert: 'x', clave: 'y', tipo: 'C', puntoVenta: 2, produccion: false, razonSocial: 'Taller SRL', certVence: '2028-01-01' });
    arcaFacturar = (conf, store, v) => { FACTURAS_SIM++; return { letra: 'C', tipo: 11, puntoVenta: 2, numero: FACTURAS_SIM, cae: '7123', venceCae: '2026-12-23', fecha: v.fecha, total: v.total, neto: v.total, iva: 0, docTipo: v.docTipo, docNro: String(v.docNro || 0), qr: 'https://www.arca.gob.ar/fe/qr/?p=x' }; };`, S.ctx);
  const P = o => S.post(Object.assign({ negocio: 'taller', equipo: 'pc' }, o));
  const D = P({ accion: 'ingresar', clave: 'clave-dueno-1' }).sesion;
  P({ accion: 'stConf', clave: D, datos: { domicilio: 'Av. Corrientes 1234', garantiaDias: 90, plazoRetiroDias: 30, caba: true, condiciones: 'Pasados 90 días se considera abandonado.' } });
  let r = P({ accion: 'stGuardarOrden', clave: D, datos: { cliente: 'Carla Pérez', telefono: '11 5555-1234', dni: '30111222', tipo: 'Celular', marca: 'Samsung', modelo: 'A54', imei: '490154203237518', falla: 'Pantalla rota', consultaEnacom: true } });
  const o1 = r.ordenes[0];
  P({ accion: 'stPresupuesto', clave: D, id: o1.id, items: [{ tipo: 'mano', desc: 'Cambio de módulo', cant: 1, precio: 45000 }] });
  // orden vieja sin retirar (95 días)
  r = P({ accion: 'stGuardarOrden', clave: D, datos: { cliente: 'Juan Gómez', telefono: '11 4444-1234', dni: '20111222', tipo: 'Celular', marca: 'Moto', modelo: 'G9', imei: '490154203237518', falla: 'Batería' } });
  const o2 = r.ordenes.find(x => x.cliente === 'Juan Gómez');
  P({ accion: 'stEstado', clave: D, id: o2.id, estado: 'Listo para retirar' });
  vm.runInContext(`(function(){ const h = libro().getSheetByName('ST Ordenes'); const cab = h.c[0]; const i = cab.indexOf('listoDesde'); h.c.forEach((f, k) => { if (k && f[cab.indexOf('cliente')] === 'Juan Gómez') f[i] = '2026-09-01'; }); })()`, S.ctx);
  const b = await chromium.launch(); let ok = 0, mal = 0; const errores = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const pagina = async (w) => { const pg = await (await b.newContext({ viewport: { width: w || 1200, height: 900 }, acceptDownloads: true })).newPage(); pg.on('pageerror', e => errores.push(e.message));
    await pg.route(/script\.google\.com/, async rr => { let q = {}; try { q = JSON.parse(rr.request().postData() || '{}'); } catch (e) {} await rr.fulfill({ contentType: 'application/json', body: JSON.stringify(S.post(q)) }); });
    await pg.route(/googletagmanager|facebook|dolarapi|accounts\.google|apis\.google/, rr => rr.abort()); return pg; };
  const pg = await pagina();
  await pg.goto(BASE + 'admin.html?n=taller'); await pg.waitForTimeout(600); await pg.fill('#form-login input[type=password]', 'clave-dueno-1'); await pg.click('#btn-login'); await pg.waitForTimeout(1200);
  await pg.click('.tabs button[data-vista="st"]'); await pg.waitForTimeout(800);
  c('alerta de equipos sin retirar (más de 90 días)', /1 equipo\(s\) sin retirar/.test(await pg.textContent('.st-sinretirar')) && /con más de 90/.test(await pg.textContent('.st-sinretirar')));
  await pg.click('.st-sinretirar summary');
  c('recordatorio por WhatsApp con el link de consulta', decodeURIComponent(await pg.getAttribute('.st-sr-fila a', 'href')).includes('/telefonos/orden.html?n=taller&t='));
  await pg.click('#st-ajustes-btn'); await pg.waitForTimeout(300);
  c('Ajustes muestra la configuración de ARCA', /Certificado cargado/.test(await pg.textContent('#st-arca')));
  await pg.click('#st-sub [data-st="tablero"]'); await pg.waitForTimeout(200);
  await pg.click('.st-card[data-orden="' + o1.id + '"]'); await pg.waitForTimeout(300);
  const wa = decodeURIComponent(await pg.getAttribute('.st-acciones a[href*="wa.me"]', 'href'));
  c('WhatsApp del presupuesto con link para aprobar', wa.includes('Podés verlo y aprobarlo acá: http://localhost:8765/telefonos/orden.html?n=taller&t=' + o1.token), wa);
  await pg.click('#st-imp-ingreso'); await pg.waitForTimeout(400);
  c('comprobante de ingreso con QR de seguimiento', /<svg/.test(await pg.evaluate(() => document.getElementById('st-print').srcdoc)));
  // página pública: el cliente aprueba
  const pub = await pagina(390);
  await pub.goto(BASE + 'orden.html?n=taller&t=' + o1.token); await pub.waitForTimeout(800);
  c('orden.html muestra la orden y el presupuesto', /#1 · Celular Samsung A54/.test(await pub.textContent('#resultado')) && /45\.000/.test(await pub.textContent('#resultado')));
  await pub.click('#bAprobar'); await pub.click('#bAprobar'); await pub.waitForTimeout(800);
  c('el cliente aprueba y el taller lo ve', /aprobaste/.test(await pub.textContent('#resultado')) && P({ accion: 'stDatos', clave: D }).ordenes.find(x => x.id === o1.id).estado === 'Aprobado');
  await pub.screenshot({ path: '/tmp/orden_publica.png', fullPage: true });
  const pub2 = await pagina(390);
  await pub2.goto(BASE + 'orden.html?n=taller'); await pub2.waitForTimeout(500);
  await pub2.fill('[name=orden]', '1'); await pub2.fill('[name=tel]', '1234'); await pub2.click('#fBuscar button'); await pub2.waitForTimeout(700);
  c('consulta por número + 4 dígitos sin botones de aprobar', /Aprobado/.test(await pub2.textContent('#resultado')) && !(await pub2.$('#bAprobar')));
  // entrega con factura
  await pg.click('#st-volver'); await pg.waitForTimeout(200); await pg.click('#st-sub [data-st="lista"]'); await pg.waitForTimeout(300);
  await pg.click('.st-fila[data-orden="' + o1.id + '"]'); await pg.waitForTimeout(300);
  c('la entrega ofrece emitir factura con el DNI', await pg.isVisible('#st-entrega [name=facturar]') && await pg.inputValue('#st-entrega [name=docNro]') === '30111222');
  await pg.check('#st-entrega [name=facturar]'); await pg.click('#st-entrega button.btn'); await pg.click('#st-entrega button.btn'); await pg.waitForTimeout(900);
  c('entregado y facturado (C 0002-00000001)', /C 0002-00000001/.test(await pg.textContent('.st-detalle')) && await pg.isVisible('#st-nc'));
  // registro CABA
  await pg.click('#st-volver'); await pg.click('#st-registro-btn'); await pg.waitForTimeout(400);
  await pg.fill('#st-reg-desde', '2026-01-01'); await pg.dispatchEvent('#st-reg-desde', 'change'); await pg.waitForTimeout(300);
  c('registro lista las 2 órdenes y avisa las no cargadas en AGC', /2<\/b> equipo/.test(await pg.innerHTML('#st-cuerpo')) && /sin marcar como cargado en AGC/.test(await pg.textContent('#st-cuerpo')));
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#st-reg-csv')]);
  const csv = require('fs').readFileSync(await dl.path(), 'utf8');
  c('CSV con IMEI, DNI, fecha de egreso y ENACOM', /IMEI/.test(csv) && /30111222/.test(csv) && /"490154203237518"/.test(csv) && /Consulta ENACOM/.test(csv), csv.slice(0, 200));
  c('sin errores de página', errores.length === 0, errores);
  console.log(`\n${ok} ok, ${mal} mal`); await b.close();
})();
