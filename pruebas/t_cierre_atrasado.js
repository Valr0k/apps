// Kioscos: venta cargada sin internet antes de un cierre y subida después → entra en ese cierre y lo recalcula
const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
let ok = 0, mal = 0; const c = (n, v, x) => { if (v) { ok++; } else { mal++; console.log('✘', n, x === undefined ? '' : JSON.stringify(x).slice(0, 300)); } };
S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco C', responsable: 'Ana', email: 'a@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const K = 'kiosco-c';
const ses = S.pedir({ accion: 'ingresar', kiosco: K, clave: 'clave-ana' }).datos.sesion;
const A = (accion, extra) => S.pedir(Object.assign({ accion, kiosco: K, sesion: ses }, extra));
const venta = (ticket, precio, extra) => A('registrarVenta', { datos: Object.assign({ ticket, medio: 'Efectivo', items: [{ producto: 'P ' + ticket, cantidad: 1, precio }] }, extra || {}) });
const cierre = id => A('listarTodo').datos.cierres.find(x => x.id === id);
// la venta "sin internet" se hizo hace 10 minutos; el cierre se manda ahora
const hace10 = Date.now() - 10 * 60e3;
venta('v1', 1000);
let r = A('enviarCierre', { datos: { id: 'c1', fondoInicial: 500, fondoSiguiente: 500, efectivoResto: 1300 } });
c('cierre enviado', r.ok, r);
let c1 = cierre('c1');
c('esperado sin la venta atrasada = 1500, contado 1800, sobran 300', c1.efectivoEsperado === 1500 && c1.efectivoContado === 1800 && c1.diferencia === 300, c1);
venta('tarde', 300, { momento: hace10 });
c1 = cierre('c1');
c('la venta atrasada entra en el cierre', (A('ventasPorTurno', { cierre: 'c1' }).datos || []).some(v => v.ticket === 'tarde'));
c('el cierre se recalcula: esperado 1800, diferencia 0, 2 ventas', c1.efectivoEsperado === 1800 && c1.diferencia === 0 && c1.ventasEfectivo === 1300 && c1.cantidadVentas === 2, c1);
c('lo contado no cambia', c1.efectivoContado === 1800 && c1.fondoSiguiente === 500);
c('queda la nota en observaciones', /tarde/.test(c1.observaciones), c1.observaciones);
c('no queda en el turno actual', A('ventasPorTurno', { cierre: '' }).datos.length === 0);
// venta normal (al momento) sigue en el turno actual
venta('n1', 200);
c('venta nueva al turno actual', A('ventasPorTurno', { cierre: '' }).datos.length === 1);
// cobro de fiado cargado sin internet hace 10 min → también entra en c1
A('registrarVenta', { datos: { ticket: 'f1', medio: 'Fiado', cliente: 'Juan', items: [{ producto: 'Fiado', cantidad: 1, precio: 400 }] } });
A('cobrarFiado', { datos: { id: 'cf1', cliente: 'Juan', monto: 400, medio: 'Efectivo', momento: hace10 + 60e3 } });
c('cobro de fiado atrasado entra en el cierre y lo recalcula', cierre('c1').ventasEfectivo === 1700 && cierre('c1').efectivoEsperado === 2200 && cierre('c1').diferencia === -400, cierre('c1'));
// con conteo antes que cierre: va al conteo
A('modoCaja', { modo: 'conteo' });
A('registrarConteo', { datos: { id: 'k1', cajaInicial: 500, monto: 0 } });
venta('tarde3', 70, { momento: Date.now() - 2 * 60e3 });
c('si hay un conteo después, va al conteo', (A('ventasPorTurno', { conteo: 'k1' }).datos || []).some(v => v.ticket === 'tarde3'));
console.log(`t_cierre_atrasado: ${ok} ok, ${mal} mal`); process.exit(mal ? 1 : 0);
