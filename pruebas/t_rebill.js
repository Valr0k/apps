// Avisos de Rebill confirmados contra su API (REBILL_API_KEY)
const { crear } = require('./sim');
const S = crear(__dirname + '/../apps-script/Panel.gs');
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x))); };
S.ctx.instalar && S.ctx.instalar();
S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.post({ accion: 'registrar', app: 'kioscos', nombre: 'Ana', negocio: 'Kiosco Ana', email: 'ana@mail.com', t: 5000 });
S.props.ADMIN_HASH = S.ctx.hashGuardar('clave-admin-123');
const T = S.post({ accion: 'ingresar', clave: 'clave-admin-123', equipo: 'pc' }).token;
const pl = { kioscos: { mensual: { precio: 45000 }, trimestral: { precio: 120000 }, anual: { precio: 450000 } }, camisetas: { mensual: { precio: 35000 }, trimestral: {}, anual: {} }, telefonos: { mensual: { precio: 55000 }, trimestral: {}, anual: {} } };
c('planes', S.post({ accion: 'guardarConfig', token: T, datos: { planes: pl } }).ok);
const cli = () => S.ctx.tabla('Clientes').filas[0];
const tok = S.props.WEBHOOK_TOKEN;
const wh = b => JSON.parse(S.ctx.doPost({ parameter: { webhook: tok, proveedor: 'rebill' }, postData: { contents: JSON.stringify(b) } }).t);
// sin clave: queda sin verificar
let r = wh({ webhook: { event: 'payment.created' }, data: { payment: { id: 'pay_falso1', status: 'approved', amount: 45000, currency: 'ARS', customer: { email: 'ana@mail.com' } } } });
c('sin clave de API: no activa', /sin verificar/.test(r.sinAsignar || ''), r);
// con clave: el monto y el mail salen de la API, no del aviso
S.props.REBILL_API_KEY = 'sk_prueba';
S.ctx.__respuestaApp = { id: 'pay_real1', status: 'approved', amount: 45000, currency: 'ARS', customer: { email: 'ana@mail.com' }, subscriptionId: null };
r = wh({ webhook: { event: 'payment.created' }, data: { payment: { id: 'pay_real1', status: 'approved', amount: 1, customer: { email: 'otro@x.com' } } } });
const f = S.fetches[S.fetches.length - 1];
c('consulta la API de Rebill con x-api-key', /api\.rebill\.com\/v3\/payments\/pay_real1$/.test(f.u) && f.o.headers['x-api-key'] === 'sk_prueba', f);
c('pago verificado activa la cuenta', r.cliente === cli().id && cli().estado === 'ACTIVO', [r, cli().estado]);
c('mismo pago no se duplica', wh({ webhook: { event: 'payment.updated' }, data: { id: 'pay_real1' } }).repetido === true);
S.ctx.__respuestaApp = { id: 'pay_rech', status: 'rejected', amount: 45000, currency: 'ARS', customer: { email: 'ana@mail.com' } };
c('pago rechazado se ignora', !!wh({ webhook: { event: 'payment.updated' }, data: { id: 'pay_rech' } }).ignorado);
c('aviso de suscripción se ignora', !!wh({ webhook: { event: 'subscription.updated' }, data: { id: 'sub_1' } }).ignorado);
S.ctx.__respuestaApp = { id: 'a1b2c3d4-b5b0-44a3-9f00-123456789abc', status: 'SUCCEEDED', amount: 45000, currency: 'ARS', customer: { email: 'ana@mail.com' } };
r = wh([{ payment: { id: 'a1b2c3d4-b5b0-44a3-9f00-123456789abc', status: 'SUCCEEDED', amount: '1' } }]);
{ const g = S.fetches[S.fetches.length - 1]; c('aviso en lista con id UUID consulta la API y acredita', !r.ignorado && r.ok && /payments\/a1b2c3d4-b5b0-44a3-9f00-123456789abc$/.test(g.u), r); }
c('id inválido se ignora', !!wh({ webhook: { event: 'payment.created' }, data: { payment: { id: '../hack' } } }).ignorado);
console.log(n, 'ok', m, 'mal');
