/**
 * CATÁLOGO + STOCK CON IA — VERSIÓN PARA VENDER (multi-negocio)
 * ------------------------------------------------------------
 * Este script va vinculado a TU planilla maestra. Ahí está la hoja "Negocios"
 * con todos tus clientes. Cada negocio tiene su PROPIA planilla (Stock, Historial,
 * Config), que se crea sola cuando lo das de alta desde el panel maestro.
 *
 * Propiedades del script (Configuración del proyecto > Propiedades del script):
 *   GEMINI_API_KEY -> clave de Google AI Studio (la IA solo se usa en formatos que el lector no conoce)
 *   GEMINI_MODEL   -> opcional
 */

const HOJA_NEGOCIOS = 'Negocios';
const COLUMNAS_NEGOCIOS = ['slug', 'nombre', 'planilla_id', 'estado', 'vence', 'clave_hash', 'sal', 'contacto', 'notas', 'creado'];
const CARPETA_NEGOCIOS = 'Catálogos - planillas de negocios';
const CARPETA_LOGOS = 'Catálogos - logos';

const HOJA_STOCK = 'Stock';
const HOJA_HISTORIAL = 'Historial';
const HOJA_CONFIG = 'Config';
const HOJA_CUENTAS = 'Cuentas';
const HOJA_IMAGENES = 'Imagenes';
const CARPETA_FOTOS = 'Catálogos - fotos';
const COLUMNAS_CUENTAS = ['id', 'fecha', 'cliente', 'tipo', 'detalle', 'monto', 'medio', 'creado'];

const COLUMNAS = ['id', 'clave', 'tipo', 'marca', 'modelo', 'capacidad_gb', 'color', 'bateria',
  'estado', 'precio_proveedor', 'precio_venta', 'cantidad', 'disponible', 'actualizado', 'linea_original',
  'categoria', 'detalle', 'imeis'];   // imeis: uno por unidad (o número de serie), separados por coma

const CATEGORIAS = ['iPhone', 'Android', 'iPad', 'Tablets', 'Mac', 'Notebooks', 'Relojes', 'Audio', 'Consolas', 'Accesorios', 'Otros', 'Repuestos'];
// "Repuestos": la marca el dueño a mano; no se recalcula, no sale en el catálogo ni en Tiendanube y aparece primero en el servicio técnico.

const CONFIG_POR_DEFECTO = [
  // Marca y contacto
  ['NOMBRE_TIENDA', 'Mi tienda', 'Nombre que se ve en el catálogo'],
  ['SUBTITULO', 'Tecnología nueva y usada · precios en dólares', 'Frase debajo del nombre'],
  ['WHATSAPP', '', 'Número con código de país, sin + ni espacios (ej: 5491112345678)'],
  ['INSTAGRAM', '', 'Usuario de Instagram, sin @'],
  ['FACEBOOK', '', 'Usuario o página de Facebook'],
  ['TIKTOK', '', 'Usuario de TikTok, sin @'],
  ['EMAIL', '', 'Email de contacto'],
  ['DIRECCION', '', 'Dirección o zona (ej: Palermo, CABA)'],
  ['HORARIO', '', 'Horario de atención'],
  ['CANJE', '', 'Plan canje: qué equipos tomás como parte de pago (vacío = sin canje)'],
  ['AVISO', 'La lista de productos se actualiza semanalmente. El stock y los precios pueden variar al momento de consultar.', 'Aviso arriba de los productos'],
  // Apariencia
  ['COLOR_PRINCIPAL', '#c9a24b', 'Color de botones, precios y detalles'],
  ['COLOR_FONDO', '#0a0a0a', 'Color de fondo del catálogo'],
  ['TIPOGRAFIA', 'elegante', 'elegante | moderna | clasica'],
  ['LOGO_URL', '', 'Se completa al subir el logo desde Configuración'],
  ['LOGO_ID', '', 'Uso interno'],
  // Precios
  ['MONEDA', 'US$', 'Símbolo que se muestra junto al precio'],
  ['MARGEN_USD', 80, 'Ganancia general: un monto (80) o un porcentaje (30%). Se usa en las categorías sin margen propio'],
  ['MARGEN_IPHONE', '', 'Ganancia para iPhone (vacío = la general)'],
  ['MARGEN_ANDROID', '', 'Ganancia para Android (vacío = la general)'],
  ['MARGEN_IPAD', '', 'Ganancia para iPad (vacío = la general)'],
  ['MARGEN_TABLETS', '', 'Ganancia para Tablets (vacío = la general)'],
  ['MARGEN_MAC', '', 'Ganancia para Mac (vacío = la general)'],
  ['MARGEN_NOTEBOOKS', 100, 'Ganancia para Notebooks (vacío = la general)'],
  ['MARGEN_RELOJES', '', 'Ganancia para Relojes (vacío = la general)'],
  ['MARGEN_AUDIO', '', 'Ganancia para Audio (vacío = la general)'],
  ['MARGEN_CONSOLAS', '', 'Ganancia para Consolas (vacío = la general)'],
  ['MARGEN_ACCESORIOS', '', 'Ganancia para Accesorios (vacío = la general)'],
  ['MARGEN_OTROS', '', 'Ganancia para Otros (vacío = la general)'],
  ['REDONDEO', 1, 'Redondeo hacia arriba: 1 = al entero, 5 = de a 5, 10 = de a 10'],
  ['ALERTA_CAMBIO_PCT', 30, 'Avisa si un precio cambia más que este %']
];

/** Lo que cada negocio puede cambiar desde su pestaña Configuración. */
const CAMPOS_EDITABLES = {
  NOMBRE_TIENDA: { max: 60, obligatorio: true }, SUBTITULO: { max: 120 }, WHATSAPP: { tipo: 'telefono' },
  INSTAGRAM: { tipo: 'usuario' }, FACEBOOK: { tipo: 'usuario' }, TIKTOK: { tipo: 'usuario' }, EMAIL: { tipo: 'email' },
  DIRECCION: { max: 120 }, HORARIO: { max: 120 }, AVISO: { max: 300 }, CANJE: { max: 200 },
  COLOR_PRINCIPAL: { tipo: 'color' }, COLOR_FONDO: { tipo: 'color' }, TIPOGRAFIA: { opciones: ['elegante', 'moderna', 'clasica'] },
  MONEDA: { max: 6, obligatorio: true }, MARGEN_USD: { tipo: 'margen', obligatorio: true },
  REDONDEO: { tipo: 'numero', minimo: 1 }
};

/* =================== NEGOCIO ACTUAL =================== */
// Cada pedido trabaja sobre la planilla de UN negocio; se elige en doGet/doPost.
let LIBRO_ACTUAL = null;
let NEGOCIO_ACTUAL = null;
function libro() {
  if (!LIBRO_ACTUAL) throw new Error('No hay un negocio seleccionado');
  return LIBRO_ACTUAL;
}

/* =================== INSTALACIÓN =================== */

/** Ejecutar UNA vez desde el editor: prepara la planilla maestra y tu clave maestra. */
function instalar() {
  const maestra = SpreadsheetApp.getActiveSpreadsheet();
  let hoja = maestra.getSheetByName(HOJA_NEGOCIOS) || maestra.insertSheet(HOJA_NEGOCIOS);
  if (hoja.getLastRow() === 0) {
    hoja.appendRow(COLUMNAS_NEGOCIOS);
    hoja.setFrozenRows(1);
  }
  carpeta(CARPETA_NEGOCIOS);
  carpeta(CARPETA_LOGOS);
  const props = PropertiesService.getScriptProperties();
  Logger.log('Listo. Cargá GEMINI_API_KEY en Propiedades del script y publicá como aplicación web.');
}

/** Subcarpeta de un negocio dentro de una carpeta general (ej. "Catálogos - fotos/mi-negocio"). */
function carpetaDelNegocio(nombre, slug) {
  const madre = carpeta(nombre), it = madre.getFoldersByName(slug || 'sin-negocio');
  return it.hasNext() ? it.next() : madre.createFolder(slug || 'sin-negocio');
}

function carpeta(nombre) {
  const it = DriveApp.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : DriveApp.createFolder(nombre);
}

/** Crea (o completa) las hojas de la planilla de un negocio. */
function prepararLibro(ss, nombre) {
  let hoja = ss.getSheetByName(HOJA_STOCK) || ss.insertSheet(HOJA_STOCK);
  if (hoja.getLastRow() === 0) { hoja.appendRow(COLUMNAS); hoja.setFrozenRows(1); }
  hoja = ss.getSheetByName(HOJA_HISTORIAL) || ss.insertSheet(HOJA_HISTORIAL);
  if (hoja.getLastRow() === 0) {
    hoja.appendRow(['fecha', 'accion', 'id', 'equipo', 'precio_anterior', 'precio_nuevo', 'cantidad', 'detalle']);
    hoja.setFrozenRows(1);
  }
  hoja = ss.getSheetByName(HOJA_CONFIG) || ss.insertSheet(HOJA_CONFIG);
  if (hoja.getLastRow() === 0) {
    hoja.appendRow(['clave', 'valor', 'descripcion']);
    CONFIG_POR_DEFECTO.forEach(fila => hoja.appendRow(fila[0] === 'NOMBRE_TIENDA' && nombre ? [fila[0], nombre, fila[2]] : fila));
    hoja.setFrozenRows(1);
  }
  // La hoja vacía que trae toda planilla nueva ("Hoja 1" / "Sheet1") se borra
  ss.getSheets().forEach(h => {
    if ([HOJA_STOCK, HOJA_HISTORIAL, HOJA_CONFIG].indexOf(h.getName()) === -1 && h.getLastRow() === 0 && ss.getSheets().length > 3) ss.deleteSheet(h);
  });
}

/* =================== NEGOCIOS (planilla maestra) =================== */

function hojaNegocios() {
  const hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJA_NEGOCIOS);
  if (!hoja) throw new Error('Falta ejecutar "instalar" en la planilla maestra');
  return hoja;
}

/** Hoja Negocios con cache de 2 minutos para leer. Las escrituras releen la hoja (fila exacta) y renuevan la cache. */
function leerNegocios() {
  const c = CacheService.getScriptCache(), g = c.get('negocios_tec');
  if (g) { try { return JSON.parse(g); } catch (e) {} }
  const lista = leerNegociosHoja_();
  try { c.put('negocios_tec', JSON.stringify(lista), 120); } catch (e) {}
  return lista;
}
function negociosCambiaron_() { try { CacheService.getScriptCache().remove('negocios_tec'); } catch (e) {} }
/** El negocio leído directo de la hoja (para escribir en su fila sin riesgo). */
function negocioFresco_(slug) {
  const s = String(slug || '').toLowerCase().trim();
  const n = leerNegociosHoja_().find(x => String(x.slug).toLowerCase() === s);
  if (!n) throw new Error('No existe ese negocio');
  return n;
}
function leerNegociosHoja_() {
  const hoja = hojaNegocios();
  if (hoja.getLastRow() < 2) return [];
  return hoja.getRange(2, 1, hoja.getLastRow() - 1, COLUMNAS_NEGOCIOS.length).getValues().map((fila, i) => {
    const n = { fila: i + 2 };
    COLUMNAS_NEGOCIOS.forEach((c, k) => { n[c] = fila[k]; });
    n.vence = fechaTexto(n.vence);
    n.creado = fechaTexto(n.creado);
    return n;
  }).filter(n => n.slug);
}

function fechaTexto(valor) {
  if (!valor) return '';
  if (valor instanceof Date) return Utilities.formatDate(valor, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(valor).slice(0, 10);
}

function hoyTexto() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/** Activo = estado ACTIVO y (sin vencimiento o vencimiento >= hoy). */
function negocioActivo(n) {
  if (!n || String(n.estado).toUpperCase() !== 'ACTIVO') return false;
  return !n.vence || n.vence >= hoyTexto();
}

function hashClave(clave, sal) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(sal) + '|' + String(clave), Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}


function abrirNegocio(slug) {
  const s = String(slug || '').toLowerCase().trim();
  const n = leerNegocios().find(x => String(x.slug).toLowerCase() === s);
  if (!n) throw new Error('No existe ese catálogo');
  return n;
}

function seleccionarNegocio(n) {
  NEGOCIO_ACTUAL = n;
  LIBRO_ACTUAL = SpreadsheetApp.openById(n.planilla_id);
}

/* =================== ENTRADAS WEB =================== */

function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if ((p.accion || 'catalogo') !== 'catalogo') return responderJson({ ok: false, error: 'Acción desconocida' });
    const n = abrirNegocio(p.n || p.negocio);
    if (!negocioActivo(n)) return responderJson({ ok: false, suspendido: true, error: 'Este catálogo no está disponible por el momento.' });
    CLAVE_RESPUESTA = cacheClave_('tec_' + n.slug, ['catalogo']);
    const guardado = cacheLeer_(CLAVE_RESPUESTA);
    if (guardado) { CLAVE_RESPUESTA = ''; return responderJson(guardado); }
    seleccionarNegocio(n);
    return responderJson(obtenerCatalogo());
  } catch (err) {
    return responderJson({ ok: false, error: mensajeParaUsuario(err) });
  }
}

function doPost(e) {
  try {
    const pedido = JSON.parse(e.postData.contents);
    const accion = String(pedido.accion || '');
    if (accion === 'hub') return responderJson(puenteHub(pedido));
    // ---- Consulta pública del estado de una orden de servicio técnico (sin clave) ----
    if (accion === 'stConsulta' || accion === 'stConsultaResponder') {
      const nc = leerNegocios().find(x => String(x.slug).toLowerCase() === String(pedido.negocio || '').toLowerCase().trim().slice(0, 60));
      if (!nc || !negocioActivo(nc)) return responderJson({ ok: false, error: 'Este servicio no está disponible.' });
      const claveConsulta = stConsultaClaveCache_(nc.slug, pedido);
      if (claveConsulta) {   // consulta ya respondida con estos mismos datos: sale sin abrir la planilla
        const guardada = cacheLeer_(claveConsulta);
        if (guardada) { stConsultaTope_(nc.slug); if (!String(pedido.t || '')) stConsultaBloqueada_(nc.slug, pedido); return responderJson(guardada); }
      }
      seleccionarNegocio(nc);
      if (accion === 'stConsultaResponder') AMBITO_INVALIDAR = 'tec_' + nc.slug;   // el cliente aprobó o rechazó: el taller tiene que verlo
      return responderJson(stConsultaPublica(nc, pedido));
    }
    // ---- Panel de cada negocio ----
    // La página manda un pase de sesión (en el campo "clave") o, al entrar, la clave real
    const credencial = String(pedido.clave || ''), equipo = String(pedido.equipo || '');
    const conPase = esPase(credencial);
    const slugPedido = String(pedido.negocio || '').toLowerCase().trim().slice(0, 60);
    if (!conPase) controlIntentos(slugPedido, equipo, false);
    let n = leerNegocios().find(x => String(x.slug).toLowerCase() === slugPedido);
    if (!n) { if (!conPase) controlIntentos(slugPedido, equipo, true); return responderJson({ ok: false, error: 'Clave incorrecta' }); }
    USUARIO_ACTUAL = { rol: 'dueno', id: '', nombre: 'Dueño' };
    if (conPase) {
      if (!paseValido(credencial, n.slug, n.clave_hash)) {
        // ¿pase de un técnico? (lleva su id y la huella de su propia clave)
        const dp = datosPase(credencial), t = dp && dp.u ? stTecnicoPorId(n.slug, dp.u) : null;
        if (!t || !paseValido(credencial, n.slug, t.hash, t.id)) return responderJson({ ok: false, error: 'Tu sesión venció. Ingresá tu clave de nuevo.', sesionVencida: true });
        USUARIO_ACTUAL = { rol: t.rol === 'empleado' ? 'empleado' : 'tecnico', id: t.id, nombre: t.nombre };
      }
    } else {
      const v = verificarClaveNegocio(n, credencial);
      if (v) { n = v; PASE_NUEVO = crearPase(n.slug, n.clave_hash); }
      else {
        const t = stBuscarTecnicoPorClave(n.slug, credencial);
        if (!t) { controlIntentos(slugPedido, equipo, true); return responderJson({ ok: false, error: 'Clave incorrecta' }); }
        USUARIO_ACTUAL = { rol: t.rol === 'empleado' ? 'empleado' : 'tecnico', id: t.id, nombre: t.nombre };
        PASE_NUEVO = crearPase(n.slug, t.hash, t.id);
      }
    }
    if (USUARIO_ACTUAL.rol === 'tecnico' && ST_ACCIONES_TECNICO.indexOf(accion) < 0) return responderJson({ ok: false, error: 'Tu usuario de técnico no tiene acceso a esto.' });
    if (USUARIO_ACTUAL.rol === 'empleado' && ACCIONES_EMPLEADO_TEC.indexOf(accion) < 0) return responderJson({ ok: false, error: 'Tu usuario de empleado no tiene acceso a esto. Pedíselo al dueño.' });
    if (!negocioActivo(n)) return responderJson({ ok: false, suspendido: true, error: 'Tu cuenta está suspendida o vencida. Comunicate con tu proveedor del sistema.' });
    // Lecturas guardadas: salen sin abrir la planilla
    const ambitoCache = 'tec_' + n.slug;
    if (LECTURAS_CACHEABLES_TEC.indexOf(accion) !== -1) {
      CLAVE_RESPUESTA = cacheClave_(ambitoCache, [accion, USUARIO_ACTUAL.rol, USUARIO_ACTUAL.id, String(pedido.desde || ''), String(pedido.hasta || '')]);
      const guardado = cacheLeer_(CLAVE_RESPUESTA);
      if (guardado) { CLAVE_RESPUESTA = ''; guardado.cache = true; return responderJson(guardado); }
    } else if (SIN_CAMBIOS_TEC.indexOf(accion) === -1) AMBITO_INVALIDAR = ambitoCache;   // va a cambiar algo
    seleccionarNegocio(n);
    if (n.slug === SLUG_DEMO && ['guardarConfig', 'subirLogo', 'quitarLogo', 'cambiarClave', 'interpretar', 'recalcularPrecios', 'subirImagenProducto', 'quitarImagenProducto'].indexOf(accion) !== -1) {
      return responderJson({ ok: false, error: 'En la demostración esto no se puede usar. Registrate gratis para cargar tu propio stock.' });
    }

    switch (accion) {
      case 'ingresar': return responderJson({ ok: true, config: configParaRol_(leerConfig()), negocio: { slug: n.slug, nombre: n.nombre, vence: n.vence }, rol: USUARIO_ACTUAL.rol, usuario: USUARIO_ACTUAL.nombre });
      // ── Servicio técnico ──
      case 'stDatos': return responderJson(stDatos(n.slug));
      case 'stGuardarOrden': return responderJson(stGuardarOrden(n.slug, pedido.datos || {}));
      case 'stEstado': return responderJson(stCambiarEstado(n.slug, pedido.id, String(pedido.estado || ''), pedido.nota, pedido.idCambio ? String(pedido.idCambio).slice(0, 40) : ''));
      case 'stPresupuesto': return responderJson(stGuardarPresupuesto(n.slug, pedido.id, pedido.items, pedido.nota));
      case 'stSalida': return responderJson(stGuardarSalida(n.slug, pedido.id, pedido.datos || {}));
      case 'stFirma': return responderJson(stGuardarFirma(n.slug, pedido.id, pedido.firma));
      case 'stFirmaVer': return responderJson(stVerFirma(n.slug, pedido.id));
      case 'stCobrar': return responderJson(stCobrar(n.slug, pedido.id, pedido.datos || {}));
      case 'stEntregar': return responderJson(stEntregar(n.slug, pedido.id, pedido.datos || {}));
      case 'stCaja': return responderJson(stCaja(pedido.desde, pedido.hasta));
      case 'arcaGuardar': if (n.slug === SLUG_DEMO) return responderJson({ ok: false, error: 'En la demostración no se puede configurar la factura.' }); return responderJson({ ok: true, arca: stArcaGuardar(n.slug, pedido.datos || {}) });
      case 'arcaProbar': return responderJson(Object.assign({ ok: true }, stArcaProbar(n.slug)));
      case 'stFacturar': if (n.slug === SLUG_DEMO) return responderJson({ ok: false, error: 'En la demostración no se emiten facturas.' }); return responderJson(stFacturar(n.slug, pedido.id, pedido.datos || {}));
      case 'stNotaCredito': if (n.slug === SLUG_DEMO) return responderJson({ ok: false, error: 'En la demostración no se emiten notas de crédito.' }); return responderJson(stNotaCredito(n.slug, pedido.id));
      case 'stConf': return responderJson({ ok: true, conf: stGuardarConf(n.slug, pedido.datos || {}) });
      case 'stTecnicos':
        if (n.slug === SLUG_DEMO) return responderJson({ ok: false, error: 'En la demostración no se pueden crear técnicos.' });
        return responderJson(Object.assign({ ok: true }, stGuardarTecnicos(n.slug, pedido.lista, n.clave_hash)));
      case 'interpretar': return responderJson(interpretarListado(pedido.texto, pedido.tipo));
      case 'aplicar': return responderJson(aplicarCarga(pedido.items, pedido.idsSinStock || []));
      case 'stock': return responderJson({ ok: true, items: stockParaRol_(leerStock()), config: configParaRol_(leerConfig()), imagenes: leerImagenes() });
      case 'driveEstado': return responderJson({ ok: true, drive: drvEstado(n.slug) });
      case 'driveConectar': return responderJson({ ok: true, drive: drvConectar(n.slug, pedido.codigo) });
      case 'driveQuitar': drvGuardar(n.slug, null); return responderJson({ ok: true, drive: drvEstado(n.slug) });
      case 'driveSubir': return responderJson({ ok: true, url: drvSubir(n.slug, pedido.archivo || {}, pedido.prefijo === 'logo' ? 'logo' : 'foto') });
      case 'subirImagenProducto': return responderJson(subirImagenProducto(String(pedido.claveFoto || ''), pedido.archivo || {}));
      case 'quitarImagenProducto': return responderJson(quitarImagenProducto(String(pedido.claveFoto || '')));
      case 'editar': return responderJson(editarEquipo(pedido.id, pedido.cambios || {}, USUARIO_ACTUAL.rol === 'empleado'));
      case 'config': return responderJson({ ok: true, config: configParaRol_(leerConfig()) });
      case 'guardarConfig': return responderJson(guardarConfig(pedido.cambios || {}));
      case 'subirLogo': return responderJson(subirLogo(pedido.archivo || {}));
      case 'quitarLogo': return responderJson(quitarLogo());
      case 'cambiarClave': return responderJson(cambiarClaveNegocio(n, pedido.claveNueva));
      case 'recalcularPrecios': return responderJson(recalcularPrecios());
      case 'cuentas': return responderJson({ ok: true, movimientos: leerCuentas() });
      case 'cuentaMovimiento': return responderJson(agregarMovimientoCuenta(pedido.datos || {}));
      case 'cuentaBorrar': return responderJson(borrarMovimientoCuenta(String(pedido.id || '')));
      case 'tiendanubeEstado': return responderJson({ ok: true, tiendanube: tnEstado(n.slug) });
      case 'tiendanubeConectar':
        if (n.slug === SLUG_DEMO) return responderJson({ ok: false, error: 'En la demostración no se puede conectar una tienda.' });
        return responderJson({ ok: true, tiendanube: tnConectar(n.slug, pedido.datos || {}) });
      case 'tiendanubeQuitar': tnGuardarConf(n.slug, null); return responderJson({ ok: true, tiendanube: tnEstado(n.slug) });
      case 'tiendanubeSincronizar':
        if (n.slug === SLUG_DEMO) return responderJson({ ok: false, error: 'En la demostración no se puede sincronizar.' });
        return responderJson(Object.assign({ ok: true }, tnSincronizar(n.slug, pedido.productos || [], pedido.todas || null)));
      default: return responderJson({ ok: false, error: 'Acción desconocida' });
    }
  } catch (err) {
    return responderJson({ ok: false, error: mensajeParaUsuario(err) });
  }
}

