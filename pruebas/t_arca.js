const crypto = require('crypto'), fs = require('fs');
const { crear } = require('./sim_kiosco');
const S = crear('/tmp/kio_arca.gs');
const ALTA = (fs.readFileSync('/tmp/kio_arca.gs', 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
const s8 = b => Array.from(b).map(x => x > 127 ? x - 256 : x), u8 = a => Buffer.from(a.map(x => x < 0 ? x + 256 : x));
const U = S.ctx.Utilities;
Object.assign(U, { base64Encode: a => (typeof a === 'string' ? Buffer.from(a) : u8(a)).toString('base64'), base64Decode: t => s8(Buffer.from(t, 'base64')),
  newBlob: (t, tipo, n) => typeof t === 'string' ? { getBytes: () => s8(Buffer.from(t, 'utf8')) } : { bytes: t, tipo, nombre: n },
  DigestAlgorithm: { SHA_256: 'sha256' }, computeDigest: (a, b) => s8(crypto.createHash(a).update(u8(b)).digest()) });
let ultimo = 41, llamadas = [];
S.ctx.UrlFetchApp = { fetch: (u, o) => { llamadas.push(u + ' ' + (o.headers && o.headers.SOAPAction));
  let x = '';
  if (/LoginCms/.test(u)) x = '<loginCmsReturn>&lt;token&gt;TOK&lt;/token&gt;&lt;sign&gt;SIG&lt;/sign&gt;&lt;expirationTime&gt;' + new Date(Date.now() + 12 * 3600e3).toISOString() + '&lt;/expirationTime&gt;</loginCmsReturn>';
  else if (/FECompUltimoAutorizado/.test(o.headers.SOAPAction)) x = '<CbteNro>' + ultimo + '</CbteNro>';
  else if (/FECAESolicitar/.test(o.headers.SOAPAction)) { ultimo++; if (!/<ar:ImpTotal>2500.00<\/ar:ImpTotal>/.test(o.payload)) x = '<Resultado>R</Resultado>'; else x = '<Resultado>A</Resultado><CAE>76123456789012</CAE><CAEFchVto>20261215</CAEFchVto>'; }
  return { getResponseCode: () => 200, getContentText: () => x }; } };
let ok = 0, mal = 0; const c = (n, v, x) => v ? (ok++, console.log('✔', n)) : (mal++, console.log('✘', n, JSON.stringify(x).slice(0, 300)));
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const ses = S.pedir({ accion: 'ingresar', kiosco: 'kiosco-ana', clave: 'clave-ana' }).datos.sesion;
const P = (a, x) => S.pedir(Object.assign({ accion: a, kiosco: 'kiosco-ana', sesion: ses }, x));
let r = P('facturarTicket', { datos: { ticket: 'T1' } }); c('sin configurar falla', !r.ok && /configurá/.test(r.error), r);
const cert = fs.readFileSync('/tmp/arca/c.pem', 'utf8'), clave = fs.readFileSync('/tmp/arca/k.pem', 'utf8');
r = P('arcaGuardar', { datos: { cuit: '20-12345678-6', razonSocial: 'Ana SRL', tipo: 'C', puntoVenta: 3, clave: clave } });
c('guarda clave', r.ok && r.datos.tieneClave && !r.datos.configurada, r);
r = P('arcaGuardar', { datos: { cert: cert } }); c('guarda certificado', r.ok && r.datos.configurada && r.datos.certVence === '2027-01-04', r);
c('no devuelve la clave', !JSON.stringify(r).includes('PRIVATE'), r);
r = P('arcaGuardar', { datos: { cuit: '20111111112', cert: cert } }); c('cuit distinto al del certificado falla', !r.ok, r);
r = P('arcaProbar'); c('probar', r.ok && r.datos.ultimo === 41, r);
P('registrarVenta', { datos: { ticket: 'T1', medio: 'Efectivo', items: [{ producto: 'Coca', cantidad: 2, precio: 1250 }] } });
r = P('facturarTicket', { datos: { ticket: 'T1' } }); c('factura C', r.ok && r.datos.numero === 42 && r.datos.cae === '76123456789012' && /arca\.gob\.ar\/fe\/qr\/\?p=/.test(r.datos.qr), r);
const qr = JSON.parse(Buffer.from(r.datos.qr.split('p=')[1], 'base64').toString()); c('qr', qr.cuit === 20123456786 && qr.ptoVta === 3 && qr.tipoCmp === 11 && qr.importe === 2500, qr);
r = P('facturarTicket', { datos: { ticket: 'T1' } }); c('no factura dos veces', r.ok && r.datos.yaEmitida && r.datos.numero === 42, r);
c('ticket de acceso cacheado (1 login)', llamadas.filter(x => /LoginCms/.test(x)).length === 1, llamadas);
r = P('listarTodo'); c('facturas en la planilla', r.datos.facturas.length === 1, r.datos.facturas);
r = P('datosVenta'); c('datosVenta con emisor', r.datos.arca.activa && r.datos.arca.emisor.cuit === '20123456786' && !JSON.stringify(r.datos.arca).includes('PRIVATE'), r.datos.arca);
console.log(ok, 'bien', mal, 'mal');
