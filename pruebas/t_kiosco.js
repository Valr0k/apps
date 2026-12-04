const { crear } = require('./sim_kiosco');
const RUTA = process.argv[2] || '/home/claude/kio/Codigo.gs';
const S = crear(RUTA);
// El código de alta se lee del script (no se guarda en el repositorio)
const ALTA = (require('fs').readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
let ok = 0, mal = 0; const c = (n, v, x) => { if (v) { ok++; console.log('✔', n); } else { mal++; console.log('✘', n, x === undefined ? '' : JSON.stringify(x)); } };
S.ctx.__exp.inicializar();
S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
// Alta del kiosco principal
let r = S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Ana', responsable: 'Ana', email: 'ana@k.com', telefono: '11', claveAdmin: 'clave-ana', codigoAlta: ALTA } });
c('alta del kiosco principal', r.ok && r.datos.codigo === 'kiosco-ana', r);
const K = 'kiosco-ana';
c('el panel tiene la columna Grupo', S.panel.getSheetByName('Clientes').getRange(1, 1, 1, 13).getValues()[0].indexOf('Grupo') >= 0);
r = S.pedir({ accion: 'ingresar', kiosco: K, clave: 'clave-ana' });
c('ingreso de administración con lista de sucursales', r.ok && r.datos.sucursales.length === 1 && r.datos.sucursales[0].actual, r);
const ses = r.datos.sesion;
// Mi marca
r = S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, datos: { negocio: { nombre: 'Kiosco Ana', subtitulo: 'Casa central', logo: '', colorPrincipal: '#7C3AED', colorAcento: '#facc15' } } });
c('guardar colores de la marca', r.ok && r.datos.negocio.colorPrincipal === '#7c3aed' && r.datos.negocio.colorAcento === '#facc15', r);
c('color inválido rechazado', !S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, datos: { negocio: { nombre: 'x', colorPrincipal: 'red' } } }).ok);
r = S.pedir({ accion: 'subirLogo', kiosco: K, sesion: ses, datos: { tipo: 'image/png', base64: Buffer.from('png').toString('base64') } });
c('subir logo devuelve dirección pública', r.ok && /^https:\/\/lh3\.googleusercontent\.com\/d\//.test(r.datos.logo), r);
c('tipo de archivo inválido', !S.pedir({ accion: 'subirLogo', kiosco: K, sesion: ses, datos: { tipo: 'application/pdf', base64: 'AAAA' } }).ok);
const logo = r.datos.logo;
c('datos públicos con la marca', S.pedir({ accion: 'datosPublicos', kiosco: K }).datos.negocio.colorAcento === '#facc15');
// Sucursal
c('sucursal sin nombre', !S.pedir({ accion: 'crearSucursal', kiosco: K, sesion: ses, datos: { nombre: '' } }).ok);
r = S.pedir({ accion: 'crearSucursal', kiosco: K, sesion: ses, datos: { nombre: 'Sucursal Once' } });
c('crear sucursal', r.ok && r.datos.codigo === 'kiosco-ana-sucursal-once' && r.datos.sucursales.length === 2, r);
const SUC = r.datos.codigo;
c('se avisó al panel con firma', S.fetches.length === 1 && JSON.parse(S.fetches[0].o.payload).accion === 'sucursal' && /^[0-9a-f]{64}$/.test(JSON.parse(S.fetches[0].o.payload).firma));
const clientes = S.ctx.__exp.leerClientes();
c('la sucursal hereda estado y vencimiento', clientes[0].estado === clientes[1].estado && clientes[0].vence === clientes[1].vence, clientes);
c('las dos quedan en el mismo grupo', clientes.every(x => x.grupo === K), clientes.map(x => [x.codigo, x.grupo]));
c('la sucursal entra con la misma clave', S.pedir({ accion: 'ingresar', kiosco: SUC, clave: 'clave-ana' }).ok);
// Pasar de una a otra sin clave
r = S.pedir({ accion: 'abrirSucursal', kiosco: K, sesion: ses, destino: SUC });
c('abrir la sucursal sin volver a poner la clave', r.ok && r.datos.kiosco === SUC && r.datos.negocio.subtitulo === 'Sucursal Once' && r.datos.negocio.colorPrincipal === '#7c3aed', r);
const sesSuc = r.datos.sesion;
c('la sesión nueva sirve en la sucursal', S.pedir({ accion: 'listarTodo', kiosco: SUC, sesion: sesSuc }).ok);
c('la sesión nueva NO sirve en la principal', S.pedir({ accion: 'listarTodo', kiosco: K, sesion: sesSuc }).codigo === 'SESION');
// Otro dueño no puede entrar a mis sucursales
S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Kiosco Beto', responsable: 'Beto', email: 'b@k.com', telefono: '1', claveAdmin: 'clave-beto', codigoAlta: ALTA } });
const sesB = S.pedir({ accion: 'ingresar', kiosco: 'kiosco-beto', clave: 'clave-beto' }).datos.sesion;
c('otro dueño no puede abrir mi sucursal', /no es tuya/.test(S.pedir({ accion: 'abrirSucursal', kiosco: 'kiosco-beto', sesion: sesB, destino: SUC }).error || ''));
c('otro dueño ve solo su kiosco', S.pedir({ accion: 'sucursales', kiosco: 'kiosco-beto', sesion: sesB }).datos.length === 1);
// La marca se comparte, la segunda línea no
S.pedir({ accion: 'guardarConfiguracion', kiosco: K, sesion: ses, datos: { negocio: { nombre: 'Kioscos Ana', subtitulo: 'Casa central', logo: logo, colorPrincipal: '#0ea5e9', colorAcento: '#f97316' } } });
const negSuc = S.pedir({ accion: 'datosPublicos', kiosco: SUC }).datos.negocio;
c('la marca se copió a la sucursal', negSuc.nombre === 'Kioscos Ana' && negSuc.colorPrincipal === '#0ea5e9' && negSuc.logo === logo && negSuc.subtitulo === 'Sucursal Once', negSuc);
c('la marca NO se copió a otro dueño', S.pedir({ accion: 'datosPublicos', kiosco: 'kiosco-beto' }).datos.negocio.nombre === 'Kiosco Beto');
// Ventas y resumen del grupo
const mes = S.ctx.Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM');
S.pedir({ accion: 'registrarVenta', kiosco: K, sesion: ses, datos: { ticket: 't1', medio: 'Efectivo', items: [{ producto: 'Coca 500', cantidad: 2, precio: 1500 }] } });
S.pedir({ accion: 'registrarVenta', kiosco: SUC, sesion: sesSuc, datos: { ticket: 't2', medio: 'Mercado Pago', items: [{ producto: 'Marlboro Box 20', cantidad: 1, precio: 4000 }] } });
S.pedir({ accion: 'crear', kiosco: SUC, sesion: sesSuc, tipo: 'deudas', datos: { fecha: mes + '-01', proveedor: 'Massalin', monto: 50000, vencimiento: '2000-01-01' } });
r = S.pedir({ accion: 'resumenGrupo', kiosco: K, sesion: ses, mes });
const a = r.datos && r.datos.find(x => x.codigo === K), b = r.datos && r.datos.find(x => x.codigo === SUC);
c('resumen del grupo: ventas por sucursal', r.ok && r.datos.length === 2 && a.ventas === 3000 && b.ventas === 4000 && b.mercadoPago === 4000, r);
c('resumen del grupo: deuda vencida de la sucursal', b.deuda === 50000 && b.vencido === 50000 && a.deuda === 0, b);
c('después del resumen se sigue en el kiosco principal', S.pedir({ accion: 'listarTodo', kiosco: K, sesion: ses }).datos.deudas.length === 0);
// Sucursal suspendida
const hoja = S.panel.getSheetByName('Clientes'); const tit = hoja.getRange(1, 1, 1, 13).getValues()[0];
const filaSuc = S.ctx.__exp.leerClientes().find(x => x.codigo === SUC).fila;
hoja.getRange(filaSuc, tit.indexOf('Estado') + 1).setValue('Suspendido'); delete S.cache['cliente_' + SUC];
r = S.pedir({ accion: 'resumenGrupo', kiosco: K, sesion: ses, mes });
c('sucursal suspendida aparece bloqueada en el resumen', r.ok && r.datos.find(x => x.codigo === SUC).bloqueado, r);
c('no se puede abrir una sucursal suspendida', /suspendido/.test(S.pedir({ accion: 'abrirSucursal', kiosco: K, sesion: ses, destino: SUC }).error || ''));
console.log(`\n${ok} ok, ${mal} mal`);
