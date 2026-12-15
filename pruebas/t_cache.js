// Rapidez: las lecturas salen de la cache, las escrituras la renuevan y no se mezclan usuarios ni negocios
const vm = require('vm'), fs = require('fs');
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
// ── Tecnología ──
{ const S = require('./sim_tec').crear(); S.alta('taller', 'clave-dueno-1'); S.alta('otro', 'clave-otro-1');
  vm.runInContext(`leerConfig = () => ({ MONEDA: 'US$' });`, S.ctx);
  const P = o => S.post(Object.assign({ negocio: 'taller', equipo: 'pc' }, o));
  const D = P({ accion: 'ingresar', clave: 'clave-dueno-1' }).sesion;
  const a = P({ accion: 'stDatos', clave: D }), b = P({ accion: 'stDatos', clave: D });
  c('tec: 2ª lectura guardada', a.ok && !a.cache && b.cache === true, [a.cache, b.cache]);
  P({ accion: 'stConf', clave: D, datos: { domicilio: 'X 123', caba: false } });
  P({ accion: 'stTecnicos', clave: D, lista: [{ nombre: 'Lean', clave: 'tecnico1234' }] });
  const o = P({ accion: 'stGuardarOrden', clave: D, datos: { cliente: 'Ana', telefono: '1155556666', tipo: 'Celular', imei: '356938035643809', marca: 'Samsung', modelo: 'A10', falla: 'pantalla' } });
  const d2 = P({ accion: 'stDatos', clave: D });
  c('tec: después de escribir, dato nuevo', o.ok && !d2.cache && d2.ordenes.length === 1, [o.error, d2.cache]);
  const T = P({ accion: 'ingresar', clave: 'tecnico1234', equipo: 't' }).sesion;
  const t1 = P({ accion: 'stDatos', clave: T, equipo: 't' });
  c('tec: el técnico no recibe la respuesta guardada del dueño', t1.ok && !t1.cache, t1);
  const O = S.post({ accion: 'ingresar', negocio: 'otro', clave: 'clave-otro-1', equipo: 'x' }).sesion;
  const x1 = S.post({ accion: 'stDatos', negocio: 'otro', clave: O, equipo: 'x' });
  c('tec: otro negocio no ve órdenes ajenas', x1.ok && !x1.cache && x1.ordenes.length === 0, x1);
  const g1 = JSON.parse(S.ctx.doGet({ parameter: { n: 'taller' } }).t), g2 = JSON.parse(S.ctx.doGet({ parameter: { n: 'taller' } }).t);
  c('tec: catálogo público guardado', g1.ok && g2.ok && JSON.stringify(g1) === JSON.stringify(g2));
  // consulta pública: se guarda solo con datos correctos y ve los cambios de estado
  const Q = o2 => S.post(Object.assign({ accion: 'stConsulta', negocio: 'taller' }, o2));
  const q1 = Q({ orden: '1', tel: '6666' }), q2 = Q({ orden: '1', tel: '6666' });
  c('tec: consulta pública repetida responde igual', q1.ok && q2.ok && JSON.stringify(q1) === JSON.stringify(q2), [q1.error, q2.error]);
  c('tec: con otro teléfono no sale lo guardado', !Q({ orden: '1', tel: '1234' }).ok);
  const idOrden = d2.ordenes[0].id;
  P({ accion: 'stEstado', clave: D, id: idOrden, estado: 'En reparación' });
  const q3 = Q({ orden: '1', tel: '6666' });
  c('tec: la consulta ve el estado nuevo', q3.ok && q3.orden.estado === 'En reparación', q3.orden && q3.orden.estado);
  // la cache de negocios se renueva al cambiar la clave
  const cc = P({ accion: 'cambiarClave', clave: D, claveNueva: 'clave-nueva-22' });
  c('tec: con la clave nueva se entra enseguida', cc.ok && P({ accion: 'ingresar', clave: 'clave-nueva-22', equipo: 'otro-equipo' }).ok, cc.error);
  c('tec: la clave vieja ya no entra', !P({ accion: 'ingresar', clave: 'clave-dueno-1', equipo: 'otro-equipo2' }).ok);
}
// ── Kioscos ──
{ const RUTA = '/home/claude/kio/Codigo.gs', S = require('./sim_kiosco').crear(RUTA);
  const ALTA = (fs.readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
  S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
  const K = S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Cache', responsable: 'A', email: 'a@k.com', telefono: '11', claveAdmin: 'clave-cache1', codigoAlta: ALTA } }).datos.codigo;
  const ses = S.pedir({ accion: 'ingresar', kiosco: K, clave: 'clave-cache1' }).datos.sesion;
  const Q = o => S.pedir(Object.assign({ kiosco: K, sesion: ses }, o));
  const a = Q({ accion: 'datosVenta' }), b = Q({ accion: 'datosVenta' });
  c('kio: 2ª lectura guardada', a.ok && !a.cache && b.cache === true, [a.cache, b.cache]);
  Q({ accion: 'registrarVenta', datos: { ticket: 'c1', medio: 'Efectivo', items: [{ producto: 'Alfajor Cache', cantidad: 1, precio: 900 }] } });
  const d = Q({ accion: 'datosVenta' });
  c('kio: después de vender, producto nuevo en la lista', !d.cache && d.datos.productos.some(p => p.nombre === 'Alfajor Cache'), d.cache);
  const v1 = Q({ accion: 'misVentas' }), v2 = Q({ accion: 'misVentas' });
  c('kio: misVentas guardada y con la venta', v2.cache === true && JSON.stringify(v1.datos).includes('c1'));
}
// ── Panel ──
{ const S = require('./sim').crear(__dirname + '/../apps-script/Panel.gs'); S.ctx.instalar();
  const T = S.post({ accion: 'ingresar', clave: 'cambiar-esta-clave' }).token;
  const a = S.post({ accion: 'clientes', token: T }), b = S.post({ accion: 'clientes', token: T });
  c('panel: 2ª lectura guardada', a.ok && !a.cache && b.cache === true, [a.cache, b.cache]);
  S.post({ accion: 'registrar', app: 'kioscos', negocio: 'Kiosco Nuevo', nombre: 'Luz', email: 'luz@x.com', telefono: '+54 9 11 4444-5555', t: 8000 });
  const d = S.post({ accion: 'clientes', token: T });
  c('panel: después de un registro, se ve el cliente nuevo', !d.cache && JSON.stringify(d.datos).includes('Kiosco Nuevo'), d.cache);
  const k1 = S.post({ accion: 'comisionesConf', token: T, datos: { pctGerente: 40 } });
  const k2 = S.post({ accion: 'comisionesConf', token: T });
  c('panel: guardar la configuración no queda tapado por la cache', k1.ok && !k2.cache && JSON.stringify(k2.datos).includes('40'), k2.datos);
}
console.log(`\n${n} ok, ${m} mal`);
