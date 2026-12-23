// Kioscos: conteo de efectivo y modo de caja (cierre / conteo)
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
let ok = 0, mal = 0; const c = (n, v, x) => { if (v) { ok++; } else { mal++; console.log('✘', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
S.ctx.__exp.inicializar();
S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const K = 'kiosco-ana';
const ses = S.pedir({ accion: 'ingresar', kiosco: K, clave: 'clave-ana' }).datos.sesion;
S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, datos: { usuarios: [{ nombre: 'Lucía', rol: 'empleado', clave: '1111' }, { nombre: 'Martín', rol: 'gerente', clave: '2222' }] } });
const eq = S.pedir({ accion: 'autorizarEquipo', kiosco: K, claveAdmin: 'clave-ana', nombre: 'Caja' }).datos.equipo;
const sesE = S.pedir({ accion: 'ingresar', kiosco: K, clave: '1111', equipo: eq }).datos.sesion;
const sesG = S.pedir({ accion: 'ingresar', kiosco: K, clave: '2222', equipo: eq }).datos.sesion;
const A = (accion, extra) => S.pedir(Object.assign({ accion, kiosco: K, sesion: ses }, extra));
const E = (accion, extra) => S.pedir(Object.assign({ accion, kiosco: K, sesion: sesE, equipo: eq }, extra));
const G = (accion, extra) => S.pedir(Object.assign({ accion, kiosco: K, sesion: sesG, equipo: eq }, extra));
const venta = (f, ticket, medio, precio, extra) => f('registrarVenta', { datos: Object.assign({ ticket, medio, items: [{ producto: 'Coca ' + ticket, cantidad: 1, precio }] }, extra || {}) });

c('arranca en modo cierre', A('listarTodo').datos.modoCaja === 'cierre');
// un cierre primero (turno de la mañana), con caja inicial que queda en 5000
venta(E, 'm1', 'Efectivo', 1000);
A('enviarCierre', { datos: { id: 'c1', fondoInicial: 3000, fondoSiguiente: 5000, efectivoResto: 0 } });
c('el empleado ve la caja inicial del cierre', E('datosVenta').datos.cajaInicial === 5000 && E('datosVenta').datos.origenCaja === 'cierre');
c('en modo cierre el empleado no cuenta', /cierre de caja/.test(E('registrarConteo', { datos: { id: 'x0', cajaInicial: 1, monto: 1 } }).error || ''));
c('en modo cierre el gerente no cuenta', !G('registrarConteo', { datos: { id: 'x0', cajaInicial: 1, monto: 1 } }).ok);
// pasa a modo conteo
let r = A('modoCaja', { modo: 'conteo' });
c('cambia a modo conteo', r.ok && r.datos.modoCaja === 'conteo' && A('listarTodo').datos.modoCaja === 'conteo', r);
c('el gerente no puede cambiar el modo', !G('modoCaja', { modo: 'cierre' }).ok);
c('el empleado se entera del modo', E('datosVenta').datos.modoCaja === 'conteo');
venta(E, 't1', 'Efectivo', 2000); venta(E, 't2', 'Mercado Pago', 1500); venta(E, 't3', 'Mixto', 1000, { efectivo: 400 });
{ const mv = E('misVentas'); c('ventas del turno en la lista del empleado', mv.datos && mv.datos.length === 3, mv.datos.map(x=>x.ticket)); }
// validaciones y permisos
c('faltan campos → error', /Falta/.test(E('registrarConteo', { datos: { id: 'x', cajaInicial: '' , monto: 10 } }).error || ''));
c('negativo → error', !E('registrarConteo', { datos: { id: 'x', cajaInicial: -1, monto: 10 } }).ok);
c('en modo conteo el gerente no puede cerrar la caja', /conteo de caja/.test(G('enviarCierre', { datos: { id: 'cg', fondoSiguiente: 1, efectivoResto: 0 } }).error || ''));
c('el gerente ve el modo en su resumen', G('resumenCaja').datos.modoCaja === 'conteo');
// conteo del empleado
r = E('registrarConteo', { datos: { id: 'k1', cajaInicial: 4000, monto: 3400, salidas: 0 } });
c('conteo registrado con sus ventas', r.ok && r.datos.ventas === 3, r);
c('mismo conteo dos veces no duplica', E('registrarConteo', { datos: { id: 'k1', cajaInicial: 4000, monto: 3400 } }).datos.yaRegistrado === true && A('listarTodo').datos.conteos.length === 1);
const todo = A('listarTodo').datos;
const vc = todo.ventasConteos.k1;
c('totales del conteo: efectivo (con la parte efectivo del mixto) y MP', vc && vc.efectivo === 2400 && vc.mercadoPago === 2100 && vc.ventas === 4500, vc);
c('la lista del empleado arranca de cero', E('misVentas').datos.length === 0);
c('el turno actual arranca de cero', A('ventasPorTurno', { cierre: '' }).datos.length === 0);
c('ventas del conteo', A('ventasPorTurno', { conteo: 'k1' }).datos.length === 3);
c('caja inicial del empleado = la del conteo', E('datosVenta').datos.cajaInicial === 4000 && E('datosVenta').datos.origenCaja === 'conteo');
venta(G, 'g1', 'Efectivo', 100);
r = G('registrarConteo', { datos: { id: 'kg', cajaInicial: 4000, monto: 100 } });
c('en modo conteo el gerente cuenta', r.ok && r.datos.ventas === 1, r);
// venta hecha sin internet ANTES del conteo, subida después: va a ese conteo
venta(E, 'tarde', 'Efectivo', 700, { momento: Date.now() - 10 * 60 * 1000 });
c('venta atrasada va al primer conteo posterior a la venta', A('ventasPorTurno', { conteo: 'k1' }).datos.length + A('ventasPorTurno', { conteo: 'kg' }).datos.length === 5 && A('ventasPorTurno', { cierre: '' }).datos.length === 0);
// venta nueva: turno actual
venta(E, 'n1', 'Efectivo', 900);
c('venta nueva al turno actual', A('ventasPorTurno', { cierre: '' }).datos.length === 1);
// volver a modo cierre: el cierre no toma ventas ya contadas
A('modoCaja', { modo: 'cierre' });
r = A('enviarCierre', { datos: { id: 'c2', fondoSiguiente: 4000, efectivoResto: 900 } });
const c2 = A('listarTodo').datos.cierres.find(x => x.id === 'c2');
c('de conteo a cierre: el cierre solo toma lo no contado', c2 && c2.cantidadVentas === 1 && c2.ventasEfectivo === 900, c2);
c('el cierre arranca con la caja que quedó en el último conteo', c2 && c2.fondoInicial === 4000, c2);
c('el cierre anterior conserva sus ventas', A('ventasPorTurno', { cierre: 'c1' }).datos.length === 1);
c('conteo inexistente avisa', /No encontramos/.test(A('ventasPorTurno', { conteo: 'nada' }).error || ''));
console.log(ok + ' ok, ' + mal + ' mal');
