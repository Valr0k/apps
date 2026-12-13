// Servicio técnico (app Tecnología) con Playwright sobre el servidor local 8765 y el backend real simulado (sim_tec)
const { chromium } = require('playwright');
const { crear } = require('./sim_tec');
const URL = 'http://localhost:8765/telefonos/admin.html?n=taller';
(async () => {
  const S = crear(); S.alta('taller', 'clave-dueno-1');
  const b = await chromium.launch(); let ok = 0, mal = 0;
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const nuevaPagina = async () => {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } }); const pg = await ctx.newPage();
    pg.on('pageerror', e => console.log('  [error en la página]', e.message));
    await pg.route(/script\.google\.com/, async r => { let q = {}; try { q = JSON.parse(r.request().postData() || '{}'); } catch (e) {} await r.fulfill({ contentType: 'application/json', body: JSON.stringify(S.post(q)) }); });
    await pg.route(/googletagmanager|facebook|dolarapi|accounts\.google|apis\.google/, r => r.abort());
    return { ctx, pg };
  };
  const entrar = async (pg, clave) => { await pg.goto(URL); await pg.waitForTimeout(600); await pg.fill('#form-login input[type=password]', clave); await pg.click('#btn-login'); await pg.waitForTimeout(1200); };
  const { ctx, pg } = await nuevaPagina();
  await entrar(pg, 'clave-dueno-1');
  await pg.click('.tabs button[data-vista="st"]'); await pg.waitForTimeout(800);
  c('pestaña Servicio técnico con tablero', await pg.isVisible('.st-tablero'));
  // ajustes: técnico y CABA
  await pg.click('#st-ajustes-btn'); await pg.waitForTimeout(300);
  await pg.click('#st-tec-mas'); await pg.fill('.st-tec-fila .t-nombre', 'Lean'); await pg.fill('.st-tec-fila .t-clave', 'tecnico-123');
  await pg.click('#st-tec button[type=submit]'); await pg.waitForTimeout(700);
  c('crea un técnico', (await pg.$$('.st-tec-fila')).length === 1 && await pg.inputValue('.st-tec-fila .t-clave') === '');
  await pg.check('#st-conf [name=caba]'); await pg.fill('#st-conf [name=domicilio]', 'Av. Corrientes 1234, CABA'); await pg.click('#st-conf button[type=submit]'); await pg.waitForTimeout(500);
  // nueva orden
  await pg.click('#st-sub [data-st="nueva"]'); await pg.waitForTimeout(300);
  c('aviso de no anotar el desbloqueo', /No anotes el código ni el patrón/.test(await pg.textContent('.st-alerta')));
  c('no hay campo de desbloqueo', !(await pg.$('#st-form [name*=desbloq], #st-form [name*=patron], #st-form [name*=pin]')));
  await pg.fill('#st-form [name=cliente]', 'Carla Pérez'); await pg.fill('#st-form [name=telefono]', '11 5555-1234');
  await pg.fill('#st-form [name=marca]', 'Samsung'); await pg.fill('#st-form [name=modelo]', 'A54'); await pg.fill('#st-form [name=falla]', 'No carga');
  await pg.fill('#st-form [name=imei]', '490154203237519');
  c('IMEI inválido marcado', /no es válido/.test(await pg.textContent('#st-imei-estado')));
  await pg.click('#st-form button[type=submit]'); await pg.waitForTimeout(400);
  c('no deja crear con IMEI inválido', (S.post({ accion: 'stDatos', negocio: 'taller', clave: 'clave-dueno-1' }).ordenes || []).length === 0);
  await pg.fill('#st-form [name=imei]', '490154203237518');
  c('IMEI válido marcado', /válido/.test(await pg.textContent('#st-imei-estado')));
  c('CABA: DNI obligatorio', await pg.getAttribute('#st-form [name=dni]', 'required') !== null);
  await pg.fill('#st-form [name=dni]', '30123456'); await pg.check('#st-form [name=accesorios][value="Funda"]'); await pg.check('#st-form [name=estadoFisico][value="Rayones"]');
  await pg.selectOption('#st-form [name=tecnicoId]', { label: 'Lean' });
  await pg.click('#st-form button[type=submit]'); await pg.waitForTimeout(1000);
  c('orden #1 creada y abierta', /Orden #1/.test(await pg.textContent('.st-detalle h3')));
  // flujo de estados
  for (const e of ['En diagnóstico', 'Presupuestado', 'Aprobado', 'En reparación', 'Esperando repuesto', 'Listo para retirar']) { await pg.click(`[data-estado="${e}"]`); await pg.waitForTimeout(500); }
  c('llega a Listo para retirar', /Listo para retirar/.test(await pg.textContent('.st-detalle h3')));
  c('historial con 7 pasos', (await pg.$$('.st-hist li')).length === 7);
  c('link de WhatsApp sin API paga', /^https:\/\/wa\.me\/5491155551234\?text=/.test(await pg.getAttribute('a.btn[href*="wa.me"]', 'href')));
  // búsqueda en la lista
  await pg.click('#st-sub [data-st="lista"]'); await pg.fill('#st-buscar', '490154203237518'); await pg.waitForTimeout(300);
  c('lista: búsqueda por IMEI', (await pg.$$('.st-fila')).length === 1);
  await pg.fill('#st-buscar', 'nadie'); await pg.waitForTimeout(200);
  c('lista: sin resultados', (await pg.$$('.st-fila')).length === 0);
  await pg.fill('#st-buscar', '');
  // sin conexión
  await ctx.setOffline(true);
  await pg.click('#st-sub [data-st="nueva"]'); await pg.waitForTimeout(300);
  await pg.fill('#st-form [name=cliente]', 'Juan Gómez'); await pg.fill('#st-form [name=telefono]', '11 4444-0000'); await pg.fill('#st-form [name=dni]', '28999888');
  await pg.fill('#st-form [name=marca]', 'Apple'); await pg.fill('#st-form [name=modelo]', 'iPhone 12'); await pg.fill('#st-form [name=falla]', 'Pantalla rota');
  await pg.fill('#st-form [name=imei]', '356938035643809');
  await pg.click('#st-form button[type=submit]'); await pg.waitForTimeout(800);
  c('sin conexión: número provisorio', /Orden P-/.test(await pg.textContent('.st-detalle h3')));
  await pg.click('[data-estado="En diagnóstico"]'); await pg.waitForTimeout(500);
  c('sin conexión: cambio de estado local', /En diagnóstico/.test(await pg.textContent('.st-detalle h3')));
  c('nada llegó al servidor todavía', S.post({ accion: 'stDatos', negocio: 'taller', clave: 'clave-dueno-1' }).ordenes.length === 1);
  await ctx.setOffline(false); await pg.evaluate(() => subirColaTec()); await pg.waitForTimeout(2500);
  const srv = S.post({ accion: 'stDatos', negocio: 'taller', clave: 'clave-dueno-1' }).ordenes;
  c('al volver internet sube la orden con número 2 y su estado', srv.length === 2 && srv[1].numero == 2 && srv[1].estado === 'En diagnóstico', srv.map(o => o.numero + ':' + o.estado));
  await pg.click('.tabs button[data-vista="st"]'); await pg.waitForTimeout(800);
  c('el tablero muestra el número definitivo', /#2/.test(await pg.textContent('.st-tablero')) && !/P-/.test(await pg.textContent('.st-tablero')));
  // técnico
  const t = await nuevaPagina();
  await entrar(t.pg, 'tecnico-123');
  c('técnico: solo ve Servicio técnico', await t.pg.isVisible('#vista-st') && !(await t.pg.isVisible('.tabs button[data-vista="stock"]')) && !(await t.pg.isVisible('#st-ajustes-btn')));
  c('técnico: ve solo su orden', (await t.pg.$$('.st-card')).length === 1);
  await t.pg.click('.st-card'); await t.pg.waitForTimeout(300);
  c('técnico: no puede marcar Entregado', !(await t.pg.$('[data-estado="Entregado"]')));
  console.log(`\n${ok} ok, ${mal} mal`); await b.close();
})();
