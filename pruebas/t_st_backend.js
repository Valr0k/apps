const { crear } = require('./sim_tec');
const S = crear(); S.alta('taller', 'clave-dueno-1');
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
const P = o => S.post(Object.assign({ negocio: 'taller', equipo: 'pc' }, o));
const ing = P({ accion: 'ingresar', clave: 'clave-dueno-1' }); c('dueño entra', ing.ok && ing.rol === 'dueno', ing);
const D = ing.sesion;
let r = P({ accion: 'stTecnicos', clave: D, lista: [{ nombre: 'Lean', clave: 'tecnico-123' }, { nombre: 'Sofi', clave: 'tecnico-456' }] });
c('crea técnicos', r.ok && r.tecnicos.length === 2 && !('hash' in r.tecnicos[0]), r);
c('técnico con clave repetida → error', !P({ accion: 'stTecnicos', clave: D, lista: [{ nombre: 'A', clave: 'misma-clave' }, { nombre: 'B', clave: 'misma-clave' }] }).ok);
const base = { cliente: 'Carla Pérez', telefono: '11 5555-1234', tipo: 'Celular', marca: 'Samsung', modelo: 'A54', color: 'Negro', imei: '490154203237518', falla: 'No carga', accesorios: ['Funda'], estadoFisico: ['Rayones'] };
c('IMEI inválido → error', /IMEI/.test(P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({}, base, { imei: '490154203237519' }) }).error));
c('celular sin IMEI → error', !P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({}, base, { sinImei: true, imei: '' }) }).ok);
r = P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({}, base, { tecnicoId: P({ accion: 'stDatos', clave: D }).tecnicos[0].id }) });
c('alta de orden', r.ok && r.ordenes.length === 1 && r.ordenes[0].numero == 1 && r.ordenes[0].estado === 'Ingresado', r);
const o1 = r.ordenes[0];
c('no guarda código de desbloqueo', !Object.keys(o1).some(k => /desbloq|patron|pin/i.test(k)));
c('crea el cliente', r.clientes.length === 1 && r.clientes[0].telefono === '1155551234');
r = P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({}, base, { tipo: 'Notebook', marca: 'Lenovo', modelo: 'IdeaPad', sinImei: true, imei: '', serie: 'PF2X' }) });
c('notebook sin IMEI y mismo cliente', r.ok && r.ordenes.length === 2 && r.ordenes[1].numero == 2 && r.clientes.length === 1, r);
// mismo id reenviado (sin conexión) no duplica
const idLocal = 'loc-abc123';
P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({}, base, { id: idLocal }) });
r = P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({}, base, { id: idLocal }) });
c('reenvío del mismo id no duplica', r.ordenes.filter(o => o.id === idLocal).length === 1 && r.ordenes.length === 3);
// estados
for (const e of ['En diagnóstico', 'Presupuestado', 'Aprobado', 'En reparación', 'Esperando repuesto', 'Listo para retirar']) r = P({ accion: 'stEstado', clave: D, id: o1.id, estado: e });
c('flujo de estados', r.ordenes.find(o => o.id === o1.id).estado === 'Listo para retirar' && r.historial.filter(h => h.orden === o1.id).length === 7, r.historial.length);
c('listoDesde', !!r.ordenes.find(o => o.id === o1.id).listoDesde);
r = P({ accion: 'stEstado', clave: D, id: o1.id, estado: 'Entregado', idCambio: 'x1' }); P({ accion: 'stEstado', clave: D, id: o1.id, estado: 'Entregado', idCambio: 'x1' });
c('cambio repetido no duplica historial', r.historial.filter(h => h.orden === o1.id).length === 8);
c('estado inválido', !P({ accion: 'stEstado', clave: D, id: o1.id, estado: 'Volando' }).ok);
// técnico
const t = P({ accion: 'ingresar', clave: 'tecnico-123', equipo: 'celu' });
c('técnico entra', t.ok && t.rol === 'tecnico' && t.usuario === 'Lean', t);
const T = t.sesion;
r = P({ accion: 'stDatos', clave: T });
c('técnico ve solo sus órdenes', r.ok && r.ordenes.length === 1 && r.ordenes[0].id === o1.id, r.ordenes && r.ordenes.length);
c('técnico no ve stock ni cuentas', !P({ accion: 'stock', clave: T }).ok && !P({ accion: 'cuentas', clave: T }).ok);
c('técnico no puede crear técnicos', !P({ accion: 'stTecnicos', clave: T, lista: [] }).ok);
const ot = P({ accion: 'stGuardarOrden', clave: T, datos: base }).ordenes; c('técnico crea orden asignada a él', ot.length === 2 && ot.every(o => o.tecnico === 'Lean'));
c('técnico no puede entregar', !P({ accion: 'stEstado', clave: T, id: ot[1].id, estado: 'Entregado' }).ok);
c('técnico no toca órdenes ajenas', !P({ accion: 'stEstado', clave: T, id: r.ordenes[0].id === o1.id ? (P({ accion: 'stDatos', clave: D }).ordenes.find(o => !o.tecnico) || {}).id : '', estado: 'En diagnóstico' }).ok);
// cambiar la clave del técnico invalida su pase
P({ accion: 'stTecnicos', clave: D, lista: P({ accion: 'stDatos', clave: D }).tecnicos.map((x, i) => ({ id: x.id, nombre: x.nombre, clave: i === 0 ? 'clave-nueva-9' : '' })) });
c('pase viejo del técnico vence al cambiar su clave', P({ accion: 'stDatos', clave: T }).sesionVencida === true);
// CABA: DNI obligatorio
P({ accion: 'stConf', clave: D, datos: { caba: true, domicilio: 'Av. Siempreviva 742, CABA' } });
c('CABA sin DNI → error', /DNI/.test(P({ accion: 'stGuardarOrden', clave: D, datos: base }).error || ''));
c('CABA con DNI → ok', P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({}, base, { dni: '30123456' }) }).ok);
console.log(n, 'ok', m, 'mal');
