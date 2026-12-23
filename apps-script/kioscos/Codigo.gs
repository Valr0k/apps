/**
 * KIOSCO · Backend en Google Apps Script
 *
 * Sirve para las dos formas de instalar la página:
 *   - Con GitHub: la página (index.html) está en GitHub Pages y le habla a este script por POST.
 *   - Sin GitHub: la página es el archivo "Pagina" de este mismo proyecto y este script la muestra (doGet).
 *
 * Cada persona entra con SU clave y la clave decide qué ve:
 *   - Administración → todo, desde cualquier equipo.
 *   - Gerente / empleado → solo en equipos autorizados.
 * La sesión vence todos los días a las 8 a.m. y "Me retiro" la cierra.
 *
 * CLAVES: las de abajo son solo las INICIALES. Una vez que las guardás desde la app
 * (Administración → Accesos), quedan guardadas aparte y ya no hace falta tocar el código:
 * podés pegar versiones nuevas sin volver a escribirlas.
 *
 * Dónde va: Google Sheet → Extensiones → Apps Script → pegar todo esto.
 * Las columnas se buscan por su TÍTULO: si la planilla ya existía, las columnas y hojas
 * nuevas se agregan solas, sin tocar lo que había.
 */

// ── 1) CLAVES INICIALES (valen hasta que las cambies desde Accesos) ──
const CLAVE_ADMIN = 'cambiar-clave-admin';

// Una clave por persona. La clave define qué versión ve y con qué nombre queda registrado.
const USUARIOS = [
  { clave: 'cambiar-clave-gerente', rol: 'gerente', nombre: 'Gerente' },
  { clave: 'cambiar-clave-empleado', rol: 'empleado', nombre: 'Empleado' }
];

// Nombre con el que queda registrado lo que hace administración (ventas, cierres, retiros)
const NOMBRE_ADMIN = 'Administración';

// Hora (0–23) a partir de la cual hay que volver a ingresar la clave cada día
const HORA_NUEVO_INGRESO = 8;

// Solo con varios kioscos: freno contra quien prueba claves al azar. Tras MAX_INTENTOS_CLAVE claves
// incorrectas seguidas, el ingreso a ese kiosco se pausa MINUTOS_BLOQUEO_CLAVE minutos.
// Con la clave correcta se reinicia la cuenta. El administrador sigue entrando desde cualquier equipo.
const MAX_INTENTOS_CLAVE = 5;
const MINUTOS_BLOQUEO_CLAVE = 15;

// ── VARIOS KIOSCOS CON UNA SOLA URL ───────────────────────────────
// false = este script atiende a UN kiosco (los datos están en esta planilla).
// true  = este script atiende a VARIOS kioscos: esta planilla es tu panel ("Clientes")
//         y cada kiosco tiene su propia planilla, que se crea sola cuando se da de alta.
const MODO_MULTI = true;
const DIAS_DE_PRUEBA = 15;        // prueba gratis al darse de alta
const DIAS_DE_GRACIA = 3;         // días después del vencimiento antes de bloquear
const DIAS_AVISO_VENCIMIENTO = 5; // desde cuántos días antes se le avisa al administrador del kiosco
const MAX_ALTAS_POR_DIA = 10;     // freno contra altas masivas
const CODIGO_DE_ALTA = '__CODIGO_DE_ALTA__';        // si ponés algo, para darse de alta hay que saber este código
const CONTACTO_SOPORTE = '';      // ej: 'WhatsApp 11 1234-5678' (se muestra cuando un kiosco está suspendido)
const CARPETA_KIOSCOS = 'Kioscos - planillas de clientes';
// Dirección propia (ej: 'https://tukiosco.com.ar'). Vacío = se usa la dirección larga de Google.
// Con dirección propia, los links de cada kiosco quedan como https://tukiosco.com.ar/codigo
const URL_PUBLICA = '';

// Archivo de ventas: la hoja "Ventas" guarda el mes actual y los MESES_EN_PLANILLA anteriores.
// Lo más viejo (ya incluido en un cierre de caja) pasa solo a la hoja "Archivo ventas AAAA"
// del mismo archivo, así la planilla no se pone lenta. Se sigue viendo desde la app.
const MESES_EN_PLANILLA = 3;
const PREFIJO_ARCHIVO = 'Archivo ventas ';

// Qué puede hacer cada rol (administración puede todo)
const ACCIONES_CAJA = ['datosVenta', 'registrarVenta', 'misVentas', 'resumenCaja', 'enviarCierre', 'registrarRetiro', 'cerrarSesion', 'saldosFiado', 'cobrarFiado', 'facturarTicket', 'registrarConteo'];
const PERMISOS = {
  gerente: ['registrarConteo', 'datosVenta', 'registrarVenta', 'misVentas', 'resumenCaja', 'enviarCierre', 'registrarRetiro', 'cerrarSesion', 'saldosFiado', 'cobrarFiado', 'facturarTicket'],
  empleado: ['registrarConteo', 'datosVenta', 'registrarVenta', 'misVentas', 'registrarRetiro', 'cerrarSesion', 'saldosFiado', 'cobrarFiado', 'facturarTicket']
};

const NOMBRE_ROL = { admin: 'Administración', gerente: 'Gerente', empleado: 'Empleado' };
const MEDIOS_VENTA = ['Efectivo', 'Mercado Pago', 'Mixto', 'Fiado'];   // Mixto = parte en efectivo y parte por MP; Fiado = a cuenta del cliente
const CATEGORIA_COBRO_FIADO = 'Cobro de fiado';   // lo que paga un cliente de su cuenta: entra a la caja pero no es una venta nueva
const CATEGORIA_PUCHOS = 'PUCHOS';
const CATEGORIA_POR_DEFECTO = 'VARIOS';

// Se cargan la primera vez en la hoja "Categorías automáticas"; después se editan desde administración
const PALABRAS_INICIALES = [
  'marlboro', 'philip morris', 'chesterfield', 'lucky', 'camel', 'parliament', 'red point', 'redpoint',
  'master', 'jockey', 'derby', 'pall mall', 'kent', 'rothmans', 'le mans', 'particulares',
  'parisiennes', 'cigarrillo', 'cigarrillos', 'pucho', 'puchos', 'tabaco'
].map(function (p) { return [p, CATEGORIA_PUCHOS]; }).concat([
  ['beldent', 'VARIOS'], ['topline', 'VARIOS'], ['galletita', 'VARIOS'], ['chocolate', 'VARIOS']
]);

const FORMATOS = {
  texto: '@',
  numero: '#,##0.00',
  fecha: 'dd/mm/yyyy',
  fechaHora: 'dd/mm/yyyy hh:mm'
};

