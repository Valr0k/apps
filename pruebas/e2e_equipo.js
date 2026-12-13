// Panel: vista Vendedores, portal socios.html y link con ?ref (backend real simulado)
const { chromium } = require('playwright');
const { crear } = require('./sim');
(async () => {
  const S = crear(__dirname + '/../apps-script/Panel.gs'); S.ctx.instalar && S.ctx.instalar();
  S.props.ADMIN_HASH = S.ctx.hashGuardar('clave-admin-123'); S.props.SECRETO_PUENTE = 'x'.repeat(64);
  const b = await chromium.launch(); let ok = 0, mal = 0;
  const c = (t, v, x) => { if (v) { ok++; console.log('✔', t); } else { mal++; console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
  const pagina = async () => { const pg = await (await b.newContext()).newPage(); pg.on('pageerror', e => console.log('  [error]', e.message));
    await pg.route(/script\.google\.com/, async r => { let q = {}; try { q = JSON.parse(r.request().postData() || '{}'); } catch (e) {} await r.fulfill({ contentType: 'application/json', body: JSON.stringify(S.post(q)) }); });
    await pg.route(/googletagmanager|facebook|dolarapi|challenges\.cloudflare/, r => r.abort()); return pg; };
  // dueño
  const a = await pagina();
  await a.goto('http://localhost:8765/admin.html'); await a.waitForTimeout(500);
  await a.fill('#clave', 'clave-admin-123'); await a.keyboard.press('Enter'); await a.waitForTimeout(1200);
  await a.click('#nav [data-v="vendedores"]'); await a.waitForTimeout(800);
  c('vista Vendedores', await a.isVisible('#fCom'));
  await a.fill('#fCom [name=pctVendedor]', '25'); await a.click('#fCom button'); await a.waitForTimeout(700);
  c('guarda el % del vendedor', S.ctx.comisionesConf().pctVendedor === 25);
  await a.fill('#fEq [name=nombre]', 'Gabi Gerente'); await a.fill('#fEq [name=email]', 'gabi@x.com'); await a.selectOption('#fEq [name=rol]', 'GERENTE'); await a.fill('#fEq [name=clave]', 'gerente-123');
  await a.click('#fEq button'); await a.waitForTimeout(800);
  await a.fill('#fEq [name=nombre]', 'Vico Vendedor'); await a.fill('#fEq [name=email]', 'vico@x.com'); await a.selectOption('#fEq [name=rol]', 'VENDEDOR');
  await a.selectOption('#fEq [name=gerente_id]', { label: 'Gabi Gerente' }); await a.fill('#fEq [name=clave]', 'vendedor-123');
  await a.click('#fEq button'); await a.waitForTimeout(800);
  const eq = S.ctx.tabla('Equipo').filas; c('dos personas en el equipo', eq.length === 2 && eq[1].gerente_id === eq[0].id, eq.map(x => x.rol));
  const codV = eq.find(x => x.rol === 'VENDEDOR').codigo;
  // registro desde el link del vendedor
  const l = await pagina();
  await l.goto('http://localhost:8765/?ref=' + codV); await l.waitForTimeout(400);
  await l.goto('http://localhost:8765/kioscos.html'); await l.waitForTimeout(3500);
  const f = '#probar form, form#form-registro, form';
  await l.evaluate(() => { const fm = document.querySelector('#probar form') || document.querySelector('form'); fm.querySelector('[name=nombre]').value = 'Ana'; fm.querySelector('[name=negocio]').value = 'Kiosco Ana'; fm.querySelector('[name=email]').value = 'ana@mail.com'; const t = fm.querySelector('[name=telefono]'); if (t) t.value = '1155550000'; const k = fm.querySelector('[type=checkbox]'); if (k) k.checked = true; fm.requestSubmit(); });
  await l.waitForTimeout(1500);
  const ana = S.ctx.tabla('Clientes').filas.find(x => x.email === 'ana@mail.com');
  c('el registro con ?ref queda del vendedor', ana && ana.vendedor_id === eq[1].id && ana.gerente_id === eq[0].id, ana && { v: ana.vendedor_id, g: ana.gerente_id });
  // portal del vendedor
  const v = await pagina();
  await v.goto('http://localhost:8765/socios.html'); await v.waitForTimeout(400);
  await v.fill('#fLogin [name=email]', 'vico@x.com'); await v.fill('#fLogin [name=clave]', 'vendedor-123'); await v.click('#bLogin'); await v.waitForTimeout(1200);
  c('el vendedor entra al portal', await v.isVisible('#fAnotar'));
  c('ve su link con su código', (await v.textContent('.link code')).includes('ref=' + codV));
  c('ve a su cliente Ana', (await v.textContent('#app')).includes('Kiosco Ana'));
  await v.fill('#fAnotar [name=negocio]', 'Kiosco Beto'); await v.fill('#fAnotar [name=email]', 'beto@mail.com'); await v.click('#fAnotar button'); await v.waitForTimeout(900);
  c('anota un prospecto', S.ctx.tabla('Prospectos').filas.some(x => x.email === 'beto@mail.com' && x.estado === 'ANOTADO'));
  // pago y comisión
  S.post({ accion: 'registrarPago', token: S.post({ accion: 'ingresar', clave: 'clave-admin-123', equipo: 'x' }).token, id: ana.id, datos: { monto: 40000, meses: 1, medio: 'Transferencia' } });
  await v.reload(); await v.waitForTimeout(1200);
  c('el portal muestra la comisión del mes (25% de 40.000)', /10\.000/.test(await v.textContent('.kpi .n')), await v.textContent('.kpi .n'));
  await a.click('#nav [data-v="resumen"]'); await a.waitForTimeout(300); await a.click('#nav [data-v="vendedores"]'); await a.waitForTimeout(900);
  const bt = a.locator('[data-liquidar]').first(); await bt.click(); await bt.click(); await a.waitForTimeout(900);
  c('el dueño marca la comisión como pagada', S.ctx.tabla('Liquidaciones').filas.length === 1);
  console.log(`\n${ok} ok, ${mal} mal`); await b.close();
})();