/* Perfil empleado (vendedor de mostrador): vende, atiende el servicio técnico y anota cuentas.
 * No ve costos ni ganancias, no carga listados, no cambia precios ni configuración, no ve la caja. */
const ACCIONES_EMPLEADO_TEC = ['ingresar', 'stock', 'config', 'stDatos', 'stGuardarOrden', 'stEstado', 'stPresupuesto', 'stCobrar', 'stEntregar', 'stFacturar', 'stSalida', 'stFirma', 'stFirmaVer',
  'driveEstado', 'driveSubir', 'cuentas', 'cuentaMovimiento', 'editar'];
function configParaRol_(c) {
  if (USUARIO_ACTUAL.rol !== 'empleado' || !c) return c;
  const o = {};
  Object.keys(c).forEach(k => { if (!/^MARGEN|^REDONDEO|^ALERTA/.test(k)) o[k] = c[k]; });
  return o;
}
function stockParaRol_(items) {
  if (USUARIO_ACTUAL.rol !== 'empleado') return items;
  return items.map(e => { const o = Object.assign({}, e); delete o.precio_proveedor; delete o.linea_original; return o; });
}

let PASE_NUEVO = '';   // se llena cuando alguien entra con su clave: la página lo guarda en lugar de la clave

const LECTURAS_CACHEABLES_TEC = ['stDatos', 'stCaja', 'stock', 'config', 'cuentas'];
const SIN_CAMBIOS_TEC = ['ingresar', 'driveEstado', 'tiendanubeEstado', 'interpretar', 'arcaProbar'];
let CLAVE_RESPUESTA = '', AMBITO_INVALIDAR = '';
function responderJson(objeto) {
  if (CLAVE_RESPUESTA && objeto && objeto.ok) cacheGuardar_(CLAVE_RESPUESTA, objeto, CACHE_LECT_SEG);
  if (AMBITO_INVALIDAR) cacheInvalidar_(AMBITO_INVALIDAR);
  CLAVE_RESPUESTA = ''; AMBITO_INVALIDAR = '';
  if (PASE_NUEVO && objeto && objeto.ok) objeto.sesion = PASE_NUEVO;
  return ContentService.createTextOutput(JSON.stringify(objeto))
    .setMimeType(ContentService.MimeType.JSON);
}

/* =================== PANEL MAESTRO =================== */

function maestroListar() {
  const hoy = hoyTexto();
  return leerNegocios().map(n => ({
    slug: n.slug, nombre: n.nombre, estado: n.estado, vence: n.vence, contacto: n.contacto, notas: n.notas,
    creado: n.creado, activo: negocioActivo(n), vencido: !!(n.vence && n.vence < hoy),
    planilla: 'https://docs.google.com/spreadsheets/d/' + n.planilla_id + '/edit'
  }));
}

function slugDe(texto) {
  return normalizar(texto).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

function validarClave(clave) {
  if (!clave || String(clave).length < 8) throw new Error('La clave tiene que tener al menos 8 caracteres');
}

/** Alta de un negocio: crea su planilla (o usa una existente) y su clave. */
function maestroCrear(d) {
  const candado = LockService.getScriptLock();
  candado.waitLock(20000);
  try {
    const nombre = limpiarTexto(d.nombre);
    if (!nombre) throw new Error('Falta el nombre del negocio');
    const slug = slugDe(d.slug || nombre);
    if (!/^[a-z0-9-]{3,40}$/.test(slug)) throw new Error('El link tiene que tener entre 3 y 40 letras, números o guiones');
    if (leerNegocios().some(n => String(n.slug).toLowerCase() === slug)) throw new Error('Ya existe un negocio con el link "' + slug + '"');
    validarClave(d.clave);

    let ss;
    if (d.planillaId) {
      // Migrar un negocio que ya tenía su planilla (ej. la versión anterior de la app)
      const id = String(d.planillaId).replace(/^.*\/d\/([a-zA-Z0-9_-]+).*$/, '$1');
      ss = SpreadsheetApp.openById(id);
      prepararLibro(ss, '');
    } else {
      ss = SpreadsheetApp.create('Catálogo - ' + nombre);
      prepararLibro(ss, nombre);
      const archivo = DriveApp.getFileById(ss.getId());
      archivo.moveTo(carpeta(CARPETA_NEGOCIOS));
    }
    const vence = d.vence ? fechaTexto(d.vence) : '';
    hojaNegocios().appendRow([slug, nombre, ss.getId(), 'ACTIVO', vence, hashGuardar(d.clave), '',
      limpiarTexto(d.contacto), limpiarTexto(d.notas), hoyTexto()]);
    negociosCambiaron_();
    return { ok: true, slug: slug, planilla: ss.getUrl() };
  } finally {
    candado.releaseLock();
  }
}

/** Suspender/activar, vencimiento, contacto, notas o nueva clave de un negocio. */
function maestroActualizar(slug, c) {
  try { return maestroActualizarHoja_(slug, c); } finally { negociosCambiaron_(); }
}
function maestroActualizarHoja_(slug, c) {
  const n = negocioFresco_(slug);
  const hoja = hojaNegocios();
  const col = nombre => COLUMNAS_NEGOCIOS.indexOf(nombre) + 1;
  if (c.estado) {
    const estado = String(c.estado).toUpperCase();
    if (['ACTIVO', 'SUSPENDIDO'].indexOf(estado) === -1) throw new Error('Estado inválido');
    hoja.getRange(n.fila, col('estado')).setValue(estado);
  }
  if (c.vence !== undefined) {
    if (c.vence && !/^\d{4}-\d{2}-\d{2}$/.test(c.vence)) throw new Error('Fecha inválida');
    // Se guarda como texto para que la planilla no cambie el formato
    hoja.getRange(n.fila, col('vence')).setNumberFormat('@').setValue(c.vence || '');
  }
  if (c.nombre !== undefined && limpiarTexto(c.nombre)) hoja.getRange(n.fila, col('nombre')).setValue(sinFormula(limpiarTexto(c.nombre)));
  if (c.contacto !== undefined) hoja.getRange(n.fila, col('contacto')).setValue(sinFormula(limpiarTexto(c.contacto)));
  if (c.notas !== undefined) hoja.getRange(n.fila, col('notas')).setValue(sinFormula(limpiarTexto(c.notas)));
  if (c.clave) {
    validarClave(c.clave);
    const guardado = hashGuardar(c.clave);
    hoja.getRange(n.fila, col('clave_hash')).setValue(guardado);
    hoja.getRange(n.fila, col('sal')).setValue('');
    return { ok: true, guardado: guardado };
  }
  return { ok: true };
}

function cambiarClaveNegocio(n, claveNueva) {
  validarClave(claveNueva);
  const r = maestroActualizar(n.slug, { clave: claveNueva });
  PASE_NUEVO = crearPase(n.slug, r.guardado);   // este equipo sigue adentro; los demás vuelven a pedir la clave
  return { ok: true };
}

/** Verifica la clave de un negocio. Si estaba guardada en el formato viejo, la pasa al nuevo. Devuelve el negocio o null. */
function verificarClaveNegocio(n, clave) {
  if (!clave) return null;
  if (esHashNuevo(n.clave_hash)) return claveCoincide(clave, n.clave_hash) ? n : null;
  if (!comparaSegura_(hashClave(clave, n.sal), n.clave_hash)) return null;
  const guardado = hashGuardar(clave);
  const hoja = hojaNegocios(), col = c => COLUMNAS_NEGOCIOS.indexOf(c) + 1;
  const fila = negocioFresco_(n.slug).fila;
  hoja.getRange(fila, col('clave_hash')).setValue(guardado);
  hoja.getRange(fila, col('sal')).setValue('');
  negociosCambiaron_();
  return Object.assign({}, n, { clave_hash: guardado, sal: '' });
}

/* =================== CONFIGURACIÓN DEL NEGOCIO =================== */

function leerConfig() {
  const hoja = libro().getSheetByName(HOJA_CONFIG);
  const config = {};
  CONFIG_POR_DEFECTO.forEach(([clave, valor]) => { config[clave] = valor; });
  const presentes = {};
  if (hoja && hoja.getLastRow() > 1) {
    const rango = hoja.getRange(2, 1, hoja.getLastRow() - 1, 2);
    const visibles = rango.getDisplayValues();
    rango.getValues().forEach(([clave, valor], i) => {
      if (clave !== '') presentes[clave] = true;
      // Las ganancias se leen tal como se ven en la celda: si Google Sheets convirtió
      // "35%" en 0,35 con formato de porcentaje, igual se lee "35%".
      if (/^MARGEN_/.test(clave)) valor = visibles[i][1];
      if (clave !== '' && valor !== '') config[clave] = valor;
    });
  }
  // Si la hoja Config es de una versión anterior, se agregan las opciones nuevas
  if (hoja) CONFIG_POR_DEFECTO.forEach(fila => { if (!presentes[fila[0]]) hoja.appendRow(fila); });
  Object.keys(config).forEach(k => { if (/^MARGEN_/.test(k)) config[k] = leerMargen(config[k]); });
  if (config.MARGEN_USD === '') config.MARGEN_USD = 0;
  config.REDONDEO = Number(config.REDONDEO) || 1;
  config.ALERTA_CAMBIO_PCT = Number(config.ALERTA_CAMBIO_PCT) || 30;
  return config;
}

/** Valida y guarda lo que el negocio cambia en su pestaña Configuración. */
function guardarConfig(cambios) {
  const limpios = {};
  Object.keys(cambios).forEach(k => {
    const regla = CAMPOS_EDITABLES[k] || (/^MARGEN_[A-Z]+$/.test(k) && CATEGORIAS.some(c => 'MARGEN_' + normalizar(c).toUpperCase() === k) ? { tipo: 'margen' } : null);
    if (!regla) return;
    let v = cambios[k] === null || cambios[k] === undefined ? '' : String(cambios[k]).trim();
    if (regla.tipo === 'telefono') v = v.replace(/\D/g, '');
    if (regla.tipo === 'usuario') v = v.replace(/^https?:\/\/[^/]+\//i, '').replace(/^@/, '').replace(/[^A-Za-z0-9._-]/g, '');
    if (regla.tipo === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new Error('El email no es válido');
    if (regla.tipo === 'color' && !/^#[0-9a-f]{6}$/i.test(v)) throw new Error('Color inválido en ' + k);
    if (regla.opciones && regla.opciones.indexOf(v) === -1) throw new Error('Opción inválida en ' + k);
    if (regla.tipo === 'margen') {
      if (v !== '' && leerMargen(v) === '') throw new Error('Ganancia inválida en ' + k + ': escribí un monto (ej. 80) o un porcentaje (ej. 30%)');
      v = leerMargen(v);
      if (typeof v === 'string' && parseFloat(v) > 500) throw new Error('El porcentaje de ' + k + ' es demasiado alto');
    }
    if (regla.tipo === 'numero') {
      const num = Number(v.replace(',', '.'));
      if (!isFinite(num) || num < (regla.minimo || 0)) throw new Error('Número inválido en ' + k);
      v = num;
    }
    if (regla.max) v = v.slice(0, regla.max);
    if (regla.obligatorio && v === '') throw new Error('Falta completar ' + k);
    limpios[k] = v;
  });
  escribirConfig(limpios);
  return { ok: true, config: leerConfig() };
}

function escribirConfig(valores) {
  const hoja = libro().getSheetByName(HOJA_CONFIG);
  leerConfig(); // asegura que existan todas las filas
  const claves = hoja.getRange(2, 1, hoja.getLastRow() - 1, 1).getValues().map(f => f[0]);
  Object.keys(valores).forEach(k => {
    let i = claves.indexOf(k);
    if (i === -1) { hoja.appendRow([k, '', '']); i = hoja.getLastRow() - 2; claves[i] = k; }
    const celda = hoja.getRange(i + 2, 2);
    // Ganancias como texto: así Google Sheets no convierte "35%" en 0,35
    if (/^MARGEN_/.test(k)) celda.setNumberFormat('@').setValue(valores[k] === '' ? '' : String(valores[k]));
    else celda.setValue(sinFormula(valores[k]));
  });
}

/** Vuelve a calcular el precio de venta de todo el stock con las ganancias actuales. */
function recalcularPrecios() {
  const candado = LockService.getScriptLock();
  candado.waitLock(20000);
  try {
    const config = leerConfig();
    const hoja = libro().getSheetByName(HOJA_STOCK);
    if (hoja.getLastRow() < 2) return { ok: true, cambiados: 0 };
    asegurarEncabezados(hoja);
    const rango = hoja.getRange(2, 1, hoja.getLastRow() - 1, COLUMNAS.length);
    const filas = rango.getValues();
    const col = nombre => COLUMNAS.indexOf(nombre);
    const ahora = new Date();
    const registros = [];
    let cambiados = 0;
    filas.forEach(fila => {
      const costo = Number(fila[col('precio_proveedor')]);
      if (!(costo > 0)) return;
      const categoria = fila[col('categoria')] === 'Repuestos' ? 'Repuestos' : categoriaPorReglas(fila[col('marca')], fila[col('modelo')]) || fila[col('categoria')] || 'Otros';
      const nuevo = calcularPrecioVenta(costo, margenPara(categoria, config), config.REDONDEO);
      const anterior = Number(fila[col('precio_venta')]);
      if (nuevo === anterior) return;
      fila[col('precio_venta')] = nuevo;
      fila[col('actualizado')] = ahora;
      cambiados++;
      registros.push([ahora, 'Recálculo de ganancia', fila[col('id')], fila[col('modelo')], anterior, nuevo, fila[col('cantidad')], categoria]);
    });
    if (cambiados) {
      rango.setValues(filas.map(filaSinFormulas));
      const historial = libro().getSheetByName(HOJA_HISTORIAL);
      historial.getRange(historial.getLastRow() + 1, 1, registros.length, 8).setValues(registros.map(filaSinFormulas));
    }
    return { ok: true, cambiados: cambiados };
  } finally {
    candado.releaseLock();
  }
}

/** Logo: se guarda en tu Drive (carpeta de logos) y se comparte solo para ver. */
function subirLogo(archivo) {
  if (archivo.url !== undefined) {   // logo en el Google Drive del cliente
    const url = String(archivo.url);
    if (!/^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]{10,200}$/.test(url)) throw new Error('La dirección del logo no es válida');
    const anteriorId = leerConfig().LOGO_ID;
    if (anteriorId) { try { DriveApp.getFileById(anteriorId).setTrashed(true); } catch (e) {} }
    escribirConfig({ LOGO_ID: '', LOGO_URL: url });
    return { ok: true, url: url };
  }
  const tipos = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  if (!tipos[archivo.tipo]) throw new Error('El logo tiene que ser PNG, JPG o WEBP');
  const datos = String(archivo.base64 || '').replace(/^data:[^,]+,/, '');
  if (!datos || datos.length > 1500000) throw new Error('El logo es muy pesado (máximo 1 MB)');
  const blob = Utilities.newBlob(Utilities.base64Decode(datos), archivo.tipo, 'logo-' + NEGOCIO_ACTUAL.slug + '.' + tipos[archivo.tipo]);
  const nuevo = carpetaDelNegocio(CARPETA_LOGOS, NEGOCIO_ACTUAL.slug).createFile(blob);
  nuevo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const anterior = leerConfig().LOGO_ID;
  if (anterior) { try { DriveApp.getFileById(anterior).setTrashed(true); } catch (e) { /* ya no existe */ } }
  const url = 'https://drive.google.com/thumbnail?id=' + nuevo.getId() + '&sz=w800';
  escribirConfig({ LOGO_ID: nuevo.getId(), LOGO_URL: url });
  return { ok: true, url: url };
}

function quitarLogo() {
  const anterior = leerConfig().LOGO_ID;
  if (anterior) { try { DriveApp.getFileById(anterior).setTrashed(true); } catch (e) { /* ya no existe */ } }
  escribirConfig({ LOGO_ID: '', LOGO_URL: '' });
  return { ok: true };
}

/** Si la hoja Stock es de una versión anterior, le agrega las columnas nuevas al final. */
function asegurarEncabezados(hoja) {
  const actuales = hoja.getRange(1, 1, 1, COLUMNAS.length).getValues()[0];
  if (actuales.join('|') !== COLUMNAS.join('|')) hoja.getRange(1, 1, 1, COLUMNAS.length).setValues([COLUMNAS]);
}

function leerStock() {
  const hoja = libro().getSheetByName(HOJA_STOCK);
  if (!hoja || hoja.getLastRow() < 2) return [];
  asegurarEncabezados(hoja);
  const valores = hoja.getRange(2, 1, hoja.getLastRow() - 1, COLUMNAS.length).getValues();
  return valores.map(fila => {
    const equipo = {};
    COLUMNAS.forEach((col, i) => { equipo[col] = fila[i]; });
    if (equipo.actualizado instanceof Date) equipo.actualizado = equipo.actualizado.toISOString();
    // Se recalculan siempre: si cambian las reglas, lo ya cargado se sigue reconociendo
    equipo.categoria = equipo.categoria === 'Repuestos' ? 'Repuestos' : categoriaPorReglas(equipo.marca, equipo.modelo) || (CATEGORIAS.indexOf(equipo.categoria) !== -1 ? equipo.categoria : 'Otros');
    equipo.clave = claveEquipo(equipo);
    equipo.estado = limpiarEstado(equipo.estado); // sin textos de garantía del proveedor
    return equipo;
  }).filter(equipo => equipo.id);
}

function obtenerCatalogo() {
  const config = leerConfig();
  const equipos = leerStock()
    .filter(eq => eq.disponible === 'SI' && Number(eq.cantidad) > 0 && eq.categoria !== 'Repuestos')
    .map(eq => ({
      id: eq.id, tipo: eq.tipo, marca: eq.marca, modelo: eq.modelo,
      capacidad_gb: eq.capacidad_gb, color: eq.color, bateria: eq.bateria,
      estado: limpiarEstado(eq.estado), precio: eq.precio_venta, cantidad: eq.cantidad, actualizado: eq.actualizado,
      categoria: eq.categoria, detalle: eq.detalle
    }));
  return { ok: true, tienda: tiendaPublica(config), equipos: equipos, imagenes: leerImagenes() };
}

/** Solo los datos de marca/contacto que puede ver cualquiera (nada de márgenes ni costos). */
function tiendaPublica(c) {
  const usuario = v => String(v || '').replace(/[^A-Za-z0-9._-]/g, '');
  return {
    nombre: String(c.NOMBRE_TIENDA || ''), subtitulo: String(c.SUBTITULO || ''),
    whatsapp: String(c.WHATSAPP || '').replace(/\D/g, ''), instagram: usuario(c.INSTAGRAM),
    facebook: usuario(c.FACEBOOK), tiktok: usuario(c.TIKTOK), email: String(c.EMAIL || ''),
    direccion: String(c.DIRECCION || ''), horario: String(c.HORARIO || ''), aviso: String(c.AVISO || ''), canje: String(c.CANJE || ''),
    colorPrincipal: /^#[0-9a-f]{6}$/i.test(c.COLOR_PRINCIPAL) ? c.COLOR_PRINCIPAL : '#c9a24b',
    colorFondo: /^#[0-9a-f]{6}$/i.test(c.COLOR_FONDO) ? c.COLOR_FONDO : '#0a0a0a',
    tipografia: String(c.TIPOGRAFIA || 'elegante'), logo: /^https:\/\//.test(c.LOGO_URL) ? String(c.LOGO_URL) : '',
    moneda: String(c.MONEDA || 'US$')
  };
}

/* =================== IA: LECTURA DEL MENSAJE =================== */

/** Texto numerado para la IA. Con "objetivo", solo esas líneas (marcadas >>) y su contexto cercano. */
function lineasParaPrompt(texto, objetivo) {
  const lineas = String(texto).split(/\r?\n/);
  if (!objetivo) return lineas.map((l, i) => (i + 1) + '| ' + l).join('\n');
  const marcadas = {};
  const mostrar = {};
  objetivo.forEach(n => {
    marcadas[n] = true;
    for (let k = n - 4; k <= n + 2; k++) if (k >= 1 && k <= lineas.length) mostrar[k] = true;
  });
  // el encabezado de sección más cercano hacia arriba también es contexto
  objetivo.forEach(n => {
    for (let k = n - 1; k >= 1; k--) if (/^\s*[►▶*#📱]/.test(lineas[k - 1])) { mostrar[k] = true; break; }
  });
  return Object.keys(mostrar).map(Number).sort((a, b) => a - b)
    .map(k => (marcadas[k] ? '>> ' : '   ') + k + '| ' + lineas[k - 1]).join('\n');
}

function armarPromptIA(texto, tipo, objetivo) {
  const indicacionTipo = tipo === 'Mixto'
    ? 'El listado puede mezclar equipos nuevos y usados: indicá "Nuevo" o "Usado" en cada ítem según lo que diga el mensaje; si no lo dice, poné null.'
    : 'Todos los equipos del listado son "' + tipo + '".';
  return [
    'Sos un lector de listados de proveedores de tecnología (celulares, tablets, computadoras, relojes, audio, consolas y accesorios; mensajes de WhatsApp, con emojis y abreviaturas).',
    'Tu única tarea es EXTRAER datos. No calcules precios, no completes datos que no estén, no inventes nada.',
    indicacionTipo,
    '',
    'Reglas:',
    '1. Devolvé un ítem por cada línea de producto con precio. Si ofrece varias capacidades con el MISMO precio, un ítem por capacidad. Los colores NO se separan: van todos juntos en la lista "colores" (pueden estar en la misma línea o en la línea de abajo).',
    objetivo ? '1b. Extraé SOLO los productos de las líneas marcadas con ">>". Las demás líneas son contexto (encabezados, colores): no las devuelvas como productos.' : '',
    '2. "n": el NÚMERO de la línea del mensaje donde está ese equipo (cada línea empieza con su número y una barra |). No copies el texto de la línea.',
    '3. "ctx": lista con los NÚMEROS de las líneas anteriores de donde sale algún dato del ítem: el título/encabezado (ej. "📱 IPHONE 13 PRO") y, si la línea es una continuación que solo trae colores y precio (ej. "• / Silver / GLACIER— USD 1.410" o "Burgundy *1630*"), también la línea anterior de donde sale la capacidad. Máximo 3. Si no hay, [].',
    '3b. Cada proveedor escribe distinto: el precio puede venir con "USD", "U$S", "$", sin símbolo, entre asteriscos (*1410*) o en la línea de abajo. Los colores pueden venir separados por "/", "-", "—", comas, espacios o entre paréntesis.',
    '3c. Si hay precios por cantidad ("U$S19/ x10 U$S17/ x20 U$S16"), "precio" es el de UNA unidad (el primero).',
    '3d. Si el título es de repuestos o accesorios (baterías, módulos, pantallas, fundas, templados), el producto NO es el equipo: el modelo es "Batería para iPhone XS", "Funda para iPhone 15", etc., con categoría "Accesorios".',
    '4. "precio": el número del precio tal cual aparece (sin símbolos). "1.150" o "1,150" es 1150. Si no hay precio, null.',
    '5. "bateria": porcentaje de batería/condición de batería como número (ej. "🔋87%" -> 87). Si no figura, null.',
    '6. "capacidad_gb": en GB (1TB = 1024). Si no figura, null.',
    '7. "estado": el estado/condición estética tal como se describe (ej. "10/10", "impecable", "detalle en marco", "sellado"). Si no figura, null.',
    '8. "colores": lista de colores como figuran en el mensaje, con la primera letra en mayúscula (ej. ["Negro", "Azul"]). Si no figura ninguno, [].',
    '9. "marca" y "modelo": nombre completo y prolijo (ej. marca "Apple", modelo "iPhone 15 Pro Max"; marca "Samsung", modelo "Galaxy S24 Ultra"; marca "Apple", modelo "MacBook Air 13"; marca "Apple", modelo "iPad Pro 11"). No incluyas capacidad, color, chip ni RAM en el modelo.',
    '9b. "categoria": exactamente una de "iPhone", "Android" (celulares que no son iPhone), "iPad", "Tablets" (tablets que no son iPad), "Mac" (MacBook, iMac, Mac mini, Mac Studio), "Notebooks" (que no son Mac), "Relojes" (Apple Watch, Galaxy Watch, smartwatch), "Audio" (AirPods, auriculares, parlantes, JBL, barras de sonido), "Consolas" (PlayStation, Nintendo, Xbox, joysticks, volantes), "Accesorios" (fundas, cargadores, cables, Pencil, AirTag) u "Otros".',
    '9c. "detalle": especificaciones clave que NO sean capacidad ni color, tal como figuran: chip ("M3", "M2 Pro"), RAM ("8GB RAM"), pantalla ("13\""), conectividad de iPad ("Wi-Fi" o "Cellular"), tamaño de reloj ("45mm"). Si no hay, null. En Android "8/256" significa 8GB de RAM y 256GB de capacidad.',
    '10. "cantidad": unidades si el mensaje lo indica (ej. "x2", "2 unidades"); si no, 1.',
    '11. Ignorá saludos, condiciones de pago, envíos y textos que no sean equipos.',
    '12. Incluí también los equipos marcados como "A-" (no los saltees): el sistema los filtra después.',
    '',
    'Respondé SOLO con JSON con esta forma:',
    '{"items":[{"n":0,"ctx":[],"categoria":"","marca":"","modelo":"","detalle":null,"capacidad_gb":null,"colores":[],"bateria":null,"estado":null,"precio":null,"cantidad":1,"tipo":null}]}',
    '',
    'MENSAJE (numerado por línea):',
    '"""',
    lineasParaPrompt(texto, objetivo),
    '"""'
  ].join('\n');
}

/** Hace DOS lecturas independientes en paralelo para poder compararlas. */
function pedirDosLecturasIA(texto, tipo, objetivo) {
  const props = PropertiesService.getScriptProperties();
  const claveApi = props.getProperty('GEMINI_API_KEY');
  if (!claveApi) throw new Error('Falta cargar GEMINI_API_KEY en las propiedades del script');
  // Modelo principal y modelo de respaldo si el principal está saturado o no disponible.
  const modelos = [props.getProperty('GEMINI_MODEL') || 'gemini-3.8-flash', props.getProperty('GEMINI_MODEL_RESPALDO') || 'gemini-3.5-flash-lite']
    .filter((m, i, lista) => m && lista.indexOf(m) === i);
  const lineasTexto = String(texto).split(/\r?\n/);
  // Razonamiento "low": la tarea es extraer datos, no pensar; responde bastante más rápido.
  const armarPayload = conRazonamientoBajo => JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: armarPromptIA(texto, tipo, objetivo) }] }],
    generationConfig: conRazonamientoBajo
      ? { responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'low' } }
      : { responseMimeType: 'application/json' }
  });
  let usarRazonamientoBajo = true;
  const esperas = [0, 3000, 7000]; // reintentos: inmediato, a los 3 s y a los 7 s
  let ultimoError = '';

  for (let m = 0; m < modelos.length; m++) {
    const payload = armarPayload(usarRazonamientoBajo);
    const pedido = {
      url: 'https://generativelanguage.googleapis.com/v1beta/models/' + modelos[m] + ':generateContent?key=' + claveApi,
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: payload
    };
    const lecturas = [null, null]; // las dos lecturas siempre con el mismo modelo
    let pasarAlRespaldo = false;

    for (let intento = 0; intento < esperas.length && !pasarAlRespaldo; intento++) {
      const pendientes = [0, 1].filter(i => lecturas[i] === null);
      if (!pendientes.length) break;
      if (esperas[intento]) Utilities.sleep(esperas[intento]);
      const respuestas = UrlFetchApp.fetchAll(pendientes.map(() => pedido));
      respuestas.forEach((resp, j) => {
        const codigo = resp.getResponseCode();
        if (codigo === 200) {
          try {
            const datos = JSON.parse(resp.getContentText());
            const partes = (((datos.candidates || [])[0] || {}).content || {}).parts || [];
            lecturas[pendientes[j]] = leerJsonIA(partes.filter(p => !p.thought).map(p => p.text || '').join(''), lineasTexto, objetivo);
          } catch (e) {
            ultimoError = 'La IA devolvió una respuesta que no se pudo leer';
          }
          return;
        }
        ultimoError = 'La IA respondió con error ' + codigo + ' (' + modelos[m] + '): ' + resp.getContentText().slice(0, 160);
        if (codigo === 404) pasarAlRespaldo = true; // modelo no disponible
        else if (codigo === 400 && /thinking/i.test(resp.getContentText())) {
          // Este modelo no acepta el nivel de razonamiento: se reintenta sin él.
          usarRazonamientoBajo = false;
          pedido.payload = armarPayload(false);
        }
        else if ([429, 500, 502, 503, 504].indexOf(codigo) === -1) throw new Error(ultimoError); // clave mal, etc.
      });
    }
    if (lecturas[0] !== null && lecturas[1] !== null) return lecturas;
  }
  throw new Error('La IA está saturada en este momento, probá de nuevo en un minuto. Detalle: ' + ultimoError);
}

