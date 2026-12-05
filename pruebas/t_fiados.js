const { crear } = require('./sim_kiosco');
const RUTA = '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
let ok = 0, mal = 0; const c = (n, v, x) => { if (v) { ok++; console.log('✔', n); } else { mal++; console.log('✘', n, x === undefined ? '' : JSON.stringify(x)); } };
S.ctx.__exp.inicializar();
S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
let r = S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
const K = 'kiosco-ana';
const ses = S.pedir({ accion: 'ingresar', kiosco: K, clave: 'clave-ana' }).datos.sesion;
const P = (accion, extra) => S.pedir(Object.assign({ accion, kiosco: K, sesion: ses }, extra));
// Importar
r = P('importarProductos', { modo: 'sumar', filas: [
  { nombre: 'Coca 500', categoria: 'BEBIDAS', precio: '$ 1.500,00', stock: '10', codigo: '7790895000997' },
  { nombre: 'Alfajor Jorgito', precio: '800', stock: 24, codigo: 7790040000000 },
  { nombre: '', precio: 1 }] });
c('importa 2 y omite 1', r.ok && r.datos.creados === 2 && r.datos.omitidos === 1, r);
r = P('importarProductos', { modo: 'sumar', filas: [{ nombre: 'Coca 500 ml', codigo: '7790895000997', stock: 5, precio: '1600' }] });
c('reimportar por código suma stock', r.ok && r.datos.actualizados === 1, r);
r = P('datosVenta');
const coca = r.datos.productos.find(p => p.codigo === '7790895000997');
c('datosVenta trae código y stock sumado', coca && coca.stock === 15 && coca.precio === 1600, coca);
c('código numérico sin .0', r.datos.productos.some(p => p.codigo === '7790040000000'), r.datos.productos);
// Venta fiada
r = P('registrarVenta', { datos: { ticket: 'T1', medio: 'Fiado', items: [{ producto: 'Coca 500', cantidad: 2, precio: 1600 }] } });
c('fiar sin cliente falla', !r.ok, r);
r = P('registrarVenta', { datos: { ticket: 'T1', medio: 'Fiado', cliente: 'Don José', items: [{ producto: 'Coca 500', cantidad: 2, precio: 1600 }] } });
c('venta fiada', r.ok && r.datos.fiado === 3200, r);
P('registrarVenta', { datos: { ticket: 'T2', medio: 'Efectivo', items: [{ producto: 'Alfajor Jorgito', cantidad: 1, precio: 800 }] } });
r = P('saldosFiado'); c('saldo 3200', r.ok && r.datos[0].saldo === 3200, r);
r = P('cobrarFiado', { datos: { cliente: 'don josé', monto: 1000, medio: 'Efectivo' } });
c('cobro parcial', r.ok && r.datos.saldo === 2200, r);
r = P('resumenCaja');
c('caja: efectivo 800 venta + 1000 cobro, total ventas 4000', r.ok && r.datos.efectivo === 1800 && r.datos.total === 4000 && r.datos.fiado === 3200 && r.datos.cobrosFiado === 1000, r.datos);
r = P('movimientosFiado', { cliente: 'Don José' }); c('movimientos', r.ok && r.datos.length === 2, r);
console.log(ok + ' bien, ' + mal + ' mal');
