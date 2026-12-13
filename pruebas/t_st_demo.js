// Órdenes de ejemplo de la demo del servicio técnico
const vm = require('vm');
const { crear } = require('./sim_tec');
const S = crear(); S.alta('demo', 'demo1234');
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 400))); };
vm.runInContext(`leerStock = () => []; editarEquipo = () => ({ ok: true });`, S.ctx);
const r = vm.runInContext(`(function(){ const n = leerNegocios().find(x => x.slug === 'demo'); seleccionarNegocio(n); const k = stSembrarDemo('demo', n.clave_hash); return k; })()`, S.ctx);
c('crea 6 órdenes', r === 6, r);
const P = o => S.post(Object.assign({ negocio: 'demo', equipo: 'pc' }, o));
const D = P({ accion: 'ingresar', clave: 'demo1234' }).sesion;
const d = P({ accion: 'stDatos', clave: D });
const est = d.ordenes.map(o => o.estado).sort();
c('estados variados', ['Entregado', 'En reparación', 'Ingresado', 'Listo para retirar', 'Presupuestado'].every(e => est.indexOf(e) >= 0), est);
c('una sin retirar hace más de 30 días', d.ordenes.some(o => o.estado === 'Listo para retirar' && o.listoDesde <= '2026-11-20'), d.ordenes.map(o => [o.estado, o.listoDesde]));
c('entregada con garantía y pago', d.ordenes.some(o => o.estado === 'Entregado' && o.venceGarantia && o.pagos.length));
c('técnico de prueba entra con tecnico1234', !!P({ accion: 'ingresar', clave: 'tecnico1234', equipo: 't' }).sesion);
c('se puede correr dos veces (restaura)', vm.runInContext(`stSembrarDemo('demo', leerNegocios().find(x => x.slug === 'demo').clave_hash)`, S.ctx) === 6 && P({ accion: 'stDatos', clave: D }).ordenes.length === 6);
console.log(`\n${n} ok, ${m} mal`);