/* =================== LÓGICA PURA (testeable) =================== */

function leerJsonIA(textoIA, lineasTexto, objetivo) {
  const lineas = lineasTexto || [];
  const lineaNro = n => { const i = Math.round(Number(n)); return i >= 1 && i <= lineas.length ? lineas[i - 1] : ''; };
  const limpio = String(textoIA).replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim();
  const datos = JSON.parse(limpio);
  const items = Array.isArray(datos) ? datos : (datos.items || []);
  const permitidas = {};
  (objetivo || []).forEach(n => { permitidas[n] = true; });
  const salida = [];
  items.forEach(it => {
    // Solo se aceptan productos de las líneas pedidas (si la IA devuelve otras, se ignoran)
    if (objetivo && it.n !== undefined && !permitidas[Math.round(Number(it.n))]) return;
    const colores = Array.isArray(it.colores) ? it.colores.map(limpiarTexto).filter(Boolean) : [];
    if (!colores.length) colores.push(limpiarTexto(it.color));
    colores.forEach(color => salida.push(Object.assign({}, it, { color: color })));
  });
  return salida.map(it => ({
    // La línea se toma del mensaje original por su número: así nunca puede venir alterada.
    linea: it.linea !== undefined ? String(it.linea) : lineaNro(it.n),
    contexto: it.contexto !== undefined ? String(it.contexto || '') :
      (Array.isArray(it.ctx) ? it.ctx : [it.ctx]).map(Number).filter((n, i, l) => n > 0 && l.indexOf(n) === i).slice(0, 3).map(lineaNro).filter(Boolean).join('\n'),
    marca: limpiarTexto(it.marca),
    modelo: limpiarTexto(it.modelo),
    capacidad_gb: numeroONulo(it.capacidad_gb),
    color: limpiarTexto(it.color),
    bateria: numeroONulo(it.bateria),
    estado: limpiarEstado(limpiarTexto(it.estado)),
    precio: numeroONulo(it.precio),
    cantidad: Math.max(1, Math.round(numeroONulo(it.cantidad) || 1)),
    tipo: it.tipo === 'Nuevo' || it.tipo === 'Usado' ? it.tipo : null,
    categoria: CATEGORIAS.indexOf(it.categoria) !== -1 ? it.categoria : '',
    detalle: limpiarTexto(it.detalle)
  }));
}

/** Categoría por reglas fijas a partir de la marca y el modelo (null si no se puede saber). */
function categoriaPorReglas(marca, modelo) {
  const t = ' ' + normalizar(marca + ' ' + modelo) + ' ';
  // El orden importa: "Funda iPhone" es un accesorio, "Galaxy Buds" es audio, "Galaxy Watch" es un reloj
  if (/\b(funda|case|cargador|cable|vidrio|templado|protector|adaptador|power ?bank|soporte|pencil|baterias?|bateria|battery|modulos?|pantallas?|repuestos?|magic (mouse|keyboard|trackpad)|airtag|mouse|teclado|hub|memoria|pendrive|logitech)\b/.test(t) &&
      !/\b(volante|joystick)\b/.test(t)) return 'Accesorios';
  if (/\b(airpods?|buds|jbl|parlantes?|auriculares?|headphones?|earbuds|soundbar|barra de sonido|partybox|bose|beats|marshall|wh ?-?1000|homepod|tune \d)/.test(t)) return 'Audio';
  if (/\b(watch|smartwatch|reloj|mi band|smart band|amazfit|garmin|fitbit)\b/.test(t)) return 'Relojes';
  if (/\b(ps5|ps4|playstation|nintendo|switch|xbox|consola|joystick|dualsense|volante|steam deck|meta quest|quest \d)\b/.test(t)) return 'Consolas';
  if (/\b(studio display|pro display|monitor)\b/.test(t)) return 'Otros';
  if (/\biphone\b/.test(t)) return 'iPhone';
  if (/\bipad\b/.test(t)) return 'iPad';
  if (/\b(macbook|imac|mac)\b/.test(t)) return 'Mac';
  if (/\b(galaxy tab|tab [as]\d+|redmi pad|xiaomi pad|poco pad|lenovo tab|tablet)\b/.test(t)) return 'Tablets';
  if (/\b(notebook|laptop|thinkpad|ideapad|legion|yoga|vivobook|zenbook|rog|strix|tuf|pavilion|omen|victus|envy|spectre|inspiron|latitude|xps|vostro|aspire|nitro|swift|predator|chromebook|surface laptop)\b/.test(t) ||
      /\b(acer|asus|dell|hp|msi|gigabyte|razer|alienware)\b/.test(t)) return 'Notebooks';
  if (/\b(samsung|galaxy|motorola|moto|razr|xiaomi|redmi|poco|pixel|google|oneplus|huawei|honor|oppo|realme|nothing|tcl|zte|nokia|xperia|infinix|tecno|oukitel|hotwav|alcatel|ulefone|doogee|blackview|cubot)\b/.test(t)) return 'Android';
  return null;
}

/** Datos del detalle que identifican la variante (chip, números, conectividad), para la clave. */
function claveDetalle(detalle) {
  const t = normalizar(detalle).replace(/wi-?fi/g, 'wifi').replace(/\b(ram|gb|tb|memoria|de|y)\b/g, ' ');
  return (t.match(/m\d+(?:\s?(?:pro|max|ultra))?|[a-z]+|\d+/g) || []).map(x => x.replace(/\s/g, '')).join('');
}

/** Saca del estado los textos de garantía del proveedor (la garantía la informa el vendedor). */
function limpiarEstado(estado) {
  return String(estado || '').split(/\s*·\s*/)
    .filter(p => p && !/\b(gtia|garant[ií]a|warranty)\b/i.test(p)).join(' · ');
}

/** Un texto que empieza con = + - @ la planilla lo tomaría como fórmula: se guarda como texto. */
function sinFormula(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }
function filaSinFormulas(f) { return f.map(sinFormula); }

/* =================== FOTOS DE PRODUCTOS ===================
 * Una foto por producto (marca + modelo + chip), en la hoja "Imagenes". Sirve para nuevo y usado.
 */
function hojaImagenes() {
  const ss = libro();
  let hoja = ss.getSheetByName(HOJA_IMAGENES);
  if (!hoja) { hoja = ss.insertSheet(HOJA_IMAGENES); hoja.getRange(1, 1, 1, 3).setValues([['clave', 'url', 'archivo_id']]).setFontWeight('bold'); hoja.setFrozenRows(1); }
  return hoja;
}

function leerImagenes() {
  const ss = libro(), hoja = ss.getSheetByName(HOJA_IMAGENES);
  if (!hoja || hoja.getLastRow() < 2) return {};
  const mapa = {};
  hoja.getRange(2, 1, hoja.getLastRow() - 1, 2).getValues().forEach(f => {
    if (f[0] && (/^https:\/\/drive\.google\.com\/thumbnail\?id=[\w-]+&sz=w\d+$/.test(f[1]) || /^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]{10,200}$/.test(f[1]))) mapa[String(f[0])] = String(f[1]);
  });
  return mapa;
}

function validarClaveFoto(clave) {
  clave = String(clave || '').toLowerCase().trim();
  if (!clave || clave.length > 150 || /[<>"]/.test(clave)) throw new Error('Producto inválido');
  return clave;
}

function subirImagenProducto(clave, archivo) {
  clave = validarClaveFoto(clave);
  // foto ya subida al Google Drive del cliente: solo se guarda el link
  if (archivo.url !== undefined) {
    const url = String(archivo.url);
    if (!/^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]{10,200}$/.test(url)) throw new Error('La dirección de la foto no es válida');
    const candado = LockService.getScriptLock(); candado.waitLock(20000);
    try {
      const hoja = hojaImagenes();
      const filas = hoja.getLastRow() < 2 ? [] : hoja.getRange(2, 1, hoja.getLastRow() - 1, 3).getValues();
      const i = filas.findIndex(f => String(f[0]) === clave);
      if (i >= 0) {
        try { if (filas[i][2]) DriveApp.getFileById(String(filas[i][2])).setTrashed(true); } catch (e) { /* ya no existe */ }
        hoja.getRange(i + 2, 2, 1, 2).setValues([[url, '']]);
      } else hoja.getRange(hoja.getLastRow() + 1, 1, 1, 3).setNumberFormat('@').setValues([[sinFormula(clave), url, '']]);
    } finally { candado.releaseLock(); }
    return { ok: true, imagenes: leerImagenes() };
  }
  const tipos = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  if (!tipos[archivo.tipo]) throw new Error('La foto tiene que ser JPG, PNG o WEBP');
  const datos = String(archivo.base64 || '').replace(/^data:[^,]+,/, '');
  if (!datos || datos.length > 1500000) throw new Error('La foto es muy pesada (máximo 1 MB)');
  const blob = Utilities.newBlob(Utilities.base64Decode(datos), archivo.tipo, 'foto-' + NEGOCIO_ACTUAL.slug + '-' + Date.now() + '.' + tipos[archivo.tipo]);
  const nuevo = carpetaDelNegocio(CARPETA_FOTOS, NEGOCIO_ACTUAL.slug).createFile(blob);
  nuevo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const url = 'https://drive.google.com/thumbnail?id=' + nuevo.getId() + '&sz=w800';
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const hoja = hojaImagenes();
    const filas = hoja.getLastRow() < 2 ? [] : hoja.getRange(2, 1, hoja.getLastRow() - 1, 3).getValues();
    const i = filas.findIndex(f => String(f[0]) === clave);
    if (i >= 0) {
      try { if (filas[i][2]) DriveApp.getFileById(String(filas[i][2])).setTrashed(true); } catch (e) { /* ya no existe */ }
      hoja.getRange(i + 2, 2, 1, 2).setValues([[url, nuevo.getId()]]);
    } else {
      hoja.getRange(hoja.getLastRow() + 1, 1, 1, 3).setNumberFormat('@').setValues([[sinFormula(clave), url, nuevo.getId()]]);
    }
  } finally { candado.releaseLock(); }
  return { ok: true, imagenes: leerImagenes() };
}

function quitarImagenProducto(clave) {
  clave = validarClaveFoto(clave);
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const hoja = hojaImagenes();
    const filas = hoja.getLastRow() < 2 ? [] : hoja.getRange(2, 1, hoja.getLastRow() - 1, 3).getValues();
    const i = filas.findIndex(f => String(f[0]) === clave);
    if (i >= 0) {
      try { if (filas[i][2]) DriveApp.getFileById(String(filas[i][2])).setTrashed(true); } catch (e) { /* ya no existe */ }
      hoja.deleteRow(i + 2);
    }
  } finally { candado.releaseLock(); }
  return { ok: true, imagenes: leerImagenes() };
}

/* =================== CUENTAS CORRIENTES ===================
 * Ventas a cuenta y pagos de cada cliente. El saldo de un cliente = ventas − pagos.
 */
function hojaCuentas() {
  const ss = libro();
  let hoja = ss.getSheetByName(HOJA_CUENTAS);
  if (!hoja) {
    hoja = ss.insertSheet(HOJA_CUENTAS);
    hoja.getRange(1, 1, 1, COLUMNAS_CUENTAS.length).setValues([COLUMNAS_CUENTAS]).setFontWeight('bold');
    hoja.setFrozenRows(1);
  }
  return hoja;
}

