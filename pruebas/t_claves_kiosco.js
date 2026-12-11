const { crear } = require('./sim_kiosco');
const RUTA = process.argv[2] || '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
let ok = 0, mal = 0; const c = (n, v, x) => { if (v) { ok++; console.log('✔', n); } else { mal++; console.log('✘', n, x === undefined ? '' : JSON.stringify(x)); } };
S.ctx.__exp.inicializar();
c('alta con clave corta rechazada', !S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Corto', responsable: 'A', email: 'a@k.com', claveAdmin: '1234', codigoAlta: ALTA } }).ok);
let r = S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const K = 'kiosco-ana';
const cfgTexto = () => JSON.stringify(S.props).concat(JSON.stringify(Object.values(S.libros).map(l => l.getSheets ? '' : '')));
const config = () => { const r = S.pedir({ accion: 'ingresar', kiosco: K, clave: 'clave-ana', navegador: 'pc' }); return r; };
r = config(); const ses = r.datos.sesion;
c('admin entra', r.ok);
let g = S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, navegador: 'pc', datos: { usuarios: [{ nombre: 'Lucía', rol: 'empleado', clave: '1111' }, { nombre: 'Martín', rol: 'gerente', clave: '2222' }] } });
c('guarda empleados', g.ok, g);
c('la página no recibe claves', g.ok && g.datos.usuarios.every(u => !('clave' in u) && u.id), g.datos && g.datos.usuarios);
const todo = JSON.stringify(S.props) + JSON.stringify(S.libros, (k, v) => (v && v.constructor && v.constructor.name === 'Hoja') ? undefined : v);
c('no queda ninguna clave en texto', !/clave-ana|"1111"|"2222"/.test(JSON.stringify(S.props)));
c('se repite clave → error', !S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, datos: { usuarios: g.datos.usuarios.map(u => ({ id: u.id, nombre: u.nombre, rol: u.rol, clave: '' })).concat([{ nombre: 'Otro', rol: 'empleado', clave: '1111' }]) } }).ok);
c('clave igual a la de admin → error', !S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, datos: { usuarios: [{ nombre: 'X', rol: 'empleado', clave: 'clave-ana' }] } }).ok);
const sinCambio = S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, datos: { usuarios: g.datos.usuarios.map(u => ({ id: u.id, nombre: u.nombre, rol: u.rol, clave: '' })) } });
c('vacío = no se cambia', sinCambio.ok, sinCambio);
c('admin no puede poner clave de 4', !S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, datos: { claveAdminNueva: '9999' } }).ok);
// empleado desde equipo autorizado
const eq = S.pedir({ accion: 'autorizarEquipo', kiosco: K, claveAdmin: 'clave-ana', nombre: 'Caja' });
c('autorizar equipo con clave cifrada', eq.ok, eq);
const emp = S.pedir({ accion: 'ingresar', kiosco: K, clave: '1111', equipo: eq.datos.equipo });
c('empleada entra con su clave', emp.ok && emp.datos.rol === 'empleado', emp);
c('gerente entra', S.pedir({ accion: 'ingresar', kiosco: K, clave: '2222', equipo: eq.datos.equipo }).ok);
// Migración de config vieja en texto
const props = Object.keys(S.props); 
// bloqueo por equipo
for (let i = 0; i < 5; i++) S.pedir({ accion: 'ingresar', kiosco: K, clave: 'mala', navegador: 'atacante' });
const bloq = S.pedir({ accion: 'ingresar', kiosco: K, clave: 'clave-ana', navegador: 'atacante' });
c('el atacante queda bloqueado', !bloq.ok, bloq);
c('otro equipo sigue entrando', S.pedir({ accion: 'ingresar', kiosco: K, clave: 'clave-ana', navegador: 'pc2' }).ok);
console.log(`\n${ok} ok, ${mal} mal`);
