// Tecnología: perfil empleado (vende, servicio técnico, cuentas; sin costos, sin config, sin caja)
const vm = require('vm');
const { crear } = require('./sim_tec');
const S = crear(); S.alta('taller', 'clave-dueno-1');
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
const P = o => S.post(Object.assign({ negocio: 'taller', equipo: 'pc' }, o));
const D = P({ accion: 'ingresar', clave: 'clave-dueno-1' }).sesion;
vm.runInContext(`(function(){ seleccionarNegocio(leerNegocios().find(x => x.slug === 'taller')); const h = libro().getSheetByName(HOJA_STOCK) || libro().insertSheet(HOJA_STOCK);
  if (h.getLastRow() < 1) h.appendRow(COLUMNAS); if (!libro().getSheetByName(HOJA_HISTORIAL)) libro().insertSheet(HOJA_HISTORIAL);
  const fila = o => COLUMNAS.map(k => o[k] === undefined ? '' : o[k]);
  h.appendRow(fila({ id: 'A1', clave: 'x1', tipo: 'Nuevo', marca: 'Samsung', modelo: 'Galaxy A54', capacidad_gb: 128, color: 'Negro', precio_proveedor: 200, precio_venta: 280, cantidad: 2, disponible: 'SI', categoria: 'Android', linea_original: 'A54 200' })); })()`, S.ctx);

let r = P({ accion: 'stTecnicos', clave: D, lista: [{ nombre: 'Lean', clave: 'tecnico-123' }, { nombre: 'Caro', clave: 'empleado-123', rol: 'empleado' }] });
c('crea técnico y empleado', r.ok && r.tecnicos.length === 1 && r.usuarios.length === 2 && r.usuarios.some(u => u.nombre === 'Caro' && u.rol === 'empleado'), r);
c('el empleado no aparece para asignar órdenes', !P({ accion: 'stDatos', clave: D }).tecnicos.some(t => t.nombre === 'Caro'));
const ie = P({ accion: 'ingresar', clave: 'empleado-123' });
c('empleado entra con su clave', ie.ok && ie.rol === 'empleado' && ie.usuario === 'Caro', ie);
c('no ve márgenes en la configuración', !Object.keys(ie.config || {}).some(k => /^MARGEN|REDONDEO/.test(k)), ie.config);
const E = ie.sesion;
c('el pase del empleado sigue sirviendo', P({ accion: 'ingresar', clave: E }).rol === 'empleado');
const st = P({ accion: 'stock', clave: E });
c('ve el stock sin costos', st.ok && st.items.length === 1 && !('precio_proveedor' in st.items[0]) && !('linea_original' in st.items[0]) && st.items[0].precio_venta === 280, st.items);
c('el dueño sí ve el costo', P({ accion: 'stock', clave: D }).items[0].precio_proveedor === 200);
c('no puede cambiar precios', (P({ accion: 'editar', clave: E, id: 'A1', cambios: { precio_venta: 1 } }), P({ accion: 'stock', clave: D }).items[0].precio_venta === 280));
c('no puede sumar stock', !P({ accion: 'editar', clave: E, id: 'A1', cambios: { cantidad: 9 } }).ok);
r = P({ accion: 'editar', clave: E, id: 'A1', cambios: { cantidad: 1, motivo: 'Venta' } });
c('puede vender (bajar stock)', r.ok && P({ accion: 'stock', clave: D }).items[0].cantidad === 1, r);
['interpretar', 'aplicar', 'guardarConfig', 'cambiarClave', 'stCaja', 'stConf', 'stTecnicos', 'arcaGuardar', 'stNotaCredito', 'cuentaBorrar', 'tiendanubeConectar', 'recalcularPrecios', 'subirLogo']
  .forEach(a => c('bloqueado: ' + a, /empleado/.test(P({ accion: a, clave: E }).error || '')));
r = P({ accion: 'cuentaMovimiento', clave: E, datos: { cliente: 'Juan', tipo: 'venta', detalle: 'A54', monto: 280 } });
c('anota en cuentas', r.ok !== false, r);
const base = { cliente: 'Carla Pérez', telefono: '11 5555-1234', tipo: 'Celular', marca: 'Samsung', modelo: 'A54', color: 'Negro', imei: '490154203237518', falla: 'No carga', accesorios: [], estadoFisico: [] };
r = P({ accion: 'stGuardarOrden', clave: E, datos: base });
c('ingresa una orden de servicio técnico', r.ok && r.ordenes.length === 1, r);
c('ve las órdenes con la plata (puede cobrar)', P({ accion: 'stDatos', clave: E }).ok && P({ accion: 'stDatos', clave: E }).usuarios.length === 0);
const hist = vm.runInContext(`JSON.stringify(libro().getSheetByName('ST Historial').getDataRange ? [] : libro().getSheetByName('ST Historial').c)`, S.ctx);
c('el historial dice quién fue', /Caro \(empleado\)/.test(hist), hist.slice(0, 200));
console.log(n + ' ok, ' + m + ' mal');