function leerCuentas() {
  const hoja = hojaCuentas();
  if (hoja.getLastRow() < 2) return [];
  return hoja.getRange(2, 1, hoja.getLastRow() - 1, COLUMNAS_CUENTAS.length).getValues().map(f => {
    const o = {}; COLUMNAS_CUENTAS.forEach((c, i) => { o[c] = f[i] instanceof Date ? Utilities.formatDate(f[i], 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd') : f[i]; });
    o.monto = Number(o.monto) || 0; o.cliente = String(o.cliente); return o;
  }).filter(o => o.id);
}

function agregarMovimientoCuenta(d) {
  const cliente = limpiarTexto(d.cliente).slice(0, 80);
  if (!cliente) throw new Error('Escribí el nombre del cliente');
  const tipo = d.tipo === 'pago' ? 'pago' : d.tipo === 'venta' ? 'venta' : '';
  if (!tipo) throw new Error('Tipo de movimiento inválido');
  const monto = Math.round(Number(d.monto) * 100) / 100;
  if (!(monto > 0) || monto > 1e9) throw new Error('El monto tiene que ser mayor a 0');
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(d.fecha || '')) ? String(d.fecha) : Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd');
  // id del equipo: si un movimiento hecho sin conexión se reenvía, no se anota dos veces
  const id = /^[\w-]{6,40}$/.test(String(d.id || '')) ? String(d.id) : Utilities.getUuid().slice(0, 8);
  const fila = [id, fecha, cliente, tipo, limpiarTexto(d.detalle).slice(0, 200), monto, limpiarTexto(d.medio).slice(0, 40), Date.now()];
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const hoja = hojaCuentas();
    const ids = hoja.getLastRow() < 2 ? [] : hoja.getRange(2, 1, hoja.getLastRow() - 1, 1).getValues().map(f => String(f[0]));
    if (ids.indexOf(id) >= 0) return { ok: true, movimientos: leerCuentas() };
    hoja.getRange(hoja.getLastRow() + 1, 1, 1, fila.length).setNumberFormat('@').setValues([filaSinFormulas(fila.map(String))]);
  } finally { candado.releaseLock(); }
  return { ok: true, movimientos: leerCuentas() };
}

function borrarMovimientoCuenta(id) {
  if (!/^[\w-]{1,40}$/.test(id)) throw new Error('Movimiento inválido');
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const hoja = hojaCuentas();
    const ids = hoja.getLastRow() < 2 ? [] : hoja.getRange(2, 1, hoja.getLastRow() - 1, 1).getValues().map(f => String(f[0]));
    const i = ids.indexOf(id);
    if (i < 0) throw new Error('Ese movimiento ya no existe');
    hoja.deleteRow(i + 2);
  } finally { candado.releaseLock(); }
  return { ok: true, movimientos: leerCuentas() };
}

function limpiarTexto(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).replace(/\s+/g, ' ').trim();
}

function numeroONulo(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(String(valor).replace(',', '.'));
  return isFinite(n) ? n : null;
}

