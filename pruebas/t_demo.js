const { crear } = require('./sim_kiosco');
const S = crear('/home/claude/kio/Codigo.gs');
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.ctx.Session = { getEffectiveUser: () => ({ getEmail: () => 'x@y.com' }) };
const ex = S.ctx.__exp;
console.log(Object.keys(ex).includes('prepararDemo') ? 'exp ok' : 'falta exportar');
if (!S.ctx.ScriptApp) S.ctx.ScriptApp = {};
S.ctx.ScriptApp.getProjectTriggers = () => []; S.ctx.ScriptApp.deleteTrigger = () => {};
S.ctx.ScriptApp.newTrigger = () => { const t = { timeBased: () => t, everyDays: () => t, atHour: () => t, create: () => t, after: () => t }; return t; };
let r = ex.prepararDemo(); console.log(r);
const ses = S.pedir({ accion: 'ingresar', kiosco: 'demo', clave: 'demo1234' });
console.log('login', ses.ok);
const P = (a, x) => S.pedir(Object.assign({ accion: a, kiosco: 'demo', sesion: ses.datos.sesion }, x));
console.log('bloqueo', JSON.stringify(P('guardarConfiguracion', { datos: { negocio: { nombre: 'X' } } })).slice(0, 120));
const t = P('listarTodo'); console.log('productos', t.datos.productos.length, 'fiados', t.datos.fiados.length, 'cierres', t.datos.cierres.length);
console.log('caja', JSON.stringify(P('resumenCaja').datos).slice(0, 200));
console.log('saldos', JSON.stringify(P('saldosFiado').datos));
console.log('2da vez', ex.prepararDemo());
{ const t2 = P('listarTodo').datos; console.log('conteos demo', t2.conteos.length, Object.keys(t2.ventasConteos).length, t2.modoCaja, JSON.stringify(P('modoCaja', { modo: 'conteo' })).slice(0, 80)); }