// Estructura de cada hoja: [clave interna, título de columna, tipo de dato]
const ESQUEMA = {
  ventas: {
    hoja: 'Ventas',
    columnas: [
      ['id', 'ID', 'texto'],
      ['ticket', 'Ticket', 'texto'],
      ['fecha', 'Fecha', 'fecha'],
      ['hora', 'Hora', 'texto'],
      ['vendedor', 'Vendedor', 'texto'],
      ['rol', 'Rol', 'texto'],
      ['producto', 'Producto', 'texto'],
      ['categoria', 'Categoría', 'texto'],
      ['cantidad', 'Cantidad', 'numero'],
      ['precio', 'Precio unitario', 'numero'],
      ['subtotal', 'Subtotal', 'numero'],
      ['medio', 'Medio de pago', 'texto'],
      ['montoEfectivo', 'Monto efectivo', 'numero'],          // cuánto de esta línea se cobró en efectivo
      ['montoMercadoPago', 'Monto Mercado Pago', 'numero'],   // cuánto por Mercado Pago
      ['cierre', 'Cierre', 'texto'],             // ID del cierre de caja que la incluyó
      ['retiro', 'Retiro empleado', 'texto'],    // ID del retiro del empleado que la incluyó
      ['conteo', 'Conteo', 'texto'],             // ID del conteo de efectivo que la incluyó (modo conteo)
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  productos: {
    hoja: 'Productos',
    columnas: [
      ['id', 'ID', 'texto'],
      ['nombre', 'Producto', 'texto'],
      ['categoria', 'Categoría', 'texto'],
      ['precio', 'Precio', 'numero'],
      ['stock', 'Stock', 'numero'],          // unidades: suben con los ingresos, bajan con las ventas (nunca < 0)
      ['registrado', 'Registrado', 'fechaHora'],
      ['codigo', 'Código de barras', 'texto'],
      ['costo', 'Costo', 'numero']
    ]
  },
  // Constancia de cada carga de mercadería al stock
  ingresosStock: {
    hoja: 'Ingresos de stock',
    columnas: [
      ['id', 'ID', 'texto'],
      ['fecha', 'Fecha', 'fecha'],
      ['producto', 'Producto', 'texto'],
      ['cantidad', 'Cantidad', 'numero'],
      ['stockResultante', 'Stock después', 'numero'],
      ['cargadoPor', 'Cargado por', 'texto'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  palabras: {
    hoja: 'Categorías automáticas',
    columnas: [
      ['id', 'ID', 'texto'],
      ['palabra', 'Palabra clave', 'texto'],
      ['categoria', 'Categoría', 'texto'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  // Conteo de efectivo (modo "Conteo de caja"): el empleado o administración deja una caja inicial y separa el resto
  conteos: {
    hoja: 'Conteos de efectivo',
    columnas: [
      ['id', 'ID', 'texto'],
      ['fecha', 'Fecha', 'fecha'],
      ['hora', 'Hora', 'texto'],
      ['conto', 'Contó', 'texto'],
      ['rol', 'Rol', 'texto'],
      ['cajaInicial', 'Caja inicial', 'numero'],      // lo que queda en la caja para seguir vendiendo
      ['separado', 'Efectivo separado', 'numero'],    // el resto, contado y apartado
      ['salidas', 'Salió de la caja', 'numero'],      // pagos a proveedores, gastos o retiros hechos con plata de la caja
      ['detalle', 'Detalle de lo que salió', 'texto'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  retiros: {
    hoja: 'Retiros del empleado',
    columnas: [
      ['id', 'ID', 'texto'],
      ['fecha', 'Fecha', 'fecha'],
      ['hora', 'Hora', 'texto'],
      ['empleado', 'Empleado', 'texto'],
      ['rol', 'Rol', 'texto'],
      ['cantidadVentas', 'Cantidad de ventas', 'numero'],
      ['efectivo', 'Efectivo (varios)', 'numero'],
      ['mercadoPago', 'Mercado Pago (varios)', 'numero'],
      ['puchosEfectivo', 'Puchos efectivo', 'numero'],
      ['puchosMercadoPago', 'Puchos Mercado Pago', 'numero'],
      ['totalVendido', 'Total vendido', 'numero'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  equipos: {
    hoja: 'Equipos autorizados',
    columnas: [
      ['id', 'ID', 'texto'],                     // código secreto guardado en ese equipo
      ['nombre', 'Equipo', 'texto'],
      ['registrado', 'Autorizado el', 'fechaHora']
    ]
  },
  cierres: {
    hoja: 'Cierres de caja',
    columnas: [
      ['id', 'ID', 'texto'],
      ['fecha', 'Fecha', 'fecha'],
      ['turno', 'Turno', 'texto'],
      ['responsable', 'Responsable', 'texto'],
      ['fondoInicial', 'Fondo inicial', 'numero'],          // caja inicial: lo que se separó en el cierre anterior
      ['ventasEfectivo', 'Ventas efectivo', 'numero'],          // sin puchos
      ['ventasMercadoPago', 'Ventas Mercado Pago', 'numero'],   // sin puchos
      ['ventasPuchosEfectivo', 'Puchos efectivo', 'numero'],
      ['ventasPuchosMercadoPago', 'Puchos Mercado Pago', 'numero'],
      ['cantidadVentas', 'Cantidad de ventas', 'numero'],
      ['pagosDesdeCaja', 'Pagos desde caja', 'numero'],
      ['detallePagosCaja', 'Detalle pagos desde caja', 'texto'],
      ['retiros', 'Retiros', 'numero'],
      ['efectivoEsperado', 'Efectivo esperado', 'numero'],
      ['efectivoContado', 'Efectivo contado', 'numero'],    // total: lo separado + el resto contado
      ['efectivoResto', 'Efectivo contado sin lo separado', 'numero'],
      ['diferencia', 'Diferencia', 'numero'],
      ['fondoSiguiente', 'Fondo que queda', 'numero'],      // lo que se separa: caja inicial del próximo cierre
      ['observaciones', 'Observaciones', 'texto'],
      ['estado', 'Estado', 'texto'],          // "Sin revisar" | "Revisado"
      ['origen', 'Cargado por', 'texto'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  deudas: {
    hoja: 'Deudas con proveedores',
    columnas: [
      ['id', 'ID', 'texto'],
      ['fecha', 'Fecha', 'fecha'],
      ['proveedor', 'Proveedor', 'texto'],
      ['comprobante', 'Comprobante', 'texto'],
      ['monto', 'Monto', 'numero'],
      ['vencimiento', 'Vencimiento', 'fecha'],
      ['notas', 'Notas', 'texto'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  pagos: {
    hoja: 'Pagos a proveedores',
    columnas: [
      ['id', 'ID', 'texto'],
      ['fecha', 'Fecha', 'fecha'],
      ['proveedor', 'Proveedor', 'texto'],
      ['tipo', 'Tipo', 'texto'],
      ['categoria', 'Categoría', 'texto'],     // PUCHOS | VARIOS
      ['monto', 'Monto', 'numero'],
      ['medio', 'Medio de pago', 'texto'],
      ['comprobante', 'Comprobante', 'texto'],
      ['notas', 'Notas', 'texto'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  gastos: {
    hoja: 'Gastos',
    columnas: [
      ['id', 'ID', 'texto'],
      ['fecha', 'Fecha', 'fecha'],
      ['categoria', 'Categoría', 'texto'],
      ['descripcion', 'Descripción', 'texto'],
      ['monto', 'Monto', 'numero'],
      ['medio', 'Medio de pago', 'texto'],
      ['notas', 'Notas', 'texto'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  // Facturas electrónicas emitidas con ARCA
  facturas: {
    hoja: 'Facturas',
    columnas: [
      ['id', 'ID', 'texto'],
      ['fecha', 'Fecha', 'fecha'],
      ['ticket', 'Ticket', 'texto'],
      ['letra', 'Tipo', 'texto'],
      ['puntoVenta', 'Punto de venta', 'numero'],
      ['numero', 'Número', 'numero'],
      ['total', 'Total', 'numero'],
      ['docTipo', 'Doc. tipo', 'texto'],
      ['docNro', 'Doc. número', 'texto'],
      ['cae', 'CAE', 'texto'],
      ['venceCae', 'Vence CAE', 'fecha'],
      ['ambiente', 'Ambiente', 'texto'],
      ['qr', 'QR', 'texto'],
      ['usuario', 'Emitida por', 'texto'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  // Libreta de fiados: cada compra a cuenta y cada pago del cliente
  fiados: {
    hoja: 'Fiados',
    columnas: [
      ['id', 'ID', 'texto'],
      ['fecha', 'Fecha', 'fecha'],
      ['hora', 'Hora', 'texto'],
      ['cliente', 'Cliente', 'texto'],
      ['tipo', 'Movimiento', 'texto'],       // Fiado | Pago
      ['monto', 'Monto', 'numero'],
      ['medio', 'Medio de pago', 'texto'],
      ['ticket', 'Ticket', 'texto'],
      ['detalle', 'Detalle', 'texto'],
      ['usuario', 'Cargado por', 'texto'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  },
  proveedores: {
    hoja: 'Proveedores',
    columnas: [
      ['id', 'ID', 'texto'],
      ['nombre', 'Nombre', 'texto'],
      ['categoria', 'Categoría', 'texto'],     // PUCHOS | VARIOS
      ['rubro', 'Rubro', 'texto'],
      ['telefono', 'Teléfono', 'texto'],
      ['diasVisita', 'Días de visita', 'texto'],
      ['notas', 'Notas', 'texto'],
      ['registrado', 'Registrado', 'fechaHora']
    ]
  }
};

/** Ejecutala una vez a mano: crea/actualiza las hojas y te pide los permisos. */
function inicializar() {
  if (MODO_MULTI) return hojaClientes();   // con varios kioscos: prepara tu panel "Clientes"
  Object.keys(ESQUEMA).forEach(obtenerHoja);
}

/**
 * Versión sin GitHub: si el proyecto tiene el archivo HTML "Pagina", lo muestra.
 * Versión con GitHub: no hay "Pagina" y solo responde que la API funciona.
 */
function doGet(e) {
  let plantilla;
  try { plantilla = HtmlService.createTemplateFromFile('Pagina'); }
  catch (error) { return responder({ ok: true, datos: 'La API del kiosco está funcionando' }); }
  plantilla.urlApp = urlPublica();
  plantilla.kioscoUrl = '';
  let negocio = { nombre: '', subtitulo: '', logo: '' };
  if (MODO_MULTI) {
    // Link directo de cada kiosco: .../exec?k=codigo
    const codigo = normalizarCodigo(e && e.parameter && e.parameter.k);
    if (codigo) {
      const bloqueo = abrirKiosco(codigo);
      if (!bloqueo) { plantilla.kioscoUrl = codigo; negocio = leerConfig().negocio; }
      else if (bloqueo.codigo === 'SUSPENDIDO') plantilla.kioscoUrl = codigo;   // la página muestra el aviso
    }
  } else {
    negocio = leerConfig().negocio;
  }
  const salida = plantilla.evaluate()
    .setTitle([negocio.nombre, negocio.subtitulo].filter(String).join(' ') || 'Kiosco')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  // Solo con dirección propia (URL_PUBLICA): deja que la app se vea dentro de esa página
  if (URL_PUBLICA) salida.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  if (negocio.logo) { try { salida.setFaviconUrl(negocio.logo); } catch (e) {} }
  return salida;
}

/**
 * La página sin GitHub está dividida en varios archivos HTML (Pagina, Pagina2, Pagina3…) para que
 * se puedan pegar en partes. "Pagina" incluye a las demás con esta función, tal cual están escritas.
 */
function incluir(nombre) {
  return HtmlService.createTemplateFromFile(nombre).getRawContent();
}

/** Versión con GitHub: todas las operaciones llegan por POST con un JSON. */
function doPost(e) {
  let pedido;
  try { pedido = JSON.parse(e.postData.contents); }
  catch (error) { return responder({ ok: false, error: 'Pedido inválido' }); }
  return responder(procesarPedido(pedido));
}

/** Versión sin GitHub: la página llama a esta función con google.script.run (texto JSON → texto JSON). */
function apiPagina(texto) {
  let pedido;
  try { pedido = JSON.parse(texto); }
  catch (error) { return JSON.stringify({ ok: false, error: 'Pedido inválido' }); }
  return JSON.stringify(procesarPedido(pedido));
}

/** Atiende un pedido y devuelve { ok, datos } o { ok: false, error, codigo }. */
function procesarPedido(pedido) {
  try {
    if (pedido.accion === 'hub') return puenteHub(pedido);
    // ── Varios kioscos: alta nueva, o elegir la planilla del kiosco y ver si está habilitado ──
    EQUIPO_PEDIDO = String(pedido.equipo || pedido.navegador || '').slice(0, 60);
    if (MODO_MULTI) {
      if (pedido.accion === 'crearKiosco') return { ok: true, datos: crearKiosco(pedido.datos || {}) };
      const bloqueo = abrirKiosco(pedido.kiosco);
      if (bloqueo) return bloqueo;
    }

    // ── Sin sesión: nombre del negocio, autorizar un equipo e ingresar ──
    if (pedido.accion === 'datosPublicos') {
      return { ok: true, datos: { negocio: leerConfig().negocio, kiosco: MODO_MULTI ? KIOSCO.codigo : '' } };
    }
    if (pedido.accion === 'autorizarEquipo') {
      verificarBloqueoClave();
      if (!pedido.claveAdmin || !claveOk(String(pedido.claveAdmin), leerConfig().claveAdmin)) throw new Error(falloDeClave('Clave de administración incorrecta'));
      limpiarFallosClave();
      const equipo = conCandado(function () {
        return crearRegistro('equipos', { nombre: String(pedido.nombre || 'Equipo').slice(0, 60) });
      });
      cacheInvalidar_('kio_' + (KIOSCO ? KIOSCO.codigo : '_'));
      return { ok: true, datos: { equipo: equipo.id, nombre: equipo.nombre } };
    }
    if (pedido.accion === 'ingresar') {
      verificarBloqueoClave();
      const usuario = buscarUsuario(pedido.clave);
      if (!usuario) throw new Error(falloDeClave('Clave incorrecta'));
      limpiarFallosClave();
      // Gerente y empleado solo desde equipos autorizados; administración desde cualquiera
      if (usuario.rol !== 'admin' && !equipoAutorizado(pedido.equipo)) return errorEquipo();
      return { ok: true, datos: ingresar(usuario, pedido.equipo) };
    }

    // ── Todo lo demás necesita una sesión vigente ──
    const sesion = leerSesion(pedido.sesion, pedido.equipo);
    if (!sesion) return { ok: false, codigo: 'SESION', error: 'La sesión venció. Ingresá tu clave de nuevo.' };
    if (sesion.rol !== 'admin') {
      if (!equipoAutorizado(pedido.equipo)) return errorEquipo();
      if (PERMISOS[sesion.rol].indexOf(pedido.accion) === -1) throw new Error('No tenés permiso para esta acción');
    }

    // Kiosco de demostración (público): no se pueden cambiar claves, marca ni sucursales; se restaura cada noche
    if (MODO_MULTI && KIOSCO && KIOSCO.codigo === CODIGO_DEMO && ACCIONES_BLOQUEADAS_DEMO.indexOf(pedido.accion) !== -1) {
      throw new Error('En la demostración esto no se puede cambiar. Registrate gratis para tener tu propio kiosco.');
    }
    // Lecturas: si hay una respuesta guardada de esta misma versión del kiosco, sale al instante
    const ambitoCache = 'kio_' + (KIOSCO ? KIOSCO.codigo : '_');
    const esLectura = LECTURAS_CACHEABLES.indexOf(pedido.accion) !== -1;
    let claveLect = '';
    if (esLectura) {
      claveLect = cacheClave_(ambitoCache, [pedido.accion, sesion.rol, sesion.nombre, sesion.equipo || '', pedido.mes || '', pedido.desde || '', pedido.hasta || '', pedido.cliente || '', pedido.cierre || '', pedido.conteo || '']);
      const guardado = cacheLeer_(claveLect);
      if (guardado) return { ok: true, datos: guardado.v, cache: true };
    }
    let resultado;
    try {
    if (ACCIONES_CAJA.indexOf(pedido.accion) !== -1) {
      switch (pedido.accion) {
        case 'datosVenta': resultado = datosVenta(); break;
        case 'registrarVenta': resultado = registrarVenta(pedido.datos, sesion); break;
        case 'misVentas': resultado = misVentas(sesion); break;
        case 'resumenCaja': resultado = resumenCaja(sesion); break;
        case 'enviarCierre':
          if (sesion.rol !== 'admin' && modoCaja() === 'conteo') throw new Error('Tu kiosco usa conteo de caja: contá el efectivo desde «Conteo de efectivo».');
          resultado = enviarCierre(pedido.datos, sesion); break;
        case 'registrarRetiro': resultado = registrarRetiro(pedido.datos, sesion, pedido.sesion); break;
        case 'cerrarSesion': borrarSesion(pedido.sesion); resultado = true; break;
        case 'saldosFiado': resultado = saldosFiado(); break;
        case 'cobrarFiado': resultado = cobrarFiado(pedido.datos, sesion); break;
        case 'facturarTicket': resultado = facturarTicket(pedido.datos || {}, sesion); break;
        case 'registrarConteo':
          // el modo lo elige administración: en modo cierre, el gerente y el empleado no cuentan
          if (sesion.rol !== 'admin' && modoCaja() !== 'conteo') throw new Error('Tu kiosco usa cierre de caja. Pedile al administrador que active el conteo.');
          resultado = registrarConteo(pedido.datos, sesion); break;
      }
    } else {
      resultado = accionAdmin(pedido, sesion);   // solo llega acá administración
    }
    } finally {
      if (!esLectura && pedido.accion !== 'cerrarSesion') cacheInvalidar_(ambitoCache);   // algo cambió: lo guardado ya no sirve
    }
    if (esLectura) cacheGuardar_(claveLect, { v: resultado }, CACHE_LECT_SEG);
    return { ok: true, datos: resultado };
  } catch (error) {
    return { ok: false, error: mensajeParaUsuario(error) };
  }
}

function accionAdmin(pedido, sesion) {
  const tiposGenericos = ['crear', 'actualizar', 'eliminar'];
  if (tiposGenericos.indexOf(pedido.accion) !== -1 && !ESQUEMA[pedido.tipo]) {
    throw new Error('Tipo de registro inválido: ' + pedido.tipo);
  }
  switch (pedido.accion) {
    case 'listarTodo': return listarTodo();
    case 'ventasDelMes': return ventasDelMes(pedido.mes);
    case 'ventasPorDia': return ventasPorDia(pedido.desde, pedido.hasta);
    case 'ventasPorTurno': return ventasPorTurno(pedido.cierre, pedido.conteo);
    case 'modoCaja': return cambiarModoCaja(pedido.modo);
    case 'horario': return guardarHorario(pedido.datos);
    case 'crear': return conCandado(function () {
      const creado = crearRegistro(pedido.tipo, pedido.datos);
      // Producto cargado a mano: aprende la palabra clave igual que en las ventas
      if (pedido.tipo === 'productos') aprenderPalabraClave(creado.nombre, creado.categoria, leerTodos('palabras'));
      if (pedido.tipo === 'productos' && Number(creado.stock) > 0) registrarIngresoStock(creado.nombre, creado.stock, creado.stock);
      // Deuda o pago con un proveedor que no está en la agenda: se agrega solo
      if (pedido.tipo === 'deudas' || pedido.tipo === 'pagos') asegurarProveedorEnAgenda(creado.proveedor, creado.categoria);
      return creado;
    });
    case 'actualizar': {
      const actualizado = actualizar(pedido.tipo, pedido.datos);
      if (pedido.tipo === 'deudas' || pedido.tipo === 'pagos') conCandado(function () { asegurarProveedorEnAgenda(actualizado.proveedor, actualizado.categoria); });
      return actualizado;
    }
    case 'sumarStock': return sumarStock(pedido.id, pedido.cantidad);
    case 'eliminar': return eliminar(pedido.tipo, pedido.id);
    case 'leerConfiguracion': return configuracionParaAdmin();
    case 'guardarConfiguracion': return guardarConfiguracion(pedido.datos, pedido.sesion);
    case 'subirLogo': return subirLogo(pedido.datos || {});
    case 'sucursales': return listaSucursales();
    case 'abrirSucursal': return abrirSucursal(pedido.destino);
    case 'resumenGrupo': return resumenGrupo(pedido.mes);
    case 'crearSucursal': return crearSucursal(pedido.datos || {});
    case 'estadoArchivo': return estadoArchivo();
    case 'archivarAhora': return archivarVentasViejas();
    case 'importarProductos': return importarProductos(pedido.filas, pedido.modo);
    case 'catalogoBase': return catalogoBase();
    case 'driveEstado': return { drive: drvEstado(slugDrive()) };
    case 'driveConectar': return { drive: drvConectar(slugDrive(), pedido.codigo) };
    case 'driveQuitar': drvGuardar(slugDrive(), null); return { drive: drvEstado(slugDrive()) };
    case 'driveSubir': return { url: drvSubir(slugDrive(), pedido.archivo || {}, pedido.prefijo === 'logo' ? 'logo' : 'foto') };
    case 'movimientosFiado': return movimientosFiado(pedido.cliente);
    case 'arcaConfig': return arcaConfPublica(leerArca());
    case 'arcaGuardar': return guardarArca(pedido.datos || {});
    case 'arcaProbar': return arcaProbar(leerArca(), almacen());
    case 'notaCreditoTicket': return notaCreditoTicket(pedido.datos || {}, { nombre: 'Administración' });
    default: throw new Error('Acción desconocida: ' + pedido.accion);
  }
}

/** Lecturas que se pueden guardar unos minutos (dependen solo de los datos del kiosco y de quién pregunta). */
const LECTURAS_CACHEABLES = ['datosVenta', 'misVentas', 'resumenCaja', 'saldosFiado', 'listarTodo', 'ventasDelMes', 'ventasPorDia', 'ventasPorTurno', 'leerConfiguracion', 'movimientosFiado', 'catalogoBase', 'arcaConfig'];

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

function responder(objeto) {
  return ContentService
    .createTextOutput(JSON.stringify(objeto))
    .setMimeType(ContentService.MimeType.JSON);
}

function errorEquipo() {
  return { ok: false, codigo: 'EQUIPO', error: 'Este equipo no está autorizado' };
}

// ───────────────────────── Equipos y sesiones ─────────────────────────

function equipoAutorizado(codigo) {
  if (!codigo) return false;
  const hoja = obtenerHoja('equipos');
  return buscarFila(hoja, mapaColumnas(hoja), codigo, false) > 0;
}

function buscarUsuario(clave) {
  if (!clave) return null;
  clave = String(clave);
  const config = leerConfig();
  if (claveOk(clave, config.claveAdmin)) return { rol: 'admin', nombre: config.nombreAdmin };
  return config.usuarios.filter(function (u) { return claveOk(clave, u.clave); })[0] || null;
}

/** Compara una clave escrita con la guardada (formato nuevo cifrado, o texto de versiones anteriores). */
function claveOk(plano, guardado) {
  if (!plano || !guardado) return false;
  return esHashNuevo(guardado) ? claveCoincide(plano, guardado) : comparaSegura_(plano, guardado);
}
let EQUIPO_PEDIDO = '';

/** Abre una sesión que vence según el horario del negocio (por defecto, a la próxima HORA_NUEVO_INGRESO). */
function ingresar(usuario, equipo) {
  const propiedades = almacen();
  limpiarSesionesVencidas(propiedades);
  const token = Utilities.getUuid();
  const vence = proximoIngreso();
  propiedades.setProperty('sesion_' + token, JSON.stringify({
    rol: usuario.rol, nombre: usuario.nombre, equipo: equipo || '', vence: vence.getTime()
  }));
  const salida = { sesion: token, rol: usuario.rol, nombre: usuario.nombre, vence: vence.getTime(), finDia: horario().finDia };
  if (MODO_MULTI && usuario.rol === 'admin') {
    salida.avisoServicio = estadoServicio(KIOSCO.cliente).aviso;
    try { salida.sucursales = listaSucursales(); } catch (e) {}
  }
  return salida;
}

function leerSesion(token, equipo) {
  if (!token) return null;
  const texto = almacen().getProperty('sesion_' + token);
  if (!texto) return null;
  const sesion = JSON.parse(texto);
  if (sesion.vence < Date.now()) return null;
  // La sesión queda atada al equipo donde se abrió (administración puede moverse)
  if (sesion.rol !== 'admin' && sesion.equipo !== equipo) return null;
  return sesion;
}

function borrarSesion(token) {
  if (token) almacen().deleteProperty('sesion_' + token);
}

function limpiarSesionesVencidas(propiedades) {
  const todas = propiedades.getProperties();
  const vencidas = [];
  Object.keys(todas).forEach(function (clave) {
    if (clave.indexOf('sesion_') !== 0) return;
    try { if (JSON.parse(todas[clave]).vence < Date.now()) vencidas.push(clave); }
    catch (e) { vencidas.push(clave); }
  });
  propiedades.borrarVarias(vencidas);
}

/** Próximo momento en que son las HORA_NUEVO_INGRESO en la zona horaria de la planilla. */
function proximoIngreso() {
  const zona = zonaHoraria();
  const ahora = new Date();
  const h = horario();
  // Negocios de noche o 24 horas: la sesión dura unas horas desde que se ingresa
  if (h.sesion === 'horas') return new Date(ahora.getTime() + h.horasSesion * 3600 * 1000);
  const horaActual = Number(Utilities.formatDate(ahora, zona, 'H'));
  const dia = horaActual < h.horaIngreso ? ahora : new Date(ahora.getTime() + 24 * 3600 * 1000);
  const fecha = Utilities.formatDate(dia, zona, 'yyyy-MM-dd');
  const desfase = Utilities.formatDate(dia, zona, 'Z');            // ej: "-0300"
  const hh = ('0' + h.horaIngreso).slice(-2);
  return new Date(fecha + 'T' + hh + ':00:00' + desfase.slice(0, 3) + ':' + desfase.slice(3));
}

// ───────────────────────── Ventas ─────────────────────────

/** Catálogo y palabras clave para el buscador de productos de caja.html */
function datosVenta() {
  const productos = leerTodos('productos').map(function (p) {
    return { nombre: p.nombre, categoria: p.categoria, precio: p.precio, stock: p.stock, codigo: p.codigo || '' };
  });
  const palabras = leerTodos('palabras').map(function (p) {
    return { palabra: p.palabra, categoria: p.categoria };
  });
  const categorias = [CATEGORIA_PUCHOS, CATEGORIA_POR_DEFECTO];
  productos.concat(palabras).forEach(function (x) {
    if (x.categoria && categorias.indexOf(x.categoria) === -1) categorias.push(x.categoria);
  });
  // Caja inicial del turno (último cierre o último conteo, lo más reciente): la ven todos, también el empleado
  const caja = cajaInicialActual_();
  return { productos: productos, palabras: palabras, categorias: categorias, medios: MEDIOS_VENTA,
    cajaInicial: caja.monto, ultimoCierre: caja.desde, origenCaja: caja.origen, modoCaja: modoCaja(), finDia: horario().finDia,
    clientesFiado: saldosFiado().map(function (c) { return c.cliente; }),
    arca: (function () { const c = leerArca(); return c && c.cert && c.clave ? { activa: true, automatica: !!c.automatica, emisor: emisorFactura() } : { activa: false }; })() };
}

/**
 * Registra un ticket (1 o más productos, un medio de pago).
 * - Si un producto no existe en el stock, se crea con la categoría elegida o detectada.
 * - El precio puede ser distinto al del stock (no cambia el precio del stock).
 * - La fecha y hora las pone el servidor.
 * - Si llega dos veces el mismo ticket (reintento), no se duplica.
 */
/** Hora real de una operación cargada sin conexión (hasta 3 días atrás); si no viene o no es creíble, ahora. */
function momentoReal(ms) {
  const n = Number(ms), ahora = Date.now();
  return n && n > ahora - 3 * 24 * 3600 * 1000 && n < ahora + 5 * 60 * 1000 ? new Date(n) : new Date();
}

function registrarVenta(datos, sesion) {
  datos = datos || {};
  if (!datos.ticket) throw new Error('Falta el número de ticket');
  if (MEDIOS_VENTA.indexOf(datos.medio) === -1) throw new Error('Medio de pago inválido');
  const clienteFiado = datos.medio === 'Fiado' ? nombreCliente(datos.cliente) : '';
  if (datos.medio === 'Fiado' && !clienteFiado) throw new Error('Para fiar, escribí el nombre del cliente');
  const items = Array.isArray(datos.items) ? datos.items : [];
  if (!items.length) throw new Error('La venta no tiene productos');
  if (items.length > 60) throw new Error('Demasiados productos en una sola venta');
  items.forEach(function (item) {
    if (!String(item.producto || '').trim()) throw new Error('Hay un producto sin nombre');
    if (!(Number(item.cantidad) > 0)) throw new Error('Cantidad inválida en "' + item.producto + '"');
    if (!(Number(item.precio) > 0)) throw new Error('Precio inválido en "' + item.producto + '"');
  });
  // Cuánto se cobra en efectivo del total (el resto es Mercado Pago)
  const subtotales = items.map(function (item) { return redondear(redondear(Number(item.cantidad)) * redondear(Number(item.precio))); });
  const totalVenta = redondear(subtotales.reduce(function (a, b) { return a + b; }, 0));
  let efectivoVenta = datos.medio === 'Efectivo' ? totalVenta : 0;
  if (datos.medio === 'Mixto') {
    efectivoVenta = redondear(Number(datos.efectivo));
    if (!(efectivoVenta > 0) || !(efectivoVenta < totalVenta)) {
      throw new Error('En un pago mixto, el efectivo tiene que ser más de $0 y menos que el total de la venta');
    }
  }
  // El efectivo se reparte entre los productos en proporción a su subtotal (el último absorbe el redondeo)
  let efectivoAsignado = 0;
  const efectivoPorLinea = subtotales.map(function (sub, i) {
    if (i === subtotales.length - 1) return redondear(efectivoVenta - efectivoAsignado);
    const parte = totalVenta ? redondear(sub * efectivoVenta / totalVenta) : 0;
    efectivoAsignado = redondear(efectivoAsignado + parte);
    return parte;
  });

  return conCandado(function () {
    const hojaVentas = obtenerHoja('ventas');
    const mapaVentas = mapaColumnas(hojaVentas);
    if (buscarFilaPorColumna(hojaVentas, mapaVentas, 'Ticket', datos.ticket) > 0) {
      return { ticket: datos.ticket, yaRegistrada: true };
    }

    const hojaProductos = obtenerHoja('productos');
    const mapaProductos = mapaColumnas(hojaProductos);
    const catalogo = {};
    leerConFilas('productos', hojaProductos, mapaProductos).forEach(function (x) {
      x.registro.fila = x.fila;
      catalogo[normalizar(x.registro.nombre)] = x.registro;
    });
    const palabras = leerTodos('palabras');
    const ahora = momentoReal(datos.momento);
    const atrasada = turnoDeVentaAtrasada_(ahora);
    const zona = zonaHoraria();
    const fecha = fechaComercial(ahora, zona);
    const hora = Utilities.formatDate(ahora, zona, 'HH:mm');
    let total = 0;

    items.forEach(function (item, indice) {
      const nombre = String(item.producto).trim().replace(/\s+/g, ' ').slice(0, 80);
      const clave = normalizar(nombre);
      let producto = catalogo[clave];
      if (!producto) {
        const categoria = limpiarCategoria(item.categoria) || detectarCategoria(nombre, palabras);
        const filaNueva = hojaProductos.getLastRow() + 1;
        producto = crearRegistro('productos', { nombre: nombre, categoria: categoria, precio: redondear(Number(item.precio)), stock: 0 });
        producto.fila = filaNueva;
        catalogo[clave] = producto;
        aprenderPalabraClave(nombre, categoria, palabras);
      }
      const cantidad = redondear(Number(item.cantidad));
      const precio = redondear(Number(item.precio));
      const subtotal = redondear(cantidad * precio);
      total += subtotal;
      // Descuenta del stock. Si no alcanza queda en 0: la venta se registra igual.
      const stockNuevo = Math.max(0, redondear((Number(producto.stock) || 0) - cantidad));
      if (stockNuevo !== (Number(producto.stock) || 0)) {
        escribirFila(hojaProductos, 'productos', producto.fila, { stock: stockNuevo }, mapaProductos, true);
      }
      producto.stock = stockNuevo;
      crearRegistro('ventas', {
        ticket: datos.ticket, fecha: fecha, hora: hora,
        vendedor: sesion.nombre, rol: NOMBRE_ROL[sesion.rol],
        producto: producto.nombre, categoria: producto.categoria,
        cantidad: cantidad, precio: precio, subtotal: subtotal, medio: datos.medio,
        montoEfectivo: efectivoPorLinea[indice], montoMercadoPago: datos.medio === 'Fiado' ? 0 : redondear(subtotal - efectivoPorLinea[indice]),
        conteo: atrasada.conteo, cierre: atrasada.cierre
      }, ahora);
    });
    if (atrasada.cierre) recalcularCierre_(atrasada.cierre, datos.ticket);
    if (clienteFiado) {
      crearRegistro('fiados', { fecha: fecha, hora: hora, cliente: clienteFiado, tipo: 'Fiado', monto: redondear(total), medio: '',
        ticket: datos.ticket, detalle: items.map(function (i) { return redondear(Number(i.cantidad)) + ' × ' + String(i.producto).trim(); }).join(', ').slice(0, 300),
        usuario: sesion.nombre }, ahora);
      return { ticket: datos.ticket, total: redondear(total), efectivo: 0, mercadoPago: 0, fiado: redondear(total), cliente: clienteFiado, fecha: fecha, hora: hora };
    }
    return { ticket: datos.ticket, total: redondear(total), efectivo: efectivoVenta, mercadoPago: redondear(total - efectivoVenta), fecha: fecha, hora: hora };
  });
}

/**
 * Ventas que ve cada rol en caja.html (solo el monto de cada venta, nunca el total acumulado):
 *  - empleado: las suyas desde su último "me retiro"
 *  - gerente: todas las que todavía no entraron en un cierre de caja
 */
function misVentas(sesion) {
  const enConteo = sesion.rol === 'empleado' && modoCaja() === 'conteo';
  const lineas = leerTodos('ventas').filter(function (v) {
    // empleado: desde su último "me retiro"; en modo conteo, además arranca de cero después de cada conteo (o cierre)
    if (sesion.rol === 'empleado') return v.rol === NOMBRE_ROL.empleado && v.vendedor === sesion.nombre && !v.retiro && !v.conteo && !(enConteo && v.cierre);
    return sinTurno_(v);
  });
  const tickets = {};
  const orden = [];
  lineas.forEach(function (v) {
    if (!tickets[v.ticket]) {
      tickets[v.ticket] = { ticket: v.ticket, fecha: v.fecha, hora: v.hora, medio: v.medio, vendedor: v.vendedor, registrado: v.registrado, items: [], monto: 0, efectivo: 0, mercadoPago: 0 };
      orden.push(v.ticket);
    }
    tickets[v.ticket].items.push({ producto: v.producto, cantidad: v.cantidad, precio: v.precio, subtotal: v.subtotal });
    tickets[v.ticket].monto = redondear(tickets[v.ticket].monto + v.subtotal);
    const partes = partesDePago(v);
    tickets[v.ticket].efectivo = redondear(tickets[v.ticket].efectivo + partes.efectivo);
    tickets[v.ticket].mercadoPago = redondear(tickets[v.ticket].mercadoPago + partes.mercadoPago);
  });
  return orden.map(function (t) { return tickets[t]; }).reverse().slice(0, 300);
}

/** Cuánto de una línea de venta fue efectivo y cuánto Mercado Pago (las ventas viejas no tienen los montos). */
function partesDePago(v) {
  const monto = Number(v.subtotal) || 0;
  const ef = Number(v.montoEfectivo) || 0;
  const mp = Number(v.montoMercadoPago) || 0;
  if (v.medio === 'Fiado') return { efectivo: 0, mercadoPago: 0 };
  if (v.medio === 'Mixto' || ef || mp) return { efectivo: ef, mercadoPago: mp };
  return v.medio === 'Efectivo' ? { efectivo: monto, mercadoPago: 0 } : { efectivo: 0, mercadoPago: monto };
}

/** Separa lo vendido en: efectivo y MP (sin puchos), y puchos (efectivo y MP). */
function totalizar(lineas) {
  const t = { efectivo: 0, mercadoPago: 0, puchosEfectivo: 0, puchosMercadoPago: 0, total: 0, cantidadVentas: 0, fiado: 0, cobrosFiado: 0 };
  const tickets = {};
  lineas.forEach(function (v) {
    const monto = Number(v.subtotal) || 0;
    const partes = partesDePago(v);
    // Cobro de un fiado: es plata que entra a la caja, pero no una venta nueva
    if (v.categoria === CATEGORIA_COBRO_FIADO) { t.efectivo += partes.efectivo; t.mercadoPago += partes.mercadoPago; t.cobrosFiado += monto; return; }
    if (v.medio === 'Fiado') t.fiado += monto;
    if (v.categoria === CATEGORIA_PUCHOS) { t.puchosEfectivo += partes.efectivo; t.puchosMercadoPago += partes.mercadoPago; }
    else { t.efectivo += partes.efectivo; t.mercadoPago += partes.mercadoPago; }
    t.total += monto;
    tickets[v.ticket] = true;
  });
  Object.keys(t).forEach(function (k) { t[k] = redondear(t[k]); });
  t.cantidadVentas = Object.keys(tickets).length;
  return t;
}

/* ═════════════════ KIOSCO DE DEMOSTRACIÓN ═════════════════
 * Link público: https://tuappdenegocio.com.ar/kioscos/app/?k=demo  · clave de administración: demo1234 · empleado: 1111
 * prepararDemo() se ejecuta UNA vez desde el editor: crea el kiosco "demo", carga datos de ejemplo
 * y programa restaurarDemo() todas las noches (borra lo que hayan tocado los visitantes).
 */
const CODIGO_DEMO = 'demo';
const CLAVE_DEMO = 'demo1234';
const ACCIONES_BLOQUEADAS_DEMO = ['modoCaja', 'horario', 'guardarConfiguracion', 'subirLogo', 'crearSucursal', 'abrirSucursal', 'archivarAhora', 'arcaGuardar', 'arcaProbar', 'facturarTicket', 'notaCreditoTicket'];

function prepararDemo() {
  if (!MODO_MULTI) throw new Error('La demo es para el modo de varios kioscos');
  if (!buscarCliente(CODIGO_DEMO)) {
    crearKiosco({ negocio: 'Kiosco Demo', codigo: CODIGO_DEMO, responsable: 'Demo', email: Session.getEffectiveUser().getEmail() || 'demo@tuappdenegocio.com.ar',
      telefono: '', claveAdmin: CLAVE_DEMO }, { interno: true, estado: 'Activo', vence: '2099-12-31' });
  }
  ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'restaurarDemo'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('restaurarDemo').timeBased().everyDays(1).atHour(4).create();
  return restaurarDemo();
}

/** Escribe muchos registros de una sola vez (mucho más rápido que crearRegistro uno por uno) */
function escribirLote(tipo, registros) {
  if (!registros.length) return;
  const hoja = obtenerHoja(tipo), columnas = ESQUEMA[tipo].columnas;
  const titulos = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(String);
  const ahora = new Date();
  const valores = registros.map(function (r) {
    r.id = r.id || Utilities.getUuid(); r.registrado = r.registrado || ahora;
    return titulos.map(function (t) { const c = columnas.filter(function (x) { return x[1] === t; })[0]; return sinFormula(c && r[c[0]] !== undefined ? r[c[0]] : ''); });
  });
  const desde = hoja.getLastRow() + 1;
  hoja.getRange(desde, 1, valores.length, titulos.length).setValues(valores);
  columnas.forEach(function (c) { const col = titulos.indexOf(c[1]) + 1; if (col > 0) hoja.getRange(desde, col, valores.length, 1).setNumberFormat(FORMATOS[c[2]]); });
}

function restaurarDemo() {
  const error = abrirKiosco(CODIGO_DEMO);
  if (error) throw new Error(error.error);
  almacen().setProperty('config', JSON.stringify({
    claveAdmin: hashGuardar(CLAVE_DEMO), nombreAdmin: 'Dueño (demo)',
    usuarios: [{ id: 'demo1', clave: hashGuardar('1111'), rol: 'empleado', nombre: 'Lucía' }, { id: 'demo2', clave: hashGuardar('2222'), rol: 'gerente', nombre: 'Martín' }],
    negocio: { nombre: 'Kiosco Demo', subtitulo: 'Datos de ejemplo · se reinicia cada noche', logo: '', colorPrincipal: '#7c3aed', colorAcento: '#facc15' }
  }));
  cacheInvalidar_('kio_' + CODIGO_DEMO);
  try { return restaurarDemoDatos_(); } finally { cacheInvalidar_('kio_' + CODIGO_DEMO); }
}
function restaurarDemoDatos_() {
  return conCandado(function () {
    // Vaciar todo lo que cargan los visitantes
    Object.keys(ESQUEMA).forEach(function (tipo) {
      if (tipo === 'palabras' || tipo === 'equipos') return;
      const h = obtenerHoja(tipo);
      if (h.getLastRow() > 1) h.getRange(2, 1, h.getLastRow() - 1, h.getLastColumn()).clearContent();
    });
    const ahora = new Date(), zona = zonaHoraria();
    const dia = function (n) { const d = new Date(ahora.getTime() - n * 864e5); return Utilities.formatDate(d, zona, 'yyyy-MM-dd'); };
    const productos = [
      ['Coca-Cola 500 ml', 'BEBIDAS', 1500, 24, '7790895000997', 950], ['Agua Villavicencio 500 ml', 'BEBIDAS', 900, 30, '7798062540017', 520],
      ['Speed 250 ml', 'BEBIDAS', 1300, 12, '', 800], ['Alfajor Jorgito', 'GOLOSINAS', 800, 40, '7790040613508', 450],
      ['Alfajor Guaymallén', 'GOLOSINAS', 450, 50, '', 230], ['Chicle Beldent menta', 'GOLOSINAS', 700, 35, '', 380],
      ['Chocolate Milka 55 g', 'GOLOSINAS', 2100, 10, '', 1300], ['Papas Lays 85 g', 'SNACKS', 2300, 8, '', 1450],
      ['Galletitas Oreo', 'GALLETITAS', 1600, 15, '7622300830151', 980], ['Marlboro Box 20', 'PUCHOS', 3600, 40, '', 3100],
      ['Philip Morris Box 20', 'PUCHOS', 3300, 30, '', 2850], ['Encendedor Bic', 'VARIOS', 1200, 6, '', 650],
      ['Pilas AA x2', 'VARIOS', 2500, 0, '', 1500], ['Carga SUBE', 'SERVICIOS', 1000, 0, '', 0]
    ];
    escribirLote('productos', productos.map(function (p) { return { nombre: p[0], categoria: p[1], precio: p[2], stock: p[3], codigo: p[4], costo: p[5] }; }));
    const ventas = [], cierres = [], conteos = [];
    // Ventas de los últimos 20 días: las viejas entraron en cierres; las de los últimos 3 días, en conteos de efectivo (para ver la tabla)
    const medios = ['Efectivo', 'Efectivo', 'Mercado Pago', 'Efectivo', 'Mercado Pago'];
    let semilla = 7;
    const azar = function (n) { semilla = (semilla * 9301 + 49297) % 233280; return Math.floor(semilla / 233280 * n); };
    for (let d = 20; d >= 0; d--) {
      const cantidad = 6 + azar(8);
      let efectivoDia = 0;
      for (let v = 0; v < cantidad; v++) {
        const p = productos[azar(productos.length - 1)], cant = 1 + azar(2), medio = medios[azar(medios.length)];
        const sub = p[2] * cant;
        if (medio === 'Efectivo') efectivoDia += sub;
        ventas.push({ ticket: 'demo-' + d + '-' + v, fecha: dia(d), hora: String(8 + azar(13)).padStart(2, '0') + ':' + String(azar(60)).padStart(2, '0'),
          vendedor: v % 2 ? 'Lucía' : 'Martín', rol: v % 2 ? 'Empleado' : 'Gerente', producto: p[0], categoria: p[1], cantidad: cant, precio: p[2], subtotal: sub,
          medio: medio, montoEfectivo: medio === 'Efectivo' ? sub : 0, montoMercadoPago: medio === 'Efectivo' ? 0 : sub, cierre: d > 3 ? 'cierre-demo-' + d : '', conteo: d > 0 && d <= 3 ? 'conteo-demo-' + d : '' });
      }
      if (d > 0 && d <= 3) conteos.push({ id: 'conteo-demo-' + d, fecha: dia(d), hora: '21:' + String(10 + d * 7), conto: 'Lucía', rol: 'Empleado',
        cajaInicial: 5000, separado: efectivoDia - (d === 2 ? 300 : 0), salidas: 0, detalle: '', registrado: new Date(ahora.getTime() - d * 864e5) });
      if (d > 3) cierres.push({ id: 'cierre-demo-' + d, fecha: dia(d), turno: 'Noche', responsable: 'Martín', fondoInicial: 5000,
        efectivoContado: 5000, efectivoResto: 0, diferencia: d % 6 === 0 ? -200 : 0, fondoSiguiente: 5000, estado: d < 6 ? 'Sin revisar' : 'Revisado', origen: 'Gerente', observaciones: '' });
    }
    escribirLote('ventas', ventas); escribirLote('cierres', cierres); escribirLote('conteos', conteos);
    // Fiados
    crearRegistro('fiados', { fecha: dia(5), hora: '18:20', cliente: 'Don José (vecino)', tipo: 'Fiado', monto: 6200, ticket: 'demo-f1', detalle: '2 × Coca-Cola 500 ml, 1 × Marlboro Box 20', usuario: 'Lucía' });
    crearRegistro('fiados', { fecha: dia(2), hora: '10:05', cliente: 'Don José (vecino)', tipo: 'Pago', monto: 3000, medio: 'Efectivo', ticket: 'demo-cf1', detalle: '', usuario: 'Martín' });
    crearRegistro('fiados', { fecha: dia(1), hora: '20:40', cliente: 'Carla del 3°B', tipo: 'Fiado', monto: 2300, ticket: 'demo-f2', detalle: '1 × Papas Lays 85 g', usuario: 'Lucía' });
    // Proveedores, deudas, pagos y gastos
    [['Distribuidora Norte', 'VARIOS', 'Golosinas', 'Martes y viernes'], ['Massalin Particulares', 'PUCHOS', 'Cigarrillos', 'Lunes'], ['Coca-Cola FEMSA', 'VARIOS', 'Bebidas', 'Jueves']]
      .forEach(function (p) { crearRegistro('proveedores', { nombre: p[0], categoria: p[1], rubro: p[2], telefono: '', diasVisita: p[3], notas: '' }); });
    crearRegistro('deudas', { fecha: dia(9), proveedor: 'Distribuidora Norte', comprobante: 'FC A 0003-0001234', monto: 85000, vencimiento: dia(-3), notas: '' });
    crearRegistro('deudas', { fecha: dia(12), proveedor: 'Massalin Particulares', comprobante: 'FC A 0012-0045678', monto: 240000, vencimiento: dia(1), notas: '' });
    crearRegistro('pagos', { fecha: dia(4), proveedor: 'Coca-Cola FEMSA', tipo: 'Contado', categoria: 'VARIOS', monto: 62000, medio: 'Efectivo', comprobante: '', notas: '' });
    crearRegistro('pagos', { fecha: dia(3), proveedor: 'Massalin Particulares', tipo: 'A cuenta', categoria: 'PUCHOS', monto: 100000, medio: 'Transferencia', comprobante: '', notas: '' });
    [['Alquiler', 'Alquiler del local', 450000], ['Luz', 'Edenor', 68000], ['Sueldos', 'Quincena Lucía', 300000]].forEach(function (g, i) {
      crearRegistro('gastos', { fecha: dia(10 - i * 3), categoria: g[0], descripcion: g[1], monto: g[2], medio: 'Transferencia', notas: '' });
    });
    return 'Demo restaurada: ' + productos.length + ' productos';
  });
}

/* ═════════════════ FACTURA ELECTRÓNICA (usa Arca.gs) ═════════════════ */
function leerArca() { try { return JSON.parse(almacen().getProperty('arca') || 'null'); } catch (e) { return null; } }

function guardarArca(d) {
  const anterior = leerArca() || {};
  if (d.borrarCertificado) { anterior.cert = ''; anterior.clave = ''; }
  const conf = arcaValidarConf(d, anterior);
  if (d.clave && d.clave !== anterior.clave) conf.cert = d.cert || '';   // clave nueva = hay que pedir un certificado nuevo
  almacen().setProperty('arca', JSON.stringify(conf));
  return arcaConfPublica(conf);
}

/**
 * Emite la factura de un ticket ya registrado. El total sale de la planilla (no del navegador).
 * datos = { ticket, docTipo, docNro, nombreCliente }
 */
function facturarTicket(datos, sesion) {
  const conf = leerArca();
  if (!conf || !conf.cert || !conf.clave) throw new Error('Primero configurá la factura electrónica en Accesos › Factura electrónica');
  const ticket = String(datos.ticket || '');
  const ya = leerTodos('facturas').filter(function (f) { return f.ticket === ticket && ticket && !/^NC/.test(f.letra) && !f.anulada; })[0];
  if (ya) return Object.assign({ yaEmitida: true, items: itemsDeTicket(ticket) }, ya, { tipo: ARCA.TIPOS[ya.letra] });
  const items = itemsDeTicket(ticket);
  if (!items.length) throw new Error('No encontré ese ticket');
  if (items.some(function (i) { return i.categoria === CATEGORIA_COBRO_FIADO; })) throw new Error('Los cobros de fiado no se facturan: se factura la venta original');
  const total = redondear(items.reduce(function (t, i) { return t + Number(i.subtotal); }, 0));
  const fecha = Utilities.formatDate(new Date(), zonaHoraria(), 'yyyy-MM-dd');
  const f = arcaFacturar(conf, almacen(), { total: total, fecha: fecha, docTipo: datos.docTipo, docNro: datos.docNro });
  conCandado(function () {
    crearRegistro('facturas', { fecha: f.fecha, ticket: ticket, letra: f.letra, puntoVenta: f.puntoVenta, numero: f.numero, total: f.total,
      docTipo: String(f.docTipo), docNro: f.docNro, cae: f.cae, venceCae: f.venceCae, ambiente: conf.produccion ? 'Producción' : 'Pruebas', qr: f.qr, usuario: sesion.nombre });
  });
  return Object.assign(f, { items: items, nombreCliente: String(datos.nombreCliente || '').slice(0, 60) });
}

/** Anula la factura de un ticket con una nota de crédito por el mismo importe (solo administración) */
function notaCreditoTicket(datos, sesion) {
  const conf = leerArca();
  if (!conf || !conf.cert || !conf.clave) throw new Error('La factura electrónica no está configurada');
  const ticket = String(datos.ticket || '');
  const facturas = leerTodos('facturas');
  const f = facturas.filter(function (x) { return x.ticket === ticket && !/^NC/.test(x.letra); })[0];
  if (!f) throw new Error('Ese ticket no tiene factura');
  const nc = facturas.filter(function (x) { return x.ticket === ticket && /^NC/.test(x.letra); })[0];
  if (nc) return Object.assign({ yaEmitida: true }, nc, { tipo: ARCA.TIPOS['NC_' + f.letra] });
  const fecha = Utilities.formatDate(new Date(), zonaHoraria(), 'yyyy-MM-dd');
  const fechaFactura = f.fecha instanceof Date ? Utilities.formatDate(f.fecha, zonaHoraria(), 'yyyy-MM-dd') : String(f.fecha).slice(0, 10);
  const r = arcaFacturar(conf, almacen(), { total: Number(f.total), fecha: fecha, docTipo: Number(f.docTipo) || 99, docNro: f.docNro,
    asociado: { tipo: ARCA.TIPOS[f.letra], puntoVenta: f.puntoVenta, numero: f.numero, fecha: fechaFactura } });
  conCandado(function () {
    crearRegistro('facturas', { fecha: r.fecha, ticket: ticket, letra: r.letra, puntoVenta: r.puntoVenta, numero: r.numero, total: r.total,
      docTipo: String(r.docTipo), docNro: r.docNro, cae: r.cae, venceCae: r.venceCae, ambiente: conf.produccion ? 'Producción' : 'Pruebas', qr: r.qr, usuario: sesion.nombre });
  });
  return Object.assign(r, { items: [{ producto: 'Anula factura ' + f.letra + ' ' + String(f.puntoVenta).padStart(5, '0') + '-' + String(f.numero).padStart(8, '0'), cantidad: 1, precio: Number(f.total) }] });
}

function itemsDeTicket(ticket) {
  return leerTodos('ventas').filter(function (v) { return v.ticket === ticket; })
    .map(function (v) { return { producto: v.producto, cantidad: v.cantidad, precio: v.precio, subtotal: v.subtotal, categoria: v.categoria }; });
}

/** Datos del emisor para imprimir (sin clave ni certificado) */
function emisorFactura() {
  const c = leerArca(); if (!c) return null;
  return { razonSocial: c.razonSocial, cuit: c.cuit, domicilio: c.domicilio, condicionIva: c.condicionIva, inicioActividades: c.inicioActividades, nombre: leerConfig().negocio.nombre };
}

/* ═════════════════ FIADOS (cuentas corrientes de clientes) ═════════════════ */

function nombreCliente(v) { return String(v || '').trim().replace(/\s+/g, ' ').slice(0, 60); }

/** Saldo de cada cliente: lo fiado menos lo pagado. Ordenado por quien más debe. */
function saldosFiado() {
  const porCliente = {};
  leerTodos('fiados').forEach(function (m) {
    const clave = normalizar(m.cliente);
    const c = porCliente[clave] = porCliente[clave] || { cliente: m.cliente, saldo: 0, fiado: 0, pagado: 0, ultimo: '' };
    const monto = Number(m.monto) || 0;
    if (m.tipo === 'Pago') { c.saldo -= monto; c.pagado += monto; } else { c.saldo += monto; c.fiado += monto; }
    if (String(m.fecha) > c.ultimo) c.ultimo = String(m.fecha);
  });
  return Object.keys(porCliente).map(function (k) {
    const c = porCliente[k]; c.saldo = redondear(c.saldo); c.fiado = redondear(c.fiado); c.pagado = redondear(c.pagado); return c;
  }).sort(function (a, b) { return b.saldo - a.saldo; });
}

function movimientosFiado(cliente) {
  const clave = normalizar(cliente);
  return leerTodos('fiados').filter(function (m) { return !cliente || normalizar(m.cliente) === clave; }).reverse().slice(0, 300);
}

/**
 * El cliente paga (todo o una parte) de lo que debe. Queda en la libreta y entra a la caja
 * como una línea "Cobro de fiado" para que el cierre la cuente (no suma como venta nueva).
 */
function cobrarFiado(datos, sesion) {
  datos = datos || {};
  const cliente = nombreCliente(datos.cliente);
  const monto = redondear(Number(datos.monto));
  if (!cliente) throw new Error('Falta el cliente');
  if (!(monto > 0)) throw new Error('Monto inválido');
  if (['Efectivo', 'Mercado Pago'].indexOf(datos.medio) === -1) throw new Error('Medio de pago inválido');
  return conCandado(function () {
    if (datos.id && leerTodos('fiados').some(function (m) { return m.id === datos.id; })) return { id: datos.id, yaRegistrado: true };
    const ahora = momentoReal(datos.momento), zona = zonaHoraria();
    const fecha = fechaComercial(ahora, zona), hora = Utilities.formatDate(ahora, zona, 'HH:mm');
    const ticket = 'CF-' + Utilities.getUuid().slice(0, 8);
    const atrasada = turnoDeVentaAtrasada_(ahora);
    const mov = crearRegistro('fiados', { id: datos.id, fecha: fecha, hora: hora, cliente: cliente, tipo: 'Pago', monto: monto, medio: datos.medio,
      ticket: ticket, detalle: String(datos.nota || '').slice(0, 200), usuario: sesion.nombre }, ahora);
    crearRegistro('ventas', { ticket: ticket, fecha: fecha, hora: hora, vendedor: sesion.nombre, rol: NOMBRE_ROL[sesion.rol],
      producto: 'Cobro de fiado: ' + cliente, categoria: CATEGORIA_COBRO_FIADO, cantidad: 1, precio: monto, subtotal: monto, medio: datos.medio,
      montoEfectivo: datos.medio === 'Efectivo' ? monto : 0, montoMercadoPago: datos.medio === 'Mercado Pago' ? monto : 0,
      conteo: atrasada.conteo, cierre: atrasada.cierre }, ahora);
    if (atrasada.cierre) recalcularCierre_(atrasada.cierre, ticket);
    const saldo = saldosFiado().filter(function (c) { return normalizar(c.cliente) === normalizar(cliente); })[0];
    return { id: mov.id, cliente: cliente, monto: monto, saldo: saldo ? saldo.saldo : 0 };
  });
}

/* ═════════════════ IMPORTAR PRODUCTOS (desde Excel / CSV de otro sistema) ═════════════════
 * filas: [{ nombre, categoria, precio, stock, codigo, costo }] ya mapeadas en el navegador.
 * modo "sumar": los productos que ya existen suman stock y actualizan precio; "reemplazar": pisan stock y precio.
 * Busca por código de barras y, si no tiene, por nombre.
 */
function importarProductos(filas, modo) {
  if (!Array.isArray(filas) || !filas.length) throw new Error('No hay filas para importar');
  if (filas.length > 5000) throw new Error('Máximo 5000 productos por vez');
  return conCandado(function () {
    const hoja = obtenerHoja('productos'), mapa = mapaColumnas(hoja);
    const porCodigo = {}, porNombre = {};
    leerConFilas('productos', hoja, mapa).forEach(function (x) {
      x.registro.fila = x.fila;
      if (x.registro.codigo) porCodigo[String(x.registro.codigo).trim()] = x.registro;
      porNombre[normalizar(x.registro.nombre)] = x.registro;
    });
    const palabras = leerTodos('palabras');
    const nuevos = [], res = { creados: 0, actualizados: 0, omitidos: 0, errores: [] };
    filas.forEach(function (f, i) {
      const nombre = String(f.nombre || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const codigo = String(f.codigo || '').trim().replace(/\.0+$/, '').slice(0, 40);
      const precio = numeroImportado(f.precio), stock = numeroImportado(f.stock), costo = numeroImportado(f.costo);
      if (!nombre) { res.omitidos++; if (res.errores.length < 20) res.errores.push('Fila ' + (i + 2) + ': sin nombre'); return; }
      const existente = (codigo && porCodigo[codigo]) || porNombre[normalizar(nombre)];
      if (existente) {
        const cambios = {};
        if (precio !== null && precio > 0) cambios.precio = precio;
        if (costo !== null) cambios.costo = costo;
        if (codigo && !existente.codigo) cambios.codigo = codigo;
        if (f.categoria) cambios.categoria = limpiarCategoria(f.categoria) || existente.categoria;
        if (stock !== null) cambios.stock = modo === 'reemplazar' ? Math.max(0, stock) : Math.max(0, redondear((Number(existente.stock) || 0) + stock));
        if (Object.keys(cambios).length) escribirFila(hoja, 'productos', existente.fila, cambios, mapa, true);
        if (stock && modo !== 'reemplazar' && stock > 0) registrarIngresoStock(existente.nombre, stock, cambios.stock);
        res.actualizados++;
        return;
      }
      const categoria = limpiarCategoria(f.categoria) || detectarCategoria(nombre, palabras);
      const reg = { id: Utilities.getUuid(), nombre: nombre, categoria: categoria, precio: precio && precio > 0 ? precio : 0,
        stock: stock && stock > 0 ? stock : 0, codigo: codigo, costo: costo === null ? '' : costo, registrado: new Date() };
      nuevos.push(reg);
      porNombre[normalizar(nombre)] = reg; if (codigo) porCodigo[codigo] = reg;
      res.creados++;
    });
    if (nuevos.length) {
      const titulos = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(String);
      const columnas = ESQUEMA.productos.columnas;
      const valores = nuevos.map(function (r) {
        return titulos.map(function (t) { const c = columnas.filter(function (x) { return x[1] === t; })[0]; return sinFormula(c && r[c[0]] !== undefined ? r[c[0]] : ''); });
      });
      const desde = hoja.getLastRow() + 1;
      hoja.getRange(desde, 1, valores.length, titulos.length).setValues(valores);
      columnas.forEach(function (c) {
        const col = titulos.indexOf(c[1]) + 1;
        if (col > 0) hoja.getRange(desde, col, valores.length, 1).setNumberFormat(FORMATOS[c[2]]);
      });
    }
    return res;
  });
}

/** "$ 1.234,50" / "1234.5" / "1,234.50" → número; vacío → null */
function numeroImportado(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return redondear(v);
  let s = String(v).replace(/[^\d,.\-]/g, '');
  if (!s) return null;
  const coma = s.lastIndexOf(','), punto = s.lastIndexOf('.');
  if (coma > punto) s = s.replace(/\./g, '').replace(',', '.');
  else if (punto > coma && coma >= 0) s = s.replace(/,/g, '');
  else if (coma < 0 && ((s.match(/\./g) || []).length > 1 || /^-?\d{1,3}\.\d{3}$/.test(s))) s = s.replace(/\./g, '');   // "1.500" = mil quinientos
  const n = Number(s);
  return isNaN(n) ? null : redondear(n);
}

/** Para la pantalla de cierre del gerente: lo vendido desde el último cierre. */
function resumenCaja(sesion) {
  const ultimo = ultimoCierre();
  // El gerente cuenta "a ciegas": solo recibe la caja inicial, nunca lo vendido ni lo esperado
  const caja = cajaInicialActual_();
  if (sesion && sesion.rol === 'gerente') {
    return { cajaInicial: caja.monto, hayCierreAnterior: !!ultimo || caja.origen === 'conteo', ultimoCierre: caja.desde, origenCaja: caja.origen, modoCaja: modoCaja(), finDia: horario().finDia };
  }
  const pendientes = leerTodos('ventas').filter(sinTurno_);
  const resumen = totalizar(pendientes);
  resumen.modoCaja = modoCaja();
  // Caja inicial = lo que se separó en el último cierre
  resumen.cajaInicial = caja.monto;
  resumen.origenCaja = caja.origen;
  resumen.hayCierreAnterior = !!ultimo || caja.origen === 'conteo';
  resumen.ultimoCierre = caja.desde;
  resumen.fondoSugerido = resumen.cajaInicial;   // compatibilidad con versiones anteriores de la página
  resumen.desde = pendientes.length ? pendientes[0].fecha + ' ' + pendientes[0].hora : '';
  return resumen;
}

function ultimoCierre() {
  const cierres = leerTodos('cierres').sort(function (a, b) {
    return (String(a.registrado) || a.fecha).localeCompare(String(b.registrado) || b.fecha);
  });
  return cierres[cierres.length - 1] || null;
}

/**
 * Cierre de caja (gerente o administración). Las ventas se toman de lo registrado (no se tipean)
 * y quedan marcadas con este cierre. Lo del gerente queda "Sin revisar" para administración.
 *
 * Caja: la caja inicial es lo que se separó en el cierre anterior (la pone el sistema).
 * Al cerrar, primero se separa un monto (fondoSiguiente = caja inicial del próximo) y después
 * se cuenta el resto (efectivoResto). Contado total = separado + resto.
 */
function enviarCierre(datos, sesion) {
  datos = datos || {};
  const n = function (clave) { return redondear(Number(datos[clave]) || 0); };
  const conResto = datos.efectivoResto !== undefined && datos.efectivoResto !== '';
  if (!conResto && (datos.efectivoContado === '' || datos.efectivoContado === undefined)) throw new Error('Falta el efectivo contado');

  return conCandado(function () {
    const hojaCierres = obtenerHoja('cierres');
    if (datos.id && buscarFila(hojaCierres, mapaColumnas(hojaCierres), datos.id, false)) {
      return { id: datos.id, yaRegistrado: true };
    }
    const hojaVentas = obtenerHoja('ventas');
    const mapaVentas = mapaColumnas(hojaVentas);
    const pendientes = leerConFilas('ventas', hojaVentas, mapaVentas).filter(function (x) { return sinTurno_(x.registro); });
    const t = totalizar(pendientes.map(function (x) { return x.registro; }));
    const ahora = new Date();

    const anterior = ultimoCierre(), caja = cajaInicialActual_();
    // caja inicial: lo último que quedó (cierre o conteo); el primer cierre de todos la tipea
    const cajaInicial = anterior || caja.origen === 'conteo' ? redondear(caja.monto) : n('fondoInicial');
    const separado = n('fondoSiguiente');
    const resto = conResto ? n('efectivoResto') : redondear(n('efectivoContado') - separado);
    const contadoTotal = redondear(separado + resto);
    const esperado = redondear(cajaInicial + t.efectivo + t.puchosEfectivo - n('pagosDesdeCaja') - n('retiros'));
    const cierre = crearRegistro('cierres', {
      id: datos.id,
      fecha: fechaComercial(ahora),
      turno: String(datos.turno || ''),
      responsable: sesion.nombre,
      fondoInicial: cajaInicial,
      ventasEfectivo: t.efectivo,
      ventasMercadoPago: t.mercadoPago,
      ventasPuchosEfectivo: t.puchosEfectivo,
      ventasPuchosMercadoPago: t.puchosMercadoPago,
      cantidadVentas: t.cantidadVentas,
      pagosDesdeCaja: n('pagosDesdeCaja'),
      detallePagosCaja: String(datos.detallePagosCaja || ''),
      retiros: n('retiros'),
      efectivoEsperado: esperado,
      efectivoContado: contadoTotal,
      efectivoResto: resto,
      diferencia: redondear(contadoTotal - esperado),
      fondoSiguiente: separado,
      observaciones: String(datos.observaciones || ''),
      estado: sesion.rol === 'admin' ? 'Revisado' : 'Sin revisar',
      origen: NOMBRE_ROL[sesion.rol]
    });
    marcarFilas(hojaVentas, mapaVentas, 'Cierre', pendientes.map(function (x) { return x.fila; }), cierre.id);
    if (sesion.rol === 'gerente') return { id: cierre.id, cajaInicial: cajaInicial, separado: separado };   // sin esperado ni diferencia
    return { id: cierre.id, cajaInicial: cajaInicial, efectivoEsperado: esperado, efectivoContado: contadoTotal, diferencia: cierre.diferencia };
  });
}

/**
 * "Me retiro" (gerente o empleado): registra su nombre y lo que vendió desde su último retiro,
 * marca esas ventas y CIERRA LA SESIÓN (hay que volver a ingresar la clave).
 * No se devuelve el total.
 */
function registrarRetiro(datos, sesion, token) {
  datos = datos || {};
  const resultado = conCandado(function () {
    const hojaRetiros = obtenerHoja('retiros');
    if (datos.id && buscarFila(hojaRetiros, mapaColumnas(hojaRetiros), datos.id, false)) {
      return { id: datos.id, yaRegistrado: true };
    }
    const hojaVentas = obtenerHoja('ventas');
    const mapaVentas = mapaColumnas(hojaVentas);
    const pendientes = leerConFilas('ventas', hojaVentas, mapaVentas).filter(function (x) {
      return x.registro.rol === NOMBRE_ROL[sesion.rol] && x.registro.vendedor === sesion.nombre && !x.registro.retiro;
    });
    const t = totalizar(pendientes.map(function (x) { return x.registro; }));
    const ahora = new Date();
    const zona = zonaHoraria();
    const retiro = crearRegistro('retiros', {
      id: datos.id,
      fecha: fechaComercial(ahora, zona),
      hora: Utilities.formatDate(ahora, zona, 'HH:mm'),
      empleado: sesion.nombre,
      rol: NOMBRE_ROL[sesion.rol],
      cantidadVentas: t.cantidadVentas,
      efectivo: t.efectivo,
      mercadoPago: t.mercadoPago,
      puchosEfectivo: t.puchosEfectivo,
      puchosMercadoPago: t.puchosMercadoPago,
      totalVendido: t.total
    });
    marcarFilas(hojaVentas, mapaVentas, 'Retiro empleado', pendientes.map(function (x) { return x.fila; }), retiro.id);
    return { id: retiro.id };
  });
  borrarSesion(token);
  return resultado;
}

// ───────────────────────── Categorías automáticas ─────────────────────────

function normalizar(texto) {
  return String(texto || '').toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9&]+/g, ' ').trim();
}

/** Busca palabras clave al principio de alguna palabra del nombre ("Marlboro Box 20" → PUCHOS). */
function detectarCategoria(nombre, palabras) {
  const encontrada = palabraQueCoincide(nombre, palabras);
  return encontrada ? (limpiarCategoria(encontrada.categoria) || CATEGORIA_POR_DEFECTO) : CATEGORIA_POR_DEFECTO;
}

/** La primera palabra clave que coincide con el nombre del producto (o null). */
function palabraQueCoincide(nombre, palabras) {
  const texto = ' ' + normalizar(nombre);
  const textoJunto = ' ' + normalizar(nombre).replace(/ /g, '');
  for (let i = 0; i < palabras.length; i++) {
    const palabra = normalizar(palabras[i].palabra);
    if (!palabra) continue;
    if (texto.indexOf(' ' + palabra) !== -1 || texto.indexOf(' ' + palabra.replace(/ /g, '')) !== -1 ||
        textoJunto.indexOf(' ' + palabra.replace(/ /g, '')) === 0) {
      return palabras[i];
    }
  }
  return null;
}

// Palabras que no sirven para identificar un producto (no se guardan como palabra clave)
const PALABRAS_IGNORADAS = ['box', 'pack', 'con', 'sin', 'del', 'las', 'los', 'una', 'uno', 'lata', 'botella',
  'paquete', 'sabor', 'grande', 'chico', 'chica', 'mini', 'light', 'zero', 'unidad', 'unidades', 'por', 'para'];

/**
 * Autogestión de categorías: cuando se crea un producto nuevo al vender y su nombre no coincide
 * con ninguna palabra clave, su primera palabra con sentido ("Gauloises Box 20" → "gauloises")
 * queda como palabra clave de la categoría elegida. Las palabras existentes no se tocan:
 * eso lo decide administración.
 */
function palabraClaveDe(nombre) {
  const palabras = normalizar(nombre).split(' ');
  for (let i = 0; i < palabras.length; i++) {
    const p = palabras[i];
    if (p.length >= 3 && !/^\d+$/.test(p) && PALABRAS_IGNORADAS.indexOf(p) === -1) return p;
  }
  return '';
}

function aprenderPalabraClave(nombre, categoria, palabras) {
  // Si el nombre ya coincide con alguna palabra clave, no hace falta aprender otra
  if (palabraQueCoincide(nombre, palabras)) return null;
  const palabra = palabraClaveDe(nombre);
  if (!palabra || !categoria) return null;
  const yaExiste = palabras.some(function (p) { return normalizar(p.palabra) === palabra; });
  if (yaExiste) return null;
  const nueva = crearRegistro('palabras', { palabra: palabra, categoria: categoria });
  palabras.push(nueva);   // así sirve también para los otros productos de esta misma venta
  return nueva;
}

function limpiarCategoria(categoria) {
  return String(categoria || '').trim().toUpperCase().slice(0, 30);
}

// ───────────────────────── Operaciones generales (admin) ─────────────────────────

function listarTodo() {
  archivarSiCorresponde();
  const salida = {};
  Object.keys(ESQUEMA).forEach(function (tipo) {
    if (tipo !== 'ventas') salida[tipo] = leerTodos(tipo);   // las ventas se piden por mes
  });
  salida.modoCaja = modoCaja();
  salida.horario = horario();
  salida.ventasConteos = salida.conteos.length ? ventasPorConteo() : {};
  return salida;
}

function ventasDelMes(mes) {
  if (!/^\d{4}-\d{2}$/.test(mes || '')) throw new Error('Mes inválido');
  return ventasEntre(mes + '-01', mes + '-31');
}

/**
 * Ventas de un turno de caja: las que quedaron marcadas con ese cierre ('' = turno actual, todavía sin cierre).
 * Si el cierre es de hace varios meses, sus ventas pueden estar en "Archivo ventas AAAA" (ese año y el anterior).
 */
function ventasPorTurno(idCierre, idConteo) {
  idCierre = String(idCierre || ''); idConteo = String(idConteo || '');
  const actuales = leerTodos('ventas');
  if (!idCierre && !idConteo) return actuales.filter(sinTurno_);
  const campo = idConteo ? 'conteo' : 'cierre', id = idConteo || idCierre;
  const evento = leerTodos(idConteo ? 'conteos' : 'cierres').find(function (c) { return c.id === id; });
  if (!evento) throw new Error(idConteo ? 'No encontramos ese conteo de efectivo' : 'No encontramos ese cierre de caja');
  const lista = actuales.filter(function (v) { return v[campo] === id; });
  const fecha = String(evento.fecha || '').slice(0, 10), corte = fechaCorteArchivo();
  // un turno que terminó hasta un mes después del corte puede tener ventas ya archivadas
  const mesDespues = Number(corte.slice(5, 7)) === 12 ? (Number(corte.slice(0, 4)) + 1) + '-01-01' : corte.slice(0, 5) + ('0' + (Number(corte.slice(5, 7)) + 1)).slice(-2) + '-01';
  if (fecha && fecha < mesDespues) {
    const vistos = {};
    lista.forEach(function (v) { vistos[v.id] = true; });
    [Number(fecha.slice(0, 4)) - 1, Number(fecha.slice(0, 4))].forEach(function (anio) {
      const hoja = hojaArchivo(String(anio), null, false);
      if (!hoja) return;
      leerConFilas('ventas', hoja, mapaColumnas(hoja)).forEach(function (x) {
        if (x.registro[campo] === id && !vistos[x.registro.id]) { vistos[x.registro.id] = true; lista.push(x.registro); }
      });
    });
  }
  return lista;
}

/** Venta del turno en curso: todavía no entró en un cierre ni en un conteo. */
function sinTurno_(v) { return !v.cierre && !v.conteo; }

/* ───────────────────────── Modo de caja: cierre o conteo ─────────────────────────
 * Cada kiosco (y cada sucursal) elige cómo controla la plata:
 *  - "cierre": el gerente o administración cierran la caja (como siempre).
 *  - "conteo": el empleado (o administración) cuenta el efectivo: deja una caja inicial y separa el resto.
 * Las ventas quedan marcadas con el cierre o con el conteo que las incluyó, nunca con los dos.
 */
function modoCaja() { return almacen().getProperty('modoCaja') === 'conteo' ? 'conteo' : 'cierre'; }
function cambiarModoCaja(modo) {
  modo = modo === 'conteo' ? 'conteo' : 'cierre';
  if (modo !== modoCaja()) {
    almacen().setProperty('modoCaja', modo);
    almacen().setProperty('modoCajaDesde', Utilities.formatDate(new Date(), zonaHoraria(), "yyyy-MM-dd HH:mm:ss"));
  }
  return { modoCaja: modo, desde: almacen().getProperty('modoCajaDesde') || '' };
}

/* ───────────────────────── Horario del negocio ─────────────────────────
 * finDia: minutos después de medianoche en que termina el día del negocio (0 = medianoche, máx. 12 h).
 *   Ej. 360 = 06:00: una venta a las 02:00 del martes cuenta para el lunes. Sirve para 24 horas y para los que cierran tarde.
 * Sesión: "hora" = vence todos los días a horaIngreso (como siempre, 8 h); "horas" = dura horasSesion desde que se ingresa
 *   (para no cortar al que trabaja de noche).
 * La hora real ("Registrado", la factura de ARCA) no cambia: solo la fecha del negocio.
 */
function horario() {
  let h = {};
  try { h = JSON.parse(almacen().getProperty('horario') || '{}') || {}; } catch (e) { h = {}; }
  const fin = Math.round(Number(h.finDia) || 0);
  const hi = Math.round(Number(h.horaIngreso));
  const hs = Math.round(Number(h.horasSesion) || 12);
  return {
    finDia: fin >= 0 && fin <= 720 ? fin : 0,
    sesion: h.sesion === 'horas' ? 'horas' : 'hora',
    horaIngreso: hi >= 0 && hi <= 23 ? hi : HORA_NUEVO_INGRESO,
    horasSesion: Math.min(Math.max(hs, 4), 24)
  };
}
function guardarHorario(datos) {
  datos = datos || {};
  const fin = Math.round(Number(datos.finDia)), hi = Math.round(Number(datos.horaIngreso)), hs = Math.round(Number(datos.horasSesion));
  if (!(fin >= 0 && fin <= 720)) throw new Error('El día tiene que terminar entre las 00:00 y las 12:00');
  const sesion = datos.sesion === 'horas' ? 'horas' : 'hora';
  if (sesion === 'hora' && !(hi >= 0 && hi <= 23)) throw new Error('Elegí a qué hora se vuelve a ingresar');
  if (sesion === 'horas' && !(hs >= 4 && hs <= 24)) throw new Error('La sesión puede durar de 4 a 24 horas');
  const actual = horario();
  const nuevo = { finDia: fin, sesion: sesion, horaIngreso: sesion === 'hora' ? hi : actual.horaIngreso, horasSesion: sesion === 'horas' ? hs : actual.horasSesion };
  almacen().setProperty('horario', JSON.stringify(nuevo));
  return nuevo;
}
/** Fecha del negocio (yyyy-MM-dd) de un momento: antes de que termine el día, cuenta para el día anterior. */
function fechaComercial(momento, zona) {
  const fin = horario().finDia;
  return Utilities.formatDate(new Date((momento || new Date()).getTime() - fin * 60000), zona || zonaHoraria(), 'yyyy-MM-dd');
}

/**
 * Conteo de efectivo. datos = { id, cajaInicial, monto, salidas?, detalle?, momento? }
 * Marca con este conteo todas las ventas que todavía no tenían cierre ni conteo. Si llega dos veces, no se duplica.
 */
function registrarConteo(datos, sesion) {
  datos = datos || {};
  const numero = function (k, obligatorio) {
    const v = datos[k];
    if (v === '' || v === undefined || v === null) { if (obligatorio) throw new Error(k === 'cajaInicial' ? 'Falta la caja inicial (lo que queda en la caja)' : 'Falta el efectivo separado'); return 0; }
    const x = Number(v);
    if (!isFinite(x) || x < 0) throw new Error('Los montos tienen que ser números de 0 para arriba');
    return redondear(x);
  };
  const cajaInicial = numero('cajaInicial', true), separado = numero('monto', true), salidas = numero('salidas', false);
  return conCandado(function () {
    const hojaConteos = obtenerHoja('conteos');
    if (datos.id) {
      const fila = buscarFila(hojaConteos, mapaColumnas(hojaConteos), String(datos.id), false);
      if (fila) return { id: String(datos.id), yaRegistrado: true };
    }
    const ahora = momentoReal(datos.momento), zona = zonaHoraria();
    const conteo = crearRegistro('conteos', {
      id: datos.id ? String(datos.id) : '', fecha: fechaComercial(ahora, zona), hora: Utilities.formatDate(ahora, zona, 'HH:mm'),
      conto: sesion.nombre, rol: NOMBRE_ROL[sesion.rol], cajaInicial: cajaInicial, separado: separado, salidas: salidas,
      detalle: String(datos.detalle || '').slice(0, 300)
    }, ahora);
    const hojaVentas = obtenerHoja('ventas'), mapaVentas = mapaColumnas(hojaVentas);
    const pendientes = leerConFilas('ventas', hojaVentas, mapaVentas).filter(function (x) { return sinTurno_(x.registro); });
    marcarFilas(hojaVentas, mapaVentas, 'Conteo', pendientes.map(function (x) { return x.fila; }), conteo.id);
    return { id: conteo.id, ventas: pendientes.length };
  });
}

/**
 * Una venta cargada sin internet que se sube DESPUÉS de un conteo, pero que se hizo antes, va a ese conteo
 * (el primero registrado a la misma hora o después de la venta). Con internet no hace falta leer nada.
 */
/**
 * Venta (o cobro de fiado) cargada sin internet y subida después de un conteo o un cierre:
 * va al primer conteo o cierre registrado después de la hora real de la venta, porque esa plata ya estaba en la caja.
 * Devuelve { conteo, cierre } (como mucho uno de los dos con valor).
 */
function turnoDeVentaAtrasada_(ahora) {
  const nada = { conteo: '', cierre: '' };
  if (Date.now() - ahora.getTime() < 60 * 1000) return nada;
  const momento = Utilities.formatDate(ahora, zonaHoraria(), 'yyyy-MM-dd HH:mm');
  const primero = function (tipo) {
    const lista = leerTodos(tipo).filter(function (c) { return String(c.registrado) >= momento; })
      .sort(function (a, b) { return String(a.registrado).localeCompare(String(b.registrado)); });
    return lista.length ? lista[0] : null;
  };
  const conteo = primero('conteos'), cierre = primero('cierres');
  if (conteo && (!cierre || String(conteo.registrado) <= String(cierre.registrado))) return { conteo: conteo.id, cierre: '' };
  if (cierre) return { conteo: '', cierre: cierre.id };
  return nada;
}

/**
 * Vuelve a calcular los totales de un cierre ya enviado (cuando entra una venta atrasada):
 * ventas, esperado y diferencia. Lo contado y lo separado no cambian. Deja una nota en Observaciones.
 */
function recalcularCierre_(idCierre, ticket) {
  const hoja = obtenerHoja('cierres'), mapa = mapaColumnas(hoja);
  const fila = buscarFila(hoja, mapa, idCierre, false);
  if (!fila) return;
  const c = leerFila(hoja, 'cierres', fila, mapa);
  const t = totalizar(leerTodos('ventas').filter(function (v) { return v.cierre === idCierre; }));
  const n = function (x) { return redondear(Number(x) || 0); };
  const esperado = redondear(n(c.fondoInicial) + t.efectivo + t.puchosEfectivo - n(c.pagosDesdeCaja) - n(c.retiros));
  const nota = 'Se sumó la venta ' + ticket + ' cargada sin internet.';
  const obs = String(c.observaciones || '');
  escribirFila(hoja, 'cierres', fila, {
    ventasEfectivo: t.efectivo, ventasMercadoPago: t.mercadoPago, ventasPuchosEfectivo: t.puchosEfectivo, ventasPuchosMercadoPago: t.puchosMercadoPago,
    cantidadVentas: t.cantidadVentas, efectivoEsperado: esperado, diferencia: redondear(n(c.efectivoContado) - esperado),
    observaciones: (obs ? obs + ' · ' : '') + nota
  }, mapa, true);
}

/** Totales de cada conteo: { idConteo: { efectivo (con puchos y cobros de fiado), mercadoPago, ventas, cantidad } } */
function ventasPorConteo() {
  const grupos = {};
  leerTodos('ventas').forEach(function (v) { if (v.conteo) (grupos[v.conteo] = grupos[v.conteo] || []).push(v); });
  const salida = {};
  Object.keys(grupos).forEach(function (id) {
    const t = totalizar(grupos[id]);
    salida[id] = { efectivo: redondear(t.efectivo + t.puchosEfectivo), mercadoPago: redondear(t.mercadoPago + t.puchosMercadoPago),
      ventas: redondear(t.efectivo + t.puchosEfectivo + t.mercadoPago + t.puchosMercadoPago), cantidad: t.cantidadVentas };
  });
  return salida;
}

/** Caja inicial del turno: lo más reciente entre lo separado en el último cierre y la caja que quedó en el último conteo. */
function cajaInicialActual_() {
  const cierre = ultimoCierre();
  const conteos = leerTodos('conteos').sort(function (a, b) { return String(a.registrado).localeCompare(String(b.registrado)); });
  const conteo = conteos[conteos.length - 1] || null;
  if (conteo && (!cierre || String(conteo.registrado) >= String(cierre.registrado))) return { monto: Number(conteo.cajaInicial) || 0, desde: conteo.registrado, origen: 'conteo' };
  return { monto: cierre ? Number(cierre.fondoSiguiente) || 0 : 0, desde: cierre ? cierre.registrado : '', origen: 'cierre' };
}

/** Totales por día (para los gráficos): [{ fecha, efectivo, mercadoPago, puchosEfectivo, puchosMercadoPago, total, cantidadVentas }] */
function ventasPorDia(desde, hasta) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(desde || '') || !/^\d{4}-\d{2}-\d{2}$/.test(hasta || '')) throw new Error('Rango de fechas inválido');
  const porDia = {};
  ventasEntre(desde, hasta).forEach(function (v) {
    (porDia[v.fecha] = porDia[v.fecha] || []).push(v);
  });
  return Object.keys(porDia).sort().map(function (fecha) {
    return Object.assign({ fecha: fecha }, totalizar(porDia[fecha]));
  });
}

/** Crea un registro (sin candado: quien la llama decide). Si el ID ya existe, devuelve el existente. */
function crearRegistro(tipo, datos, fechaRegistro) {
  const hoja = obtenerHoja(tipo);
  const mapa = mapaColumnas(hoja);
  const idPedido = datos && datos.id ? String(datos.id) : '';
  if (idPedido) {
    const existente = buscarFila(hoja, mapa, idPedido, false);
    if (existente) return leerFila(hoja, tipo, existente, mapa);
  }
  const registro = Object.assign({}, datos, { id: idPedido || Utilities.getUuid(), registrado: fechaRegistro || new Date() });
  const fila = hoja.getLastRow() + 1;
  escribirFila(hoja, tipo, fila, registro, mapa, false);
  return leerFila(hoja, tipo, fila, mapa);
}

/** Actualiza solo los campos que llegan; el resto de la fila queda como estaba. */
function actualizar(tipo, datos) {
  return conCandado(function () { return actualizarRegistro(tipo, datos); });
}

/** Actualiza solo los campos que llegan (sin candado: quien la llama decide). */
function actualizarRegistro(tipo, datos) {
  const hoja = obtenerHoja(tipo);
  const mapa = mapaColumnas(hoja);
  const fila = buscarFila(hoja, mapa, datos.id, true);
  const cambios = Object.assign({}, datos);
  delete cambios.registrado;
  if (tipo === 'productos') delete cambios.stock;   // el stock solo cambia con ingresos y ventas
  escribirFila(hoja, tipo, fila, cambios, mapa, true);
  return leerFila(hoja, tipo, fila, mapa);
}

/**
 * Si el proveedor no está en la agenda, lo agrega (con la categoría del pago, si la hay).
 * Si ya está pero sin categoría, se la completa. Nunca cambia una categoría ya cargada.
 */
function asegurarProveedorEnAgenda(nombre, categoria) {
  nombre = String(nombre || '').trim().replace(/\s+/g, ' ');
  if (!nombre) return null;
  categoria = categoria === 'PUCHOS' || categoria === 'VARIOS' ? categoria : '';
  const clave = normalizar(nombre);
  const existente = leerTodos('proveedores').filter(function (p) { return normalizar(p.nombre) === clave; })[0];
  if (!existente) return crearRegistro('proveedores', { nombre: nombre, categoria: categoria });
  if (!existente.categoria && categoria) return actualizarRegistro('proveedores', { id: existente.id, categoria: categoria });
  return existente;
}

/** Ingreso de mercadería: suma unidades al stock del producto y deja constancia. */
function sumarStock(id, cantidad) {
  cantidad = redondear(Number(cantidad) || 0);
  if (!(cantidad > 0)) throw new Error('La cantidad a sumar tiene que ser mayor a 0');
  return conCandado(function () {
    const hoja = obtenerHoja('productos');
    const mapa = mapaColumnas(hoja);
    const fila = buscarFila(hoja, mapa, id, true);
    const producto = leerFila(hoja, 'productos', fila, mapa);
    const nuevo = redondear((Number(producto.stock) || 0) + cantidad);
    escribirFila(hoja, 'productos', fila, { stock: nuevo }, mapa, true);
    registrarIngresoStock(producto.nombre, cantidad, nuevo);
    return leerFila(hoja, 'productos', fila, mapa);
  });
}

function registrarIngresoStock(nombre, cantidad, stockResultante) {
  crearRegistro('ingresosStock', {
    fecha: fechaComercial(new Date()),
    producto: nombre, cantidad: cantidad, stockResultante: stockResultante, cargadoPor: leerConfig().nombreAdmin
  });
}

function eliminar(tipo, id) {
  return conCandado(function () {
    const hoja = obtenerHoja(tipo);
    hoja.deleteRow(buscarFila(hoja, mapaColumnas(hoja), id, true));
    return true;
  });
}

// ───────────────────────── Configuración (claves y datos del negocio) ─────────────────────────
//
// Se guarda en las "propiedades del script" (no se ve en la planilla ni en el código).
// Mientras no se guarde nada desde Accesos, valen las claves iniciales de arriba.

const ROLES_USUARIO = ['gerente', 'empleado'];

function leerConfig() {
  let guardada = {};
  try { guardada = JSON.parse(almacen().getProperty('config') || '{}') || {}; }
  catch (e) { guardada = {}; }
  // Versiones anteriores guardaban las claves como texto: se cifran la primera vez que se leen
  if (guardada.claveAdmin && ((!esHashNuevo(guardada.claveAdmin)) || (guardada.usuarios || []).some(function (u) { return u.clave && (!esHashNuevo(u.clave) || !u.id); }))) {
    if (!esHashNuevo(guardada.claveAdmin)) guardada.claveAdmin = hashGuardar(String(guardada.claveAdmin));
    guardada.usuarios = (guardada.usuarios || []).map(function (u) {
      return { id: u.id || Utilities.getUuid().slice(0, 8), clave: u.clave && !esHashNuevo(u.clave) ? hashGuardar(String(u.clave)) : u.clave, rol: u.rol, nombre: u.nombre };
    });
    try { almacen().setProperty('config', JSON.stringify(guardada)); } catch (e) { console.warn('No se pudieron cifrar las claves: ' + e.message); }
  }
  const negocio = guardada.negocio || {};
  return {
    guardada: !!guardada.claveAdmin,
    // Con varios kioscos NUNCA se usan las claves del código: cada kiosco tiene las suyas
    claveAdmin: guardada.claveAdmin || (MODO_MULTI ? '' : CLAVE_ADMIN),
    nombreAdmin: guardada.nombreAdmin || NOMBRE_ADMIN,
    usuarios: (guardada.usuarios || (MODO_MULTI ? [] : USUARIOS)).map(function (u, i) {
      return { id: String(u.id || ('u' + i)), clave: String(u.clave || ''), rol: u.rol, nombre: String(u.nombre || '') };
    }).filter(function (u) { return u.clave; }),
    negocio: { nombre: negocio.nombre || '', subtitulo: negocio.subtitulo || '', logo: negocio.logo || '',
      colorPrincipal: colorValido(negocio.colorPrincipal), colorAcento: colorValido(negocio.colorAcento) }
  };
}

/** Lo que ve administración en Accesos (la clave de administración no viaja). */
function configuracionParaAdmin() {
  const config = leerConfig();
  return {
    guardada: config.guardada,
    nombreAdmin: config.nombreAdmin,
    // Las claves no viajan a la página: solo quién es y qué ve
    usuarios: config.usuarios.map(function (u) { return { id: u.id, rol: u.rol, nombre: u.nombre }; }),
    negocio: config.negocio,
    clavesIniciales: !config.guardada && !MODO_MULTI && /^cambiar-clave/.test(CLAVE_ADMIN),
    horario: horario(),
    cuenta: MODO_MULTI ? datosCuenta() : null
  };
}

/**
 * Guarda claves y/o datos del negocio. datos = { usuarios?, nombreAdmin?, claveAdminNueva?, negocio? }
 * Si se cambia o se quita la clave de alguien, su sesión abierta se cierra.
 */
function guardarConfiguracion(datos, tokenActual) {
  datos = datos || {};
  return conCandado(function () {
    const actual = leerConfig();
    const nueva = {
      claveAdmin: actual.claveAdmin, nombreAdmin: actual.nombreAdmin,
      usuarios: actual.usuarios, negocio: actual.negocio
    };

    if (datos.nombreAdmin !== undefined) {
      nueva.nombreAdmin = String(datos.nombreAdmin || '').trim().slice(0, 40) || NOMBRE_ADMIN;
    }
    // Claves nuevas escritas en esta pantalla (texto): se comparan entre sí y con las guardadas, y después se cifran
    const nuevasEnTexto = [];
    let adminPlano = '';
    if (datos.claveAdminNueva) {
      adminPlano = validarClave(datos.claveAdminNueva, 'administración', 8);
      nuevasEnTexto.push(adminPlano);
    }
    if (datos.usuarios !== undefined) {
      if (!Array.isArray(datos.usuarios)) throw new Error('Lista de usuarios inválida');
      nueva.usuarios = datos.usuarios.map(function (u, i) {
        const nombre = String(u.nombre || '').trim().replace(/\s+/g, ' ').slice(0, 40);
        if (!nombre) throw new Error('Falta el nombre de la persona ' + (i + 1));
        if (ROLES_USUARIO.indexOf(u.rol) === -1) throw new Error('Rol inválido para ' + nombre);
        const previo = actual.usuarios.filter(function (x) { return u.id && x.id === String(u.id); })[0];
        if (!u.clave && previo) return { id: previo.id, clave: previo.clave, rol: u.rol, nombre: nombre };   // vacío = no se cambia
        if (!u.clave) throw new Error('Falta la clave de ' + nombre);
        const plano = validarClave(u.clave, nombre);
        nuevasEnTexto.push(plano);
        return { id: (previo && previo.id) || Utilities.getUuid().slice(0, 8), plano: plano, rol: u.rol, nombre: nombre };
      });
    }
    // Las claves no se pueden repetir (la clave es lo que identifica a cada uno)
    const repetida = 'Hay dos personas con la misma clave: cada clave tiene que ser distinta';
    nuevasEnTexto.forEach(function (p, i) { if (nuevasEnTexto.indexOf(p) !== i) throw new Error(repetida); });
    const guardadas = (adminPlano ? [] : [nueva.claveAdmin]).concat(nueva.usuarios.filter(function (u) { return !u.plano; }).map(function (u) { return u.clave; }));
    nuevasEnTexto.forEach(function (p) { if (guardadas.some(function (g) { return claveOk(p, g); })) throw new Error(repetida); });
    if (adminPlano) nueva.claveAdmin = hashGuardar(adminPlano);
    nueva.usuarios = nueva.usuarios.map(function (u) { return u.plano ? { id: u.id, clave: hashGuardar(u.plano), rol: u.rol, nombre: u.nombre } : u; });
    const nombres = nueva.usuarios.map(function (u) { return u.rol + '|' + normalizar(u.nombre); });
    nombres.forEach(function (n, i) {
      if (nombres.indexOf(n) !== i) throw new Error('Hay dos personas con el mismo nombre y rol');
    });

    if (datos.negocio) {
      const c1 = String(datos.negocio.colorPrincipal || ''), c2 = String(datos.negocio.colorAcento || '');
      if ((c1 && !colorValido(c1)) || (c2 && !colorValido(c2))) throw new Error('Color inválido');
      nueva.negocio = {
        nombre: String(datos.negocio.nombre || '').trim().slice(0, 40),
        subtitulo: String(datos.negocio.subtitulo || '').trim().slice(0, 40),
        logo: linkDeImagen(datos.negocio.logo),
        colorPrincipal: colorValido(c1), colorAcento: colorValido(c2)
      };
    }

    const propiedades = almacen();
    propiedades.setProperty('config', JSON.stringify(nueva));

    // Cerrar las sesiones de quienes ya no pueden entrar con la clave que usaron
    const vigentes = {};
    nueva.usuarios.forEach(function (u) { vigentes[u.rol + '|' + u.nombre + '|' + u.clave] = true; });
    const anteriores = {};
    actual.usuarios.forEach(function (u) { anteriores[u.rol + '|' + u.nombre] = u.clave; });
    const cambioAdmin = nueva.claveAdmin !== actual.claveAdmin;
    const todas = propiedades.getProperties();
    const cerrar = [];
    Object.keys(todas).forEach(function (clave) {
      if (clave.indexOf('sesion_') !== 0 || clave === 'sesion_' + tokenActual) return;
      let s;
      try { s = JSON.parse(todas[clave]); } catch (e) { cerrar.push(clave); return; }
      if (s.rol === 'admin') { if (cambioAdmin) cerrar.push(clave); return; }
      const claveVieja = anteriores[s.rol + '|' + s.nombre];
      if (!vigentes[s.rol + '|' + s.nombre + '|' + claveVieja]) cerrar.push(clave);
    });
    propiedades.borrarVarias(cerrar);
    // Con sucursales: la marca (nombre, logo y colores) es la misma para todas; la segunda línea es de cada una
    if (datos.negocio && MODO_MULTI) compartirMarca(nueva.negocio);
    return configuracionParaAdmin();
  });
}

function colorValido(c) { return /^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c).toLowerCase() : ''; }

function validarClave(clave, quien, minimo) {
  clave = String(clave || '').trim();
  minimo = minimo || 4;
  if (clave.length < minimo) throw new Error('La clave de ' + quien + ' tiene que tener al menos ' + minimo + ' caracteres');
  if (clave.length > 60) throw new Error('La clave de ' + quien + ' es demasiado larga');
  return clave;
}

/** Acepta el link "compartir" de Google Drive y lo convierte en un link directo a la imagen. */
function linkDeImagen(texto) {
  texto = String(texto || '').trim();
  if (!texto) return '';
  const drive = texto.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:.*&)?id=)([\w-]{20,})/);
  if (drive) return 'https://lh3.googleusercontent.com/d/' + drive[1];
  if (!/^https:\/\//.test(texto)) throw new Error('El logo tiene que ser una dirección que empiece con https://');
  return texto.slice(0, 500);
}

// ───────────────────────── Archivo de ventas viejas ─────────────────────────

/** Primer día del mes más viejo que se queda en "Ventas" (aaaa-mm-dd). */
function fechaCorteArchivo() {
  const hoy = Utilities.formatDate(new Date(), zonaHoraria(), 'yyyy-MM');
  let anio = Number(hoy.slice(0, 4));
  let mes = Number(hoy.slice(5, 7)) - MESES_EN_PLANILLA;
  while (mes < 1) { mes += 12; anio -= 1; }
  return anio + '-' + ('0' + mes).slice(-2) + '-01';
}

/** Se llama al abrir administración: archiva como mucho una vez por día y nunca frena la carga. */
function archivarSiCorresponde() {
  const propiedades = almacen();
  const hoy = Utilities.formatDate(new Date(), zonaHoraria(), 'yyyy-MM-dd');
  if (propiedades.getProperty('ultimoArchivado') === hoy) return;
  try { archivarVentasViejas(); }
  catch (e) { console.warn('No se pudo archivar: ' + e.message); }
}

/**
 * Pasa a "Archivo ventas AAAA" las ventas anteriores a la fecha de corte que ya entraron en un cierre.
 * Primero copia y después borra: si algo se corta en el medio, a lo sumo queda repetida
 * (y al leer se descartan las repetidas por ID), nunca se pierde.
 */
function archivarVentasViejas() {
  return conCandado(function () {
    const corte = fechaCorteArchivo();
    const zona = zonaHoraria();
    const hoja = obtenerHoja('ventas');
    const mapa = mapaColumnas(hoja);
    const ultimaFila = hoja.getLastRow();
    const resultado = { archivadas: 0, corte: corte, hojas: [] };
    almacen().setProperty('ultimoArchivado', Utilities.formatDate(new Date(), zona, 'yyyy-MM-dd'));
    if (ultimaFila < 2) return resultado;

    const ancho = hoja.getLastColumn();
    const titulos = hoja.getRange(1, 1, 1, ancho).getValues()[0].map(String);
    const rango = hoja.getRange(2, 1, ultimaFila - 1, ancho);
    const valores = rango.getValues();
    const formatos = rango.getNumberFormats();
    const iFecha = mapa['Fecha'], iCierre = mapa['Cierre'], iConteo = mapa['Conteo'], iId = mapa['ID'];

    const porAnio = {};       // { '2026': [{ valores, formatos }] }
    const filasAMover = [];   // números de fila en "Ventas"
    valores.forEach(function (fila, i) {
      if (!fila[iId] || (!fila[iCierre] && !(iConteo !== undefined && fila[iConteo]))) return;     // sin cierre ni conteo todavía: se queda
      const fecha = valorDesdeHoja(fila[iFecha], 'fecha', zona);
      if (!fecha || fecha >= corte) return;
      (porAnio[fecha.slice(0, 4)] = porAnio[fecha.slice(0, 4)] || []).push({ valores: fila, formatos: formatos[i] });
      filasAMover.push(i + 2);
    });
    if (!filasAMover.length) return resultado;

    // 1) Copiar a la hoja de archivo de cada año (sin repetir IDs que ya estén)
    Object.keys(porAnio).sort().forEach(function (anio) {
      const archivo = hojaArchivo(anio, titulos, true);
      const mapaArchivo = mapaColumnas(archivo);
      const anchoArchivo = archivo.getLastColumn();
      const yaEstan = {};
      leerConFilas('ventas', archivo, mapaArchivo).forEach(function (x) { yaEstan[x.registro.id] = true; });
      const nuevas = porAnio[anio].filter(function (x) { return !yaEstan[String(x.valores[iId])]; });
      if (nuevas.length) {
        const filasValores = [], filasFormatos = [];
        nuevas.forEach(function (x) {
          const v = new Array(anchoArchivo).fill(''), f = new Array(anchoArchivo).fill('');
          titulos.forEach(function (t, j) {
            if (!t || mapaArchivo[t] === undefined) return;
            v[mapaArchivo[t]] = x.valores[j];
            f[mapaArchivo[t]] = x.formatos[j];
          });
          filasValores.push(v); filasFormatos.push(f);
        });
        const desde = archivo.getLastRow() + 1;
        if (archivo.getMaxRows() < desde + nuevas.length - 1) {
          archivo.insertRowsAfter(archivo.getMaxRows(), desde + nuevas.length - 1 - archivo.getMaxRows());
        }
        const destino = archivo.getRange(desde, 1, nuevas.length, anchoArchivo);
        destino.setNumberFormats(filasFormatos);
        destino.setValues(filasValores);
      }
      resultado.hojas.push(PREFIJO_ARCHIVO + anio);
    });
    SpreadsheetApp.flush();

    // 2) Borrar de "Ventas" de abajo hacia arriba, por bloques seguidos
    let i = filasAMover.length - 1;
    while (i >= 0) {
      let inicio = filasAMover[i], cantidad = 1;
      while (i - cantidad >= 0 && filasAMover[i - cantidad] === inicio - 1) { inicio -= 1; cantidad += 1; }
      hoja.deleteRows(inicio, cantidad);
      i -= cantidad;
    }
    resultado.archivadas = filasAMover.length;
    return resultado;
  });
}

/** Hoja "Archivo ventas AAAA" (la crea con los mismos títulos que "Ventas" si hace falta). */
function hojaArchivo(anio, titulos, crear) {
  const libro = libroActual();
  const nombre = PREFIJO_ARCHIVO + anio;
  let hoja = libro.getSheetByName(nombre);
  if (!hoja) {
    if (!crear) return null;
    hoja = libro.insertSheet(nombre);
    hoja.getRange(1, 1, 1, titulos.length).setValues([titulos]);
    darFormatoEncabezado(hoja.getRange(1, 1, 1, titulos.length));
    hoja.setFrozenRows(1);
    hoja.hideColumns(1);
    return hoja;
  }
  if (!titulos) return hoja;   // solo lectura
  // Si "Ventas" tiene columnas nuevas, se agregan también al archivo
  const existentes = hoja.getRange(1, 1, 1, Math.max(hoja.getLastColumn(), 1)).getValues()[0].map(String);
  const faltantes = titulos.filter(function (t) { return t && existentes.indexOf(t) === -1; });
  if (faltantes.length) {
    const desde = hoja.getLastColumn() + 1;
    if (hoja.getMaxColumns() < desde + faltantes.length - 1) hoja.insertColumnsAfter(hoja.getMaxColumns(), faltantes.length);
    hoja.getRange(1, desde, 1, faltantes.length).setValues([faltantes]);
    darFormatoEncabezado(hoja.getRange(1, desde, 1, faltantes.length));
  }
  return hoja;
}

/** Ventas entre dos fechas (aaaa-mm-dd), juntando "Ventas" y las hojas de archivo que hagan falta. */
function ventasEntre(desde, hasta) {
  let lista = leerTodos('ventas').filter(function (v) { return v.fecha >= desde && v.fecha <= hasta; });
  if (desde < fechaCorteArchivo()) {
    const vistos = {};
    lista.forEach(function (v) { vistos[v.id] = true; });
    for (let anio = Number(desde.slice(0, 4)); anio <= Number(hasta.slice(0, 4)); anio++) {
      const hoja = hojaArchivo(String(anio), null, false);
      if (!hoja) continue;
      leerConFilas('ventas', hoja, mapaColumnas(hoja)).forEach(function (x) {
        const v = x.registro;
        if (v.fecha >= desde && v.fecha <= hasta && !vistos[v.id]) { vistos[v.id] = true; lista.push(v); }
      });
    }
  }
  return lista;
}

/** Para Accesos: cuántas filas tiene "Ventas" y qué hojas de archivo hay. */
function estadoArchivo() {
  const hoja = obtenerHoja('ventas');
  const hojas = libroActual().getSheets()
    .map(function (h) { return h.getName(); })
    .filter(function (n) { return n.indexOf(PREFIJO_ARCHIVO) === 0; })
    .sort();
  return { filasVentas: Math.max(hoja.getLastRow() - 1, 0), corte: fechaCorteArchivo(), meses: MESES_EN_PLANILLA, hojas: hojas,
    ultimoArchivado: almacen().getProperty('ultimoArchivado') || '' };
}

// ───────────────────────── Freno de intentos de clave (solo varios kioscos) ─────────────────────────

function idIntentos() { return 'kiosco_' + (KIOSCO ? KIOSCO.codigo : '') + '|' + (EQUIPO_PEDIDO || '-'); }
function idIntentosTotal() { return 'kioscotot_' + (KIOSCO ? KIOSCO.codigo : ''); }

/** Si ese kiosco está en pausa por claves incorrectas, corta acá con el aviso. */
function verificarBloqueoClave() {
  if (!MODO_MULTI) return;
  // Además del bloqueo por equipo: 40 claves mal en una hora entre todos los equipos frenan los ingresos nuevos
  if (Number(CacheService.getScriptCache().get(idIntentosTotal()) || 0) >= 40) throw new Error('Hubo muchos intentos con clave incorrecta. Probá de nuevo en una hora (los equipos que ya entraron siguen funcionando).');
  const hasta = Number(CacheService.getScriptCache().get('bloqueo_' + idIntentos()) || 0);
  if (hasta > Date.now()) {
    const minutos = Math.ceil((hasta - Date.now()) / 60000);
    throw new Error('Demasiados intentos con clave incorrecta. Probá de nuevo en ' + minutos + (minutos === 1 ? ' minuto.' : ' minutos.'));
  }
}

/** Anota una clave incorrecta y devuelve el mensaje para mostrar. */
function falloDeClave(mensaje) {
  if (!MODO_MULTI) return mensaje;
  const cache = CacheService.getScriptCache();
  cache.put(idIntentosTotal(), String(Number(cache.get(idIntentosTotal()) || 0) + 1), 3600);
  const clave = 'intentos_' + idIntentos();
  const fallos = Number(cache.get(clave) || 0) + 1;
  if (fallos >= MAX_INTENTOS_CLAVE) {
    cache.put('bloqueo_' + idIntentos(), String(Date.now() + MINUTOS_BLOQUEO_CLAVE * 60000), MINUTOS_BLOQUEO_CLAVE * 60);
    cache.remove(clave);
    return 'Demasiados intentos con clave incorrecta. Probá de nuevo en ' + MINUTOS_BLOQUEO_CLAVE + ' minutos.';
  }
  cache.put(clave, String(fallos), MINUTOS_BLOQUEO_CLAVE * 60);
  const quedan = MAX_INTENTOS_CLAVE - fallos;
  return quedan <= 2 ? mensaje + ' (te ' + (quedan === 1 ? 'queda 1 intento' : 'quedan ' + quedan + ' intentos') + ')' : mensaje;
}

function limpiarFallosClave() {
  if (MODO_MULTI) CacheService.getScriptCache().remove('intentos_' + idIntentos());
}

// ───────────────────────── Dónde se guardan sesiones y configuración ─────────────────────────
//
// Un kiosco: en las propiedades del script. Varios kioscos: en una hoja oculta "Datos internos"
// de la planilla de cada kiosco (con una copia en caché para que sea rápido), así no se agota
// el cupo diario de propiedades de tu cuenta.

function almacen() {
  if (!MODO_MULTI) {
    const p = PropertiesService.getScriptProperties();
    return {
      getProperty: function (k) { return p.getProperty(k); },
      setProperty: function (k, v) { p.setProperty(k, v); },
      deleteProperty: function (k) { p.deleteProperty(k); },
      getProperties: function () { return p.getProperties(); },
      borrarVarias: function (claves) { claves.forEach(function (k) { p.deleteProperty(k); }); }
    };
  }
  if (!KIOSCO) throw new Error('Falta indicar el kiosco');
  return KIOSCO.almacen || (KIOSCO.almacen = new AlmacenHoja(KIOSCO));
}

const HOJA_DATOS_INTERNOS = 'Datos internos';

function AlmacenHoja(kiosco) { this.kiosco = kiosco; this.datos = null; }

AlmacenHoja.prototype.claveCache = function () { return 'almacen_' + this.kiosco.codigo; };

AlmacenHoja.prototype.hoja = function () {
  let hoja = this.kiosco.libro.getSheetByName(HOJA_DATOS_INTERNOS);
  if (!hoja) {
    hoja = this.kiosco.libro.insertSheet(HOJA_DATOS_INTERNOS);
    hoja.getRange(1, 1, 1, 2).setValues([['Clave', 'Valor']]);
    try { hoja.hideSheet(); } catch (e) {}
  }
  return hoja;
};

AlmacenHoja.prototype.leerHoja = function () {
  const hoja = this.hoja();
  const ultima = hoja.getLastRow();
  const datos = {};
  if (ultima > 1) {
    hoja.getRange(2, 1, ultima - 1, 2).getValues().forEach(function (f) {
      const clave = String(f[0] || '');
      if (clave && !(clave in datos)) datos[clave] = String(f[1]);   // si hubiera repetidas, vale la primera
    });
  }
  return datos;
};

AlmacenHoja.prototype.cargar = function () {
  if (this.datos) return this.datos;
  const enCache = CacheService.getScriptCache().get(this.claveCache());
  if (enCache) { try { this.datos = JSON.parse(enCache); return this.datos; } catch (e) {} }
  this.datos = this.leerHoja();
  this.guardarCache();
  return this.datos;
};

AlmacenHoja.prototype.guardarCache = function () {
  try { CacheService.getScriptCache().put(this.claveCache(), JSON.stringify(this.datos), 21600); } catch (e) {}
};

/** Lee la hoja (no la caché), aplica el cambio y la vuelve a escribir, todo con el candado puesto. */
AlmacenHoja.prototype.cambiar = function (cambio) {
  const yo = this;
  conCandado(function () {
    const datos = yo.leerHoja();
    cambio(datos);
    const hoja = yo.hoja();
    const filas = Object.keys(datos).map(function (k) { return [k, datos[k]]; });
    const anteriores = Math.max(hoja.getLastRow() - 1, 0);
    // Primero se escribe encima y después se borra lo que sobra: nunca queda vacía a mitad de camino
    if (filas.length) {
      const rango = hoja.getRange(2, 1, filas.length, 2);
      rango.setNumberFormat('@');   // texto: que Sheets no convierta fechas ni números
      rango.setValues(filas);
    }
    if (anteriores > filas.length) hoja.getRange(2 + filas.length, 1, anteriores - filas.length, 2).clearContent();
    yo.datos = datos;
    yo.guardarCache();
  });
};

AlmacenHoja.prototype.getProperty = function (k) { const v = this.cargar()[k]; return v === undefined ? null : v; };
AlmacenHoja.prototype.getProperties = function () { return Object.assign({}, this.cargar()); };
AlmacenHoja.prototype.setProperty = function (k, v) { this.cambiar(function (d) { d[k] = String(v); }); };
AlmacenHoja.prototype.deleteProperty = function (k) { this.cambiar(function (d) { delete d[k]; }); };
AlmacenHoja.prototype.borrarVarias = function (claves) {
  if (claves.length) this.cambiar(function (d) { claves.forEach(function (k) { delete d[k]; }); });
};

// ───────────────────────── Varios kioscos: tu panel "Clientes" ─────────────────────────
//
// Una fila por kiosco. Vos manejás Estado (Prueba / Activo / Suspendido) y Vence:
//   - Suspendido → nadie de ese kiosco puede entrar (los datos quedan guardados).
//   - Vence      → cuando cobrás, la corrés para adelante. Pasados DIAS_DE_GRACIA días sin renovar, se bloquea solo.
//                  Vacía = no vence nunca.
// Los cambios tardan hasta 1 minuto en aplicarse.

let KIOSCO = null;   // { codigo, libro, cliente, almacen } del pedido que se está atendiendo

const COLUMNAS_CLIENTES = ['Código', 'Negocio', 'Responsable', 'Email', 'Teléfono', 'Estado', 'Alta', 'Vence',
  'ID planilla', 'Planilla', 'Último uso', 'Notas', 'Grupo'];
// Grupo: código del kiosco principal de un dueño con varias sucursales (vacío = kiosco solo)
const MAX_SUCURSALES = 20;
const ESTADOS_CLIENTE = ['Prueba', 'Activo', 'Suspendido'];

function normalizarCodigo(texto) {
  return String(texto || '').toLowerCase().trim().replace(/[^a-z0-9-]/g, '').slice(0, 30);
}

function zonaPanel() { return SpreadsheetApp.getActive().getSpreadsheetTimeZone(); }
function hoyPanel() { return Utilities.formatDate(new Date(), zonaPanel(), 'yyyy-MM-dd'); }
function sumarDias(fecha, dias) {
  const d = new Date(fecha + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + dias);
  return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
}
function diasEntre(desde, hasta) {
  return Math.round((Date.parse(hasta + 'T12:00:00Z') - Date.parse(desde + 'T12:00:00Z')) / 86400000);
}
function fechaArgentina(fecha) { return fecha ? fecha.slice(8, 10) + '/' + fecha.slice(5, 7) + '/' + fecha.slice(0, 4) : ''; }
function fechaComoDate(fecha) { return new Date(Number(fecha.slice(0, 4)), Number(fecha.slice(5, 7)) - 1, Number(fecha.slice(8, 10)), 12); }

/** Hoja "Clientes" de tu panel (la crea la primera vez). */
function hojaClientes() {
  const libro = SpreadsheetApp.getActive();
  let hoja = libro.getSheetByName('Clientes');
  if (hoja) { asegurarColumnaGrupo(hoja); return hoja; }
  hoja = libro.insertSheet('Clientes', 0);
  hoja.getRange(1, 1, 1, COLUMNAS_CLIENTES.length).setValues([COLUMNAS_CLIENTES]);
  darFormatoEncabezado(hoja.getRange(1, 1, 1, COLUMNAS_CLIENTES.length));
  hoja.setFrozenRows(1);
  try {
    const filas = hoja.getMaxRows() - 1;
    hoja.getRange(2, 1, filas, 1).setNumberFormat('@');
    hoja.getRange(2, 6, filas, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(ESTADOS_CLIENTE, true).setAllowInvalid(false).build());
    hoja.getRange(2, 7, filas, 2).setNumberFormat('dd/mm/yyyy');
    hoja.getRange(2, 8, filas, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().build());
    hoja.getRange(2, 11, filas, 1).setNumberFormat('dd/mm/yyyy hh:mm');
    hoja.hideColumns(9);   // ID planilla: es interno
  } catch (e) { console.warn('Formato de Clientes: ' + e.message); }
  return hoja;
}

/** Paneles creados con versiones anteriores: se agrega la columna "Grupo" al final. */
function asegurarColumnaGrupo(hoja) {
  const cache = CacheService.getScriptCache();
  if (cache.get('col_grupo_ok')) return;
  const titulos = hoja.getRange(1, 1, 1, Math.max(hoja.getLastColumn(), 1)).getValues()[0].map(String);
  if (titulos.indexOf('Grupo') === -1) {
    const col = titulos.length + 1;
    if (hoja.getMaxColumns() < col) hoja.insertColumnsAfter(hoja.getMaxColumns(), 1);
    darFormatoEncabezado(hoja.getRange(1, col).setValue('Grupo'));
  }
  cache.put('col_grupo_ok', '1', 21600);
}

/** Todos los kioscos del panel, leídos por el título de cada columna. */
function leerClientes() {
  const hoja = hojaClientes();
  const valores = hoja.getDataRange().getValues();
  const titulos = valores[0].map(String);
  const col = function (t) { return titulos.indexOf(t); };
  const zona = zonaPanel();
  const fecha = function (v) { return valorDesdeHoja(v, 'fecha', zona); };
  return valores.slice(1).map(function (f, i) {
    return {
      fila: i + 2,
      codigo: normalizarCodigo(f[col('Código')]),
      negocio: String(f[col('Negocio')] || ''),
      responsable: col('Responsable') >= 0 ? String(f[col('Responsable')] || '') : '',
      email: String(f[col('Email')] || ''),
      telefono: col('Teléfono') >= 0 ? String(f[col('Teléfono')] || '') : '',
      grupo: col('Grupo') >= 0 ? normalizarCodigo(f[col('Grupo')]) : '',
      estado: String(f[col('Estado')] || ''),
      alta: col('Alta') >= 0 ? fecha(f[col('Alta')]) : '',
      vence: col('Vence') >= 0 ? fecha(f[col('Vence')]) : '',
      planilla: String(f[col('ID planilla')] || '')
    };
  }).filter(function (c) { return c.codigo; });
}

/** Busca un kiosco por código (con caché de 1 minuto: un cambio en el panel tarda hasta 1 minuto). */
function buscarCliente(codigo) {
  const cache = CacheService.getScriptCache();
  const enCache = cache.get('cliente_' + codigo);
  if (enCache) return JSON.parse(enCache);
  const cliente = leerClientes().filter(function (c) { return c.codigo === codigo; })[0] || null;
  if (cliente && cliente.planilla) cache.put('cliente_' + codigo, JSON.stringify(cliente), 60);
  return cliente;
}

/** ¿Puede usarse? Devuelve { bloqueado, mensaje, aviso }. */
function estadoServicio(cliente) {
  const contacto = CONTACTO_SOPORTE ? ' Contacto: ' + CONTACTO_SOPORTE + '.' : '';
  const prueba = normalizar(cliente.estado) === 'prueba';
  if (normalizar(cliente.estado) === 'suspendido') {
    return { bloqueado: true, mensaje: 'El servicio de este kiosco está suspendido.' + contacto, aviso: '' };
  }
  if (!cliente.vence) return { bloqueado: false, aviso: '' };
  const hoy = hoyPanel();
  const limite = sumarDias(cliente.vence, DIAS_DE_GRACIA);
  if (hoy > limite) {
    return { bloqueado: true, aviso: '', mensaje: (prueba
      ? 'Terminó la prueba gratis de este kiosco (' + fechaArgentina(cliente.vence) + ').'
      : 'El servicio de este kiosco venció el ' + fechaArgentina(cliente.vence) + '.') + contacto };
  }
  const dias = diasEntre(hoy, cliente.vence);
  let aviso = '';
  if (dias < 0) {
    aviso = (prueba ? 'La prueba gratis terminó' : 'El servicio venció') + ' el ' + fechaArgentina(cliente.vence) +
      '. Se bloquea el ' + fechaArgentina(sumarDias(limite, 1)) + ' si no se renueva.' + contacto;
  } else if (dias <= DIAS_AVISO_VENCIMIENTO) {
    aviso = (prueba ? 'La prueba gratis termina' : 'El servicio vence') +
      (dias === 0 ? ' hoy' : dias === 1 ? ' mañana' : ' en ' + dias + ' días') + ' (' + fechaArgentina(cliente.vence) + ').' + contacto;
  }
  return { bloqueado: false, aviso: aviso };
}

/**
 * Deja listo KIOSCO para el pedido. Devuelve null si está todo bien,
 * o la respuesta de error (KIOSCO = no existe, SUSPENDIDO = bloqueado).
 */
function abrirKiosco(codigoCrudo) {
  KIOSCO = null;
  const codigo = normalizarCodigo(codigoCrudo);
  if (!codigo) return { ok: false, codigo: 'KIOSCO', error: 'Ingresá el código de tu kiosco' };
  const cliente = buscarCliente(codigo);
  if (!cliente || !cliente.planilla) return { ok: false, codigo: 'KIOSCO', error: 'No existe un kiosco con el código "' + codigo + '"' };
  const estado = estadoServicio(cliente);
  if (estado.bloqueado) return { ok: false, codigo: 'SUSPENDIDO', error: estado.mensaje, negocio: cliente.negocio };
  // La planilla se abre recién cuando hace falta: si la respuesta ya está guardada, ni se abre
  let libro = null;
  KIOSCO = { codigo: codigo, cliente: cliente, almacen: null };
  Object.defineProperty(KIOSCO, 'libro', { enumerable: true, get: function () {
    if (!libro) {
      try { libro = SpreadsheetApp.openById(cliente.planilla); }
      catch (e) { throw new Error('No se pudo abrir la planilla de este kiosco. Avisale a soporte.'); }
    }
    return libro;
  } });
  marcarUso(codigo);
  return null;
}

/** Anota en el panel la última vez que se usó cada kiosco (una vez por día como mucho). */
function marcarUso(codigo) {
  const cache = CacheService.getScriptCache();
  const clave = 'uso_' + codigo + '_' + hoyPanel();
  if (cache.get(clave)) return;
  try {
    const hoja = hojaClientes();
    const titulos = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(String);
    const colUso = titulos.indexOf('Último uso') + 1;
    const codigos = hoja.getRange(1, titulos.indexOf('Código') + 1, hoja.getLastRow(), 1).getValues();
    const fila = codigos.findIndex(function (f) { return normalizarCodigo(f[0]) === codigo; }) + 1;
    if (fila > 1 && colUso > 0) hoja.getRange(fila, colUso).setValue(new Date());
    cache.put(clave, '1', 21600);
  } catch (e) { console.warn('No se pudo anotar el uso: ' + e.message); }
}

/** Para Accesos del kiosco: estado de la cuenta y su link directo. */
function datosCuenta() {
  const cliente = KIOSCO.cliente;
  let link = '';
  try { link = linkDeKiosco(KIOSCO.codigo); } catch (e) {}
  return { codigo: KIOSCO.codigo, estado: cliente.estado, alta: cliente.alta, vence: cliente.vence,
    aviso: estadoServicio(cliente).aviso, link: link };
}

/**
 * Alta de un kiosco nuevo desde la página. datos = { negocio, responsable, email, telefono, claveAdmin, codigo?, codigoAlta? }
 * 1) reserva el código en el panel  2) crea su planilla  3) guarda la clave de administración.
 */
function crearKiosco(datos, opciones) {
  opciones = opciones || {};
  if (!opciones.interno && CODIGO_DE_ALTA && String(datos.codigoAlta || '').trim() !== CODIGO_DE_ALTA) throw new Error('El código de alta no es correcto');
  const negocio = String(datos.negocio || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (negocio.length < 2) throw new Error('Poné el nombre del kiosco');
  const responsable = String(datos.responsable || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!responsable) throw new Error('Poné tu nombre');
  const email = String(datos.email || '').trim().toLowerCase().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('El email no es válido');
  const telefono = String(datos.telefono || '').trim().slice(0, 30);
  // Sucursales: llega la clave ya cifrada de la principal. Altas nuevas: la clave escrita (mínimo 8)
  const clave = opciones.interno && esHashNuevo(datos.claveAdmin) ? String(datos.claveAdmin) : hashGuardar(validarClave(datos.claveAdmin, 'administración', opciones.interno ? 4 : 8));

  // 1) Reservar el código (rápido, con candado)
  const reserva = conCandado(function () {
    const hoja = hojaClientes();
    const hoy = hoyPanel();
    const clientes = leerClientes();
    if (clientes.filter(function (c) { return c.alta === hoy; }).length >= MAX_ALTAS_POR_DIA) {
      throw new Error('Hoy ya hubo muchas altas nuevas. Probá mañana o escribile a soporte.');
    }
    let base = normalizarCodigo(datos.codigo) || normalizarCodigo(normalizar(negocio).replace(/ /g, '-'));
    base = base.replace(/^-+|-+$/g, '');
    if (base.length < 3) base = 'kiosco';
    const usados = {};
    clientes.forEach(function (c) { usados[c.codigo] = true; });
    let codigo = base, n = 2;
    while (usados[codigo]) codigo = base.slice(0, 26) + '-' + (n++);
    const vence = opciones.vence || sumarDias(hoy, DIAS_DE_PRUEBA);
    const titulos = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(String);
    const valores = { 'Código': codigo, 'Negocio': negocio, 'Responsable': responsable, 'Email': email, 'Teléfono': telefono,
      'Estado': opciones.estado || 'Prueba', 'Alta': fechaComoDate(hoy), 'Vence': vence ? fechaComoDate(vence) : '', 'Notas': 'Creando planilla…', 'Grupo': opciones.grupo || '' };
    hoja.appendRow(titulos.map(function (t) { return sinFormula(valores[t] !== undefined ? valores[t] : ''); }));
    return { codigo: codigo, vence: vence, fila: hoja.getLastRow(), titulos: titulos };
  });

  // 2) Crear su planilla copiando una planilla modelo (unos pocos segundos; sin frenar a los demás kioscos)
  const libro = nuevaPlanillaKiosco('Kiosco · ' + negocio + ' (' + reserva.codigo + ')');
  KIOSCO = { codigo: reserva.codigo, libro: libro, cliente: null, almacen: null };

  // 3) Clave de administración y nombre del negocio
  almacen().setProperty('config', JSON.stringify({
    claveAdmin: clave, nombreAdmin: opciones.nombreAdmin || responsable, usuarios: [],
    negocio: opciones.negocio || { nombre: negocio, subtitulo: '', logo: '' }
  }));

  // 4) Completar la fila del panel: desde ahora el kiosco ya funciona
  conCandado(function () {
    const hoja = hojaClientes();
    const fila = leerClientes().filter(function (c) { return c.codigo === reserva.codigo; })[0];
    const numero = fila ? fila.fila : reserva.fila;
    const poner = function (titulo, valor) {
      const i = reserva.titulos.indexOf(titulo);
      if (i >= 0) hoja.getRange(numero, i + 1).setValue(valor);
    };
    poner('ID planilla', libro.getId());
    poner('Planilla', libro.getUrl());
    poner('Notas', '');
  });

  let link = '';
  try { link = linkDeKiosco(reserva.codigo); } catch (e) {}
  return { codigo: reserva.codigo, negocio: negocio, vence: reserva.vence, link: link };
}

/** Planilla nueva para un kiosco. La primera vez arma todas las hojas (lento) y guarda una copia vacía
 *  como modelo; las siguientes copian ese modelo, que es mucho más rápido. Si borrás el modelo, se vuelve a armar. */
function nuevaPlanillaKiosco(nombre) {
  const p = PropertiesService.getScriptProperties();
  const idModelo = p.getProperty('PLANTILLA_KIOSCO');
  if (idModelo) {
    try {
      const modelo = DriveApp.getFileById(idModelo);
      if (!modelo.isTrashed()) {
        const copia = modelo.makeCopy(nombre, carpetaKioscos());
        return SpreadsheetApp.openById(copia.getId());
      }
    } catch (e) { console.warn('No se pudo usar la planilla modelo: ' + e.message); }
  }
  // Sin modelo: se arma hoja por hoja
  const libro = SpreadsheetApp.create(nombre);
  try {
    libro.setSpreadsheetTimeZone(zonaPanel());
    libro.setSpreadsheetLocale(SpreadsheetApp.getActive().getSpreadsheetLocale());
  } catch (e) {}
  try { moverACarpetaKioscos(libro.getId()); } catch (e) { console.warn('No se pudo mover a la carpeta: ' + e.message); }
  const anterior = KIOSCO;
  KIOSCO = { codigo: '', libro: libro, cliente: null, almacen: null };
  try {
    const nombresHojas = Object.keys(ESQUEMA).map(function (t) { obtenerHoja(t); return ESQUEMA[t].hoja; });
    libro.getSheets().forEach(function (h) {   // la "Hoja 1" que viene vacía
      if (nombresHojas.indexOf(h.getName()) === -1 && libro.getSheets().length > 1) libro.deleteSheet(h);
    });
  } finally { KIOSCO = anterior; }
  try {   // se guarda una copia vacía como modelo para las próximas altas
    SpreadsheetApp.flush();
    const modelo = DriveApp.getFileById(libro.getId()).makeCopy('Kiosco · MODELO (no borrar)', carpetaKioscos());
    p.setProperty('PLANTILLA_KIOSCO', modelo.getId());
  } catch (e) { console.warn('No se pudo guardar la planilla modelo: ' + e.message); }
  return libro;
}

function carpetaKioscos() {
  const carpetas = DriveApp.getFoldersByName(CARPETA_KIOSCOS);
  return carpetas.hasNext() ? carpetas.next() : DriveApp.createFolder(CARPETA_KIOSCOS);
}

// ───────────────────────── Mi marca: logo subido desde la app ─────────────────────────

const CARPETA_LOGOS = 'Kioscos - logos';

/** Guarda el logo en tu Drive (carpeta de logos), lo comparte solo para ver y devuelve su dirección. */
function subirLogo(datos) {
  const tipos = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  if (!tipos[datos.tipo]) throw new Error('El logo tiene que ser una imagen PNG, JPG o WEBP');
  const base64 = String(datos.base64 || '').replace(/^data:[^,]+,/, '');
  if (!base64 || base64.length > 1400000) throw new Error('La imagen es muy pesada (máximo 1 MB)');
  const nombre = 'logo-' + (KIOSCO ? KIOSCO.codigo : 'kiosco') + '-' + Date.now() + '.' + tipos[datos.tipo];
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), datos.tipo, nombre);
  const carpetas = DriveApp.getFoldersByName(CARPETA_LOGOS);
  const carpeta = carpetas.hasNext() ? carpetas.next() : DriveApp.createFolder(CARPETA_LOGOS);
  const archivo = carpeta.createFile(blob);
  archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { logo: 'https://lh3.googleusercontent.com/d/' + archivo.getId() };
}

// ───────────────────────── Varias sucursales de un mismo dueño ─────────────────────────
//
// Cada sucursal es un kiosco completo (su planilla, su caja, su stock y sus empleados). Se paga un solo
// plan por todas: el Panel copia el estado y el vencimiento de la principal a cada sucursal.
// Las une la columna "Grupo" del panel: el código del kiosco principal. El dueño entra una vez y
// pasa de una sucursal a otra sin volver a poner la clave, o mira todas juntas.

function grupoDe(cliente) { return (cliente && (cliente.grupo || cliente.codigo)) || ''; }

function sucursalesDelGrupo(grupo) {
  return leerClientes().filter(function (c) { return c.planilla && grupoDe(c) === grupo; })
    .sort(function (a, b) { return (a.codigo === grupo ? -1 : b.codigo === grupo ? 1 : a.alta.localeCompare(b.alta)); });
}

/** Lista para el selector de sucursales (solo de mi grupo). */
function listaSucursales() {
  if (!MODO_MULTI || !KIOSCO) return [];
  return sucursalesDelGrupo(grupoDe(KIOSCO.cliente)).map(function (c) {
    return { codigo: c.codigo, negocio: c.negocio, estado: c.estado, actual: c.codigo === KIOSCO.codigo };
  });
}

/** Ejecuta una función dentro de cada sucursal del grupo y vuelve al kiosco original. */
function enCadaSucursal(funcion, incluirActual) {
  const origen = KIOSCO.codigo, grupo = grupoDe(KIOSCO.cliente);
  const salida = [];
  try {
    sucursalesDelGrupo(grupo).forEach(function (c) {
      if (!incluirActual && c.codigo === origen) return;
      const bloqueo = abrirKiosco(c.codigo);
      salida.push(bloqueo ? { cliente: c, bloqueo: bloqueo } : { cliente: c, resultado: funcion(c) });
    });
  } finally {
    abrirKiosco(origen);
  }
  return salida;
}

/** La marca se copia a todas las sucursales; cada una conserva su segunda línea (nombre de la sucursal). */
function compartirMarca(negocio) {
  if (!KIOSCO || sucursalesDelGrupo(grupoDe(KIOSCO.cliente)).length < 2) return;
  enCadaSucursal(function () {
    const c = leerConfig();
    almacen().setProperty('config', JSON.stringify({ claveAdmin: c.claveAdmin, nombreAdmin: c.nombreAdmin, usuarios: c.usuarios,
      negocio: { nombre: negocio.nombre, subtitulo: c.negocio.subtitulo, logo: negocio.logo, colorPrincipal: negocio.colorPrincipal, colorAcento: negocio.colorAcento } }));
  }, false);
}

/** Abre una sesión de administración en otra sucursal del mismo dueño (sin volver a pedir la clave). */
function abrirSucursal(destinoCrudo) {
  const destino = normalizarCodigo(destinoCrudo);
  const grupo = grupoDe(KIOSCO.cliente);
  const c = sucursalesDelGrupo(grupo).filter(function (x) { return x.codigo === destino; })[0];
  if (!c) throw new Error('Esa sucursal no es tuya');
  const bloqueo = abrirKiosco(destino);
  if (bloqueo) throw new Error(bloqueo.error);
  const config = leerConfig();
  const salida = ingresar({ rol: 'admin', nombre: config.nombreAdmin }, '');
  salida.kiosco = destino;
  salida.negocio = config.negocio;
  return salida;
}

/** Números del mes de cada sucursal, para compararlas y sumarlas. */
function resumenGrupo(mes) {
  if (!/^\d{4}-\d{2}$/.test(mes || '')) throw new Error('Mes inválido');
  const hoy = Utilities.formatDate(new Date(), zonaPanel(), 'yyyy-MM-dd');
  const filas = enCadaSucursal(function () {
    const t = totalizar(ventasDelMes(mes));
    const delMes = function (r) { return String(r.fecha || '').slice(0, 7) === mes; };
    const cierres = leerTodos('cierres');
    const pagos = leerTodos('pagos');
    const sumar = function (lista) { return redondear(lista.reduce(function (a, r) { return a + (Number(r.monto) || 0); }, 0)); };
    // Deuda por proveedor: los pagos "A cuenta" cancelan las facturas más viejas primero
    const porProveedor = {};
    leerTodos('deudas').forEach(function (d) { (porProveedor[normalizar(d.proveedor)] = porProveedor[normalizar(d.proveedor)] || { deudas: [], pagado: 0 }).deudas.push(d); });
    pagos.filter(function (p) { return p.tipo === 'A cuenta'; }).forEach(function (p) {
      (porProveedor[normalizar(p.proveedor)] = porProveedor[normalizar(p.proveedor)] || { deudas: [], pagado: 0 }).pagado += Number(p.monto) || 0;
    });
    let deuda = 0, vencido = 0;
    Object.keys(porProveedor).forEach(function (k) {
      let disponible = porProveedor[k].pagado;
      porProveedor[k].deudas.sort(function (a, b) { return String(a.fecha).localeCompare(String(b.fecha)); }).forEach(function (d) {
        const aplicado = Math.min(disponible, Number(d.monto) || 0);
        disponible -= aplicado;
        const saldo = (Number(d.monto) || 0) - aplicado;
        if (saldo > 0) { deuda += saldo; if (d.vencimiento && d.vencimiento < hoy) vencido += saldo; }
      });
    });
    return {
      ventas: redondear(t.efectivo + t.mercadoPago + t.puchosEfectivo + t.puchosMercadoPago),
      efectivo: redondear(t.efectivo + t.puchosEfectivo), mercadoPago: redondear(t.mercadoPago + t.puchosMercadoPago),
      cantidadVentas: t.cantidadVentas,
      diferencias: redondear(cierres.filter(delMes).reduce(function (a, c) { return a + (Number(c.diferencia) || 0); }, 0)),
      sinRevisar: cierres.filter(function (c) { return c.estado === 'Sin revisar'; }).length,
      pagos: sumar(pagos.filter(delMes)), gastos: sumar(leerTodos('gastos').filter(delMes)),
      deuda: redondear(deuda), vencido: redondear(vencido), sucursal: leerConfig().negocio.subtitulo || ''
    };
  }, true);
  return filas.map(function (f) {
    const base = { codigo: f.cliente.codigo, negocio: f.cliente.negocio, estado: f.cliente.estado, actual: f.cliente.codigo === KIOSCO.codigo };
    return f.bloqueo ? Object.assign(base, { bloqueado: true, mensaje: f.bloqueo.error }) : Object.assign(base, f.resultado);
  });
}

/** El dueño agrega una sucursal: se crea con su misma clave de administración y su misma marca. */
function crearSucursal(datos) {
  const nombre = String(datos.nombre || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (nombre.length < 2) throw new Error('Poné el nombre de la sucursal (por ejemplo, "Sucursal Centro")');
  const origen = KIOSCO.codigo, cliente = KIOSCO.cliente, grupo = grupoDe(cliente);
  if (sucursalesDelGrupo(grupo).length >= MAX_SUCURSALES) throw new Error('Llegaste al máximo de ' + MAX_SUCURSALES + ' sucursales. Escribinos si necesitás más.');
  const config = leerConfig();
  if (!config.claveAdmin) throw new Error('Guardá primero tu clave de administración en Accesos');
  const marca = config.negocio.nombre || cliente.negocio;

  // El kiosco principal queda marcado como cabeza del grupo
  if (!cliente.grupo) {
    conCandado(function () {
      const hoja = hojaClientes();
      const titulos = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(String);
      hoja.getRange(cliente.fila, titulos.indexOf('Grupo') + 1).setValue(grupo);
      CacheService.getScriptCache().remove('cliente_' + origen);
    });
  }
  let nuevo;
  try {
    nuevo = crearKiosco({ negocio: (marca + ' – ' + nombre).slice(0, 40), responsable: cliente.responsable || config.nombreAdmin,
      email: cliente.email, telefono: cliente.telefono, claveAdmin: config.claveAdmin, codigo: grupo + '-' + normalizarCodigo(normalizar(nombre).replace(/ /g, '-')) },
      { interno: true, grupo: grupo, nombreAdmin: config.nombreAdmin,
        // Un solo plan para todas: la sucursal arranca con el mismo estado y vencimiento que la principal
        estado: ['Prueba', 'Activo'].indexOf(cliente.estado) >= 0 ? cliente.estado : 'Prueba', vence: cliente.vence || '',
        negocio: { nombre: config.negocio.nombre, subtitulo: nombre, logo: config.negocio.logo, colorPrincipal: config.negocio.colorPrincipal, colorAcento: config.negocio.colorAcento } });
  } finally {
    abrirKiosco(origen);
  }
  let panel = '';
  try { avisarPanelSucursal(origen, nuevo); panel = 'ok'; } catch (e) { panel = e.message; console.warn('Aviso al panel: ' + e.message); }
  return { codigo: nuevo.codigo, link: nuevo.link, vence: nuevo.vence, panel: panel, sucursales: listaSucursales() };
}

/** Le avisa a tu Panel de suscripciones que hay una sucursal nueva (para cobrarla). Necesita URL_HUB y SECRETO_PUENTE. */
function avisarPanelSucursal(origen, nuevo) {
  const p = PropertiesService.getScriptProperties();
  const url = p.getProperty('URL_HUB'), secreto = p.getProperty('SECRETO_PUENTE');
  if (!url || !secreto) throw new Error('Falta URL_HUB o SECRETO_PUENTE en las propiedades del script');
  const cuerpo = JSON.stringify({ ts: Date.now(), origen: origen, codigo: nuevo.codigo, negocio: nuevo.negocio, link: nuevo.link });
  const firma = Utilities.computeHmacSha256Signature(cuerpo, secreto).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  const r = UrlFetchApp.fetch(url, { method: 'post', contentType: 'text/plain;charset=utf-8', muteHttpExceptions: true,
    payload: JSON.stringify({ accion: 'sucursal', cuerpo: cuerpo, firma: firma }) });
  const j = JSON.parse(r.getContentText() || '{}');
  if (!j.ok) throw new Error(j.error || 'El panel no respondió');
}

/** Dirección de la app: la propia (URL_PUBLICA) o la de Google. */
function urlPublica() {
  return URL_PUBLICA ? URL_PUBLICA.replace(/\/+$/, '') : ScriptApp.getService().getUrl();
}

/** Link directo de un kiosco: tudominio.com/codigo, o la de Google con ?k=codigo. */
function linkDeKiosco(codigo) {
  return URL_PUBLICA ? urlPublica() + '/' + codigo : 'https://tuappdenegocio.com.ar/kioscos/app/?k=' + codigo;
}

function moverACarpetaKioscos(idArchivo) {
  const carpetas = DriveApp.getFoldersByName(CARPETA_KIOSCOS);
  const carpeta = carpetas.hasNext() ? carpetas.next() : DriveApp.createFolder(CARPETA_KIOSCOS);
  DriveApp.getFileById(idArchivo).moveTo(carpeta);
}

// ───────────────────────── Auxiliares de planilla ─────────────────────────

let PROFUNDIDAD_CANDADO = 0;
function conCandado(funcion) {
  if (PROFUNDIDAD_CANDADO > 0) return funcion();   // ya lo tiene esta misma ejecución
  const candado = LockService.getScriptLock();
  candado.waitLock(25000);
  PROFUNDIDAD_CANDADO++;
  try {
    const resultado = funcion();
    SpreadsheetApp.flush();
    return resultado;
  } finally {
    PROFUNDIDAD_CANDADO--;
    candado.releaseLock();
  }
}

const ZONA_MEMO = {};
function zonaHoraria() {
  const k = KIOSCO ? KIOSCO.codigo : '_';
  return ZONA_MEMO[k] || (ZONA_MEMO[k] = libroActual().getSpreadsheetTimeZone());
}

/** La planilla con los datos del kiosco: esta misma, o (con varios kioscos) la del kiosco del pedido. */
function libroActual() {
  if (!MODO_MULTI) return SpreadsheetApp.getActive();
  if (!KIOSCO) throw new Error('Falta indicar el kiosco');
  return KIOSCO.libro;
}

/** Devuelve la hoja; si no existe la crea, y si le faltan columnas nuevas las agrega al final. */
const HOJAS_MEMO = {};
function obtenerHoja(tipo) {
  const memo = (KIOSCO ? KIOSCO.codigo : '_') + '|' + tipo;
  if (HOJAS_MEMO[memo]) return HOJAS_MEMO[memo];
  const hoja = obtenerHojaVerificada_(tipo, memo);
  HOJAS_MEMO[memo] = hoja;
  return hoja;
}
function obtenerHojaVerificada_(tipo, memo) {
  const libro = libroActual();
  const definicion = ESQUEMA[tipo];
  let hoja = libro.getSheetByName(definicion.hoja);
  const marcaEsquema = 'esq_' + cacheHash_(memo + JSON.stringify(definicion.columnas));
  if (hoja && CacheService.getScriptCache().get(marcaEsquema)) return hoja;   // encabezados ya revisados hace poco
  const titulos = definicion.columnas.map(function (c) { return c[1]; });

  if (!hoja) {
    hoja = libro.insertSheet(definicion.hoja);
    hoja.getRange(1, 1, 1, titulos.length).setValues([titulos]);
    darFormatoEncabezado(hoja.getRange(1, 1, 1, titulos.length));
    hoja.setFrozenRows(1);
    hoja.hideColumns(1); // la columna ID es interna
    if (tipo === 'palabras') cargarPalabrasIniciales(hoja);
    return hoja;
  }

  const existentes = hoja.getLastColumn() > 0
    ? hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(String)
    : [];
  const faltantes = titulos.filter(function (t) { return existentes.indexOf(t) === -1; });
  if (faltantes.length) {
    const desde = existentes.length + 1;
    if (hoja.getMaxColumns() < desde + faltantes.length - 1) {
      hoja.insertColumnsAfter(hoja.getMaxColumns(), faltantes.length);
    }
    const rango = hoja.getRange(1, desde, 1, faltantes.length);
    rango.setValues([faltantes]);
    darFormatoEncabezado(rango);
  }
  CacheService.getScriptCache().put(marcaEsquema, '1', 21600);
  MAPAS_MEMO.delete(hoja);
  return hoja;
}

function cargarPalabrasIniciales(hoja) {
  const mapa = mapaColumnas(hoja);
  PALABRAS_INICIALES.forEach(function (par, i) {
    escribirFila(hoja, 'palabras', i + 2, { id: Utilities.getUuid(), palabra: par[0], categoria: par[1], registrado: new Date() }, mapa, false);
  });
}

function darFormatoEncabezado(rango) {
  rango.setFontWeight('bold').setBackground('#1f6f5c').setFontColor('#ffffff');
}

/** { 'Título de columna': índice (0 = columna A) } */
const MAPAS_MEMO = new Map();
function mapaColumnas(hoja) {
  if (MAPAS_MEMO.has(hoja)) return MAPAS_MEMO.get(hoja);
  const titulos = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0];
  const mapa = {};
  titulos.forEach(function (t, i) { if (t !== '' && mapa[t] === undefined) mapa[String(t)] = i; });
  MAPAS_MEMO.set(hoja, mapa);
  return mapa;
}

function leerTodos(tipo) {
  return leerConFilas(tipo).map(function (x) { return x.registro; });
}

/** Lee la hoja entera: [{ fila, registro }] */
function leerConFilas(tipo, hoja, mapa) {
  hoja = hoja || obtenerHoja(tipo);
  mapa = mapa || mapaColumnas(hoja);
  const todo = hoja.getDataRange().getValues();   // una sola llamada: encabezado + datos
  if (todo.length < 2) return [];
  const valores = todo.slice(1);
  const columnaId = mapa['ID'];
  const zona = zonaHoraria();
  const salida = [];
  valores.forEach(function (fila, i) {
    if (fila[columnaId]) salida.push({ fila: i + 2, registro: filaAObjeto(tipo, fila, mapa, zona) });
  });
  return salida;
}

function buscarFila(hoja, mapa, id, obligatorio) {
  const fila = buscarFilaPorColumna(hoja, mapa, 'ID', id);
  if (!fila && obligatorio) throw new Error('No se encontró el registro (quizás se borró desde la planilla)');
  return fila;
}

function buscarFilaPorColumna(hoja, mapa, titulo, valor) {
  if (mapa[titulo] === undefined || !valor) return 0;
  const celda = hoja.getRange(1, mapa[titulo] + 1, hoja.getMaxRows(), 1)
    .createTextFinder(String(valor)).matchEntireCell(true).findNext();
  return celda ? celda.getRow() : 0;
}

/** Escribe el mismo valor en una columna para varias filas (de una sola vez). */
function marcarFilas(hoja, mapa, titulo, filas, valor) {
  if (!filas.length) return;
  const columna = mapa[titulo] + 1;
  const ultima = hoja.getLastRow();
  const rango = hoja.getRange(2, columna, ultima - 1, 1);
  const valores = rango.getValues();
  filas.forEach(function (f) { valores[f - 2][0] = sinFormula(valor); });
  rango.setNumberFormat('@');
  rango.setValues(valores);
}

/**
 * Escribe un registro en una fila. Solo toca las columnas del esquema;
 * con soloCambios = true, los campos que no vienen en el registro no se modifican.
 */
function escribirFila(hoja, tipo, fila, registro, mapa, soloCambios) {
  if (fila > hoja.getMaxRows()) hoja.insertRowsAfter(hoja.getMaxRows(), 100);
  const ancho = hoja.getLastColumn();
  const rango = hoja.getRange(fila, 1, 1, ancho);
  const valores = rango.getValues()[0];
  const formatos = rango.getNumberFormats()[0];

  ESQUEMA[tipo].columnas.forEach(function (c) {
    const indice = mapa[c[1]];
    if (indice === undefined) return;
    if (soloCambios && !(c[0] in registro)) return;
    formatos[indice] = FORMATOS[c[2]];
    valores[indice] = valorHaciaHoja(registro[c[0]], c[2]);
  });
  rango.setNumberFormats([formatos]);
  rango.setValues([valores]);
}

function leerFila(hoja, tipo, fila, mapa) {
  const valores = hoja.getRange(fila, 1, 1, hoja.getLastColumn()).getValues()[0];
  return filaAObjeto(tipo, valores, mapa, zonaHoraria());
}

function filaAObjeto(tipo, fila, mapa, zona) {
  const objeto = {};
  ESQUEMA[tipo].columnas.forEach(function (c) {
    const indice = mapa[c[1]];
    objeto[c[0]] = valorDesdeHoja(indice === undefined ? '' : fila[indice], c[2], zona);
  });
  return objeto;
}

/** Un texto que empieza con = + - @ la planilla lo tomaría como fórmula: se guarda como texto. */
function sinFormula(v) { return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; }
function filaSinFormulas(f) { return f.map(sinFormula); }

function valorHaciaHoja(valor, tipoDato) {
  if (valor === undefined || valor === null || valor === '') return '';
  if (valor instanceof Date) return valor;
  if (tipoDato === 'numero') return Number(valor) || 0;
  return sinFormula(String(valor)); // las fechas viajan como "aaaa-mm-dd" y la planilla las convierte sola
}

function valorDesdeHoja(valor, tipoDato, zona) {
  if (valor === '' || valor === null) return tipoDato === 'numero' ? 0 : '';
  if (valor instanceof Date) {
    return Utilities.formatDate(valor, zona, tipoDato === 'fechaHora' ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd');
  }
  if (tipoDato === 'numero') return Number(valor) || 0;
  return String(valor);
}

function redondear(n) {
  return Math.round(n * 100) / 100;
}

/* ═════════════════ CATÁLOGO BASE DE PRODUCTOS (Precios Claros – SEPA) ═════════════════
 * Productos de kiosco con su código de barras, sacados de la base pública SEPA (datos.gob.ar,
 * licencia CC BY 4.0). Viven en una planilla del sistema: una fila por producto, columna A
 * "ean|nombre|marca|presentacion|rubro|precio_mediana". Se puede editar a mano (sumar o sacar productos).
 * La propiedad CATALOGO_BASE_ID permite apuntar a otra planilla.
 */
const CATALOGO_BASE_ID = '1bkutXM5jOiyyvVVquBh6RQj9StJ_tS1KPsZf5lPMIUI';
function catalogoBase() {
  const cache = CacheService.getScriptCache();
  const partes = cache.get('catbase_n');
  if (partes) {
    const trozos = cache.getAll(Array.from({ length: Number(partes) }, function (_, i) { return 'catbase_' + i; }));
    const texto = Array.from({ length: Number(partes) }, function (_, i) { return trozos['catbase_' + i] || ''; }).join('');
    if (texto) return JSON.parse(texto);
  }
  const id = PropertiesService.getScriptProperties().getProperty('CATALOGO_BASE_ID') || CATALOGO_BASE_ID;
  const hoja = SpreadsheetApp.openById(id).getSheets()[0];
  const filas = hoja.getRange(1, 1, hoja.getLastRow(), 1).getDisplayValues();
  const vistos = {}, lista = [];
  filas.forEach(function (f, i) {
    const c = String(f[0] || '').split('|');
    if (i === 0 && /ean/i.test(c[0])) return;
    const codigo = String(c[0] || '').trim();
    if (!/^\d{8,14}$/.test(codigo) || vistos[codigo] || !c[1]) return;
    vistos[codigo] = true;
    lista.push([codigo, String(c[1]).trim().slice(0, 80), String(c[2] || '').trim().slice(0, 40), String(c[3] || '').trim().slice(0, 20), String(c[4] || 'Varios').trim().slice(0, 20), Math.max(0, Math.round(Number(c[5]) || 0))]);
  });
  // en el caché de a trozos de 90 KB (máximo 100 KB por clave), por 6 horas
  const texto = JSON.stringify(lista), trozos = {}, T = 90000;
  let n = 0;
  for (let i = 0; i < texto.length; i += T) trozos['catbase_' + (n++)] = texto.slice(i, i + T);
  trozos.catbase_n = String(n);
  try { cache.putAll(trozos, 21600); } catch (e) { /* sin caché, igual responde */ }
  return lista;
}

/* ═════════════════ FOTOS EN EL GOOGLE DRIVE DEL CLIENTE ═════════════════
 * El cliente autoriza UNA vez (ventana de Google, permiso drive.file: solo los archivos que crea la app).
 * Acá se guarda su permiso permanente (refresh token) en las Propiedades del script, nunca en la página,
 * y cada foto se sube desde el servidor a la carpeta "Tu App de Negocio – fotos" de SU Drive.
 * Requiere en Propiedades del script: GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET (cliente OAuth web).
 */
const DRV_CARPETA = 'Tu App de Negocio – fotos';
function drvConf(slug) { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('DRV_' + slug) || 'null'); } catch (e) { return null; } }
function drvGuardar(slug, c) { const p = PropertiesService.getScriptProperties(); if (c) p.setProperty('DRV_' + slug, JSON.stringify(c)); else p.deleteProperty('DRV_' + slug); }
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

function slugDrive() { return 'k_' + (MODO_MULTI && KIOSCO ? KIOSCO.codigo : 'unico'); }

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
function crearPase(negocio, guardado) {
  const cuerpo = Utilities.base64EncodeWebSafe(JSON.stringify({ s: String(negocio || ''), h: huellaClave_(guardado), v: Date.now() + SESION_DIAS * 864e5 })).replace(/=+$/, '');
  return cuerpo + '.' + aHex_(Utilities.computeHmacSha256Signature(cuerpo, secretoSesion_()));
}
function esPase(t) { return /^[A-Za-z0-9_-]{20,400}\.[a-f0-9]{64}$/.test(String(t || '')); }
/** Devuelve true si el pase es válido para ese negocio y esa clave guardada. */
function paseValido(t, negocio, guardado) {
  if (!esPase(t)) return false;
  const partes = String(t).split('.');
  if (!comparaSegura_(aHex_(Utilities.computeHmacSha256Signature(partes[0], secretoSesion_())), partes[1])) return false;
  let o;
  try { o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(partes[0] + '==='.slice((partes[0].length + 3) % 4))).getDataAsString()); } catch (e) { return false; }
  return !!o && o.s === String(negocio || '') && o.h === huellaClave_(guardado) && Number(o.v) > Date.now();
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
