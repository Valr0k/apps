// Panel: con la clave inicial solo se puede cambiar la clave; después se usa normal
const { chromium } = require('playwright');
const { crear } = require('./sim');
(async () => {
  const S = crear(__dirname + '/../apps-script/Panel.gs'); S.estricto = true; S.ctx.instalar();
  const b = await chromium.launch(); let ok = 0, mal = 0; const errores = [];
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const a = await (await b.newContext()).newPage(); a.on('pageerror', e => errores.push(e.message));
  await a.route(/script\.google\.com/, async r => { let q = {}; try { q = JSON.parse(r.request().postData() || '{}'); } catch (e) {} await r.fulfill({ contentType: 'application/json', body: JSON.stringify(S.post(q)) }); });
  await a.route(/googletagmanager|facebook|dolarapi|challenges\.cloudflare/, r => r.abort());
  await a.goto('http://localhost:8765/admin.html'); await a.waitForTimeout(500);
  await a.fill('#clave', 'cambiar-esta-clave'); await a.keyboard.press('Enter'); await a.waitForTimeout(1200);
  c('con la clave inicial abre directo "Cambiá la clave inicial"', await a.isVisible('#fClaveInicial'));
  await a.click('#nav [data-v="clientes"]').catch(() => {}); await a.waitForTimeout(600);
  c('no muestra clientes con la clave inicial', !(await a.locator('#v-clientes .fila, #v-clientes tr').count()) || /clave inicial/i.test(await a.textContent('body')));
  await a.click('#nav [data-v="config"]').catch(() => {}); await a.waitForTimeout(400);
  await a.fill('#fClaveInicial [name=actual]', 'cambiar-esta-clave'); await a.fill('#fClaveInicial [name=nueva]', 'ClaveNuevaSegura2026'); await a.click('#fClaveInicial button'); await a.waitForTimeout(1200);
  c('después de cambiarla abre el resumen', !(await a.isVisible('#fClaveInicial')) && await a.isVisible('#v-resumen'));
  c('la clave inicial ya no entra', !S.post({ accion: 'ingresar', clave: 'cambiar-esta-clave' }).ok);
  c('sin errores', errores.length === 0, errores);
  console.log(`${ok} ok, ${mal} mal`); await b.close(); process.exit(mal ? 1 : 0);
})();
