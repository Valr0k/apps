const { chromium } = require('playwright');
const crypto = require('crypto'), fs = require('fs');
const { crear } = require('./sim_kiosco');
const S = crear('/tmp/kio_arca.gs');
const ALTA = (fs.readFileSync('/tmp/kio_arca.gs', 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
const s8 = b => Array.from(b).map(x => x > 127 ? x - 256 : x), u8 = a => Buffer.from(a.map(x => x < 0 ? x + 256 : x));
Object.assign(S.ctx.Utilities, { base64Encode: a => (typeof a === 'string' ? Buffer.from(a) : u8(a)).toString('base64'), base64Decode: t => s8(Buffer.from(t, 'base64')),
  newBlob: (t, tipo, n) => typeof t === 'string' ? { getBytes: () => s8(Buffer.from(t, 'utf8')) } : { bytes: t, tipo, nombre: n },
  DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (a, b) => s8(crypto.createHash(a).update(u8(b)).digest()) });
let ultimo = 0;
S.ctx.UrlFetchApp = { fetch: (u, o) => { let x = '';
  if (/LoginCms/.test(u)) x = '&lt;token&gt;T&lt;/token&gt;&lt;sign&gt;S&lt;/sign&gt;&lt;expirationTime&gt;' + new Date(Date.now() + 4e7).toISOString() + '&lt;/expirationTime&gt;';
  else if (/Ultimo/.test(o.headers.SOAPAction)) x = '<CbteNro>' + ultimo + '</CbteNro>'; else { ultimo++; x = '<Resultado>A</Resultado><CAE>76000000000001</CAE><CAEFchVto>20261215</CAEFchVto>'; }
  return { getResponseCode: () => 200, getContentText: () => x }; } };
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await ctx.route(/script\.google\.com/, async r => { const res = S.pedir(JSON.parse(r.request().postData() || '{}')); await r.fulfill({ contentType: 'application/json', body: JSON.stringify(res) }); });
  await ctx.route(/qrcode-generator/, r => r.fulfill({ contentType: 'application/javascript', body: 'window.qrcode=function(){return{addData(){},make(){},createSvgTag(){return "<svg></svg>"}}}' }));
  await pg.goto('http://localhost:8765/kioscos/app/?k=kiosco-ana'); await pg.waitForTimeout(1500);
  await pg.fill('#formIngreso [name=clave]', 'clave-ana'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(2000);
  const ses = JSON.parse(await pg.evaluate(() => localStorage.getItem('kiosco_sesion@kiosco-ana'))).sesion;
  // Configurar ARCA desde la UI: accesos
  await pg.click('#pestanias [data-vista="accesos"]'); await pg.waitForTimeout(1200);
  await pg.fill('#formArca [name=cuit]', '20-12345678-6'); await pg.fill('#formArca [name=razonSocial]', 'Ana SRL'); await pg.fill('#formArca [name=domicilio]', 'Av. Siempreviva 742');
  pg.on('dialog', d => d.accept());
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#botonCsrArca')]);
  console.log('csr descargado:', dl.suggestedFilename());
  await pg.setInputFiles('#archivoCrtArca', '/tmp/arca/c.pem'); await pg.waitForTimeout(1500);
  console.log('cert ajeno:', await pg.evaluate(() => [...document.querySelectorAll('.aviso')].map(x => x.textContent).join(' | ')));
  S.pedir({ accion: 'arcaGuardar', kiosco: 'kiosco-ana', sesion: ses, datos: { clave: fs.readFileSync('/tmp/arca/k.pem', 'utf8'), cert: fs.readFileSync('/tmp/arca/c.pem', 'utf8') } });
  await pg.evaluate(() => cargarArca()).catch(() => {}); await pg.waitForTimeout(800);
  console.log('estado:', await pg.textContent('#estadoArca'));
  await pg.click('#botonProbarArca'); await pg.waitForTimeout(1500); console.log('probar:', await pg.textContent('#estadoArca'));
  await pg.screenshot({ path: '/tmp/a1.png', fullPage: false });
  // Venta + factura
  await pg.click('#pestanias [data-vista="vender"]'); await pg.waitForTimeout(1500);
  await pg.fill('#formItemVenta [name=producto]', 'Coca'); await pg.fill('#formItemVenta [name=precio]', '1500'); await pg.keyboard.press('Enter');
  await pg.click('[data-medio-admin="Efectivo"]'); await pg.click('#botonRegistrarVentaAdmin'); await pg.waitForTimeout(1500);
  const [pop] = await Promise.all([ctx.waitForEvent('page'), pg.click('#botonFacturar')]);
  await pop.waitForLoadState(); await pop.waitForTimeout(500);
  console.log('factura:', (await pop.textContent('body')).replace(/\s+/g, ' ').slice(0, 300));
  await pop.screenshot({ path: '/tmp/a2.png', fullPage: true });
  await pop.close();
  await pg.click('#pestanias [data-vista="ventas"]'); await pg.waitForTimeout(2500);
  console.log('botón en ventas:', await pg.locator('#tablaVentas [data-reimprimir]').count(), await pg.textContent('#tablaVentas .botones'));
  await pg.click('#tablaVentas [data-anular]'); await pg.waitForTimeout(4000);
  console.log('paginas', ctx.pages().length, 'avisos', await pg.evaluate(() => [...document.querySelectorAll('.aviso')].map(x => x.textContent).join(' | ')));
  const p2 = ctx.pages()[ctx.pages().length - 1]; console.log('NC:', (await p2.textContent('body')).replace(/\s+/g, ' ').slice(0, 160));
  await pg.waitForTimeout(2000);
  console.log('ventas tras anular:', await pg.textContent('#tablaVentas'));
  console.log('errores', errs); await b.close();
})();