/** Texto sin acentos, minúsculas y espacios simples, para comparar. */
function normalizar(texto) {
  return String(texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Todos los números que aparecen en un texto ("1.150" -> 1150, "u$s850" -> 850, "1tb" -> 1024). */
function numerosEnTexto(texto) {
  const t = String(texto || '')
    .replace(/(\d)[.,](\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d+)\s*tb\b/gi, (m, n) => String(Number(n) * 1024) + ' ' + m);
  const encontrados = t.match(/\d+(?:[.,]\d+)?/g) || [];
  return encontrados.map(n => Number(n.replace(',', '.')));
}

/** Precio de venta: precio del listado + margen, redondeado SIEMPRE hacia arriba. */
/**
 * Un margen es un monto fijo (80) o un porcentaje ("30%").
 * Devuelve un número, un texto "30%" o '' si está vacío (= usar el general).
 */
function leerMargen(valor) {
  if (valor === null || valor === undefined) return '';
  const t = String(valor).trim().replace(',', '.').replace(/\s/g, '');
  if (t === '') return '';
  const pct = t.match(/^(\d+(?:\.\d+)?)%$/);
  if (pct) return Number(pct[1]) + '%';
  const n = Number(t.replace(/^(us\$|u\$s|usd|\$)/i, ''));
  return isFinite(n) && n >= 0 ? n : '';
}

/** Margen según la categoría (MARGEN_ACCESORIOS, MARGEN_NOTEBOOKS...); si no tiene uno propio, el general. */
function margenPara(categoria, config) {
  const propio = leerMargen(config['MARGEN_' + normalizar(categoria).toUpperCase()]);
  return propio !== '' ? propio : (leerMargen(config.MARGEN_USD) || 0);
}

function calcularPrecioVenta(precioProveedor, margen, redondeo) {
  const paso = Number(redondeo) > 0 ? Number(redondeo) : 1;
  const costo = Number(precioProveedor);
  const m = leerMargen(margen);
  const suma = typeof m === 'string' && /%$/.test(m) ? costo * parseFloat(m) / 100 : Number(m) || 0;
  const bruto = Math.round((costo + suma) * 100) / 100;
  return Math.round(Math.ceil(bruto / paso - 1e-9) * paso * 100) / 100;
}

/** Clave que identifica un equipo para saber si ya está en stock. */
/** Modelo sin marca ni "5G": "Galaxy S25 Ultra 5G" y "S25 Ultra" son el mismo modelo. */
function modeloNormalizado(modelo) {
  return normalizar(modelo)
    .replace(/\bredmi (?=note)/g, ' ')
    .replace(/\b(apple|samsung|galaxy|xiaomi|motorola|moto|google|celular|telefono)\b/g, ' ')
    .replace(/\b[45]g\b/g, ' ')
    .replace(/\+/g, 'plus').replace(/[^a-z0-9]/g, '');
}

/** Calidad estética (A, A+, A/A+) dentro del estado, sin importar cómo esté escrito el resto. */
function gradoDe(estado) {
  // "A" mayúscula suelta (no la "a" de "Garantía" ni de otras palabras)
  const m = String(estado || '').match(/(?:^|[^A-Za-zÀ-ÿ0-9])(A[+-]?(?:\s?\/\s?A[+-]?)*)(?![A-Za-zÀ-ÿ0-9])/);
  return m ? m[1].replace(/\s/g, '') : '';
}

/**
 * Clave que identifica un equipo para reconocerlo entre un listado y otro.
 * Solo usa datos estables: NO incluye textos libres como garantía o descripciones,
 * que pueden cambiar de una semana a otra para el mismo equipo.
 */
/* =================== CATÁLOGO DE DEMOSTRACIÓN =================== */
// Público: telefonos/index.html?n=demo · panel: telefonos/admin.html?n=demo con la clave demo1234.
// prepararDemo() se ejecuta UNA vez desde el editor; después restaurarDemo() corre cada noche.
const SLUG_DEMO = 'demo';
function prepararDemo() {
  if (!leerNegocios().some(x => String(x.slug).toLowerCase() === SLUG_DEMO)) {
    const r = maestroCrear({ nombre: 'Tienda Demo', slug: SLUG_DEMO, clave: 'demo1234', contacto: 'demo', notas: 'Catálogo de demostración: se restaura cada noche' });
    if (!r.ok) throw new Error(r.error);
  }
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'restaurarDemo').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('restaurarDemo').timeBased().everyDays(1).atHour(4).create();
  return restaurarDemo();
}
function restaurarDemo() {
  cacheInvalidar_('tec_' + SLUG_DEMO);
  const n = abrirNegocio(SLUG_DEMO);
  seleccionarNegocio(n);
  escribirConfig({ NOMBRE_TIENDA: 'Tienda Demo', SUBTITULO: 'Catálogo de ejemplo · precios en dólares', WHATSAPP: '', INSTAGRAM: 'tuappdenegocio',
    AVISO: 'Esto es una demostración: los equipos y precios son de ejemplo.', COLOR_PRINCIPAL: '#7c3aed', COLOR_FONDO: '#0f0d1f', MARGEN_USD: 80 });
  const hoja = libro().getSheetByName(HOJA_STOCK);
  if (hoja.getLastRow() > 1) hoja.getRange(2, 1, hoja.getLastRow() - 1, Math.max(hoja.getLastColumn(), COLUMNAS.length)).clearContent();
  const N = (modelo, gb, color, precio, cant, marca, extra) => Object.assign({ tipo: 'Nuevo', marca: marca || 'Apple', modelo, capacidad_gb: gb, color, precio, cantidad: cant, linea: 'Demo', estado: 'Sellado' }, extra || {});
  const U = (modelo, gb, bat, precio, imei) => ({ tipo: 'Usado', marca: 'Apple', modelo, capacidad_gb: gb, bateria: bat, precio, cantidad: 1, linea: 'Demo', estado: 'Excelente', imeis: [imei] });
  try { stSembrarDemo(SLUG_DEMO, n.clave_hash); } catch (e) { console.error('Demo del servicio técnico: ' + e.message); }
  return aplicarCarga([
    N('iPhone 16 Pro Max', 256, 'Desert Titanium', 1180, 2), N('iPhone 16 Pro', 128, 'Black Titanium', 980, 3), N('iPhone 16', 128, 'Ultramarine', 760, 4),
    N('iPhone 15', 128, 'Pink', 640, 2), N('iPhone 13', 128, 'Midnight', 450, 5),
    U('iPhone 14 Pro', 256, 88, 610, '356789012345671'), U('iPhone 13 Pro', 128, 85, 470, '356789012345672'), U('iPhone 12', 64, 82, 290, '356789012345673'),
    N('Galaxy S24 Ultra', 256, 'Titanium Gray', 890, 2, 'Samsung'), N('Galaxy A55', 128, 'Navy', 360, 4, 'Samsung'), N('Redmi Note 13 Pro', 256, 'Black', 280, 3, 'Xiaomi'),
    N('iPad Air 11 M2', 128, 'Space Gray', 560, 2), N('MacBook Air 13 M3', 256, 'Midnight', 990, 1, 'Apple', { detalle: '8GB RAM' }),
    N('AirPods Pro 2', null, 'White', 190, 6), N('Apple Watch Series 10 46mm', null, 'Jet Black', 360, 2), N('PlayStation 5 Slim', 1000, 'White', 520, 2, 'Sony')
  ], []);
}

/* =================== IMEI / NÚMERO DE SERIE =================== */
/** "35-123456-789012-3, 351234567890124" → ['351234567890123', '351234567890124'] (también números de serie de Mac) */
function listaImeis(valor) {
  const crudo = Array.isArray(valor) ? valor : String(valor === null || valor === undefined ? '' : valor).split(/[\s,;\n]+/);
  const vistos = {};
  return crudo.map(x => String(x).replace(/[\s\-.]/g, '').toUpperCase()).filter(x => {
    if (!/^[0-9A-Z]{8,20}$/.test(x) || vistos[x]) return false;
    vistos[x] = true; return true;
  }).slice(0, 500);
}
function unirImeis(a, b) { return listaImeis(a.concat(b)); }

function claveEquipo(item) {
  const limpio = v => normalizar(v === null || v === undefined ? '' : v).replace(/\+/g, 'plus').replace(/[^a-z0-9]/g, '');
  const partes = [limpio(item.tipo), modeloNormalizado(item.modelo), limpio(item.capacidad_gb), claveDetalle(item.detalle)];
  if (item.tipo === 'Usado') {
    // En usados el color no se muestra: se identifican por batería y calidad
    partes.push(limpio(item.bateria), limpio(gradoDe(item.estado)));
  } else {
    partes.push(limpio(item.color));
    if (/sin cargador/.test(normalizar(item.estado))) partes.push('sincargador');
  }
  return partes.join('|');
}

function firmaLectura(item) {
  return [normalizar(item.linea), item.precio, item.capacidad_gb, item.bateria,
    normalizar(item.color), normalizar(item.modelo).replace(/[^a-z0-9]/g, ''), item.cantidad,
    numerosEnTexto(item.detalle).sort((a, b) => a - b).join(',')].join('|');
}

/**
 * Verifica la lectura de la IA contra el mensaje original y contra la segunda lectura.
 * Devuelve los ítems con alertas, las líneas que nadie leyó y el resumen de cambios.
 */
/** Equipos de calidad "A-": se descartan siempre (regla fija, no depende de la IA). */
function esCalidadAMenos(texto) {
  return /(^|[^a-z0-9])a[-−–](?![a-z0-9])/i.test(String(texto || ''));
}

function verificarYComparar(texto, tipo, lectura1, lectura2, stockActual, config, lineasConsumidas) {
  const textoNorm = normalizar(texto);
  // 0) Sacar los A- (por su línea o por su encabezado)
  const todasLecturas1 = lectura1;
  const esAMenos = it => esCalidadAMenos(it.linea) || esCalidadAMenos(it.contexto);
  const descartadosAMenos = lectura1.filter(esAMenos).map(it => it.linea)
    .filter((l, i, lista) => lista.indexOf(l) === i);
  lectura1 = lectura1.filter(it => !esAMenos(it));
  lectura2 = lectura2.filter(it => !esAMenos(it));
  const firmas2 = {};
  lectura2.forEach(it => { const f = firmaLectura(it); firmas2[f] = (firmas2[f] || 0) + 1; });

  const porClave = {};
  stockActual.forEach(eq => {
    const previo = porClave[eq.clave];
    if (!previo || (previo.disponible !== 'SI' && eq.disponible === 'SI')) porClave[eq.clave] = eq;
  });

  // 1) Validar cada ítem
  const validados = lectura1.map(it => {
    const item = Object.assign({}, it);
    item.tipo = tipo === 'Mixto' ? it.tipo : tipo;
    const errores = [];
    const avisos = [];
    const numLinea = numerosEnTexto(item.linea);
    const numContexto = numerosEnTexto(item.contexto);
    const todos = numLinea.concat(numContexto);

    if (!item.linea || textoNorm.indexOf(normalizar(item.linea)) === -1) {
      errores.push('La línea no coincide con el mensaje original');
    }
    if (item.contexto && String(item.contexto).split('\n').some(c => textoNorm.indexOf(normalizar(c)) === -1)) {
      errores.push('El encabezado no coincide con el mensaje original');
    }
    if (item.precio === null || item.precio <= 0) {
      errores.push('Sin precio');
    } else if (numLinea.indexOf(item.precio) === -1) {
      errores.push('El precio ' + item.precio + ' no aparece en la línea');
    }
    if (item.bateria !== null && todos.indexOf(item.bateria) === -1) {
      errores.push('La batería ' + item.bateria + '% no aparece en el mensaje');
    }
    if (item.bateria !== null && (item.bateria < 50 || item.bateria > 100)) {
      errores.push('Batería fuera de rango');
    }
    if (item.capacidad_gb !== null && todos.indexOf(item.capacidad_gb) === -1) {
      errores.push('La capacidad ' + item.capacidad_gb + 'GB no aparece en el mensaje');
    }
    if (!item.modelo) errores.push('No se identificó el modelo');
    const porReglas = categoriaPorReglas(item.marca, item.modelo);
    // Precio imposible para la categoría (ej. "iPhone XS $9" en una lista de baterías): se revisa a mano
    const minimo = { iPhone: 60, Android: 40, iPad: 100, Tablets: 40, Mac: 250, Notebooks: 120 }[porReglas || item.categoria];
    if (minimo && item.precio !== null && item.precio > 0 && item.precio < minimo) {
      errores.push('Precio muy bajo para un ' + (porReglas || item.categoria) + ' (' + item.precio + '): ¿es un repuesto o un accesorio?');
    }
    if (porReglas) {
      if (item.categoria && item.categoria !== porReglas) avisos.push('La IA dijo ' + item.categoria + ', se cargó como ' + porReglas);
      item.categoria = porReglas;
    } else if (item.categoria) {
      avisos.push('Categoría ' + item.categoria + ' según la IA');
    } else {
      errores.push('No se pudo identificar la categoría');
    }
    if (item.capacidad_gb === null && ['iPhone', 'Android', 'iPad', 'Tablets', 'Mac', 'Notebooks'].indexOf(item.categoria) !== -1) avisos.push('Sin capacidad');
    numerosEnTexto(item.detalle).forEach(n => {
      if (todos.indexOf(n) === -1) errores.push('El dato "' + n + '" del detalle no aparece en el mensaje');
    });
    if (!item.tipo) errores.push('No se sabe si es nuevo o usado');
    if (item.tipo === 'Usado' && item.bateria === null) avisos.push('Usado sin batería informada');


    const firma = firmaLectura(item);
    if (firmas2[firma]) {
      firmas2[firma] -= 1;
    } else {
      errores.push('La segunda lectura de la IA dio un resultado distinto');
    }

    item.errores = errores;
    item.avisos = avisos;
    return item;
  });

  // 2) Unir duplicados (mismo equipo en varias líneas): se suman cantidades
  const unidos = [];
  const indice = {};
  validados.forEach(item => {
    if (item.errores.length === 0 || item.tipo) {
      const clave = claveEquipo(item);
      item.clave = clave;
      if (indice[clave] !== undefined) {
        const previo = unidos[indice[clave]];
        previo.cantidad += item.cantidad;
        if (previo.precio !== item.precio) {
          previo.errores.push('Aparece dos veces con precios distintos (' + previo.precio + ' y ' + item.precio + ')');
          previo.precio = Math.max(previo.precio || 0, item.precio || 0);
        }
        previo.errores = previo.errores.concat(item.errores);
        previo.linea += ' / ' + item.linea;
        return;
      }
      indice[clave] = unidos.length;
    }
    unidos.push(item);
  });

  // 3) Precio de venta y comparación con el stock
  unidos.forEach(item => {
    item.precio_venta = item.precio ? calcularPrecioVenta(item.precio, margenPara(item.categoria, config), config.REDONDEO) : null;
    const existente = item.clave ? porClave[item.clave] : null;
    if (!existente) {
      item.cambio = 'nuevo';
    } else {
      item.id = existente.id;
      item.precio_venta_anterior = Number(existente.precio_venta);
      const diferencia = item.precio_venta - item.precio_venta_anterior;
      item.cambio = diferencia > 0 ? 'sube' : diferencia < 0 ? 'baja' : 'igual';
      if (existente.disponible !== 'SI' || Number(existente.cantidad) <= 0) item.cambio_stock = 'vuelve';
      const pct = item.precio_venta_anterior ? Math.abs(diferencia) / item.precio_venta_anterior * 100 : 0;
      if (pct > config.ALERTA_CAMBIO_PCT) {
        item.avisos.push('Cambio de precio grande (' + Math.round(pct) + '%)');
      }
    }
    item.verificado = item.errores.length === 0;
  });

  // 4) Líneas del mensaje con números que ningún ítem tomó
  const usadas = {};
  todasLecturas1.forEach(it => {
    usadas[normalizar(it.linea)] = true;
    if (it.contexto) String(it.contexto).split('\n').forEach(c => { usadas[normalizar(c)] = true; });
  });
  const lineasSinLeer = String(texto).split(/\r?\n/)
    .map(l => l.trim())
    .filter((l, i) => !(lineasConsumidas && lineasConsumidas[i + 1]))
    .map(l => l.trim())
    .filter(l => l && /\d{2,}/.test(l) && !usadas[normalizar(l)] && !esCalidadAMenos(l));

  // 5) Equipos en stock del mismo tipo Y de las mismas categorías que no vinieron en el listado
  //    (un listado solo de iPhone nunca propone sacar Macs o Android)
  const clavesListado = {};
  const categoriasListado = {};
  unidos.forEach(it => {
    if (it.clave) clavesListado[it.clave] = true;
    if (it.categoria) categoriasListado[it.categoria] = true;
  });
  const tiposListado = tipo === 'Mixto' ? ['Nuevo', 'Usado'] : [tipo];
  const faltantes = stockActual
    .filter(eq => eq.disponible === 'SI' && Number(eq.cantidad) > 0)
    .filter(eq => tiposListado.indexOf(eq.tipo) !== -1 && categoriasListado[eq.categoria] && !clavesListado[eq.clave])
    .map(eq => ({ id: eq.id, tipo: eq.tipo, modelo: eq.modelo, capacidad_gb: eq.capacidad_gb,
      color: eq.color, bateria: eq.bateria, precio_venta: eq.precio_venta, categoria: eq.categoria, detalle: eq.detalle }));

  const diferenciaLecturas = lectura1.length !== lectura2.length;

  // Freno de seguridad: si casi nada del listado coincide con lo que ya está en stock,
  // probablemente algo se leyó distinto. No se propone sacar nada de stock sin revisar.
  const activosMismas = stockActual.filter(eq => eq.disponible === 'SI' && Number(eq.cantidad) > 0 &&
    tiposListado.indexOf(eq.tipo) !== -1 && categoriasListado[eq.categoria]).length;
  const reconocidos = unidos.filter(it => it.cambio && it.cambio !== 'nuevo').length;
  const pocaCoincidencia = activosMismas >= 5 && reconocidos < activosMismas * 0.3;

  return {
    ok: true,
    items: unidos,
    lineasSinLeer: lineasSinLeer,
    descartadosAMenos: descartadosAMenos,
    pocaCoincidencia: pocaCoincidencia,
    reconocidos: reconocidos,
    faltantes: faltantes,
    lecturas: [lectura1.length, lectura2.length],
    diferenciaLecturas: diferenciaLecturas,
    todoVerificado: !diferenciaLecturas && !pocaCoincidencia && lineasSinLeer.length === 0 && unidos.every(i => i.verificado)
  };
}

/* =================== LECTOR PROPIO (sin IA) =================== */
/*
 * Lee al instante los listados con formato prolijo, por ejemplo:
 *   ▪️ SAMSUNG S25 ULTRA 5G 12/256GB - $ 850
 *   BLUE / WHITE
 * Todo lo que no entiende con seguridad (por ejemplo, usados con batería y
 * estado en la misma línea) lo deja para la IA.
 */
const MARCAS_CONOCIDAS = {
  apple: 'Apple', samsung: 'Samsung', motorola: 'Motorola', xiaomi: 'Xiaomi', infinix: 'Infinix',
  oukitel: 'Oukitel', realme: 'Realme', hotwav: 'Hotwav', jbl: 'JBL', sony: 'Sony', nintendo: 'Nintendo',
  google: 'Google', huawei: 'Huawei', honor: 'Honor', oppo: 'Oppo', tcl: 'TCL', zte: 'ZTE', nokia: 'Nokia',
  logitech: 'Logitech', tecno: 'Tecno', oneplus: 'OnePlus', alcatel: 'Alcatel', ulefone: 'Ulefone',
  doogee: 'Doogee', blackview: 'Blackview', cubot: 'Cubot', microsoft: 'Microsoft', lenovo: 'Lenovo',
  acer: 'Acer', asus: 'ASUS', hp: 'HP', dell: 'Dell', msi: 'MSI', gigabyte: 'Gigabyte', razer: 'Razer', lg: 'LG'
};
const PALABRAS_APPLE = { iphone: 'iPhone', ipad: 'iPad', macbook: 'MacBook', imac: 'iMac', airpods: 'AirPods', airpod: 'AirPods', airtag: 'AirTag' };

function limpiarInvisibles(linea) {
  return String(linea || '').replace(/[​-‍﻿ ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** "SAMSUNG S25 ULTRA 5G" -> "S25 Ultra 5G"; "IPHONE 16 PRO" -> "iPhone 16 Pro" */
function nombreProlijo(texto) {
  return String(texto || '').split(' ').filter(Boolean).map(p => {
    const min = p.toLowerCase();
    if (PALABRAS_APPLE[min]) return PALABRAS_APPLE[min];
    if (['anc', 'xdr', 'usb', 'usb-c', 'oled', 'ssd', 'nfc', 'gps', 'se', 'fe', 'id', 'ps5', 'ps4', 'tv', '4k', '5k', 'hd'].indexOf(min) !== -1) return p.toUpperCase();
    if (/^\d+(st|nd|rd|th|ra|da|ta)$/i.test(p)) return p.toLowerCase();
    if (/^\d+(?:[.,]\d+)?(m|cm|mm)$/i.test(p)) return p.toLowerCase(); // medidas: 1m, 30cm, 40mm
    if (/\d/.test(p)) return p.toUpperCase();
    if (p.length <= 2 && ['de', 'la', 'el', 'y', 'en', 'con', 'sin', 'del'].indexOf(min) === -1) return p.toUpperCase();
    return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
  }).join(' ');
}

/** Busca el precio con su símbolo ($, u$s, usd). Devuelve { precio, antes, despues } o null. */
function buscarPrecio(linea) {
  let m = linea.match(/(?:u\$s|us\$|usd|\$)\s*[.:]?\s*(\d[\d.,]*)/i);
  if (!m) m = linea.match(/(\d[\d.,]*)\s*(?:usd|u\$s|dolares|dólares)\b/i);
  if (!m) return null;
  const precio = numerosEnTexto(m[1])[0];
  if (!(precio > 0)) return null;
  return { precio: precio, antes: linea.slice(0, m.index), despues: linea.slice(m.index + m[0].length) };
}

function esLineaDeColores(linea) {
  return /[a-záéíóúñ]/i.test(linea) && !/\d/.test(linea) && !/[$►*]/.test(linea) && linea.length <= 120 &&
    !/\b(oferta|promo|stock|consult|precio|llevando|sellad|nuevo|usad|tester|garant|gtia|horario|envio|envío|accesorios?|cuotas)/i.test(linea);
}

/** "Garantía 30 días", "GTIA 3 MESES" -> texto prolijo, o '' si la línea no habla de garantía. */
function textoGarantia(linea) {
  const g = normalizar(linea).match(/(?:gtia|garantia)\.?\s*:?\s*(\d+)\s*(dia|dias|mes|meses|ano|anos)/);
  if (!g) return '';
  const n = g[1];
  const unidad = /^dia/.test(g[2]) ? (n === '1' ? 'día' : 'días') : /^mes/.test(g[2]) ? (n === '1' ? 'mes' : 'meses') : (n === '1' ? 'año' : 'años');
  return 'Garantía ' + n + ' ' + unidad;
}

/** ¿Tiene un número que parece un precio (3+ cifras sueltas, no GB/mm/Hz/W)? Esas líneas nunca se descartan sin leer. */
function tieneNumeroDePrecio(linea) {
  const t = String(linea || '').replace(/\b\d+\s?(gb|tb|mm|cm|hz|mah|w|watts?|hs|horas|mp|"|”)/gi, ' ').replace(/\b(19|20)\d{2}\b/g, ' ');
  return /(^|[^\w.,\/])(\d{1,2}[.,]\d{3}|\d{3,5})(?![\w.,]*\s?(gb|tb))(?!\w)/i.test(t);
}

/** Palabras de colores (inglés y español) para reconocer líneas o partes que son solo colores. */
const PALABRAS_COLOR = /^(black|white|blue|red|green|gray|grey|silver|gold|golden|pink|purple|violet|yellow|orange|navy|olive|lavender|lavander|lilac|mint|teal|sage|glacier|burgundy|burgundi|burgubdy|midnight|starlight|titanium|graphite|charcoal|ice|icy|sky|dark|light|deep|cloud|natural|desert|space|star|night|cosmic|jet|rose|coral|cream|beige|brown|cafe|citrus|blush|indigo|índigo|ultramarine|lima|esmeralda|cereza|celeste|arandano|pistachio|blueberry|negro|blanco|azul|rojo|verde|gris|plata|dorado|rosa|violeta|amarillo|naranja|lila|camuflado|skyteal|skyblue)$/i;
function esSoloColores(texto) {
  const p = String(texto || '').toLowerCase().replace(/[—–\-\/,|*•⁠]+/g, ' ').split(/\s+/).filter(Boolean);
  return p.length > 0 && p.every(w => PALABRAS_COLOR.test(w));
}

/** Secciones de repuestos: "*Baterias Ampsentrix*", "*MODULOS*"... lo de abajo NO son equipos. */
function seccionRepuesto(titulo) {
  const m = normalizar(titulo).match(/\b(baterias?|modulos?|pantallas?|repuestos?|fundas?|templados?|vidrios?|glass|cases?)\b/);
  if (!m) return '';
  const w = m[1];
  return /^bater/.test(w) ? 'Batería' : /^modul/.test(w) ? 'Módulo' : /^pantall/.test(w) ? 'Pantalla' : /^repuest/.test(w) ? 'Repuesto' :
    /^fund|^case/.test(w) ? 'Funda' : 'Vidrio templado';
}

/** ¿La línea (sin precio) parece un producto? Si no, es información (horarios, pagos...). */
function pareceProducto(linea) {
  return /\d+\s?(gb|tb)\b|🔋|\b(64|128|256|512)\b/i.test(linea);
}

/**
 * Lee lo que está entre paréntesis: batería "(+80/85%)", "(100% - A/A+)", "(+80 - A/A+)",
 * calidad "(A/A+)", notas "(Gtia activa)". Los paréntesis con GB/TB son capacidad y no se tocan.
 */
function leerParentesis(linea) {
  const res = { bateria: null, calidad: '', notas: [], colores: [], grupos: [] };
  (String(linea).match(/\([^()]*\)/g) || []).forEach(grupo => {
    const contenido = grupo.slice(1, -1).trim();
    if (/\d\s?(gb|tb)\b/i.test(contenido)) return;
    res.grupos.push(grupo);
    // ¿Es una lista de colores? "(Blue - Black)", "(Sage)", "(Night Sky - Star white)"
    let partes = contenido.split(/\s+[-–\/]\s+|\s*,\s*|\s+y\s+/).map(t => t.trim()).filter(Boolean);
    if (partes.length === 1 && /^[a-záéíóúñ]+(?:-[a-záéíóúñ]+)+$/i.test(contenido) && contenido.split('-').every(t => PALABRAS_COLOR.test(t))) partes = contenido.split('-');
    const esColor = t => /^[a-záéíóúñü ]{3,25}$/i.test(t) && t.split(' ').length <= 3 &&
      !/(gtia|garant|activa|sellad|carg|caja|detalle|nuevo|usado|tester|cpo|oem|original|esim|sim|fisica|física|libre|liberad|envio|envío|stock|oferta|promo|cuotas|caba)/i.test(t);
    if (partes.length && partes.every(esColor) && (partes.length > 1 || esSoloColores(partes[0]))) {
      partes.forEach(t => res.colores.push(t.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ')));
      return;
    }
    contenido.split(/\s+[-–]\s+|\s*,\s*/).map(t => t.trim()).filter(Boolean).forEach(t => {
      const b = t.match(/^\+?\s?(\d{2,3})(?:\s?\/\s?(\d{2,3}))?\s*%?$/);
      if (b && Number(b[1]) >= 50 && Number(b[1]) <= 100) { if (res.bateria === null) res.bateria = Number(b[1]); return; }
      if (/^a[+-]?(\s?\/\s?a[+-]?)*$/i.test(t)) { res.calidad = t.toUpperCase().replace(/\s/g, ''); return; }
      if (/^(gtia|garantia|garantía)\b/i.test(t)) return; // la garantía la informa el vendedor, no se publica
      res.notas.push(t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());
    });
  });
  return res;
}

/* ---------- Computadoras (Windows / Chromebook) ---------- */
const MARCAS_PC = /\b(acer|asus|hp|dell|lenovo|msi|gigabyte|razer|samsung|lg|microsoft|huawei|xiaomi|alienware)\b/i;

/** ¿La línea es una computadora? (no Mac: esas siguen el camino normal) */
function esComputadora(texto) {
  const t = normalizar(texto);
  if (/\b(macbook|imac|mac mini|iphone|ipad|galaxy tab)\b/.test(t)) return false;
  return /\b(laptop|notebook|ssd|emmc|windows|chromebook|ryzen|pentium|celeron|core ?i[3579]|intel core|rtx \d{4}|gtx \d{4})\b/.test(t);
}

function parsearComputadora(textoAntes, marcaEncabezado) {
  // Sin símbolos de marca registrada ni separadores raros
  let t = String(textoAntes).replace(/[®™©]️?|️/g, '').replace(/\s+/g, ' ').trim();
  t = t.replace(/^[^a-z0-9]+/i, '').replace(/[\s\-–|,:]+$/, '');

  // Marca: primera palabra o el título de la sección
  let marca = '';
  const primera = (t.split(' ')[0] || '').toLowerCase();
  const marcas = { acer: 'Acer', asus: 'ASUS', hp: 'HP', dell: 'Dell', lenovo: 'Lenovo', msi: 'MSI', gigabyte: 'Gigabyte',
    razer: 'Razer', samsung: 'Samsung', lg: 'LG', microsoft: 'Microsoft', huawei: 'Huawei', xiaomi: 'Xiaomi', alienware: 'Alienware' };
  if (marcas[primera]) { marca = marcas[primera]; t = t.slice(primera.length).replace(/^[\s\-–|,:]+/, ''); }
  else marca = marcaEncabezado || '';

  // Datos técnicos (se buscan en todo el texto)
  const cpu = (() => {
    const m = t.match(/\b(core\s*(?:ultra\s*)?(?:i[3579]|[3579])(?:\s*processor)?(?:[-\s]?\d{3,5}[a-z0-9]{0,3})?|(?:intel\s*)?i[3579][-\s]\d{4,5}[a-z0-9]{0,3}|ryzen\s*(?:ai\s*)?[3579](?:\s*\d{3,4}\s?[a-z]{0,2})?|pentium\s*(?:silver|gold)?\s*[a-z]?\d{4}|celeron\s*[a-z]?\d{4}|snapdragon\s*x\s*\w+)\b/i);
    if (!m) return '';
    const c = m[0].replace(/\s*processor/i, '').replace(/^intel\s*/i, '').replace(/\s+/g, ' ').trim();
    const lindo = c.replace(/\b(core|ryzen|pentium|celeron|silver|gold|ultra|snapdragon)\b/gi, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .replace(/\bi([3579])\b/i, 'i$1').replace(/\b(\d{3,5})([a-z][a-z0-9]{0,2})\b/i, (x, n, l) => n + l.toUpperCase());
    return /ryzen/i.test(c) ? 'AMD ' + lindo : /core|^i\d|pentium|celeron/i.test(c) ? 'Intel ' + lindo : lindo;
  })();
  const gpuM = t.match(/\b(rtx\s*\d{4}(?:\s*ti)?|gtx\s*\d{4}(?:\s*ti)?|iris\s*xe|radeon\s*\w+)\b/i);
  const gpu = gpuM ? gpuM[0].replace(/\s+/g, ' ').replace(/\b(rtx|gtx)\b/i, x => x.toUpperCase()).replace(/\biris xe\b/i, 'Iris Xe').replace(/\bti\b/i, 'Ti') : '';
  const pantM = t.match(/\b(\d{2}(?:\.\d)?)\s*(?:"|”|''|pulgadas|inch)/i);
  const pantalla = pantM ? pantM[1] + '"' : '';
  const ramM = t.match(/\b(\d{1,3})\s?gb\s*(?:ram|ddr\d\w*|lpddr\d\w*|memory|memoria)\b/i);
  const gbs = (t.match(/\b\d+\s?(?:gb|tb)\b/gi) || []).map(x => parseInt(x, 10) * (/tb/i.test(x) ? 1024 : 1));
  const ram = ramM ? Number(ramM[1]) : (gbs.length >= 2 ? Math.min.apply(null, gbs) : null);
  const almacenamiento = gbs.length ? Math.max.apply(null, gbs) : null;
  const tactil = /touch/i.test(t);
  // Color: el último que aparezca, sin confundir "Pentium Silver" con un color
  const colores = t.replace(/\b(pentium|celeron)\s+(silver|gold)\b/gi, ' ')
    .match(/\b((?:obsidian|carbon|natural|space|midnight|platinum|mineral|jet|cool|eclipse|abyss|moonlight|shale|graphite|steel)\s+)?(black|silver|gray|grey|blue|white|gold|green|red|pink|negro|plata|gris|azul|blanco)\b/gi) || [];
  const colM = colores.length ? [colores[colores.length - 1]] : null;
  const color = colM ? colM[0].split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ') : '';

  // Modelo: hasta el primer separador o el primer dato técnico, sin palabras de relleno
  let modelo = t.split(/\s+[-–|]\s+|,\s*|\s\|\s/)[0];
  const corte = modelo.search(/\b(intel|amd|ryzen|core\b|pentium|celeron|snapdragon|\d+\s?(?:gb|tb)\b|windows)/i);
  if (corte > 0) modelo = modelo.slice(0, corte);
  else if (corte === 0) modelo = '';
  modelo = modelo
    .replace(/\(\d{4}\)/g, ' ')
    .replace(/\b(ai|gaming|laptop|notebook|touchscreen|convertible|display|ips|oled|wuxga|fhd\+?|qhd\+?|uhd|2k|4k|hd|\d{2,3}\s?hz|\d+:\d+)\b/gi, ' ')
    .replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').replace(/[\s\-–|,:]+$/, '').trim();
  if (!/[a-z]/i.test(modelo.replace(/["”]/g, ''))) {
    // Sin nombre de línea (ej. "Dell 15.6" Laptop"): se usa el código del fabricante o el tamaño
    const cod = t.match(/\b([A-Z]{1,4}\d{3,5}[A-Z]{0,3})(?:-[A-Z0-9]+)*\b/);
    modelo = cod && !/^(RTX|GTX)/i.test(cod[1]) ? cod[1] : 'Notebook' + (pantalla ? ' ' + pantalla : '');
  }
  modelo = modelo.split(' ').map(w => /\d/.test(w) || w.length <= 3 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

  const detalle = [cpu, gpu, ram ? ram + 'GB RAM' : '', pantalla && modelo.indexOf(pantalla) === -1 ? pantalla : '', tactil ? 'Táctil' : '']
    .filter(Boolean).join(' · ');
  return { marca: marca, modelo: modelo, detalle: detalle, capacidad: almacenamiento, color: color };
}

/* ---------- Listados copiados de planillas y productos Apple con especificaciones ---------- */

/** Quita las comillas que agrega Excel/Sheets al copiar: "IPAD AIR 11"" 128" -> IPAD AIR 11" 128 */
function limpiarCelda(raw) {
  let s = String(raw || '');
  if (!/^\s*"/.test(s) && s.indexOf('""') === -1) return s;
  return s.replace(/^\s*"\s*/, '').replace(/"\s*(\t|$)/, ' $1').replace(/""/g, '"');
}

/** Precio sin símbolo: "46MM<TAB>485", "M6 14” 16GB 1 TB 2350" (4+ cifras al final). */
function buscarPrecioSinSimbolo(raw) {
  const s = limpiarCelda(raw);
  let m = s.match(/\t\s*(\d{1,3}(?:[.,]\d{3})+|\d{2,6})\s*$/);
  if (!m) m = s.match(/\*\s*(\d{1,2}[.,]\d{3}|\d{3,5})\s*\*[\s🔥!]*$/);   // "256GB Black *1410*"
  if (!m) m = s.match(/[a-z"”\s]\s(\d{1,2}[.,]\d{3}|\d{4,5})\s*$/i);
  if (!m) return null;
  const idx = s.lastIndexOf(m[1]);
  const antes = limpiarInvisibles(s.slice(0, idx));
  const precio = numerosEnTexto(m[1])[0];
  if (!(precio >= 20) || !/[a-z]/i.test(antes)) return null;
  return { precio: precio, antes: antes, despues: '' };
}

const PARTE_FABRICANTE = /\b(?:[A-Z0-9]{4,}LL\/A|[A-Z0-9]{5,}\/A|Z(?=[0-9A-Z]{8}\b)(?=(?:[A-Z]*\d){3})[0-9A-Z]{8})\b/gi;
const MODO_SPEC = /\b(ipad|macbook|imac|mac ?mini|mac ?studio|mac ?neo|mac ?pro|watch)\b/i;
const PRODUCTO_EN_LINEA = /\b(iphone|ipad|macbook|imac|mac|watch|airpods?|airtag|pencil|magic|studio display|quest|galaxy|pixel|redmi|poco|moto|ps5|nintendo|switch|jbl)\b/i;
const ACCESORIO_TITULO = /\b(magic keyboard|magic mouse|magic trackpad|pencils?|fundas?|cases?|cargador(?:es)?|cables?|templados?|vidrios?)\b/i;

/** Saca de un texto todo lo que es especificación, para quedarse con el nombre del producto. */
function quitarEspecificaciones(s) {
  return String(s || '').replace(PARTE_FABRICANTE, ' ')
    .replace(/\bchip\b/gi, ' ')
    .replace(/\bM\d+(?:\s?(?:pro|max|ultra))*\b/gi, ' ')
    .replace(/\+?\s?\b5g\b|\bcell(?:ular)?\b|\blte\b|\bwi-?fi\b/gi, ' ')
    .replace(/\b\d+\s?(?:gb|tb)\b\.?/gi, ' ')
    .replace(/\b\d{1,2}c(?:\s?-\s?\d{1,2}c)?\b\.?/gi, ' ')
    .replace(/\b\d{2}\s?mm\b/gi, ' ')
    .replace(/\b(touch|nano|y|and|with)\b|w\//gi, ' ')
    .replace(/(^|\s)[+.](?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

function nombreChip(m) {
  if (!m) return '';
  const base = m.match(/M\d+/i)[0].toUpperCase();
  const t = m.toLowerCase();
  return base + (/\bmax\b/.test(t) ? ' Max' : /\bultra\b/.test(t) ? ' Ultra' : /\bpro\b/.test(t) ? ' Pro' : '');
}

/**
 * iPad / Mac / Apple Watch: el producto sale de la línea (si lo trae) o del título de la sección,
 * y de la línea salen chip, núcleos, RAM, almacenamiento, tamaño de caja y conectividad.
 */
function parsearEspecificaciones(textoLinea, titulo) {
  const linea = String(textoLinea || '').replace(PARTE_FABRICANTE, ' ')
    .replace(/\(?\b(\d{1,3})\s?[\/+]\s?(\d+)\s?(gb|tb)\b\)?/gi, '$1GB $2$3')   // "8/256GB", "(16+512GB)" -> "8GB 256GB"
    .replace(/\s+/g, ' ').trim();
  const tituloLimpio = String(titulo || '').replace(/[*]/g, ' ').replace(/\s+/g, ' ').trim();
  const lineaTieneProducto = MODO_SPEC.test(linea);
  const baseTexto = lineaTieneProducto ? linea : tituloLimpio;
  let base = quitarEspecificaciones(baseTexto)
    .replace(/\b(64|128|256|512|1024|2048)\b(?!["”])/g, ' ').replace(/\s+/g, ' ').replace(/[\s.]+$/, '').trim();
  if (!base) return null;

  // Chip: el de la línea si dice Pro/Max/Ultra; si no, el del título (si es el mismo número o la línea no trae)
  const chipLinea = (linea.match(/\bM\d+(?:\s?(?:pro|max|ultra))*\b/i) || [''])[0];
  const chipTitulo = (tituloLimpio.match(/\bM\d+(?:\s?(?:pro|max|ultra))*\b/i) || [''])[0];
  let chip = '';
  if (chipLinea && (/pro|max|ultra/i.test(chipLinea) || !chipTitulo || nombreChip(chipTitulo).split(' ')[0] !== nombreChip(chipLinea))) chip = nombreChip(chipLinea);
  else if (chipTitulo) chip = nombreChip(chipTitulo);

  // Almacenamiento y RAM
  const conUnidad = [];
  (linea.match(/\b\d+\s?(?:gb|tb)\b/gi) || []).forEach(x => conUnidad.push({ v: parseInt(x, 10) * (/tb/i.test(x) ? 1024 : 1), tb: /tb/i.test(x) }));
  const sueltos = (linea.replace(/\b\d+\s?(?:gb|tb)\b/gi, ' ').replace(/\b\d{1,2}c\b/gi, ' ').replace(/\b\d{2}\s?mm\b/gi, ' ')
    .match(/(?:^|\s)(\d{1,4})(?=\s|$)/g) || []).map(x => Number(x.trim()));
  const candidatos = conUnidad.filter(x => x.tb || x.v >= 128).map(x => x.v)
    .concat(sueltos.filter(n => [64, 128, 256, 512].indexOf(n) !== -1 && !lineaTieneProducto || (lineaTieneProducto && [64, 128, 256, 512].indexOf(n) !== -1 && new RegExp('\\b' + n + '\\b(?!["”])').test(linea))));
  const capacidad = candidatos.length ? Math.max.apply(null, candidatos) : null;
  let ram = conUnidad.filter(x => !x.tb && x.v <= 192 && x.v !== capacidad).map(x => x.v)[0] || null;
  if (!ram && /mac|imac/i.test(baseTexto + ' ' + tituloLimpio)) {
    ram = sueltos.filter(n => [8, 16, 18, 24, 32, 36, 48, 64, 96, 128, 192].indexOf(n) !== -1 && n !== capacidad)[0] || null;
  }

  const nucleos = (linea.match(/\b\d{1,2}c(?:\s?-\s?\d{1,2}c)?\b/i) || [''])[0].toUpperCase().replace(/\s/g, '');
  const caja = (linea.match(/\b(\d{2})\s?mm\b/i) || [])[1];
  const celular = /\+?\s?\b5g\b|\bcell(?:ular)?\b|\blte\b/i.test(linea + ' ' + tituloLimpio);
  const tactil = /\btouch\b/i.test(linea + ' ' + tituloLimpio) && !/touch id/i.test(linea);
  const nano = /\bnano\b/i.test(linea);

  // Lo que sobra de la línea (malla, edición...) cuando el producto viene del título
  let modelo = base;
  let extras = '';
  if (!lineaTieneProducto) {
    const palabrasTitulo = normalizar(tituloLimpio).split(' ');
    let sobra = quitarEspecificaciones(linea).split(' ')
      .filter(w => w && palabrasTitulo.indexOf(normalizar(w)) === -1 && !/^\d{3,4}$/.test(w) && [String(ram)].indexOf(w) === -1 && !/^["”]$/.test(w))
      .filter(w => !/^\d{2}(?:[.,]\d)?["”]$/.test(w));
    // "ULTRA 4 OCEAN BAND" bajo "WATCH ULTRA" -> modelo "Watch Ultra 4"
    if (sobra.length && /^\d{1,2}$/.test(sobra[0]) && Number(sobra[0]) !== ram) { modelo += ' ' + sobra[0]; sobra = sobra.slice(1); }
    sobra = sobra.filter(w => !/^\d+$/.test(w));
    extras = sobra.join(' ');
  }
  modelo = nombreProlijo(modelo.replace(/\.$/, ''));
  if (/^watch\b/i.test(modelo)) modelo = 'Apple ' + modelo;
  if (!modelo || modelo.length > 40) return null;

  const detalle = [chip, nucleos, ram ? ram + 'GB RAM' : '', caja ? caja + 'mm' : '', celular ? 'Cellular' : '',
    tactil ? 'Táctil' : '', nano ? 'Nano-texture' : '', extras ? nombreProlijo(extras) : ''].filter(Boolean).join(' · ');
  return { modelo: modelo, capacidad: capacidad, detalle: detalle, desdeTitulo: !lineaTieneProducto };
}

function parsearListado(texto, tipo) {
  const lineas = String(texto).split(/\r?\n/);
  const items = [];
  const consumidas = {};   // nro de línea -> true (producto, colores o encabezado)
  const paraIA = [];       // nros de línea que el lector no pudo interpretar con seguridad
  let marcaEncabezado = '';
  let prefijoEncabezado = '';  // "*IPHONE NEW*" -> los modelos "15", "16 Pro" son "iPhone 15", "iPhone 16 Pro"
  let notaEncabezado = '';     // "*SELLADOS*" -> estado "Sellado"
  let garantia = '';
  let ultimoEncabezado = '';
  let productoEncabezado = '';  // "*MACBOOK PRO CHIP M5 PRO 14*": las líneas de abajo son variantes de ese producto
  let encabezadoCrudo = '';
  let repuestoEncabezado = '';  // "*Baterias Ampsentrix*": "iPhone XS $9" es una batería, no un iPhone

  for (let i = 0; i < lineas.length; i++) {
    const nro = i + 1;
    let raw = lineas[i];
    let linea = limpiarInvisibles(limpiarCelda(raw));
    if (!linea) continue;
    let precio = buscarPrecio(linea) || buscarPrecioSinSimbolo(raw);

    // Línea partida en dos ("M5 PRO 18C-20C 48GB" + "1TB Z1UD0007W  $3,400"): se unen
    if (!precio && /\d\s?(gb|tb)\b/i.test(linea) && !/^[*►▶#]/.test(linea)) {
      let k = i + 1;
      while (k < lineas.length && !limpiarInvisibles(lineas[k])) k++;
      if (k < lineas.length) {
        const sig = limpiarInvisibles(limpiarCelda(lineas[k]));
        const precioSig = buscarPrecio(sig) || buscarPrecioSinSimbolo(lineas[k]);
        if (precioSig && /^\d/.test(sig)) {
          precio = { precio: precioSig.precio, antes: linea + ' ' + precioSig.antes, despues: precioSig.despues };
          raw = lineas[i] + '\n' + lineas[k];
          linea = linea + ' ' + sig;
          consumidas[k + 1] = true;
          i = k;
        }
      }
    }

    if (!precio) {
      // ¿Encabezado de sección? (► *SAMSUNG - GTIA 3 MESES*)
      const n = normalizar(linea);
      const prefijo = /\biphone\b/.test(n) ? 'iPhone' : /\bipad\b/.test(n) ? 'iPad' : /\bmacbook\b/.test(n) ? 'MacBook' :
        /\bgalaxy\b/.test(n) ? 'Galaxy' : /\bpixel\b/.test(n) ? 'Pixel' : '';
      const palabras = n.replace(/[^a-z0-9 ]/g, ' ').split(' ');
      let marcaLinea = '';
      palabras.forEach(p => { if (MARCAS_CONOCIDAS[p] && !marcaLinea) marcaLinea = MARCAS_CONOCIDAS[p]; });
      const sinEmoji = linea.replace(/^[^\p{L}\p{N}*"]+/u, '');
      const esViñeta = /^[•▪◦·\-]/.test(linea) || /^▪/.test(linea);
      let esTitulo = /^[►▶*#📱]/.test(linea) || /^\*.*\*/.test(linea) || /^\*[^*]+\*[^\p{L}\p{N}]*$/u.test(sinEmoji) ||
        (!esViñeta && (prefijo || marcaLinea) && !pareceProducto(linea) && linea.length <= 60);
      // Un renglón con capacidad o con algo que parece un precio NO es un título: se lo lee (o lo lee la IA)
      if (esTitulo && ((esViñeta && pareceProducto(linea)) || tieneNumeroDePrecio(linea))) esTitulo = false;
      if (/\bsellad/.test(n)) notaEncabezado = 'Sellado';
      else if (esTitulo && /\b(usad|tester|cpo|reacondicionad)/.test(n)) notaEncabezado = '';
      // Títulos que son avisos ("*LLEVANDO 5 O MAS -5$*"): no cambian la sección
      if (esTitulo && /\b(llevando|descuento|promo|oferta|consult|precio)/.test(n)) { consumidas[nro] = true; continue; }
      if (esTitulo) {
        consumidas[nro] = true;
        ultimoEncabezado = lineas[i];
        const tituloProducto = /\b(ipad|macbook|imac|mac|watch|magic|pencils?|airpods?|studio display|quest|iphone|galaxy|pixel)\b/.test(n);
        productoEncabezado = tituloProducto ? linea : '';
        encabezadoCrudo = tituloProducto ? lineas[i] : '';
        marcaEncabezado = marcaLinea || (prefijo === 'Galaxy' ? 'Samsung' : prefijo === 'Pixel' ? 'Google' : prefijo ? 'Apple' : '');
        prefijoEncabezado = prefijo;
        repuestoEncabezado = seccionRepuesto(linea);
        garantia = textoGarantia(linea);
        continue;
      }
      if (textoGarantia(linea)) { garantia = textoGarantia(linea); consumidas[nro] = true; continue; }
      // Parece un equipo o tiene un número con pinta de precio: nunca se descarta sin leer
      if (pareceProducto(linea) || tieneNumeroDePrecio(linea)) paraIA.push(nro);
      else consumidas[nro] = true;                 // horarios, formas de pago, saludos...
      continue;
    }

    // Computadoras Windows: línea larga con procesador, placa de video, etc.
    if (esComputadora(linea)) {
      const pc = parsearComputadora(precio.antes, marcaEncabezado);
      if (pc.modelo && pc.capacidad) {
        consumidas[nro] = true;
        items.push({
          linea: raw, contexto: '', marca: pc.marca, modelo: pc.modelo, capacidad_gb: pc.capacidad,
          color: pc.color, bateria: null, estado: notaEncabezado && tipo !== 'Usado' ? notaEncabezado : '',
          precio: precio.precio, cantidad: 1, tipo: tipo === 'Mixto' ? null : tipo, categoria: 'Notebooks', detalle: pc.detalle
        });
        continue;
      }
    }

    // Batería / calidad / notas entre paréntesis
    const par = leerParentesis(linea);
    let sinParentesis = linea;
    par.grupos.forEach(g => { sinParentesis = sinParentesis.split(g).join(' '); });
    // Batería suelta fuera de paréntesis (ej. "128 midnight 🔋89% 10/10 $420"): mejor que la lea la IA
    if (/%|🔋|\bbat\w*\.?\s*:?\s*\d/i.test(sinParentesis)) { paraIA.push(nro); continue; }
    let antes = limpiarInvisibles(buscarPrecio(sinParentesis) ? buscarPrecio(sinParentesis).antes : precio.antes)
      .replace(/^[^a-z0-9(]+/i, '').replace(/[\s\-–:·|*]+$/, '');
    antes = antes.replace(/[.\s]+$/, '');
    if (!/[a-z]/i.test(antes)) { paraIA.push(nro); continue; }

    let ram = '';
    let capacidad = null;
    let resto = '';
    let marca = '';
    let modelo = '';
    let chip = '';
    let detalleItem = '';
    let contextoItem = '';
    let especial = false;

    // Accesorio cuyo tipo está en el título: "IPAD AIR M4 11" bajo "*MAGIC KEYBOARD*"
    const accTitulo = productoEncabezado.match(ACCESORIO_TITULO);
    if (accTitulo && !new RegExp('\\b' + accTitulo[0].replace(/(es|s)$/i, ''), 'i').test(antes)) {
      const tipoAcc = nombreProlijo(accTitulo[0].replace(/(es|s)$/i, '').replace(/^cas$/i, 'case'));
      modelo = tipoAcc + ' para ' + nombreProlijo(antes.replace(PARTE_FABRICANTE, ' ').replace(/\s+/g, ' ').trim());
      marca = /magic|pencil/i.test(tipoAcc) ? 'Apple' : marcaEncabezado;
      contextoItem = encabezadoCrudo;
      especial = true;
    } else if (MODO_SPEC.test(antes) || (!PRODUCTO_EN_LINEA.test(antes) && productoEncabezado && MODO_SPEC.test(productoEncabezado))) {
      // iPad / Mac / Watch con especificaciones
      const sp = parsearEspecificaciones(antes, productoEncabezado);
      if (!sp) { paraIA.push(nro); continue; }
      modelo = sp.modelo; capacidad = sp.capacidad; detalleItem = sp.detalle; marca = 'Apple';
      contextoItem = productoEncabezado ? encabezadoCrudo : '';
      especial = true;
    }

    if (!especial) {
    // Capacidad: "4/128GB", "12/1TB", "(4+8GB)+128GB", "256GB", "2TB"
    const cap = antes.match(/\(?(\d+(?:\s?\+\s?\d+)?)\s?(?:gb)?\)?\s?[\/+]\s?(\d+)\s?(gb|tb)\b|(\d+)\s?(gb|tb)\b/i);
    const todasGb = (antes.match(/\b\d+\s?(?:gb|tb)\b/gi) || []).map(x => parseInt(x, 10) * (/tb/i.test(x) ? 1024 : 1));
    if (cap && !cap[2] && todasGb.length >= 2) {
      // "16gb 512gb": la menor es la RAM y la mayor el almacenamiento
      ram = Math.min.apply(null, todasGb) + 'GB RAM';
      capacidad = Math.max.apply(null, todasGb);
      const ultimo = antes.match(/^(.*)\b\d+\s?(?:gb|tb)\b/i);
      resto = antes.slice(ultimo[0].length).trim();
      antes = antes.slice(0, cap.index).trim();
    } else if (cap) {
      if (cap[2]) {
        ram = cap[1].replace(/\s/g, '') + 'GB RAM';
        capacidad = Number(cap[2]) * (cap[3].toLowerCase() === 'tb' ? 1024 : 1);
      } else {
        capacidad = Number(cap[4]) * (cap[5].toLowerCase() === 'tb' ? 1024 : 1);
      }
      resto = antes.slice(cap.index + cap[0].length).trim();
      antes = antes.slice(0, cap.index).trim();
    } else {
      // Capacidad sin "GB" al final del modelo: "iPhone 14 Pro 256", "Galaxy S24 8/256"
      const suelta = antes.match(/(?:\s(\d{1,2})\s?\/)?\s?\b(16|32|64|128|256|512)$/);
      // Solo si antes ya está el número del modelo: "iPhone 16" NO es un iPhone de 16GB
      if (suelta && /[a-z]/i.test(antes.slice(0, suelta.index)) && /\d/.test(antes.slice(0, suelta.index))) {
        if (suelta[1]) ram = suelta[1] + 'GB RAM';
        capacidad = Number(suelta[2]);
        antes = antes.slice(0, suelta.index).trim();
      }
    }
    if (!/[a-z]/i.test(antes) && prefijoEncabezado && /^\d/.test(antes)) antes = prefijoEncabezado + ' ' + antes;
    if (!/[a-z]/i.test(antes)) { paraIA.push(nro); continue; }

    // Códigos de fabricante de Samsung (SM-S938B...) fuera; color y "5G" que quedaron después de la capacidad
    resto = resto.replace(/\bSM-[A-Z0-9]{4,}\b/gi, ' ').replace(PARTE_FABRICANTE, ' ').replace(/\s+/g, ' ').trim();
    if (/^[45]g\b/i.test(resto)) { antes += ' ' + resto.slice(0, 2).toUpperCase(); resto = resto.slice(2).trim(); }
    if (resto && esSoloColores(resto) && !par.colores.length) { par.colores.push(nombreProlijo(resto)); resto = ''; }

    // Marca y modelo
    if (prefijoEncabezado && /^\d/.test(antes)) antes = prefijoEncabezado + ' ' + antes;
    antes = antes.replace(PARTE_FABRICANTE, ' ').replace(/\bSM-[A-Z0-9]{4,}\b/gi, ' ').replace(/\s+/g, ' ').trim();
    let palabras = antes.split(' ');
    const primera = normalizar(palabras[0]).replace(/[^a-z0-9]/g, '');
    if (MARCAS_CONOCIDAS[primera]) { marca = MARCAS_CONOCIDAS[primera]; palabras = palabras.slice(1); }
    else if (PALABRAS_APPLE[primera]) marca = 'Apple';
    else marca = marcaEncabezado;
    if (!marca) {
      // Marca por la línea del modelo cuando no está escrita
      const t = normalizar(antes);
      marca = /\bpixel\b/.test(t) ? 'Google' : /\bgalaxy\b/.test(t) ? 'Samsung' : /\b(redmi|poco)\b/.test(t) ? 'Xiaomi' :
        /\b(moto|razr)\b/.test(t) ? 'Motorola' : /\b(iphone|ipad|macbook|imac|airpods)\b/.test(t) ? 'Apple' : '';
    }
    // Chip de Mac/iPad (M3, M2 Pro) va al detalle, no al modelo
    let textoModelo = palabras.join(' ');
    const mChip = textoModelo.match(/\bM\d+(?:\s?(?:pro|max|ultra))?\b/i);
    if (mChip && /\b(macbook|imac|mac|ipad)\b/i.test(textoModelo)) {
      chip = mChip[0].toUpperCase().replace(/\s?(PRO|MAX|ULTRA)$/, (x, s) => ' ' + s.charAt(0) + s.slice(1).toLowerCase());
      textoModelo = textoModelo.replace(mChip[0], ' ').replace(/\s+/g, ' ').trim();
    }
    if (/studio display/i.test(textoModelo)) {
      // Descripción larga de monitor: nombre corto + lo importante
      const pulg = (textoModelo.match(/\b(\d{2})\s?["”]/) || [])[1];
      textoModelo = 'Studio Display' + (/\bxdr\b/i.test(textoModelo) ? ' XDR' : '') + (pulg ? ' ' + pulg + '"' : '');
      if (/\bnano/i.test(antes)) resto = 'Nano-texture';
      marca = 'Apple';
    }
    modelo = nombreProlijo(textoModelo);
    if (marca === 'Xiaomi' && /^Note\b/.test(modelo)) modelo = 'Redmi ' + modelo;
    if (!marca && /^(Pencil|Magic|AirTag)\b/.test(modelo)) marca = 'Apple';
    if (!modelo) { paraIA.push(nro); continue; }
    if (modelo.length > 80) { paraIA.push(nro); continue; } // descripción muy larga: mejor que la lea la IA
    // Color escrito al final del nombre ("Magic Keyboard ... White"), si no vino en otro lado
    const colorFinal = modelo.match(/\s(white|black|silver|blue|pink|green|yellow|purple|red|gold|gray|grey|midnight|starlight|blanco|negro|plata|azul|rosa|verde)$/i);
    if (colorFinal && !par.colores.length) { modelo = modelo.slice(0, colorFinal.index).trim(); par.colores.push(nombreProlijo(colorFinal[1])); }
    detalleItem = [chip, ram, nombreProlijo(resto)].filter(Boolean).join(' · ');
    } // fin del camino normal

    // Notas después del precio (*S/CARG*) y garantía del encabezado van al estado
    const notas = [];
    const ast = precio.despues.match(/\*([^*]+)\*/g) || [];
    ast.forEach(a => {
      const t = a.replace(/\*/g, '').trim();
      notas.push(/^s\/?\s?carg/i.test(t) ? 'Sin cargador' : nombreProlijo(t));
    });
    if (notaEncabezado && tipo !== 'Usado') notas.push(notaEncabezado);
    if (par.calidad) notas.push('Calidad ' + par.calidad);
    par.notas.forEach(n => notas.push(n));

    // Colores: en la misma línea no; en las líneas siguientes sin números
    let colores = [];
    let j = par.colores.length ? lineas.length : i + 1; // si ya vinieron entre paréntesis, no se buscan abajo
    while (j < lineas.length) {
      const sig = limpiarInvisibles(lineas[j]);
      if (!sig) { j++; if (colores.length) break; continue; }
      if (buscarPrecio(sig) || !esLineaDeColores(sig) || /^[►▶•*#]/.test(sig)) break;
      sig.split(/\s+\/\s+|,\s*/).map(c => nombreProlijo(c.trim())).filter(Boolean).forEach(c => colores.push(c));
      consumidas[j + 1] = true;
      j++;
      break; // los colores van en una sola línea
    }
    if (!colores.length && par.colores.length) colores = par.colores;
    if (!colores.length) colores = [''];

    let tipoItem = tipo;
    if (tipo === 'Mixto') {
      const t = normalizar(linea + ' ' + ultimoEncabezado);
      tipoItem = /\b(usad|tester|cpo|reacondicionad|seminuevo)/.test(t) || par.bateria !== null ? 'Usado' : (/\b(nuevo|new|sellado)/.test(t) ? 'Nuevo' : null);
    }

    // Sección de repuestos: "iPhone XS" bajo "*Baterias*" es "Batería para iPhone XS" (accesorio)
    if (repuestoEncabezado && !new RegExp('^' + repuestoEncabezado.slice(0, 5), 'i').test(normalizar(modelo))) {
      modelo = repuestoEncabezado + ' para ' + modelo; contextoItem = ultimoEncabezado; marca = marca || '';
    }
    // Si el "modelo" son solo colores o no se reconoce de qué producto es, que lo lea la IA con el contexto
    if (esSoloColores(modelo) || (!/\d/.test(modelo) && !categoriaPorReglas(marca, modelo) && !/^(Pencil|Magic|AirTag|Battery|Bater)/i.test(modelo))) {
      paraIA.push(nro); continue;
    }
    consumidas[nro] = true;
    colores.forEach(color => items.push({
      linea: raw, contexto: contextoItem, marca: marca, modelo: modelo,
      capacidad_gb: capacidad, color: color, bateria: par.bateria, estado: notas.join(' · '),
      precio: precio.precio, cantidad: 1, tipo: tipoItem, categoria: '',
      detalle: detalleItem
    }));
  }
  return { items: items, paraIA: paraIA, consumidas: consumidas };
}

/* =================== ACCIONES =================== */

function interpretarListado(texto, tipo) {
  if (!texto || !String(texto).trim()) return { ok: false, error: 'El listado está vacío' };
  if (['Nuevo', 'Usado', 'Mixto'].indexOf(tipo) === -1) return { ok: false, error: 'Falta indicar si son nuevos o usados' };
  // 1) Lector propio: instantáneo y exacto para listados prolijos
  const propio = parsearListado(texto, tipo);
  // 2) La IA solo lee lo que el lector propio no pudo (si no queda nada, no se la llama)
  let lecturas = [[], []];
  if (propio.paraIA.length) lecturas = pedirDosLecturasIA(texto, tipo, propio.paraIA);
  const resultado = verificarYComparar(texto, tipo, propio.items.concat(lecturas[0]), propio.items.concat(lecturas[1]),
    leerStock(), leerConfig(), propio.consumidas);
  resultado.leidasPorIA = propio.paraIA.length;
  return resultado;
}

function aplicarCarga(items, idsSinStock) {
  const candado = LockService.getScriptLock();
  candado.waitLock(20000);
  try {
    const config = leerConfig();
    const ss = libro();
    const hoja = ss.getSheetByName(HOJA_STOCK);
    const historial = ss.getSheetByName(HOJA_HISTORIAL);
    asegurarEncabezados(hoja);
    const ahora = new Date();
    const filas = hoja.getLastRow() > 1
      ? hoja.getRange(2, 1, hoja.getLastRow() - 1, COLUMNAS.length).getValues() : [];
    const col = nombre => COLUMNAS.indexOf(nombre);
    const filaPorClave = {};
    const filaPorId = {};
    filas.forEach((fila, i) => {
      const equipo = {};
      COLUMNAS.forEach((c, k) => { equipo[c] = fila[k]; });
      const clave = claveEquipo(equipo);
      fila[col('clave')] = clave;
      filaPorId[fila[col('id')]] = i;
      // Si hay repetidos (por cargas anteriores), se usa el que está en stock
      const previo = filaPorClave[clave];
      if (previo === undefined || (filas[previo][col('disponible')] !== 'SI' && fila[col('disponible')] === 'SI')) filaPorClave[clave] = i;
    });

    const nuevas = [];
    const registros = [];
    let altas = 0, actualizados = 0, bajas = 0;

    (items || []).forEach(entrada => {
      // Se vuelve a calcular todo en el servidor: no se confía en lo que manda el navegador.
      const item = {
        tipo: entrada.tipo, marca: limpiarTexto(entrada.marca), modelo: limpiarTexto(entrada.modelo),
        capacidad_gb: numeroONulo(entrada.capacidad_gb), color: limpiarTexto(entrada.color),
        bateria: numeroONulo(entrada.bateria), estado: limpiarTexto(entrada.estado),
        precio: numeroONulo(entrada.precio), cantidad: Math.max(1, Math.round(numeroONulo(entrada.cantidad) || 1)),
        linea: limpiarTexto(entrada.linea), detalle: limpiarTexto(entrada.detalle),
        precioVentaFijo: numeroONulo(entrada.precio_venta), imeis: listaImeis(entrada.imeis)
      };
      if (item.imeis.length > item.cantidad) item.cantidad = item.imeis.length;
      item.categoria = categoriaPorReglas(item.marca, item.modelo) ||
        (CATEGORIAS.indexOf(entrada.categoria) !== -1 ? entrada.categoria : 'Otros');
      if (!item.precio || !item.modelo || (item.tipo !== 'Nuevo' && item.tipo !== 'Usado')) return;
      if (esCalidadAMenos(item.linea)) return; // nunca se cargan equipos A-
      const clave = claveEquipo(item);
      const precioVenta = item.precioVentaFijo > 0 ? item.precioVentaFijo : calcularPrecioVenta(item.precio, margenPara(item.categoria, config), config.REDONDEO);
      const nombre = [item.modelo, item.detalle, item.capacidad_gb ? item.capacidad_gb + 'GB' : '', item.color].filter(Boolean).join(' ');

      if (filaPorClave[clave] !== undefined) {
        const fila = filas[filaPorClave[clave]];
        const anterior = Number(fila[col('precio_venta')]);
        fila[col('precio_proveedor')] = item.precio;
        fila[col('precio_venta')] = precioVenta;
        fila[col('cantidad')] = item.cantidad;
        fila[col('disponible')] = 'SI';
        fila[col('actualizado')] = ahora;
        fila[col('linea_original')] = item.linea;
        fila[col('categoria')] = item.categoria;
        fila[col('estado')] = limpiarEstado(item.estado);
        if (item.detalle) fila[col('detalle')] = item.detalle;
        if (item.imeis.length) {
          const juntos = unirImeis(listaImeis(fila[col('imeis')]), item.imeis);
          fila[col('imeis')] = juntos.join(', ');
          if (juntos.length > fila[col('cantidad')]) fila[col('cantidad')] = juntos.length;
        }
        actualizados++;
        if (anterior !== precioVenta) {
          registros.push([ahora, precioVenta > anterior ? 'Sube precio' : 'Baja precio', fila[col('id')], nombre, anterior, precioVenta, item.cantidad, item.linea]);
        }
      } else {
        const id = Utilities.getUuid().slice(0, 8);
        const fila = COLUMNAS.map(c => ({
          id: id, clave: clave, tipo: item.tipo, marca: item.marca, modelo: item.modelo,
          capacidad_gb: item.capacidad_gb === null ? '' : item.capacidad_gb, color: item.color,
          bateria: item.bateria === null ? '' : item.bateria, estado: limpiarEstado(item.estado),
          precio_proveedor: item.precio, precio_venta: precioVenta, cantidad: item.cantidad,
          disponible: 'SI', actualizado: ahora, linea_original: item.linea,
          categoria: item.categoria, detalle: item.detalle, imeis: item.imeis.join(', ')
        })[c]);
        filaPorClave[clave] = filas.length + nuevas.length;
        nuevas.push(fila);
        altas++;
        registros.push([ahora, 'Alta', id, nombre, '', precioVenta, item.cantidad, item.linea]);
      }
    });

    (idsSinStock || []).forEach(id => {
      const i = filaPorId[id];
      if (i === undefined) return;
      const fila = filas[i];
      fila[col('disponible')] = 'NO';
      fila[col('cantidad')] = 0;
      fila[col('actualizado')] = ahora;
      bajas++;
      registros.push([ahora, 'Sin stock', id, fila[col('modelo')], fila[col('precio_venta')], '', 0, 'No vino en el último listado']);
    });

    if (filas.length) hoja.getRange(2, 1, filas.length, COLUMNAS.length).setValues(filas.map(filaSinFormulas));
    if (nuevas.length) hoja.getRange(hoja.getLastRow() + 1, 1, nuevas.length, COLUMNAS.length).setValues(nuevas.map(filaSinFormulas));
    if (registros.length) historial.getRange(historial.getLastRow() + 1, 1, registros.length, 8).setValues(registros.map(filaSinFormulas));

    return { ok: true, altas: altas, actualizados: actualizados, bajas: bajas };
  } finally {
    candado.releaseLock();
  }
}

function editarEquipo(id, cambios, soloVenta) {
  const candado = LockService.getScriptLock();
  candado.waitLock(20000);
  try {
    const config = leerConfig();
    const hoja = libro().getSheetByName(HOJA_STOCK);
    const ids = hoja.getRange(2, 1, Math.max(hoja.getLastRow() - 1, 1), 1).getValues().map(f => f[0]);
    const i = ids.indexOf(id);
    if (i === -1) return { ok: false, error: 'No se encontró el equipo' };
    const rango = hoja.getRange(i + 2, 1, 1, COLUMNAS.length);
    const fila = rango.getValues()[0];
    const col = nombre => COLUMNAS.indexOf(nombre);
    const anterior = fila[col('precio_venta')];
    if (soloVenta) {   // empleado: solo puede vender (bajar stock), no sumar ni cambiar precios
      const actual = Math.round(Number(fila[col('cantidad')]) || 0);
      if (cambios.cantidad !== undefined && Math.round(Number(cambios.cantidad) || 0) > actual) return { ok: false, error: 'Solo el dueño puede sumar stock' };
      cambios = { cantidad: cambios.cantidad, venderImei: cambios.venderImei, motivo: String(cambios.motivo || 'Venta').slice(0, 40) + ' (' + USUARIO_ACTUAL.nombre + ')' };
      if (cambios.cantidad === undefined) delete cambios.cantidad;
      if (!cambios.venderImei) delete cambios.venderImei;
    }

    if (cambios.cantidad !== undefined) {
      const cant = Math.max(0, Math.round(Number(cambios.cantidad) || 0));
      fila[col('cantidad')] = cant;
      fila[col('disponible')] = cant > 0 ? 'SI' : 'NO';
    }
    if (cambios.disponible === 'SI' || cambios.disponible === 'NO') fila[col('disponible')] = cambios.disponible;
    if (cambios.categoria === 'Repuestos') fila[col('categoria')] = 'Repuestos';
    else if (cambios.categoria === 'auto') fila[col('categoria')] = categoriaPorReglas(fila[col('marca')], fila[col('modelo')]) || 'Otros';
    let detalleHistorial = '';
    if (cambios.imeis !== undefined) {
      const lista = listaImeis(cambios.imeis);
      const otros = {};
      hoja.getRange(2, col('imeis') + 1, Math.max(hoja.getLastRow() - 1, 1), 1).getValues().forEach((f, k) => {
        if (k !== i) listaImeis(f[0]).forEach(x => { otros[x] = true; });
      });
      const repetido = lista.filter(x => otros[x])[0];
      if (repetido) return { ok: false, error: 'El IMEI ' + repetido + ' ya está cargado en otro equipo' };
      fila[col('imeis')] = lista.join(', ');
      fila[col('cantidad')] = lista.length;
      fila[col('disponible')] = lista.length > 0 ? 'SI' : 'NO';
      detalleHistorial = lista.length + ' IMEI/serie';
    }
    if (cambios.venderImei) {
      const quitar = String(cambios.venderImei).replace(/\s/g, '').toUpperCase();
      const lista = listaImeis(fila[col('imeis')]);
      if (lista.indexOf(quitar) === -1) return { ok: false, error: 'Ese IMEI no está en este equipo' };
      const resto = lista.filter(x => x !== quitar);
      fila[col('imeis')] = resto.join(', ');
      const cant = Math.max(0, Math.round(Number(fila[col('cantidad')]) || 0) - 1);
      fila[col('cantidad')] = cant;
      fila[col('disponible')] = cant > 0 ? 'SI' : 'NO';
      detalleHistorial = 'IMEI ' + quitar;
    }
    if (cambios.precio_venta !== undefined && Number(cambios.precio_venta) > 0) {
      fila[col('precio_venta')] = Number(cambios.precio_venta);
    }
    if (cambios.precio_proveedor !== undefined && Number(cambios.precio_proveedor) > 0) {
      fila[col('precio_proveedor')] = Number(cambios.precio_proveedor);
      const categoriaFila = fila[col('categoria')] === 'Repuestos' ? 'Repuestos' : categoriaPorReglas(fila[col('marca')], fila[col('modelo')]) || fila[col('categoria')];
      fila[col('precio_venta')] = calcularPrecioVenta(Number(cambios.precio_proveedor), margenPara(categoriaFila, config), config.REDONDEO);
    }
    fila[col('actualizado')] = new Date();
    rango.setValues([fila]);
    libro().getSheetByName(HOJA_HISTORIAL).appendRow([
      new Date(), cambios.motivo || 'Edición manual', id, fila[col('modelo')], anterior,
      fila[col('precio_venta')], fila[col('cantidad')], detalleHistorial
    ]);
    return { ok: true };
  } finally {
    candado.releaseLock();
  }
}

// Para poder testear la lógica fuera de Google (Node). En Apps Script se ignora.
if (typeof module !== 'undefined') {
  module.exports = { leerMargen, calcularPrecioVenta, tiendaPublica, slugDe, negocioActivo, limpiarEstado, margenPara, gradoDe, modeloNormalizado, parsearListado, lineasParaPrompt, categoriaPorReglas, claveDetalle, esCalidadAMenos, leerJsonIA, numerosEnTexto, calcularPrecioVenta, claveEquipo, verificarYComparar, armarPromptIA, normalizar };
}


/* =================== TIENDANUBE (etapa 2) ===================
 * El negocio pega el ID de su tienda y un token de una aplicación propia con permiso de Productos.
 * El token queda en las Propiedades del script (nunca vuelve a la página).
 * La página arma los productos igual que el archivo "Para Tiendanube" (agrupados por modelo, variantes por
 * capacidad y color o batería) y los manda de a tandas; acá se crean o actualizan precio y stock.
 * Si la tienda está en pesos, se usa la cotización que carga el negocio.
 */
const TN_API = 'https://api.tiendanube.com/v1/';
const TN_AGENTE = 'Tu App de Negocio (hola@tuappdenegocio.com.ar)';
const HOJA_TN = 'Tiendanube';
const COLUMNAS_TN = ['clave', 'tnId', 'variantes', 'sincronizado', 'foto'];

function tnConf(slug) { try { return JSON.parse(baulLeer('TN_TEC_' + slug) || 'null'); } catch (e) { return null; } }
function tnGuardarConf(slug, c) {
  baulGuardar('TN_TEC_' + slug, c ? JSON.stringify(c) : null);
}
function tnEstado(slug) {
  const c = tnConf(slug);
  return c ? { conectada: true, tienda: c.tienda, nombre: c.nombre || '', url: c.url || '', cotizacion: c.cotizacion || 0, ultima: c.ultima || 0, resumen: c.resumen || '' } : { conectada: false };
}
function tnPedir(conf, metodo, ruta, cuerpo) {
  const op = { method: metodo, muteHttpExceptions: true, contentType: 'application/json',
    headers: { 'Authentication': 'bearer ' + conf.token, 'User-Agent': TN_AGENTE } };
  if (cuerpo) op.payload = JSON.stringify(cuerpo);
  for (let intento = 0; intento < 3; intento++) {
    const r = UrlFetchApp.fetch(TN_API + conf.tienda + ruta, op), cod = r.getResponseCode();
    if (cod === 429) { Utilities.sleep(2000 * (intento + 1)); continue; }
    let json = null; try { json = JSON.parse(r.getContentText() || 'null'); } catch (e) { /* sin cuerpo */ }
    if (cod === 401 || cod === 403) throw new Error('Tiendanube rechazó el token. Revisá que esté bien copiado y que la aplicación tenga permiso de Productos.');
    if (cod >= 400) throw new Error('Tiendanube respondió ' + cod + ': ' + ((json && (json.description || json.message)) || 'error'));
    Utilities.sleep(350);
    return json;
  }
  throw new Error('Tiendanube está recibiendo demasiados pedidos. Probá de nuevo en un minuto.');
}
function tnConectar(slug, d) {
  const tienda = String(d.tienda || '').replace(/\D/g, ''), token = String(d.token || '').trim();
  const cotizacion = Math.round(Number(d.cotizacion) * 100) / 100;
  if (!(cotizacion >= 0) || cotizacion > 1e7) throw new Error('La cotización no es válida');
  const previa = tnConf(slug);
  // cambiar solo la cotización: no hace falta volver a pegar el token
  if (!token && previa && (!tienda || tienda === previa.tienda)) { previa.cotizacion = cotizacion; tnGuardarConf(slug, previa); return tnEstado(slug); }
  if (!tienda || tienda.length > 12) throw new Error('Escribí el ID de tu tienda (solo números)');
  if (!/^[\w-]{20,200}$/.test(token)) throw new Error('El token no parece válido. Copialo completo desde Tiendanube.');
  const conf = { tienda: tienda, token: token, cotizacion: cotizacion };
  const info = tnPedir(conf, 'get', '/store');
  conf.nombre = info && info.name ? (info.name.es || Object.values(info.name)[0] || '') : '';
  conf.url = info && info.original_domain ? 'https://' + info.original_domain : '';
  tnGuardarConf(slug, conf);
  return tnEstado(slug);
}
function tnHoja() {
  const ss = libro();
  let hoja = ss.getSheetByName(HOJA_TN);
  if (!hoja) {
    hoja = ss.insertSheet(HOJA_TN);
    hoja.getRange(1, 1, 1, COLUMNAS_TN.length).setValues([COLUMNAS_TN]).setFontWeight('bold');
    hoja.setFrozenRows(1);
  }
  return hoja;
}
function tnLeerVinculos() {
  const hoja = tnHoja(), v = {};
  if (hoja.getLastRow() < 2) return v;
  hoja.getRange(2, 1, hoja.getLastRow() - 1, COLUMNAS_TN.length).getDisplayValues().forEach(f => {
    let mapa = {}; try { mapa = JSON.parse(f[2] || '{}'); } catch (e) {}
    let foto = null; try { foto = f[4] ? JSON.parse(f[4]) : null; } catch (e) {}
    if (f[0]) v[f[0]] = { tnId: f[1], variantes: mapa, sincronizado: Number(f[3]) || 0, foto: foto };
  });
  return v;
}
function tnGuardarVinculos(v) {
  const hoja = tnHoja();
  if (hoja.getLastRow() > 1) hoja.getRange(2, 1, hoja.getLastRow() - 1, COLUMNAS_TN.length).clearContent();
  const filas = Object.keys(v).map(k => [k, v[k].tnId, JSON.stringify(v[k].variantes || {}), String(v[k].sincronizado || ''), v[k].foto ? JSON.stringify(v[k].foto) : '']);
  if (filas.length) hoja.getRange(2, 1, filas.length, COLUMNAS_TN.length).setNumberFormat('@').setValues(filas.map(f => filaSinFormulas(f.map(String))));
}
function tnClaveVariante(valores) { return valores.map(v => String(v).trim().toLowerCase()).join('|'); }

/** Ordena y limpia lo que manda la página (nunca se confía en cantidades o precios raros). */
function tnLimpiarProducto(p, cotizacion) {
  const clave = String(p.clave || '').slice(0, 120);
  if (!clave) return null;
  const nombres = [];
  const vars = (Array.isArray(p.variantes) ? p.variantes : []).slice(0, 100).map(v => {
    const props = (Array.isArray(v.props) ? v.props : []).slice(0, 3).map(x => [limpiarTexto(x[0]).slice(0, 30), limpiarTexto(x[1]).slice(0, 60)]).filter(x => x[0] && x[1]);
    props.forEach(x => { if (nombres.indexOf(x[0]) === -1) nombres.push(x[0]); });
    let precio = Math.max(0, Number(v.precio) || 0); if (cotizacion > 0) precio = Math.ceil(precio * cotizacion);
    return { props: props, precio: Math.round(precio * 100) / 100, stock: Math.max(0, Math.min(100000, Math.floor(Number(v.stock) || 0))), sku: limpiarTexto(v.sku).slice(0, 40) };
  });
  // todas las variantes con las mismas propiedades; las repetidas suman stock
  const unicas = {};
  vars.forEach(v => {
    const valores = nombres.slice(0, 3).map(n => { const par = v.props.find(x => x[0] === n); return par ? par[1] : 'Único'; });
    const k = tnClaveVariante(valores);
    if (unicas[k]) unicas[k].stock += v.stock; else unicas[k] = { clave: k, valores: valores, precio: v.precio, stock: v.stock, sku: v.sku };
  });
  const imagen = /^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]{10,200}$/.test(String(p.imagen || '')) || /^https:\/\/drive\.google\.com\//.test(String(p.imagen || '')) ? String(p.imagen) : '';
  const categoria = String(limpiarTexto(p.categoria) || '').split('>').map(x => x.trim().slice(0, 60)).filter(Boolean).slice(0, 3);
  return { clave: clave, imagen: imagen, categoria: categoria, nombre: limpiarTexto(p.nombre).slice(0, 120) || 'Producto', descripcion: limpiarTexto(p.descripcion).slice(0, 500), marca: limpiarTexto(p.marca).slice(0, 60),
    atributos: nombres.slice(0, 3).map(n => ({ es: n })), variantes: Object.values(unicas) };
}

/**
 * Categoría de Tiendanube para una ruta ["Android", "Samsung", "Usados"]: usa la que ya existe (mismo nombre y mismo padre)
 * o la crea. Recuerda los ids en conf.categorias para no volver a pedirlas. Devuelve el id o '' si no se pudo.
 */
function tnCategoria(conf, ruta) {
  if (!ruta || !ruta.length) return '';
  conf.categorias = conf.categorias || {};
  const clave = ruta.map(x => normalizar(x)).join(' > ');
  if (conf.categorias[clave]) return conf.categorias[clave];
  if (!conf._existentes) {
    conf._existentes = [];
    try {
      for (let pagina = 1; pagina <= 5; pagina++) {
        const lote = tnPedir(conf, 'get', '/categories?per_page=200&page=' + pagina) || [];
        conf._existentes = conf._existentes.concat(lote);
        if (lote.length < 200) break;
      }
    } catch (e) { if (!/ 404/.test(e.message)) throw e; }
  }
  let padre = 0, camino = [];
  for (let i = 0; i < ruta.length; i++) {
    camino.push(normalizar(ruta[i]));
    const k = camino.join(' > ');
    let id = conf.categorias[k];
    if (!id) {
      const ya = conf._existentes.find(c => Number(c.parent || 0) === Number(padre) && normalizar((c.name && (c.name.es || Object.values(c.name)[0])) || '') === normalizar(ruta[i]));
      if (ya) id = String(ya.id);
      else {
        const nueva = tnPedir(conf, 'post', '/categories', padre ? { name: { es: ruta[i] }, parent: Number(padre) } : { name: { es: ruta[i] } });
        id = String(nueva.id); conf._existentes.push(nueva);
      }
      conf.categorias[k] = id;
    }
    padre = id;
  }
  return padre ? String(padre) : '';
}

/** Foto del producto en Tiendanube: la sube si cambió (o si nunca se subió) y saca la anterior. */
function tnFoto(conf, tnId, url, previo) {
  previo = previo || {};
  if (!url || !/^https:\/\//.test(url) || url === previo.url) return previo.url ? previo : null;
  try {
    const img = tnPedir(conf, 'post', '/products/' + tnId + '/images', { src: url, position: 1 });
    if (previo.id) { try { tnPedir(conf, 'delete', '/products/' + tnId + '/images/' + previo.id); } catch (e) { /* ya no estaba */ } }
    return { url: url, id: String(img.id) };
  } catch (e) { return previo.url ? previo : null; }   // si Tiendanube no puede bajar la foto, se reintenta la próxima vez
}

/** productos: una tanda (máx. 40). todas: lista de claves con stock (solo en la última tanda) para dejar en 0 lo que ya no tenés. */
function tnSincronizar(slug, productos, todas) {
  const conf = tnConf(slug);
  if (!conf) throw new Error('Primero conectá tu Tiendanube');
  const inicio = Date.now(), vinculos = tnLeerVinculos();
  let hechas = 0, creadas = 0, sinStock = 0; const errores = [];
  const lista = productos.slice(0, 40).map(p => tnLimpiarProducto(p, Number(conf.cotizacion) || 0)).filter(Boolean);
  for (let i = 0; i < lista.length; i++) {
    if (Date.now() - inicio > 4.5 * 60 * 1000) break;   // Apps Script corta a los 6 minutos
    const a = lista[i], v = vinculos[a.clave];
    try {
      if (!a.variantes.length) { hechas++; continue; }
      let idCat = '';
      try { idCat = tnCategoria(conf, a.categoria); } catch (e) { if (/rechazó el token/.test(e.message)) throw e; errores.push('Categoría ' + a.categoria.join(' > ') + ': ' + e.message); }
      if (!v || !v.tnId) {
        const creado = tnPedir(conf, 'post', '/products', { name: { es: a.nombre }, description: { es: a.descripcion }, brand: a.marca || undefined,
          categories: idCat ? [Number(idCat)] : undefined,
          attributes: a.atributos.length ? a.atributos : undefined,
          variants: a.variantes.map(x => ({ values: a.atributos.length ? x.valores.map(val => ({ es: val })) : undefined, price: String(x.precio), stock: x.stock, stock_management: true, sku: x.sku || undefined })) });
        const mapa = {};
        (creado.variants || []).forEach(tv => { mapa[tnClaveVariante((tv.values || []).map(val => val.es || Object.values(val)[0]))] = String(tv.id); });
        vinculos[a.clave] = { tnId: String(creado.id), variantes: mapa, sincronizado: Date.now(), foto: tnFoto(conf, String(creado.id), a.imagen, null) };
        creadas++;
      } else {
        let actual;
        try { actual = tnPedir(conf, 'get', '/products/' + v.tnId); }
        catch (e) { if (/ 404/.test(e.message)) { delete vinculos[a.clave]; i--; continue; } throw e; }   // la borraron en Tiendanube: se vuelve a crear
        // suma la categoría si todavía no la tiene (las que el dueño puso a mano en Tiendanube se conservan)
        const cats = (actual.categories || []).map(c => Number(c.id || c));
        if (idCat && cats.indexOf(Number(idCat)) === -1) tnPedir(conf, 'put', '/products/' + v.tnId, { categories: cats.concat(Number(idCat)) });
        const existentes = {};
        (actual.variants || []).forEach(tv => { existentes[tnClaveVariante((tv.values || []).map(val => val.es || Object.values(val)[0]))] = tv; });
        const mapa = {};
        a.variantes.forEach(x => {
          const tv = existentes[x.clave];
          if (tv) {
            if (Number(tv.price) !== x.precio || Number(tv.stock) !== x.stock)
              tnPedir(conf, 'put', '/products/' + v.tnId + '/variants/' + tv.id, { price: String(x.precio), stock: x.stock, stock_management: true });
            mapa[x.clave] = String(tv.id); delete existentes[x.clave];
          } else {
            const nv = tnPedir(conf, 'post', '/products/' + v.tnId + '/variants', { values: x.valores.map(val => ({ es: val })), price: String(x.precio), stock: x.stock, stock_management: true });
            mapa[x.clave] = String(nv.id);
          }
        });
        Object.keys(existentes).forEach(k => { const tv = existentes[k]; if (Number(tv.stock) !== 0) tnPedir(conf, 'put', '/products/' + v.tnId + '/variants/' + tv.id, { stock: 0 }); });
        vinculos[a.clave] = { tnId: v.tnId, variantes: mapa, sincronizado: Date.now(), foto: tnFoto(conf, v.tnId, a.imagen, v.foto) };
      }
      hechas++;
    } catch (e) {
      errores.push(a.nombre + ': ' + e.message);
      if (/rechazó el token/.test(e.message)) break;
      hechas++;
    }
  }
  // última tanda: los productos que ya no tenés en stock quedan en 0 en Tiendanube (no se borran: guarda sus ventas)
  if (Array.isArray(todas)) {
    const conStock = {}; todas.forEach(k => { conStock[String(k)] = true; });
    Object.keys(vinculos).forEach(k => {
      if (conStock[k] || Date.now() - inicio > 5 * 60 * 1000) return;
      const v = vinculos[k];
      try {
        const actual = tnPedir(conf, 'get', '/products/' + v.tnId);
        (actual.variants || []).forEach(tv => { if (Number(tv.stock) !== 0) tnPedir(conf, 'put', '/products/' + v.tnId + '/variants/' + tv.id, { stock: 0 }); });
        sinStock++;
      } catch (e) { if (/ 404/.test(e.message)) delete vinculos[k]; else errores.push(e.message); }
    });
  }
  const candado = LockService.getScriptLock(); candado.waitLock(25000);
  try { tnGuardarVinculos(vinculos); } finally { candado.releaseLock(); }
  delete conf._existentes;
  conf.ultima = Date.now();
  conf.resumen = hechas + ' productos sincronizados' + (creadas ? ' (' + creadas + ' nuevos)' : '') + (sinStock ? ' · ' + sinStock + ' sin stock' : '') + (errores.length ? ' · ' + errores.length + ' con error' : '');
  tnGuardarConf(slug, conf);
  return { hechas: hechas, total: lista.length, creadas: creadas, sinStock: sinStock, errores: errores.slice(0, 10), tiendanube: tnEstado(slug) };
}

/* ═════════════════ FOTOS EN EL GOOGLE DRIVE DEL CLIENTE ═════════════════
 * El cliente autoriza UNA vez (ventana de Google, permiso drive.file: solo los archivos que crea la app).
 * Acá se guarda su permiso permanente (refresh token) en las Propiedades del script, nunca en la página,
 * y cada foto se sube desde el servidor a la carpeta "Tu App de Negocio – fotos" de SU Drive.
 * Requiere en Propiedades del script: GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET (cliente OAuth web).
 */
const DRV_CARPETA = 'Tu App de Negocio – fotos';
function drvConf(slug) { try { return JSON.parse(baulLeer('DRV_' + slug) || 'null'); } catch (e) { return null; } }
function drvGuardar(slug, c) { baulGuardar('DRV_' + slug, c ? JSON.stringify(c) : null); }
function drvCredenciales() {
  const p = PropertiesService.getScriptProperties();
  return { id: p.getProperty('GOOGLE_CLIENT_ID') || '', secreto: p.getProperty('GOOGLE_CLIENT_SECRET') || '' };
}
function drvEstado(slug) {
  const k = drvCredenciales(), c = drvConf(slug);
  return { disponible: !!(k.id && k.secreto), conectado: !!(c && c.rt), cuenta: c && c.cuenta || '' };
}
function drvConectar(slug, codigo) {
  const k = drvCredenciales();
  if (!k.id || !k.secreto) throw new Error('Falta configurar el acceso a Google Drive del sistema.');
  if (!/^[\w\/.\-]{10,600}$/.test(String(codigo || ''))) throw new Error('Código de Google inválido.');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true, payload: {
    code: String(codigo), client_id: k.id, client_secret: k.secreto, redirect_uri: 'postmessage', grant_type: 'authorization_code' } });
  const j = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200 || !j.access_token) throw new Error('Google no aceptó el permiso (' + (j.error_description || j.error || r.getResponseCode()) + ').');
  if (String(j.scope || '').indexOf('drive.file') < 0) throw new Error('Hace falta marcar el permiso de Google Drive en la ventana de Google.');
  const previo = drvConf(slug) || {};
  const rt = j.refresh_token || previo.rt;
  if (!rt) throw new Error('Google no dio el permiso permanente. Quitá el acceso de "Tu App de Negocio" en myaccount.google.com/permissions y volvé a conectar.');
  let cuenta = '';
  try { cuenta = JSON.parse(UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: 'Bearer ' + j.access_token }, muteHttpExceptions: true }).getContentText()).user.emailAddress || ''; } catch (e) {}
  drvGuardar(slug, { rt: rt, carpeta: previo.carpeta || '', cuenta: cuenta });
  CacheService.getScriptCache().put('drvtok_' + slug, j.access_token, Math.max(60, (Number(j.expires_in) || 3600) - 300));
  return drvEstado(slug);
}
function drvToken(slug) {
  const cache = CacheService.getScriptCache(), g = cache.get('drvtok_' + slug);
  if (g) return g;
  const c = drvConf(slug), k = drvCredenciales();
  if (!c || !c.rt) throw new Error('DRIVE_SIN_CONECTAR');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true, payload: {
    refresh_token: c.rt, client_id: k.id, client_secret: k.secreto, grant_type: 'refresh_token' } });
  const j = JSON.parse(r.getContentText() || '{}');
  if (!j.access_token) {
    if (j.error === 'invalid_grant') { drvGuardar(slug, null); throw new Error('DRIVE_SIN_CONECTAR'); }   // quitó el permiso
    throw new Error('Google Drive no respondió. Probá de nuevo.');
  }
  cache.put('drvtok_' + slug, j.access_token, Math.max(60, (Number(j.expires_in) || 3600) - 300));
  return j.access_token;
}
function drvPedir(slug, metodo, url, opciones) {
  const r = UrlFetchApp.fetch(url, Object.assign({ method: metodo, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + drvToken(slug) } }, opciones || {}));
  const j = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() >= 400) throw new Error('Google Drive: ' + ((j.error && j.error.message) || r.getResponseCode()));
  return j;
}
function drvCarpeta(slug) {
  const c = drvConf(slug);
  if (c.carpeta) {
    try { const f = drvPedir(slug, 'get', 'https://www.googleapis.com/drive/v3/files/' + c.carpeta + '?fields=id,trashed'); if (!f.trashed) return c.carpeta; } catch (e) { /* se crea otra */ }
  }
  const nueva = drvPedir(slug, 'post', 'https://www.googleapis.com/drive/v3/files?fields=id', { contentType: 'application/json', payload: JSON.stringify({ name: DRV_CARPETA, mimeType: 'application/vnd.google-apps.folder' }) });
  c.carpeta = nueva.id; drvGuardar(slug, c);
  return nueva.id;
}
/** archivo: { tipo, base64 } → URL pública https://lh3.googleusercontent.com/d/<id> en el Drive del cliente */
function drvSubir(slug, archivo, prefijo) {
  const tipos = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  if (!tipos[archivo.tipo]) throw new Error('La imagen tiene que ser JPG, PNG o WEBP');
  const datos = String(archivo.base64 || '').replace(/^data:[^,]+,/, '');
  if (!datos || datos.length > 1500000) throw new Error('La imagen es muy pesada (máximo 1 MB)');
  const bytes = Utilities.base64Decode(datos);
  const meta = { name: (prefijo || 'foto') + '-' + Date.now() + '.' + tipos[archivo.tipo], parents: [drvCarpeta(slug)] };
  const limite = 'tadn' + Utilities.getUuid().replace(/-/g, '');
  const cuerpo = Utilities.newBlob('--' + limite + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + limite + '\r\nContent-Type: ' + archivo.tipo + '\r\n\r\n').getBytes()
    .concat(bytes).concat(Utilities.newBlob('\r\n--' + limite + '--').getBytes());
  const f = drvPedir(slug, 'post', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { contentType: 'multipart/related; boundary=' + limite, payload: cuerpo });
  drvPedir(slug, 'post', 'https://www.googleapis.com/drive/v3/files/' + f.id + '/permissions', { contentType: 'application/json', payload: JSON.stringify({ role: 'reader', type: 'anyone' }) });
  return 'https://lh3.googleusercontent.com/d/' + f.id;
}

/* ═════════════════ CLAVES Y SESIONES (común a todas las apps) ═════════════════
 * Claves: se guardan como "v2$sal$hash", con el hash repetido ITER_CLAVE veces (estirado),
 * así una planilla filtrada no permite descubrirlas rápido. Las del formato viejo se convierten
 * solas la primera vez que la persona entra.
 * Sesiones: al entrar con la clave, el servidor devuelve un pase firmado que vence en SESION_DIAS
 * días. La página guarda solo el pase (nunca la clave). Cambiar la clave invalida los pases viejos.
 */
const ITER_CLAVE = 400, SESION_DIAS = 30;
function aHex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function estirarClave_(clave, sal) {
  const k = Utilities.newBlob(String(clave)).getBytes();
  let h = Utilities.computeHmacSha256Signature(Utilities.newBlob(String(sal)).getBytes(), k);
  for (let i = 1; i < ITER_CLAVE; i++) h = Utilities.computeHmacSha256Signature(h, k);
  return aHex_(h);
}
function hashGuardar(clave) { const sal = Utilities.getUuid().replace(/-/g, ''); return 'v2$' + sal + '$' + estirarClave_(clave, sal); }
function esHashNuevo(guardado) { return /^v2\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(String(guardado || '')); }
function claveCoincide(clave, guardado) {
  if (!esHashNuevo(guardado)) return false;
  const p = String(guardado).split('$');
  return comparaSegura_(estirarClave_(clave, p[1]), p[2]);
}
function comparaSegura_(a, b) {
  a = String(a); b = String(b);
  let d = a.length === b.length ? 0 : 1;
  for (let i = 0; i < a.length && i < b.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function secretoSesion_() {
  const p = PropertiesService.getScriptProperties();
  let s = p.getProperty('SESION_SECRETO');
  if (!s) { s = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); p.setProperty('SESION_SECRETO', s); }
  return s;
}
function huellaClave_(guardado) { return String(guardado || '').slice(-12); }
/** Pase de sesión firmado: { s: negocio, h: huella de la clave, v: vencimiento }. */
function crearPase(negocio, guardado, usuario) {
  const datos = { s: String(negocio || ''), h: huellaClave_(guardado), v: Date.now() + SESION_DIAS * 864e5 };
  if (usuario) datos.u = String(usuario);
  const cuerpo = Utilities.base64EncodeWebSafe(JSON.stringify(datos)).replace(/=+$/, '');
  return cuerpo + '.' + aHex_(Utilities.computeHmacSha256Signature(cuerpo, secretoSesion_()));
}
function esPase(t) { return /^[A-Za-z0-9_-]{20,400}\.[a-f0-9]{64}$/.test(String(t || '')); }
/** Devuelve true si el pase es válido para ese negocio y esa clave guardada. */
function paseValido(t, negocio, guardado, usuario) {
  const o = datosPase(t);
  return !!o && o.s === String(negocio || '') && o.h === huellaClave_(guardado) && Number(o.v) > Date.now() && String(o.u || '') === String(usuario || '');
}
/** Contenido de un pase con firma válida (o null). */
function datosPase(t) {
  if (!esPase(t)) return null;
  const partes = String(t).split('.');
  if (!comparaSegura_(aHex_(Utilities.computeHmacSha256Signature(partes[0], secretoSesion_())), partes[1])) return null;
  try { return JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(partes[0] + '==='.slice((partes[0].length + 3) % 4))).getDataAsString()); } catch (e) { return null; }
}
/** Intentos de clave: 5 errores desde un mismo equipo → 15 min; 40 en total por negocio → 1 hora.
 *  Los equipos que ya entraron siguen funcionando con su pase aunque haya un bloqueo. */
function controlIntentos(negocio, equipo, fallo) {
  const cache = CacheService.getScriptCache();
  const kEq = 'ie_' + negocio + '|' + String(equipo || '-').slice(0, 40), kTot = 'it_' + negocio;
  const nEq = Number(cache.get(kEq) || 0), nTot = Number(cache.get(kTot) || 0);
  if (!fallo) {
    if (nEq >= 5) throw new Error('Demasiados intentos con clave incorrecta. Probá de nuevo en 15 minutos.');
    if (nTot >= 40) throw new Error('Hubo muchos intentos con clave incorrecta en tu cuenta. Probá de nuevo en una hora o escribinos.');
    return;
  }
  cache.put(kEq, String(nEq + 1), 900);
  cache.put(kTot, String(nTot + 1), 3600);
}
/** Mensaje de error para mostrar: los errores internos de Google no se muestran tal cual. */
function mensajeParaUsuario(err) {
  const m = String((err && err.message) || err || '');
  const interno = (err && /^(TypeError|ReferenceError|SyntaxError|RangeError)$/.test(err.name)) ||
    /Exception|Service|is not defined|is not a function|Cannot read|undefined|null|quota|timed out|tiempo de espera/i.test(m);
  if (interno) { console.error(err && err.stack || m); return 'Ocurrió un error en el servidor. Probá de nuevo en un momento.'; }
  return m;
}

/* ═════════════════ BAÚL: datos de cada negocio (Drive, Tiendanube, ARCA, marca) ═════════════════
 * Antes iban en las Propiedades del script, que tienen un límite de ~500 KB por proyecto (con cientos
 * de negocios se llenaban). Ahora van en una hoja oculta de la planilla maestra. Lo que todavía esté en
 * Propiedades se pasa solo a la hoja la primera vez que se lee.
 */
const HOJA_BAUL = 'Baúl (no tocar)';
function hojaBaul_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(HOJA_BAUL);
  if (!h) {
    h = ss.insertSheet(HOJA_BAUL);
    h.getRange(1, 1, 1, 2).setValues([['clave', 'valor']]);
    try { h.getRange('A:B').setNumberFormat('@'); h.hideSheet(); } catch (e) {}
  }
  return h;
}
function filaBaul_(h, k) {
  const n = h.getLastRow();
  if (n < 2) return 0;
  const claves = h.getRange(2, 1, n - 1, 1).getValues();
  for (let i = 0; i < claves.length; i++) if (String(claves[i][0]) === k) return i + 2;
  return 0;
}
function baulLeer(k) {
  const cache = CacheService.getScriptCache(), enCache = cache.get('baul_' + k);
  if (enCache !== null) return enCache === '-' ? null : enCache.slice(1);
  const h = hojaBaul_(), fila = filaBaul_(h, k);
  let v = fila ? String(h.getRange(fila, 2).getValues()[0][0]) : null;
  if (v === null) {
    const p = PropertiesService.getScriptProperties(), viejo = p.getProperty(k);
    if (viejo !== null) { baulGuardar(k, viejo); p.deleteProperty(k); v = viejo; }
  }
  try { cache.put('baul_' + k, v === null ? '-' : '=' + v, 300); } catch (e) {}
  return v;
}
/** Para el ticket de acceso de ARCA (12 h): se guarda en el Baúl, no en las Propiedades del script. */
function almacenBaul_() { return { getProperty: function (k) { return baulLeer(k); }, setProperty: function (k, v) { baulGuardar(k, v); } }; }
function baulGuardar(k, v) {
  const h = hojaBaul_(), fila = filaBaul_(h, k);
  if (v === null || v === undefined) { if (fila) h.deleteRow(fila); }
  else if (fila) h.getRange(fila, 2).setValue(String(v));
  else h.appendRow([k, String(v)]);
  CacheService.getScriptCache().remove('baul_' + k);
}

/* ═════════════ RAPIDEZ: cache de lecturas entre pedidos ═════════════
 * Las respuestas de lectura se guardan unos minutos por negocio. Cualquier cambio hecho desde la app
 * renueva la "versión" del negocio y descarta todo lo guardado. Si alguien edita la planilla a mano,
 * el cambio se ve como mucho en CACHE_LECT_SEG segundos. Valores grandes se parten en pedazos. */
const CACHE_LECT_SEG = 300;
function cacheHash_(t) {
  let a = 0x811c9dc5, b = 0x01000193; t = String(t);
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c, 2246822519) >>> 0; }
  return a.toString(36) + b.toString(36) + t.length.toString(36);
}
function cacheVersion_(ambito) {
  const c = CacheService.getScriptCache(); let v = c.get('ver_' + ambito);
  if (!v) { v = Date.now().toString(36); c.put('ver_' + ambito, v, 21600); }
  return v;
}
function cacheInvalidar_(ambito) {
  try { CacheService.getScriptCache().put('ver_' + ambito, Date.now().toString(36) + Math.random().toString(36).slice(2, 6), 21600); } catch (e) {}
}
function cacheClave_(ambito, partes) { return 'lect_' + cacheHash_(ambito) + '_' + cacheVersion_(ambito) + '_' + cacheHash_(JSON.stringify(partes)); }
function cacheLeer_(clave) {
  try {
    const c = CacheService.getScriptCache(), m = c.get(clave);
    if (m === null || m === undefined) return null;
    if (m.indexOf('partes:') !== 0) return JSON.parse(m);
    let s = '';
    for (let i = 0, n = Number(m.slice(7)); i < n; i++) { const p = c.get(clave + '#' + i); if (p === null || p === undefined) return null; s += p; }
    return JSON.parse(s);
  } catch (e) { return null; }
}
function cacheGuardar_(clave, valor, seg) {
  try {
    const s = JSON.stringify(valor), c = CacheService.getScriptCache(), T = 90000;
    if (s.length <= T) { c.put(clave, s, seg); return; }
    if (s.length > 20 * T) return;   // demasiado grande: no se guarda
    let n = 0;
    for (let i = 0; i < s.length; i += T) c.put(clave + '#' + (n++), s.slice(i, i + T), seg);
    c.put(clave, 'partes:' + n, seg);
  } catch (e) {}
}
