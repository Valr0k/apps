// Kioscos: horario del negocio (día que termina después de medianoche) y vencimiento de sesión
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
let ok = 0, mal = 0; const c = (n, v, x) => { if (v) { ok++; } else { mal++; console.log('✘', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
S.ctx.__exp.inicializar();
S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco 24', responsable: 'Ana', email: 'a@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const K = 'kiosco-24';
const ses = S.pedir({ accion: 'ingresar', kiosco: K, clave: 'clave-ana' }).datos.sesion;
S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, datos: { usuarios: [{ nombre: 'Lucía', rol: 'empleado', clave: '1111' }, { nombre: 'Martín', rol: 'gerente', clave: '2222' }] } });
const eq = S.pedir({ accion: 'autorizarEquipo', kiosco: K, claveAdmin: 'clave-ana', nombre: 'Caja' }).datos.equipo;
const A = (accion, extra) => S.pedir(Object.assign({ accion, kiosco: K, sesion: ses }, extra));
const fechaAR = ms => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10);
const horaAR = ms => new Date(ms - 3 * 3600e3).toISOString().slice(11, 16);
// un momento de hoy (o ayer) a las 02:00 hora argentina, en el pasado
let dosAM = Date.parse(fechaAR(Date.now()) + 'T02:00:00-03:00'); if (dosAM > Date.now()) dosAM -= 864e5;
const diaAnterior = fechaAR(dosAM - 864e5);
const meses = () => [...new Set([fechaAR(Date.now()), diaAnterior, fechaAR(dosAM)].map(f => f.slice(0, 7)))];
const ventaT = t => meses().flatMap(m => A('ventasDelMes', { mes: m }).datos || []).find(x => x.ticket === t);

let cfg = A('leerConfiguracion').datos.horario;
c('por defecto: medianoche y sesión a las 8', cfg.finDia === 0 && cfg.sesion === 'hora' && cfg.horaIngreso === 8, cfg);
A('registrarVenta', { datos: { ticket: 'a1', medio: 'Efectivo', items: [{ producto: 'Coca', cantidad: 1, precio: 100 }], momento: dosAM } });
let v = ventaT('a1');
c('sin horario: venta de las 02:00 queda en su día', v && v.fecha === fechaAR(dosAM), v && v.fecha);

// valida
c('fin del día fuera de rango → error', !A('horario', { datos: { finDia: 800, sesion: 'hora', horaIngreso: 8 } }).ok);
c('horas de sesión fuera de rango → error', !A('horario', { datos: { finDia: 0, sesion: 'horas', horasSesion: 2 } }).ok);
// guarda: día hasta las 06:00 y sesión de 12 h
let r = A('horario', { datos: { finDia: 360, sesion: 'horas', horasSesion: 12, horaIngreso: 8 } });
c('guarda el horario', r.ok && r.datos.finDia === 360 && r.datos.sesion === 'horas' && r.datos.horasSesion === 12, r);
c('se lee en Accesos y en el listado', A('leerConfiguracion').datos.horario.finDia === 360 && A('listarTodo').datos.horario.finDia === 360);

// sesión del empleado: 12 h desde que ingresa
const t0 = Date.now();
const ingE = S.pedir({ accion: 'ingresar', kiosco: K, clave: '1111', equipo: eq }).datos;
c('sesión de 12 horas desde el ingreso', Math.abs(ingE.vence - (t0 + 12 * 3600e3)) < 60e3, ingE.vence - t0);
c('el ingreso trae el fin del día', ingE.finDia === 360);
const E = (accion, extra) => S.pedir(Object.assign({ accion, kiosco: K, sesion: ingE.sesion, equipo: eq }, extra));
c('el empleado recibe el fin del día', E('datosVenta').datos.finDia === 360);

// venta de las 02:00 → día anterior; hora real se mantiene
E('registrarVenta', { datos: { ticket: 'b1', medio: 'Efectivo', items: [{ producto: 'Alfajor', cantidad: 1, precio: 50 }], momento: dosAM } });
v = ventaT('b1');
c('venta de las 02:00 cuenta para el día anterior', v && v.fecha === diaAnterior, v && [v.fecha, diaAnterior]);
c('la hora de la venta es la real', v && v.hora === '02:00', v && v.hora);
c('ventas del día anterior la incluyen', (A('ventasDelMes', { mes: diaAnterior.slice(0, 7) }).datos || []).some(x => x.ticket === 'b1'));
// conteo y cobro de fiado a las 02:00 también
A('modoCaja', { modo: 'conteo' });
E('registrarConteo', { datos: { id: 'k1', cajaInicial: 0, monto: 50, momento: dosAM + 60e3 } });
const k = A('listarTodo').datos.conteos.find(x => x.id === 'k1');
c('conteo de las 02:01 cuenta para el día anterior', k && k.fecha === diaAnterior, k && k.fecha);
// venta ahora: si son más de las 06:00, día de hoy
const ahora = Date.now();
E('registrarVenta', { datos: { ticket: 'b2', medio: 'Efectivo', items: [{ producto: 'Agua', cantidad: 1, precio: 80 }] } });
v = ventaT('b2');
const esperado = Number(horaAR(ahora).slice(0, 2)) < 6 ? fechaAR(ahora - 864e5) : fechaAR(ahora);
c('venta de ahora toma el día del negocio', v && v.fecha === esperado, v && [v.fecha, esperado]);

// volver a hora fija
r = A('horario', { datos: { finDia: 0, sesion: 'hora', horaIngreso: 7 } });
const ing2 = S.pedir({ accion: 'ingresar', kiosco: K, clave: '2222', equipo: eq }).datos;
c('hora fija: vence a las 07:00 hora argentina', horaAR(ing2.vence) === '07:00' && ing2.vence > Date.now() && ing2.vence - Date.now() <= 24 * 3600e3, horaAR(ing2.vence));
c('mantiene las 12 h guardadas para la próxima vez', A('leerConfiguracion').datos.horario.horasSesion === 12);
c('sin horario de nuevo: venta de las 02:00 en su día', (() => { E('registrarVenta', { datos: { ticket: 'b3', medio: 'Efectivo', items: [{ producto: 'Chicle', cantidad: 1, precio: 10 }], momento: dosAM } }); const x = ventaT('b3'); return x && x.fecha === fechaAR(dosAM); })());
c('el gerente no puede cambiar el horario', !S.pedir({ accion: 'horario', kiosco: K, sesion: ing2.sesion, equipo: eq, datos: { finDia: 60, sesion: 'hora', horaIngreso: 8 } }).ok);

console.log(`t_horario: ${ok} ok, ${mal} mal`);
process.exit(mal ? 1 : 0);
