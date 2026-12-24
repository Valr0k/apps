/**
 * PANEL DE SUSCRIPCIONES — backend central (Google Apps Script)
 * ------------------------------------------------------------------
 * Una planilla con tus clientes de las 3 apps (Kioscos, Camisetas, Teléfonos).
 *
 *  - Las landings mandan acá cada registro de prueba gratis (acción "registrar").
 *  - El panel de administrador (admin.html) lee y gestiona todo con tu clave.
 *  - Un activador por hora manda los mails de seguimiento y vence las pruebas.
 *  - "Puente": si cargás la URL de una app en las propiedades del script,
 *    el alta y la suspensión se hacen solas dentro de esa app (etapa 2).
 *
 * Seguridad:
 *  - La clave de administrador se guarda con hash + sal (nunca en texto plano).
 *  - Sesiones con token que vence en 6 h; 5 claves mal = bloqueo de 15 min.
 *  - Registro público con anti-spam: campo trampa, tiempo mínimo, límite por mail y por minuto.
 *  - Todo texto que entra se limpia y se evita la "inyección de fórmulas" en la planilla.
 *  - Las llamadas a las apps van firmadas (HMAC-SHA256) con un secreto que solo vos tenés.
 *
 * Instalación: ver INSTRUCCIONES.md
 */

const APPS = {
  kioscos:   { nombre: 'Gestión de Kioscos',   diasPrueba: 14, manual: 'https://tuappdenegocio.com.ar/kioscos/manual.html' },
  camisetas: { nombre: 'Gestión de Indumentaria y Calzado', diasPrueba: 14, manual: 'https://tuappdenegocio.com.ar/vestuario/manual.html' },
  telefonos: { nombre: 'Tecnología: Stock, Catálogo y Servicio Técnico', diasPrueba: 14, manual: 'https://tuappdenegocio.com.ar/telefonos/manual.html' }
};
const ESTADOS = ['PRUEBA', 'ACTIVO', 'SUSPENDIDO', 'BAJA'];
const SIN_CONFIRMAR = 'SIN CONFIRMAR';   // se registró pero todavía no tocó el link del mail
const LIMITE_REGISTROS_DIA = 80;
const HOJAS = {
  Clientes: ['id', 'app', 'negocio', 'nombre', 'email', 'telefono', 'ciudad', 'estado', 'plan', 'alta', 'vence',
    'origen', 'campania', 'medio', 'slug', 'acceso', 'notas', 'paso_mail', 'ultimo_mail', 'sin_mails', 'token_baja', 'actualizado', 'grupo', 'token_alta',
    'mail_experiencia', 'experiencia'],   // mail de "¿cómo viene tu experiencia?" a la semana, y lo que respondió (bien | ayuda)
  Eventos: ['fecha', 'cliente_id', 'tipo', 'detalle'],
  Pagos: ['id', 'fecha', 'cliente_id', 'app', 'negocio', 'monto', 'meses', 'medio', 'nota', 'ref', 'email'],
  // Botón de arrepentimiento y Botón de baja de servicio (Disposición 954/2025)
  Solicitudes: ['codigo', 'fecha', 'tipo', 'email', 'app', 'cliente_id', 'motivo', 'estado', 'token', 'actualizado']
};
const MEDIOS_PAGO = ['Mercado Pago', 'Transferencia', 'Efectivo', 'Rebill', 'Otro'];
// Planes de suscripción: el precio y el link de pago de cada uno se cargan en Configuración
const PERIODOS = {
  mensual:    { meses: 1,  nombre: 'Mensual' },
  trimestral: { meses: 3,  nombre: 'Trimestral' },
  anual:      { meses: 12, nombre: 'Anual' }
};
function periodoDeMeses(m) { return Object.keys(PERIODOS).filter(k => PERIODOS[k].meses === Number(m))[0] || ''; }
function periodoDePlan(plan) { return Object.keys(PERIODOS).filter(k => PERIODOS[k].nombre === plan)[0] || 'mensual'; }
const SESION_SEG = 6 * 3600;          // máximo que permite CacheService
const MAX_FALLOS = 5, BLOQUEO_SEG = 15 * 60;

/* ═════════════════ INSTALACIÓN (ejecutar una vez desde el editor) ═════════════════ */

function instalar() {
  Object.keys(HOJAS).forEach(n => hoja(n).getRange('A:Z').setNumberFormat('@'));   // todo como texto, también en hojas copiadas
  // Fechas guardadas en formatos viejos ("Fri Dec 18 2026 ..."): se reescriben como 2026-12-18
  Object.keys(HOJAS).forEach(n => {
    const t = tabla(n);
    if (t.filas.length) t.h.getRange(2, 1, t.filas.length, t.cab.length).setValues(t.filas.map(f => fila(t, f)));
  });
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('SAL')) p.setProperty('SAL', Utilities.getUuid());
  if (!p.getProperty('SECRETO_PUENTE')) p.setProperty('SECRETO_PUENTE', Utilities.getUuid() + Utilities.getUuid());
  if (!p.getProperty('ADMIN_HASH')) { p.setProperty('ADMIN_HASH', hash('cambiar-esta-clave')); p.setProperty('CLAVE_INICIAL', 'SI'); }
  if (!p.getProperty('REMITENTE')) p.setProperty('REMITENTE', 'Nicolás Ríos');
  if (!p.getProperty('WEBHOOK_TOKEN')) p.setProperty('WEBHOOK_TOKEN', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  try { p.setProperty('CUENTA_ENVIO', Session.getEffectiveUser().getEmail()); } catch (e) {}   // para mostrar en el panel desde qué cuenta salen los mails
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'procesarSeguimientos').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('procesarSeguimientos').timeBased().everyHours(1).create();
  Logger.log('Listo. Entrá al panel con la clave "cambiar-esta-clave" y cambiala desde Configuración.');
}

/* ═════════════════ ENTRADAS WEB ═════════════════ */

function doPost(e) {
  let p;
  try { p = JSON.parse((e && e.postData && e.postData.contents) || '{}'); }
  catch (err) { return json({ ok: false, error: 'Pedido inválido' }); }
  // Avisos de pago de la plataforma de cobro: la URL lleva un token secreto (?webhook=…)
  if (e && e.parameter && e.parameter.webhook) {
    try { return json(procesarWebhook(String(e.parameter.webhook), String(e.parameter.proveedor || ''), p)); }
    catch (err) { return json({ ok: false, error: String(err.message || err) }); }
  }
  // Rapidez: lo que no es lectura del panel renueva lo guardado (registros, pagos, cambios, equipo…)
  if ((LECTURAS_PANEL.indexOf(p.accion) === -1 || p.datos) && ['preciosPublicos', 'ingresar', 'equipoDatos', 'equipoIngresar', 'marketing'].indexOf(p.accion) === -1) INVALIDAR_PANEL = true;
  try {
    if (p.accion === 'registrar') return json(registrar(p));
    if (p.accion === 'solicitud') return json(solicitudConsumidor(p));
    if (p.accion === 'sucursal') return json(altaSucursal(p));
    if (p.accion === 'ingresar') return json(ingresar(p.clave, p.equipo));
    // Portal de gerentes y vendedores (socios.html): su propia sesión
    if (p.accion === 'equipoIngresar') return json(equipoIngresar(p.email, p.clave, p.equipo));
    if (String(p.accion || '').indexOf('equipo') === 0 && p.accion !== 'equipoAdmin' && p.accion !== 'equipoGuardar') {
      const yo = equipoSesion(p.token);
      if (!yo) return json({ ok: false, codigo: 'SESION', error: 'Tu sesión venció. Ingresá de nuevo.' });
      if (p.accion === 'equipoDatos') return json({ ok: true, datos: equipoDatos(yo.id) });
      if (p.accion === 'equipoAnotar') return json({ ok: true, datos: equipoAnotar(yo, p.datos || {}) });
      if (p.accion === 'equipoPropuesta') return json({ ok: true, datos: equipoProponer(yo, p.datos || {}) });
      if (p.accion === 'equipoCancelarPropuesta') return json({ ok: true, datos: equipoCancelarPropuesta(yo, texto(p.id, 40)) });
      if (p.accion === 'equipoClave') return json(equipoCambiarClave(yo, p.actual, p.nueva));
      if (p.accion === 'equipoSalir') { CacheService.getScriptCache().remove('eqs_' + p.token); return json({ ok: true }); }
      return json({ ok: false, error: 'Acción desconocida' });
    }
    // Precios del sitio (la versión 2, la de los vendedores, no los pide). Para ocultarlos en todo el sitio: propiedad MOSTRAR_PRECIOS = no
    if (p.accion === 'preciosPublicos') return json(PropertiesService.getScriptProperties().getProperty('MOSTRAR_PRECIOS') === 'no' ? { ok: false, error: 'Precios no disponibles' } : { ok: true, datos: preciosPublicos() });
    const s = sesion(p.token);
    if (!s) return json({ ok: false, codigo: 'SESION', error: 'Tu sesión venció. Ingresá de nuevo.' });
    // Con la clave inicial (la que figura en las instrucciones) no se puede hacer nada más que cambiarla
    if (p.accion !== 'cambiarClave' && PropertiesService.getScriptProperties().getProperty('CLAVE_INICIAL') === 'SI') return json({ ok: false, codigo: 'CLAVE_INICIAL', error: 'Por seguridad, primero cambiá la clave inicial en Configuración → Cambiar clave.' });
    if (LECTURAS_PANEL.indexOf(p.accion) !== -1 && !p.datos) {
      CLAVE_RESP_PANEL = cacheClave_('panel', [p.accion, texto(p.id, 40), texto(p.mes, 7)]);
      const guardado = cacheLeer_(CLAVE_RESP_PANEL);
      if (guardado) { CLAVE_RESP_PANEL = ''; guardado.cache = true; return json(guardado); }
    }
    switch (p.accion) {
      case 'resumen':       return json({ ok: true, datos: Object.assign({}, resumen(), { drive: espacioDrive(), propuestasPendientes: tabla('Promos').filas.filter(x => x.estado === 'PENDIENTE').length }) });
      case 'clientes':      return json({ ok: true, datos: leerClientes() });
      case 'eventos':       return json({ ok: true, datos: eventosDe(texto(p.id, 40)) });
      case 'cambiarEstado': return json({ ok: true, datos: cambiarEstado(texto(p.id, 40), p.estado) });
      case 'extender':      return json({ ok: true, datos: extender(texto(p.id, 40), Number(p.dias)) });
      case 'editar':        return json({ ok: true, datos: editar(texto(p.id, 40), p.campos || {}) });
      case 'reintentarAlta':return json({ ok: true, datos: aprovisionar(buscar(texto(p.id, 40))) });
      case 'cambiarClave':  return json(cambiarClave(p.actual, p.nueva));
      case 'config':        return json({ ok: true, datos: configPublica() });
      case 'guardarConfig': return json({ ok: true, datos: guardarConfig(p.datos || {}) });
      case 'registrarPago': return json({ ok: true, datos: registrarPago(texto(p.id, 40), p.datos || {}) });
      case 'pagos':         return json({ ok: true, datos: pagosDe(texto(p.id || '', 40)) });
      case 'resolverSolicitud': return json({ ok: true, datos: resolverSolicitud(texto(p.codigo, 30)) });
      case 'asignarPago':   return json({ ok: true, datos: asignarPago(texto(p.pagoId, 40), texto(p.clienteId, 40)) });
      case 'marketing':     return json({ ok: true, datos: marketing(p.dias, !!p.forzar) });
      case 'equipoAdmin':   return json({ ok: true, datos: equipoParaAdmin() });
      case 'equipoGuardar': return json({ ok: true, datos: guardarPersonaEquipo(p.datos || {}) });
      case 'comisionesConf':return json({ ok: true, datos: guardarComisionesConf(p.datos || {}) });
      case 'comisiones':    return json({ ok: true, datos: comisionesDelMes(texto(p.mes, 7)) });
      case 'liquidar':      return json({ ok: true, datos: liquidarComision(texto(p.mes, 7), texto(p.personaId, 40)) });
      case 'promos':        return json({ ok: true, datos: promosParaAdmin() });
      case 'promoAprobar':  return json({ ok: true, datos: aprobarPromo(texto(p.id, 40), p.datos || {}) });
      case 'promoRechazar': return json({ ok: true, datos: rechazarPromo(texto(p.id, 40), p.motivo) });
      case 'promoCancelar': return json({ ok: true, datos: cancelarPromo(texto(p.id, 40)) });
      case 'promoPago':     return json({ ok: true, datos: registrarPagoPromo(texto(p.id, 40), { medio: p.medio, nota: 'Registrado a mano', ref: texto(p.ref || '', 80) }) });
      case 'asignarEquipo': return json({ ok: true, datos: asignarClienteEquipo(texto(p.id, 40), texto(p.personaId || '', 40)) });
      case 'salir':         CacheService.getScriptCache().remove('ses_' + p.token); return json({ ok: true });
      default:              return json({ ok: false, error: 'Acción desconocida' });
    }
  } catch (err) {
    return json({ ok: false, error: mensajeParaUsuario(err) });
  }
}

/** GET: baja de mails (?baja=token) y estado de una suscripción para las apps (?estado=slug&firma=...). */
function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.baja) {
    const ok = bloqueado(() => {
      const t = tabla('Clientes'), i = t.filas.findIndex(f => f.token_baja && f.token_baja === String(q.baja));
      if (i < 0) return false;
      t.filas[i].sin_mails = 'SI'; guardarFila(t, i); evento(t.filas[i].id, 'mails', 'Se dio de baja de los mails');
      return true;
    });
    return HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width,initial-scale=1"><div style="font:18px system-ui;padding:40px;text-align:center">' +
      (ok ? '✓ Listo, no vas a recibir más mails nuestros.' : 'El enlace no es válido.') + '</div>');
  }
  if (q.exp) return respuestaExperiencia(q);
  if (q.confirmar) return confirmarSolicitud(String(q.confirmar));
  if (q.alta) return confirmarAlta(String(q.alta));
  if (q.estado) {
    if (!firmaValida(String(q.estado), q.firma)) return json({ ok: false, error: 'Firma inválida' });
    const c = tabla('Clientes').filas.find(f => f.slug === String(q.estado));
    return json({ ok: true, activo: !!c && (c.estado === 'ACTIVO' || c.estado === 'PRUEBA') && c.vence >= hoy(), vence: c ? c.vence : '' });
  }
  return json({ ok: true, servicio: 'panel' });
}

/* ═════════════════ REGISTRO PÚBLICO (landings) ═════════════════ */

function registrar(p) {
  // Anti-spam: si el campo trampa vino lleno o se completó en menos de 3 s, se responde "ok" sin guardar
  if (p.web || Number(p.t) < 3000) return { ok: true };
  const app = String(p.app || '');
  if (!APPS[app]) throw new Error('App desconocida');
  const email = texto(p.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) throw new Error('Revisá el mail');
  const negocio = texto(p.negocio, 60), nombre = texto(p.nombre, 60);
  if (!negocio || !nombre) throw new Error('Completá tu nombre y el de tu negocio');
  const telefono = String(p.telefono || '').replace(/[^\d+]/g, '').slice(0, 20);
  verificarCaptcha(p.cf);

  const cache = CacheService.getScriptCache();
  const minuto = 'reg_min_' + Math.floor(Date.now() / 60000);
  if (Number(cache.get(minuto) || 0) >= 30) throw new Error('Hay muchos registros en este momento. Probá en un minuto.');
  cache.put(minuto, String(Number(cache.get(minuto) || 0) + 1), 120);
  const porMail = 'reg_' + hash(email + app).slice(0, 20);
  if (cache.get(porMail)) return { ok: true, confirmar: true };
  cache.put(porMail, '1', 600);
  // Tope diario de registros: así nadie puede usar el formulario para mandar mails en serie
  const props = PropertiesService.getScriptProperties(), hoyTxt = hoy();
  const [diaReg, cantReg] = String(props.getProperty('REG_DIA') || '|0').split('|');
  const cant = diaReg === hoyTxt ? Number(cantReg) || 0 : 0;
  if (cant >= LIMITE_REGISTROS_DIA) throw new Error('Hoy recibimos muchos registros. Escribinos a ' + (props.getProperty('RESPONDER_A') || 'hola@tuappdenegocio.com.ar') + ' y te damos el acceso.');
  props.setProperty('REG_DIA', hoyTxt + '|' + (cant + 1));

  const nuevo = bloqueado(() => {
    const t = tabla('Clientes');
    const previo = t.filas.find(f => f.email === email && f.app === app && f.estado !== 'BAJA');
    if (previo) return previo.estado === SIN_CONFIRMAR ? Object.assign({ reenviar: true }, previo) : null;   // no se duplica ni se revela si ya existía
    const c = {
      id: Utilities.getUuid().slice(0, 8), app: app, negocio: negocio, nombre: nombre, email: email,
      telefono: telefono, ciudad: texto(p.ciudad, 40), estado: SIN_CONFIRMAR, plan: 'Prueba gratis',
      alta: hoy(), vence: sumarDias(hoy(), APPS[app].diasPrueba),
      origen: texto(p.utm_source || p.origen || 'directo', 40), campania: texto(p.utm_campaign, 60), medio: texto(p.utm_medium, 40),
      slug: slugUnico(t, negocio), acceso: 'PENDIENTE', notas: '', paso_mail: 0, ultimo_mail: '', sin_mails: '',
      token_baja: Utilities.getUuid().replace(/-/g, ''), actualizado: ahora(), grupo: '',
      token_alta: Utilities.getUuid().replace(/-/g, '')
    };
    Object.assign(c, atribucionRegistro(p.ref, email, app));   // ¿lo trajo alguien del equipo de ventas?
    agregarFila(t, c);
    evento(c.id, 'alta', 'Registro desde la landing (' + c.origen + '), falta confirmar el mail');
    return c;
  });
  // Misma respuesta exista o no la cuenta: no se revela quién está registrado
  if (!nuevo) return { ok: true, confirmar: true };
  limpiarCacheResumen();
  if (!nuevo.reenviar) vincularProspecto(nuevo);
  try { mailConfirmarAlta(nuevo); } catch (err) { evento(nuevo.id, 'mail', 'No se pudo enviar la confirmación: ' + err.message); }
  return { ok: true, confirmar: true };
}

/** Captcha de Cloudflare Turnstile: solo se exige si cargaste TURNSTILE_SECRET en las Propiedades del script. */
function verificarCaptcha(token) {
  const secreto = PropertiesService.getScriptProperties().getProperty('TURNSTILE_SECRET');
  if (!secreto) return;
  const t = String(token || '');
  if (!t || t.length > 2048) throw new Error('Completá la verificación de seguridad antes de enviar.');
  const r = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'post', muteHttpExceptions: true,
    payload: { secret: secreto, response: t, idempotency_key: Utilities.getUuid() } });
  let d = {};
  try { d = JSON.parse(r.getContentText()); } catch (e) {}
  const hostOk = !d.hostname || /(^|\.)tuappdenegocio\.com\.ar$/.test(String(d.hostname));
  if (!d.success || !hostOk) throw new Error('No pudimos verificar que no seas un robot. Recargá la página y probá de nuevo.');
}

/** Mail con el botón para confirmar el registro. La cuenta se crea recién al tocarlo. */
function mailConfirmarAlta(c) {
  const props = PropertiesService.getScriptProperties();
  const enlace = ScriptApp.getService().getUrl() + '?alta=' + c.token_alta;
  const cuerpo = '<p>Hola ' + esc(c.nombre) + ':</p><p>Para crear tu cuenta de <b>' + esc(APPS[c.app].nombre) + '</b> para ' + esc(c.negocio) + ', confirmá tu mail con este botón:</p>' +
    '<p><a href="' + enlace + '" style="background:#6d28d9;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">Confirmar y crear mi cuenta</a></p>' +
    '<p>En un par de minutos te llega otro mail con tu acceso y tu clave.</p><p style="color:#667">Si no fuiste vos, ignorá este mail: no se crea nada.</p>';
  mandarMail({ to: c.email, subject: 'Confirmá tu mail para crear tu cuenta', name: props.getProperty('REMITENTE') || 'Tu App de Negocio',
    replyTo: props.getProperty('RESPONDER_A') || undefined,
    body: cuerpo.replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, '$2: $1').replace(/<\/p>/g, '\n\n').replace(/<[^>]+>/g, ''),
    htmlBody: '<div style="font:16px/1.5 system-ui,sans-serif;max-width:560px;color:#151b26">' + cuerpo + '</div>' });
}

/** Link del mail de confirmación: arranca la prueba gratis desde hoy y crea la cuenta. */
function confirmarAlta(token) {
  const pagina = t => HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width,initial-scale=1"><div style="font:18px/1.5 system-ui;padding:40px 20px;max-width:520px;margin:auto;text-align:center">' + t + '</div>');
  if (!/^[a-f0-9]{32}$/.test(token)) return pagina('El enlace no es válido.');
  const c = bloqueado(() => {
    const t = tabla('Clientes'), i = t.filas.findIndex(f => f.token_alta === token);
    if (i < 0) return null;
    const f = t.filas[i];
    if (f.estado !== SIN_CONFIRMAR) return Object.assign({ yaEstaba: true }, f);
    f.estado = 'PRUEBA'; f.alta = hoy(); f.vence = sumarDias(hoy(), APPS[f.app].diasPrueba); f.actualizado = ahora();
    guardarFila(t, i);
    evento(f.id, 'alta', 'Mail confirmado');
    return Object.assign({}, f);
  });
  if (!c) return pagina('El enlace no es válido o ya venció. Registrate de nuevo desde la página.');
  if (c.yaEstaba) return pagina('✓ Tu mail ya estaba confirmado. Revisá tu correo: ahí está tu acceso.');
  limpiarCacheResumen();
  // Crear la app del cliente tarda (arma su planilla): se hace en segundo plano; si no se puede programar, ahora.
  if (!programarAltas(c.id)) terminarAlta(c);
  return pagina('✓ ¡Listo! Confirmaste tu mail.<br>En un par de minutos te llega otro con tu acceso y tu clave. Revisá también la carpeta de spam.');
}

/** Crea la cuenta en la app y manda el mail de bienvenida. */
function terminarAlta(nuevo) {
  let cliente = nuevo;
  try { cliente = aprovisionar(nuevo) || nuevo; } catch (err) { evento(nuevo.id, 'puente', 'Error: ' + err.message); }
  try { enviarMail(cliente, 0); } catch (err) { evento(nuevo.id, 'mail', 'No se pudo enviar: ' + err.message); }
}

/** Deja programada la tarea que termina las altas (corre en ~1 minuto). Devuelve false si no pudo. */
function programarAltas(id) {
  try {
    const ya = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'procesarAltas');
    if (!ya) ScriptApp.newTrigger('procesarAltas').timeBased().after(1000).create();
    return bloqueado(() => {
      const t = tabla('Clientes');
      const i = indice(t, id);
      t.filas[i].acceso = 'EN_COLA'; guardarFila(t, i);
      return true;
    });
  } catch (e) { return false; }
}

/** Termina las altas que quedaron en cola. Lo dispara programarAltas y, por las dudas, el seguimiento de cada hora. */
function procesarAltas() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'procesarAltas').forEach(t => { try { ScriptApp.deleteTrigger(t); } catch (e) {} });
  const cola = bloqueado(() => {
    const t = tabla('Clientes'), lista = [];
    t.filas.forEach((f, i) => { if (f.acceso === 'EN_COLA') { f.acceso = 'PENDIENTE'; guardarFila(t, i); lista.push(Object.assign({}, f)); } });
    return lista;
  });
  cola.forEach(terminarAlta);
}

/* ═════════════ SUCURSALES (un dueño con varios kioscos) ═════════════
 * Se paga UN solo plan por todas: la principal (grupo = su propio id) manda, y las sucursales copian
 * su estado, su plan y su vencimiento. Las sucursales no reciben mails ni se cobran aparte.
 */
function esSucursal(f) { return !!(f && f.grupo && f.grupo !== f.id); }

/** Copia estado, plan y vencimiento de la principal a sus sucursales y se lo avisa a la app. */
function sincronizarGrupo(cabeza) {
  if (!cabeza || !cabeza.grupo || esSucursal(cabeza)) return [];
  const cambiadas = bloqueado(() => {
    const t = tabla('Clientes'), lista = [];
    t.filas.forEach((f, i) => {
      if (f.grupo !== cabeza.id || f.id === cabeza.id || f.estado === 'BAJA') return;
      const estado = cabeza.estado === 'BAJA' ? 'SUSPENDIDO' : cabeza.estado;
      if (f.estado === estado && f.vence === cabeza.vence && f.plan === cabeza.plan) return;
      f.estado = estado; f.vence = cabeza.vence; f.plan = cabeza.plan;
      guardarFila(t, i); evento(f.id, 'grupo', 'Sigue a ' + cabeza.negocio + ': ' + estado + ' hasta ' + f.vence);
      lista.push(Object.assign({}, f));
    });
    return lista;
  });
  cambiadas.forEach(f => { try { llamarApp(f, f.estado === 'ACTIVO' || f.estado === 'PRUEBA' ? 'activar' : 'suspender'); } catch (e) {} });
  return cambiadas;
}

/* La app de kioscos avisa, firmado con SECRETO_PUENTE, cuando el dueño crea una sucursal.
 * Queda como un cliente más (con su prueba, sus mails y su plan) y con "grupo" = id del cliente principal.
 */
function altaSucursal(p) {
  const cuerpo = String(p.cuerpo || '');
  if (!firmaValida(cuerpo, p.firma)) throw new Error('Firma inválida');
  const d = JSON.parse(cuerpo);
  if (Math.abs(Date.now() - Number(d.ts)) > 5 * 60 * 1000) throw new Error('Pedido vencido');
  const cache = CacheService.getScriptCache();
  if (cache.get('suc_' + String(p.firma).slice(0, 40))) throw new Error('Pedido repetido');
  cache.put('suc_' + String(p.firma).slice(0, 40), '1', 600);
  const codigo = texto(d.codigo, 40), origen = texto(d.origen, 40);
  if (!/^[a-z0-9-]{2,40}$/.test(codigo)) throw new Error('Código inválido');
  const acceso = /^https:\/\//.test(String(d.link || '')) ? String(d.link).slice(0, 300) : 'PENDIENTE';
  const r = bloqueado(() => {
    const t = tabla('Clientes');
    if (t.filas.some(f => f.app === 'kioscos' && f.slug === codigo)) return { repetido: true };
    const i = t.filas.findIndex(f => f.app === 'kioscos' && f.slug === origen);
    const madre = i >= 0 ? t.filas[i] : null;
    if (madre && !madre.grupo) { madre.grupo = madre.id; guardarFila(t, i); }
    const c = {
      id: Utilities.getUuid().slice(0, 8), app: 'kioscos', negocio: texto(d.negocio, 60), nombre: madre ? madre.nombre : '', email: madre ? madre.email : '',
      telefono: madre ? madre.telefono : '', ciudad: madre ? madre.ciudad : '',
      estado: madre && madre.estado !== 'BAJA' ? madre.estado : 'PRUEBA', plan: madre ? madre.plan : 'Prueba gratis',
      alta: hoy(), vence: madre ? madre.vence : sumarDias(hoy(), APPS.kioscos.diasPrueba), origen: 'sucursal', campania: '', medio: '',
      slug: codigo, acceso: acceso, notas: madre ? 'Sucursal de ' + madre.negocio : 'Sucursal (kiosco principal no está en el panel: ' + origen + ')',
      paso_mail: 0, ultimo_mail: '', sin_mails: madre ? 'SI' : '', token_baja: Utilities.getUuid().replace(/-/g, ''), actualizado: ahora(),
      grupo: madre ? madre.grupo : ''
    };
    agregarFila(t, c);
    evento(c.id, 'alta', 'Sucursal creada desde la app' + (madre ? ' por ' + madre.negocio : ''));
    if (madre) evento(madre.id, 'sucursal', 'Agregó la sucursal ' + c.negocio);
    return c;
  });
  limpiarCacheResumen();
  return { ok: true, repetido: !!r.repetido };
}

/* ═════════════ BOTÓN DE ARREPENTIMIENTO / BOTÓN DE BAJA DE SERVICIO ═════════════
 * Sin registro previo: se pide solo el mail (y opcionalmente la app y el motivo).
 * En el momento se informa un código de gestión (la norma pide hacerlo dentro de las 24 h).
 * Si el mail es de un cliente, se le envía un enlace para confirmar: así nadie puede dar de baja
 * la cuenta de otro (verificación razonable de identidad, Disposición 3/2026).
 */
const TIPOS_SOLICITUD = { BAJA: 'Baja de servicio', ARREPENTIMIENTO: 'Arrepentimiento' };

function solicitudConsumidor(p) {
  if (p.web || Number(p.t) < 2000) return { ok: true, codigo: '' };
  const tipo = String(p.tipo || '').toUpperCase();
  if (!TIPOS_SOLICITUD[tipo]) throw new Error('Elegí si querés darte de baja o arrepentirte de la contratación');
  const email = texto(p.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) throw new Error('Revisá el mail');
  const app = APPS[p.app] ? String(p.app) : '';
  const cache = CacheService.getScriptCache(), k = 'sol_' + hash(email).slice(0, 20);
  if (Number(cache.get(k) || 0) >= 5) throw new Error('Ya recibimos varias solicitudes de este mail. Revisá tu correo o escribinos.');
  cache.put(k, String(Number(cache.get(k) || 0) + 1), 3600);

  const codigo = 'TA-' + hoy().replace(/-/g, '').slice(2) + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 5).toUpperCase();
  const clientes = tabla('Clientes').filas.filter(c => c.email === email && c.estado !== 'BAJA' && (!app || c.app === app));
  const token = clientes.length ? Utilities.getUuid().replace(/-/g, '') : '';
  bloqueado(() => hoja('Solicitudes').appendRow(fila({ cab: HOJAS.Solicitudes }, {
    codigo: codigo, fecha: ahora(), tipo: tipo, email: email, app: app, cliente_id: clientes.map(c => c.id).join(' '),
    motivo: texto(p.motivo || '', 300), estado: clientes.length ? 'A CONFIRMAR' : 'SIN CUENTA', token: token, actualizado: ahora()
  })));
  clientes.forEach(c => evento(c.id, 'solicitud', TIPOS_SOLICITUD[tipo] + ' pedida · código ' + codigo));
  limpiarCacheResumen();

  const props = PropertiesService.getScriptProperties();
  const nombre = TIPOS_SOLICITUD[tipo].toLowerCase();
  const apps = clientes.map(c => APPS[c.app].nombre + ' (' + c.negocio + ')').join(', ');
  const enlace = token ? ScriptApp.getService().getUrl() + '?confirmar=' + token : '';
  const cuerpo = token
    ? '<p>Recibimos tu solicitud de <b>' + esc(nombre) + '</b> para: ' + esc(apps) + '.</p><p>Tu código de gestión es <b style="font-family:monospace;font-size:18px">' + codigo + '</b>.</p>' +
      '<p>Para que nadie pueda hacerlo en tu nombre, confirmala con este botón:</p><p><a href="' + enlace + '" style="background:#c62828;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">Confirmar ' + esc(nombre) + '</a></p>' +
      '<p>Al confirmar se cancela tu suscripción y no se te va a volver a cobrar.' + (tipo === 'ARREPENTIMIENTO' ? ' Si ya pagaste, te devolvemos el importe completo por el mismo medio de pago.' : '') + '</p>'
    : '<p>Recibimos tu solicitud de <b>' + esc(nombre) + '</b>. Tu código de gestión es <b style="font-family:monospace;font-size:18px">' + codigo + '</b>.</p>' +
      '<p>No encontramos una cuenta activa con este mail. Si te registraste con otro, respondé este correo indicándolo y lo resolvemos.</p>';
  mandarMail({ to: email, subject: 'Tu solicitud de ' + nombre + ' · código ' + codigo, name: props.getProperty('REMITENTE') || 'Tu App de Negocio',
    replyTo: props.getProperty('RESPONDER_A') || undefined,
    body: cuerpo.replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, '$2: $1').replace(/<\/p>/g, '\n\n').replace(/<[^>]+>/g, ''),
    htmlBody: '<div style="font:16px/1.5 system-ui,sans-serif;max-width:560px;color:#151b26">' + cuerpo + '</div>' });
  const admin = props.getProperty('RESPONDER_A') || props.getProperty('CUENTA_ENVIO');
  if (admin) mandarMail({ to: admin, subject: '⚠️ ' + TIPOS_SOLICITUD[tipo] + ' · ' + codigo,
    body: 'Mail: ' + email + '\nApp: ' + (app || 'no indicada') + '\nCuentas: ' + (apps || 'ninguna con ese mail') + '\nMotivo: ' + (texto(p.motivo || '', 300) || '-') +
      '\n\nAcordate de cancelar la suscripción en la plataforma de cobro' + (tipo === 'ARREPENTIMIENTO' ? ' y de devolver lo cobrado' : '') + '. Cuando esté hecho, marcala como resuelta en el panel.' });
  return { ok: true, codigo: codigo, confirmar: !!token };
}

function confirmarSolicitud(token) {
  const pagina = t => HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width,initial-scale=1"><div style="font:18px/1.5 system-ui;padding:40px 20px;max-width:520px;margin:auto;text-align:center">' + t + '</div>');
  if (!/^[a-f0-9]{32}$/.test(token)) return pagina('El enlace no es válido.');
  const sol = bloqueado(() => {
    const t = tabla('Solicitudes'), i = t.filas.findIndex(f => f.token === token);
    if (i < 0) return null;
    if (t.filas[i].estado === 'A CONFIRMAR') { t.filas[i].estado = 'CONFIRMADA'; guardarFila(t, i); }
    return t.filas[i];
  });
  if (!sol) return pagina('El enlace no es válido.');
  String(sol.cliente_id || '').split(' ').filter(Boolean).forEach(id => {
    try {
      bloqueado(() => { const t = tabla('Clientes'), i = indice(t, id); t.filas[i].sin_mails = 'SI'; guardarFila(t, i); });
      const c = buscar(id);
      if (c && c.estado !== 'BAJA') cambiarEstado(id, 'BAJA');
      evento(id, 'solicitud', TIPOS_SOLICITUD[sol.tipo] + ' confirmada · código ' + sol.codigo);
    } catch (e) { evento(id, 'solicitud', 'Error al confirmar: ' + e.message); }
  });
  limpiarCacheResumen();
  return pagina('✓ Listo. Tu ' + TIPOS_SOLICITUD[sol.tipo].toLowerCase() + ' quedó confirmada.<br>Código de gestión: <b>' + esc(sol.codigo) + '</b>' +
    (sol.tipo === 'ARREPENTIMIENTO' ? '<br><br>Te vamos a devolver lo que hayas pagado por el mismo medio de pago.' : '<br><br>No se te va a volver a cobrar.'));
}

/** Marca una solicitud como resuelta (ya cancelaste el cobro / devolviste el dinero). */
function resolverSolicitud(codigo) {
  return bloqueado(() => {
    const t = tabla('Solicitudes'), i = t.filas.findIndex(f => f.codigo === codigo);
    if (i < 0) throw new Error('No existe esa solicitud');
    t.filas[i].estado = 'RESUELTA'; guardarFila(t, i);
    limpiarCacheResumen();
    return t.filas[i];
  });
}

/* ═════════════════ ADMINISTRADOR ═════════════════ */

function ingresar(clave, equipo) {
  const cache = CacheService.getScriptCache();
  // Bloqueo por equipo (5 errores → 15 min) y tope general (30 por hora): un desconocido no te deja afuera de tu sesión abierta
  const kEq = 'fallos_admin_' + String(equipo || '-').slice(0, 60);
  const fallos = Number(cache.get(kEq) || 0), total = Number(cache.get('fallos_admin_total') || 0);
  if (fallos >= MAX_FALLOS) throw new Error('Demasiados intentos. Probá de nuevo en 15 minutos.');
  if (total >= 30) throw new Error('Hubo muchos intentos con clave incorrecta. Probá de nuevo en una hora.');
  const p = PropertiesService.getScriptProperties();
  const guardado = p.getProperty('ADMIN_HASH') || '';
  const ok = !!clave && (esHashNuevo(guardado) ? claveCoincide(String(clave), guardado) : hash(String(clave)) === guardado);
  if (!ok) {
    cache.put(kEq, String(fallos + 1), BLOQUEO_SEG);
    cache.put('fallos_admin_total', String(total + 1), 3600);
    Utilities.sleep(400 * (fallos + 1));   // frena a quien prueba claves en serie
    throw new Error('Clave incorrecta' + (MAX_FALLOS - fallos - 1 <= 2 ? ' (quedan ' + (MAX_FALLOS - fallos - 1) + ' intentos)' : ''));
  }
  if (!esHashNuevo(guardado)) p.setProperty('ADMIN_HASH', hashGuardar(String(clave)));   // formato viejo → nuevo
  cache.remove(kEq);
  const token = Utilities.getUuid() + Utilities.getUuid();
  cache.put('ses_' + token, '1', SESION_SEG);
  return { ok: true, token: token, claveInicial: p.getProperty('CLAVE_INICIAL') === 'SI' };
}

function sesion(token) {
  if (!token || String(token).length < 60) return false;
  const cache = CacheService.getScriptCache();
  if (!cache.get('ses_' + token)) return false;
  cache.put('ses_' + token, '1', SESION_SEG);   // se renueva mientras la uses
  return true;
}

function cambiarClave(actual, nueva) {
  const p = PropertiesService.getScriptProperties();
  const guardado = p.getProperty('ADMIN_HASH') || '';
  if (!(esHashNuevo(guardado) ? claveCoincide(String(actual || ''), guardado) : hash(String(actual || '')) === guardado)) throw new Error('La clave actual no coincide');
  nueva = String(nueva || '');
  if (nueva.length < 12) throw new Error('La clave nueva tiene que tener al menos 12 caracteres');
  if (!/[a-zA-Z]/.test(nueva) || !/\d/.test(nueva)) throw new Error('Usá letras y números');
  p.setProperty('ADMIN_HASH', hashGuardar(nueva));
  p.deleteProperty('CLAVE_INICIAL');
  return { ok: true };
}

function configPublica() {
  const p = PropertiesService.getScriptProperties(), precios = leerPrecios();
  let envia = '';
  try { envia = Session.getEffectiveUser().getEmail(); } catch (e) {}
  if (desdeAlias()) envia = desdeAlias();
  if (!envia) envia = p.getProperty('CUENTA_ENVIO') || '';
  return {
    apps: Object.keys(APPS).map(k => ({ id: k, nombre: APPS[k].nombre, diasPrueba: APPS[k].diasPrueba, conectada: !!p.getProperty('URL_APP_' + k), precio: precios[k] })),
    cuotaMails: MailApp.getRemainingDailyQuota(), enviarDesde: desdeAlias(), drive: espacioDrive(), remitente: p.getProperty('REMITENTE') || '',
    responderA: p.getProperty('RESPONDER_A') || '', envia: envia, mediosPago: MEDIOS_PAGO, moneda: leerMoneda(),
    planes: leerPlanes(), periodos: PERIODOS,
    webhook: p.getProperty('WEBHOOK_TOKEN') ? ScriptApp.getService().getUrl() + '?webhook=' + p.getProperty('WEBHOOK_TOKEN') : '',
    mercadoPagoConectado: !!p.getProperty('MP_ACCESS_TOKEN'),
    cotizacionBase: Number(p.getProperty('COTIZACION_BASE')) || 0, cotizacionFecha: p.getProperty('COTIZACION_FECHA') || ''
  };
}

/** Precio mensual de cada app (en pesos). Se usa para el ingreso mensual estimado y para sugerir el monto al cobrar. */
/** Moneda en la que cobrás (precios, pagos e ingresos). */
function leerMoneda() { return PropertiesService.getScriptProperties().getProperty('MONEDA') === 'ARS' ? 'ARS' : 'USD'; }
function redondear2(v) { return Math.round(Number(v) * 100) / 100; }

/** Precio mensual de cada app (el del plan mensual). */
function leerPrecios() {
  const planes = leerPlanes(), r = {};
  Object.keys(APPS).forEach(k => { r[k] = planes[k].mensual.precio; });
  return r;
}

/** { app: { mensual|trimestral|anual: { precio, link, planId } } }. Si solo hay precios viejos (PRECIOS), se usan como mensual. */
function leerPlanes() {
  const p = PropertiesService.getScriptProperties();
  let g = {}, viejos = {};
  try { g = JSON.parse(p.getProperty('PLANES') || '{}'); } catch (e) {}
  try { viejos = JSON.parse(p.getProperty('PRECIOS') || '{}'); } catch (e) {}
  const r = {};
  Object.keys(APPS).forEach(k => {
    r[k] = {};
    Object.keys(PERIODOS).forEach(per => {
      const x = (g[k] && g[k][per]) || {};
      r[k][per] = { precio: Number(x.precio) || (per === 'mensual' ? Number(viejos[k]) || 0 : 0), link: String(x.link || ''), planId: String(x.planId || '') };
    });
  });
  return r;
}

function guardarConfig(d) {
  const p = PropertiesService.getScriptProperties();
  CacheService.getScriptCache().remove('precios_publicos');
  if (d.precios) {
    const precios = {};
    Object.keys(APPS).forEach(k => {
      const v = Number(d.precios[k]);
      if (!(v >= 0 && v <= 10000000)) throw new Error('Precio inválido para ' + APPS[k].nombre);
      precios[k] = redondear2(v);
    });
    p.setProperty('PRECIOS', JSON.stringify(precios));
  }
  if (d.planes) {
    const planes = {};
    Object.keys(APPS).forEach(k => {
      planes[k] = {};
      Object.keys(PERIODOS).forEach(per => {
        const x = (d.planes[k] && d.planes[k][per]) || {};
        const precio = Number(x.precio || 0), link = String(x.link || '').trim(), planId = String(x.planId || '').trim().slice(0, 80);
        if (!(precio >= 0 && precio <= 10000000)) throw new Error('Precio inválido en ' + APPS[k].nombre + ' (' + PERIODOS[per].nombre + ')');
        if (link && !/^https:\/\/[^\s"'<>]+$/.test(link)) throw new Error('El link de pago tiene que empezar con https:// (' + APPS[k].nombre + ', ' + PERIODOS[per].nombre + ')');
        if (planId && !/^[\w.:-]+$/.test(planId)) throw new Error('ID de plan inválido (' + APPS[k].nombre + ', ' + PERIODOS[per].nombre + ')');
        planes[k][per] = { precio: redondear2(precio), link: link, planId: planId };
      });
    });
    p.setProperty('PLANES', JSON.stringify(planes));
  }
  if (d.cotizacionBase !== undefined) {
    const c = Math.round(Number(d.cotizacionBase) * 100) / 100;
    if (!(c >= 0 && c <= 1e7)) throw new Error('Cotización inválida');
    if (c) p.setProperty('COTIZACION_BASE', String(c)); else p.deleteProperty('COTIZACION_BASE');
    p.setProperty('COTIZACION_FECHA', hoy());
  }
  if (d.moneda !== undefined) {
    if (['USD', 'ARS'].indexOf(d.moneda) < 0) throw new Error('Moneda inválida');
    p.setProperty('MONEDA', d.moneda);
  }
  if (d.remitente !== undefined) {
    const n = texto(d.remitente, 60).replace(/^'/, '');
    if (n.length < 2) throw new Error('Poné el nombre que ven tus clientes');
    p.setProperty('REMITENTE', n);
  }
  if (d.responderA !== undefined) {
    const m = String(d.responderA || '').trim().toLowerCase();
    if (m && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)) throw new Error('El mail para respuestas no es válido');
    if (m) p.setProperty('RESPONDER_A', m); else p.deleteProperty('RESPONDER_A');
  }
  limpiarCacheResumen();
  return configPublica();
}

/** Cobro: guarda el pago, corre el vencimiento los meses pagados y deja al cliente ACTIVO. */
function registrarPago(id, d) {
  const fc = buscar(id);
  if (esSucursal(fc)) id = fc.grupo;   // las sucursales se pagan con la principal
  const monto = redondear2(d.monto);
  const meses = Number(d.meses);
  if (!(monto > 0 && monto <= 100000000)) throw new Error('Monto inválido');
  if ([1, 2, 3, 6, 12].indexOf(meses) < 0) throw new Error('Meses inválidos');
  const medio = MEDIOS_PAGO.indexOf(d.medio) >= 0 ? d.medio : 'Otro';
  const r = bloqueado(() => {
    const t = tabla('Clientes'), i = indice(t, id), c = t.filas[i];
    if (c.estado === 'BAJA') throw new Error('El cliente está dado de baja: reactivalo primero');
    const base = c.vence > hoy() ? c.vence : hoy();
    c.vence = sumarMeses(base, meses);
    const antes = c.estado;
    c.estado = 'ACTIVO';
    const per = periodoDeMeses(meses);
    c.plan = per ? PERIODOS[per].nombre : meses + ' meses';
    guardarFila(t, i);
    const pago = { id: 'P' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), fecha: hoy(), cliente_id: c.id, app: c.app,
      negocio: c.negocio, monto: String(monto), meses: String(meses), medio: medio, nota: texto(d.nota, 200),
      ref: texto(d.ref || '', 80), email: c.email,
      base_comision: d.baseComision > 0 ? String(redondear2(d.baseComision)) : '', promo_id: texto(d.promoId || '', 40),
      sobreprecio: d.sobreprecio > 0 ? String(redondear2(d.sobreprecio)) : '' };
    hoja('Pagos').appendRow(fila({ cab: HOJAS.Pagos }, pago));
    evento(c.id, 'pago', (leerMoneda() === 'USD' ? 'US$' : '$') + monto + ' · ' + meses + (meses === 1 ? ' mes' : ' meses') + ' · ' + medio + ' → vence ' + c.vence);
    return { cliente: c, pago: pago, reactivar: antes !== 'ACTIVO' };
  });
  limpiarCacheResumen();
  try { llamarApp(r.cliente, 'activar'); } catch (e) { /* queda en Eventos; el pago ya está guardado */ }
  sincronizarGrupo(r.cliente);
  try { enviarCompraGA4(r.cliente, r.pago); } catch (e) { evento(r.cliente.id, 'analytics', 'No se pudo avisar la venta: ' + e.message); }
  return { cliente: r.cliente, pago: r.pago };
}

/** Avisa la venta a Google Analytics (evento "purchase") por Measurement Protocol.
 *  Necesita la propiedad GA4_API_SECRET; GA4_ID es opcional (por defecto el de la web). */
function enviarCompraGA4(c, pago) {
  const p = PropertiesService.getScriptProperties(), secreto = p.getProperty('GA4_API_SECRET');
  if (!secreto) return;
  const idMedicion = p.getProperty('GA4_ID') || 'G-267JSLGVG0';
  const monto = Number(pago.monto), plan = c.plan || (pago.meses + ' meses'), app = APPS[c.app] ? APPS[c.app].nombre : c.app;
  const cuerpo = {
    client_id: 'panel.' + c.id,
    user_id: c.id,
    events: [{ name: 'purchase', params: {
      currency: leerMoneda(), value: monto, transaction_id: pago.ref || pago.id,
      app: c.app, plan: plan, medio: pago.medio, engagement_time_msec: 1,
      items: [{ item_id: c.app + '-' + Number(pago.meses) + 'm', item_name: app + ' · ' + plan, item_category: c.app, price: monto, quantity: 1 }]
    } }]
  };
  const r = UrlFetchApp.fetch('https://www.google-analytics.com/mp/collect?measurement_id=' + encodeURIComponent(idMedicion) +
    '&api_secret=' + encodeURIComponent(secreto), { method: 'post', contentType: 'application/json', payload: JSON.stringify(cuerpo), muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error('Analytics respondió ' + r.getResponseCode());
}

/* ═════════════════ COBROS AUTOMÁTICOS (webhook de la plataforma de pago) ═════════════════
 * En la plataforma de cobro se configura como URL de aviso la que muestra el panel en Configuración:
 *   .../exec?webhook=TOKEN                       → Rebill (u otra que mande el pago en el aviso)
 *   .../exec?webhook=TOKEN&proveedor=mercadopago → Mercado Pago (el aviso trae solo el id y se consulta a su API)
 * Seguridad: el TOKEN es secreto; cada pago se procesa una sola vez (por su referencia) y el monto tiene que
 * coincidir con un plan cargado. Con Mercado Pago, además, los datos se leen de su API y no del aviso.
 */
const ESTADOS_PAGO_OK = ['SUCCEEDED', 'APPROVED', 'PAID', 'SUCCESS', 'COMPLETED', 'AUTHORIZED', 'PROCESSED'];

function procesarWebhook(token, proveedor, cuerpo) {
  const esperado = PropertiesService.getScriptProperties().getProperty('WEBHOOK_TOKEN') || '';
  if (!esperado || token.length !== esperado.length) throw new Error('No autorizado');
  let dif = 0; for (let i = 0; i < esperado.length; i++) dif |= esperado.charCodeAt(i) ^ token.charCodeAt(i);
  if (dif) throw new Error('No autorizado');
  const claveRebill = PropertiesService.getScriptProperties().getProperty('REBILL_API_KEY');
  const pg = proveedor === 'mercadopago' ? pagoMercadoPago(cuerpo) : (claveRebill ? pagoRebill(cuerpo, claveRebill) : pagoDelAviso(cuerpo));
  if (!pg) return { ok: true, ignorado: 'sin pago' };
  if (ESTADOS_PAGO_OK.indexOf(String(pg.estado).toUpperCase()) < 0) return { ok: true, ignorado: 'estado ' + pg.estado };
  if (!pg.ref) return { ok: true, ignorado: 'sin referencia' };
  if (tabla('Pagos').filas.some(f => f.ref === pg.ref)) return { ok: true, repetido: true };
  const destino = asignarDestino(pg);
  // Mercado Pago se consulta directo a su API (dato verificado). Los avisos de otras plataformas (Rebill) traen
  // los datos en el mismo aviso: no se activan solos, quedan "sin asignar" hasta que los confirmes en el panel.
  if (!pg.verificado && destino.cliente) { destino.motivo = 'Aviso de ' + (proveedor || 'la plataforma') + ' sin verificar: revisá el cobro en la plataforma y asignalo a ' + destino.cliente.negocio; destino.app = destino.app || destino.cliente.app; destino.cliente = null; }
  if (destino.promo && pg.verificado) {
    try { const r = registrarPagoPromo(destino.promo.id, { medio: pg.medio, ref: pg.ref, nota: 'Pago automático' }); return { ok: true, promo: destino.promo.id, clientes: r.clientes.length }; }
    catch (e) { destino.motivo = 'promo ' + destino.promo.id + ': ' + e.message; destino.app = ''; }
  } else if (destino.promo) destino.motivo = 'Aviso sin verificar de la promo ' + destino.promo.id + ' (' + destino.promo.negocio + '): revisá el cobro y aplicalo desde Vendedores';
  if (destino.cliente) {
    registrarPago(destino.cliente.id, { monto: pg.monto, meses: PERIODOS[destino.periodo].meses, medio: pg.medio, ref: pg.ref, nota: 'Pago automático' });
    return { ok: true, cliente: destino.cliente.id };
  }
  // No se pudo asignar: queda guardado para asignarlo a mano desde el panel
  bloqueado(() => {
    hoja('Pagos').appendRow(fila({ cab: HOJAS.Pagos }, { id: 'P' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), fecha: hoy(),
      cliente_id: '', app: destino.app || '', negocio: '', monto: String(redondear2(pg.monto)), meses: destino.periodo ? String(PERIODOS[destino.periodo].meses) : '',
      medio: pg.medio, nota: texto('SIN ASIGNAR: ' + destino.motivo, 200), ref: texto(pg.ref, 80), email: texto(pg.email, 120) }));
  });
  limpiarCacheResumen();
  return { ok: true, sinAsignar: destino.motivo };
}

/** Rebill con REBILL_API_KEY (clave secreta sk_ en las Propiedades del script): el aviso solo se usa para saber
 *  QUÉ pago mirar; los datos (estado, monto, mail, plan) se consultan directo a la API de Rebill, así un aviso
 *  inventado no puede activar a nadie. Apps Script no deja leer la firma x-rebill-signature, por eso se confirma por API. */
function pagoRebill(b, clave) {
  if (Array.isArray(b)) b = b[0] || {};                           // Rebill manda el aviso como lista de un elemento
  const evento = String((b && b.webhook && b.webhook.event) || (b && b.event) || '');
  if (evento && !/payment/i.test(evento)) return null;            // avisos de suscripción: el cobro llega como aviso de pago
  const datos = (b && b.data) || {};
  const id = String((datos.payment && datos.payment.id) || datos.id || (b && b.payment && b.payment.id) || (b && b.id) || '');
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(id)) return null;             // pay_… o UUID; nada de barras ni puntos
  const api = ruta => {
    const r = UrlFetchApp.fetch('https://api.rebill.com/v3' + ruta, { headers: { 'x-api-key': clave }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Rebill respondió ' + r.getResponseCode());
    return JSON.parse(r.getContentText());
  };
  const x = api('/payments/' + encodeURIComponent(id));
  let planId = '';
  if (x.subscriptionId) { try { const sus = api('/subscriptions/' + encodeURIComponent(x.subscriptionId)); planId = String((sus.plan && sus.plan.id) || ''); } catch (e) {} }
  return { ref: String(x.id || id), estado: String(x.status || ''), monto: Number(x.amount || 0), moneda: String(x.currency || '').toUpperCase(),
    email: String((x.customer && x.customer.email) || '').toLowerCase().trim(), planId: planId, medio: 'Rebill', verificado: true };
}

/** Rebill sin clave de API y similares: el aviso trae el pago completo, pero no está verificado (queda para asignar a mano). */
function pagoDelAviso(b) {
  if (Array.isArray(b)) b = b[0] || {};
  const d = b && (b.payment || (b.data && (b.data.payment || b.data)) || b);
  if (!d || typeof d !== 'object') return null;
  const cliente = d.customer || b.customer || (b.data && b.data.customer) || {};
  const sus = d.subscription || b.subscription || (b.data && b.data.subscription) || {};
  return {
    ref: String(d.id || b.id || ''), estado: String(d.status || b.status || ''), monto: Number(d.amount || d.total || b.amount || 0),
    moneda: String(d.currency || b.currency || '').toUpperCase(), email: String(cliente.email || d.email || b.email || '').toLowerCase().trim(),
    planId: String(sus.planId || sus.plan_id || (sus.plan && sus.plan.id) || (d.plan && d.plan.id) || d.planId || b.planId || ''),
    medio: 'Rebill'
  };
}

/** Mercado Pago: el aviso trae solo el id. Los datos se piden a su API con tu Access Token (no se confía en el aviso). */
function pagoMercadoPago(b) {
  const tokenMp = PropertiesService.getScriptProperties().getProperty('MP_ACCESS_TOKEN');
  if (!tokenMp) throw new Error('Falta MP_ACCESS_TOKEN');
  const tipo = String(b.type || b.topic || '').toLowerCase(), id = String((b.data && b.data.id) || b.id || '');
  if (!/^[\w-]{1,40}$/.test(id)) return null;
  const api = url => {
    const r = UrlFetchApp.fetch('https://api.mercadopago.com' + url, { headers: { Authorization: 'Bearer ' + tokenMp }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Mercado Pago respondió ' + r.getResponseCode());
    return JSON.parse(r.getContentText());
  };
  if (tipo.indexOf('authorized_payment') >= 0) {           // cobro de una suscripción
    const a = api('/authorized_payments/' + id);
    const sus = a.preapproval_id ? api('/preapproval/' + encodeURIComponent(a.preapproval_id)) : {};
    return { ref: 'mp-' + ((a.payment && a.payment.id) || a.id), estado: (a.payment && a.payment.status) || a.status, monto: Number(a.transaction_amount || 0),
      moneda: String(a.currency_id || '').toUpperCase(), email: String(sus.payer_email || '').toLowerCase(), planId: String(sus.preapproval_plan_id || ''), medio: 'Mercado Pago', verificado: true };
  }
  if (tipo.indexOf('payment') >= 0) {                      // pago suelto (link de pago)
    const x = api('/v1/payments/' + id);
    return { ref: 'mp-' + x.id, estado: x.status, monto: Number(x.transaction_amount || 0), moneda: String(x.currency_id || '').toUpperCase(),
      email: String((x.payer && x.payer.email) || '').toLowerCase(), planId: String((x.metadata && (x.metadata.preapproval_plan_id || x.metadata.plan_id)) || ''), medio: 'Mercado Pago', verificado: true };
  }
  return null;
}

/** Decide a qué cliente y plan corresponde un pago: por el ID del plan o, si no, por el monto. */
function asignarDestino(pg) {
  const promo = promoParaPago_(pg);
  if (promo) return { promo: promo, app: '', periodo: '', motivo: '' };
  const planes = leerPlanes();
  let app = '', periodo = '';
  if (pg.planId) Object.keys(planes).forEach(k => Object.keys(PERIODOS).forEach(per => { if (planes[k][per].planId && planes[k][per].planId === pg.planId) { app = k; periodo = per; } }));
  const clientes = tabla('Clientes').filas.filter(c => pg.email && c.email === pg.email && c.estado !== 'BAJA' && !esSucursal(c));
  const candidatos = app ? clientes.filter(c => c.app === app) : clientes;
  if (!periodo) {
    // Por monto: el plan (de alguna de las apps del cliente) cuyo precio coincide
    const coinciden = [];
    (candidatos.length ? candidatos.map(c => c.app) : Object.keys(APPS)).forEach(k => Object.keys(PERIODOS).forEach(per => {
      if (planes[k][per].precio && Math.abs(planes[k][per].precio - pg.monto) < 0.01) coinciden.push([k, per]);
    }));
    if (coinciden.length === 1) { app = coinciden[0][0]; periodo = coinciden[0][1]; }
    else if (coinciden.length > 1) return { app: '', periodo: '', motivo: 'el monto coincide con más de un plan' };
    else return { app: app, periodo: '', motivo: 'el monto no coincide con ningún plan' };
  }
  const elegidos = candidatos.filter(c => c.app === app);
  if (!pg.email) return { app: app, periodo: periodo, motivo: 'el pago no trae mail' };
  if (elegidos.length !== 1) return { app: app, periodo: periodo, motivo: elegidos.length ? 'hay varios clientes con ese mail' : 'no hay cliente de esa app con el mail ' + pg.email };
  return { cliente: elegidos[0], app: app, periodo: periodo };
}

/** Asignar a mano un pago que llegó sin cliente. */
function asignarPago(pagoId, clienteId) {
  const pg = tabla('Pagos').filas.find(f => f.id === pagoId && !f.cliente_id);
  if (!pg) throw new Error('Ese pago ya está asignado o no existe');
  const c = buscar(clienteId); if (!c) throw new Error('No existe ese cliente');
  const promo = promoParaPago_({ email: c.email, monto: Number(pg.monto), planId: '' });
  if (promo) {
    const rp = registrarPagoPromo(promo.id, { medio: pg.medio, ref: pg.ref, nota: 'Asignado a mano' });
    bloqueado(() => { const t = tabla('Pagos'), i = t.filas.findIndex(f => f.id === pagoId); if (i >= 0) t.h.deleteRow(i + 2); });
    limpiarCacheResumen();
    return { cliente: buscar(clienteId), pago: rp.pagos[0], promo: promo.id };
  }
  let meses = Number(pg.meses);
  if (!meses) { const pl = leerPlanes()[c.app]; const per = Object.keys(PERIODOS).filter(k => pl[k].precio && Math.abs(pl[k].precio - Number(pg.monto)) < 0.01)[0]; meses = per ? PERIODOS[per].meses : 1; }
  const r = registrarPago(clienteId, { monto: Number(pg.monto), meses: meses, medio: pg.medio, ref: pg.ref, nota: 'Asignado a mano' });
  bloqueado(() => { const t = tabla('Pagos'), i = t.filas.findIndex(f => f.id === pagoId); if (i >= 0) t.h.deleteRow(i + 2); });
  limpiarCacheResumen();
  return r;
}

function pagosDe(id) {
  const filas = tabla('Pagos').filas;
  return (id ? filas.filter(f => f.cliente_id === id) : filas).slice(-300).reverse();
}

function leerClientes() {
  return tabla('Clientes').filas.map(f => { const c = Object.assign({}, f); delete c.token_baja; return c; });
}

function resumen() {
  const cache = CacheService.getScriptCache(), guardado = cache.get('resumen');
  if (guardado) return JSON.parse(guardado);
  const filas = tabla('Clientes').filas, h = hoy(), precios = leerPrecios();
  const r = { porApp: {}, porOrigen: {}, porDia: {}, total: filas.length, porVencer: [], precios: precios, ingresosPorMes: {}, moneda: leerMoneda() };
  Object.keys(APPS).forEach(k => { r.porApp[k] = { PRUEBA: 0, ACTIVO: 0, SUSPENDIDO: 0, BAJA: 0, registros: 0, ingresosMes: 0, ingresosMesAnterior: 0, ingresosTotal: 0, mrr: 0 }; });
  const mes = h.slice(0, 7), mesAnt = sumarMeses(mes + '-01', -1).slice(0, 7);
  for (let m = -5; m <= 0; m++) r.ingresosPorMes[sumarMeses(mes + '-01', m).slice(0, 7)] = {};
  tabla('Pagos').filas.forEach(pg => {
    const a = r.porApp[pg.app], monto = Number(pg.monto) || 0, m = String(pg.fecha).slice(0, 7);
    if (!a) return;
    a.ingresosTotal += monto;
    if (m === mes) a.ingresosMes += monto;
    if (m === mesAnt) a.ingresosMesAnterior += monto;
    if (r.ingresosPorMes[m]) r.ingresosPorMes[m][pg.app] = (r.ingresosPorMes[m][pg.app] || 0) + monto;
  });
  const hace30 = sumarDias(h, -29);
  r.sucursales = filas.filter(esSucursal).length;
  filas.forEach(f => {
    if (esSucursal(f)) return;
    if (r.porApp[f.app] && r.porApp[f.app][f.estado] !== undefined) { r.porApp[f.app][f.estado]++; r.porApp[f.app].registros++; }
    const o = f.origen || 'directo';
    r.porOrigen[o] = r.porOrigen[o] || { registros: 0, activos: 0 };
    r.porOrigen[o].registros++; if (f.estado === 'ACTIVO') r.porOrigen[o].activos++;
    if (f.alta >= hace30) r.porDia[f.alta] = (r.porDia[f.alta] || 0) + 1;
    if ((f.estado === 'PRUEBA' || f.estado === 'ACTIVO') && f.vence >= h && f.vence <= sumarDias(h, 7))
      r.porVencer.push({ id: f.id, app: f.app, negocio: f.negocio, estado: f.estado, vence: f.vence });
  });
  r.porVencer.sort((a, b) => a.vence < b.vence ? -1 : 1);
  const planes = leerPlanes();
  filas.forEach(f => {
    if (f.estado !== 'ACTIVO' || !r.porApp[f.app] || esSucursal(f)) return;
    const per = periodoDePlan(f.plan), pl = planes[f.app][per];
    const mensual = pl.precio ? pl.precio / PERIODOS[per].meses : planes[f.app].mensual.precio;
    r.porApp[f.app].mrr = redondear2(r.porApp[f.app].mrr + mensual);
  });
  r.sinAsignar = tabla('Pagos').filas.filter(pg => !pg.cliente_id).slice(-20).reverse();
  r.solicitudes = tabla('Solicitudes').filas.filter(x => x.estado !== 'RESUELTA').slice(-20).reverse()
    .map(x => ({ codigo: x.codigo, fecha: x.fecha, tipo: x.tipo, email: x.email, app: x.app, estado: x.estado }));
  cache.put('resumen', JSON.stringify(r), 120);
  return r;
}

/* ═════════════════ MARKETING: Google Analytics 4 + Google Ads (gratis) ═════════════════
 * GA4: servicio avanzado "Google Analytics Data API" (AnalyticsData) + propiedad GA4_PROPIEDAD (número).
 * Google Ads: un script dentro de Google Ads (ver publicidad/script-google-ads.js) escribe cada día
 * la hoja "Ads" de esta planilla. Sin claves ni pagos extra.
 */
const HOJA_ADS = ['fecha', 'campania', 'impresiones', 'clics', 'costo', 'conversiones', 'moneda'];

function marketing(dias, forzar) {
  dias = [7, 14, 30, 90].indexOf(Number(dias)) >= 0 ? Number(dias) : 30;
  const cache = CacheService.getScriptCache(), clave = 'mkt_' + dias;
  if (!forzar) { const g = cache.get(clave); if (g) return JSON.parse(g); }
  const r = { dias: dias, desde: sumarDias(hoy(), -(dias - 1)), hasta: hoy(), ga4: null, ads: null, registros: registrosPorOrigen(dias) };
  try { r.ga4 = datosGA4(dias); } catch (e) { r.ga4 = { error: mensajeGA4(e) }; }
  try { r.ads = datosAds(r.desde); } catch (e) { r.ads = { error: String(e.message || e).slice(0, 200) }; }
  cache.put(clave, JSON.stringify(r), 1800);
  return r;
}

function registrosPorOrigen(dias) {
  const desde = sumarDias(hoy(), -(dias - 1)), out = { total: 0, google: 0, meta: 0, porDia: {} };
  tabla('Clientes').filas.forEach(f => {
    if (esSucursal(f) || !(f.alta >= desde)) return;
    out.total++; out.porDia[f.alta] = (out.porDia[f.alta] || 0) + 1;
    const o = String(f.origen || '').toLowerCase();
    if (o.indexOf('google') >= 0) out.google++;
    if (/facebook|instagram|meta/.test(o)) out.meta++;
  });
  return out;
}

function mensajeGA4(e) {
  const m = String(e.message || e);
  if (/AnalyticsData is not defined/.test(m)) return 'Falta activar el servicio "Google Analytics Data API" en el Apps Script.';
  if (/GA4_PROPIEDAD/.test(m)) return m;
  if (/permission|PERMISSION_DENIED|403/i.test(m)) return 'La cuenta de Google del panel no tiene acceso a esa propiedad de Analytics.';
  return m.slice(0, 200);
}

function informeGA4(prop, cuerpo) {
  /* global AnalyticsData */
  const rep = AnalyticsData.Properties.runReport(cuerpo, 'properties/' + prop);
  return (rep.rows || []).map(x => ({ d: (x.dimensionValues || []).map(v => v.value), m: (x.metricValues || []).map(v => Number(v.value) || 0) }));
}

function datosGA4(dias) {
  const prop = String(PropertiesService.getScriptProperties().getProperty('GA4_PROPIEDAD') || '').replace(/\D/g, '');
  if (!prop) throw new Error('Falta la propiedad GA4_PROPIEDAD (el número de la propiedad de Analytics).');
  const rango = [{ startDate: (dias - 1) + 'daysAgo', endDate: 'today' }];
  const metricas = ['activeUsers', 'sessions', 'engagementRate', 'keyEvents'].map(n => ({ name: n }));
  const tot = informeGA4(prop, { dateRanges: rango, metrics: metricas })[0] || { m: [0, 0, 0, 0] };
  const porDia = informeGA4(prop, { dateRanges: rango, dimensions: [{ name: 'date' }], metrics: [{ name: 'activeUsers' }, { name: 'keyEvents' }], orderBys: [{ dimension: { dimensionName: 'date' } }] })
    .map(x => ({ fecha: x.d[0].slice(0, 4) + '-' + x.d[0].slice(4, 6) + '-' + x.d[0].slice(6), usuarios: x.m[0], conversiones: x.m[1] }));
  const canales = informeGA4(prop, { dateRanges: rango, dimensions: [{ name: 'sessionSourceMedium' }], metrics: [{ name: 'sessions' }, { name: 'activeUsers' }, { name: 'keyEvents' }], orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit: 10 })
    .map(x => ({ canal: x.d[0], sesiones: x.m[0], usuarios: x.m[1], conversiones: x.m[2] }));
  const paginas = informeGA4(prop, { dateRanges: rango, dimensions: [{ name: 'landingPage' }], metrics: [{ name: 'sessions' }, { name: 'keyEvents' }], orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit: 8 })
    .map(x => ({ pagina: x.d[0], sesiones: x.m[0], conversiones: x.m[1] }));
  const eventos = informeGA4(prop, { dateRanges: rango, dimensions: [{ name: 'eventName' }], metrics: [{ name: 'eventCount' }],
    dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: ['generate_lead', 'purchase', 'click_whatsapp', 'ver_precios', 'probar_demo'] } } } })
    .reduce((o, x) => { o[x.d[0]] = x.m[0]; return o; }, {});
  return { usuarios: tot.m[0], sesiones: tot.m[1], interaccion: tot.m[2], conversiones: tot.m[3], porDia: porDia, canales: canales, paginas: paginas, eventos: eventos };
}

function datosAds(desde) {
  const h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Ads');
  if (!h || h.getLastRow() < 2) return { pendiente: true };
  const v = h.getRange(2, 1, h.getLastRow() - 1, HOJA_ADS.length).getValues();
  const porCamp = {}, porDia = {}, tot = { impresiones: 0, clics: 0, costo: 0, conversiones: 0 };
  let moneda = 'USD', actualizado = h.getRange(1, HOJA_ADS.length + 2).getValue();
  v.forEach(f => {
    const fecha = f[0] instanceof Date ? Utilities.formatDate(f[0], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(f[0]).slice(0, 10);
    if (fecha < desde) return;
    const x = { impresiones: +f[2] || 0, clics: +f[3] || 0, costo: +f[4] || 0, conversiones: +f[5] || 0 };
    moneda = f[6] || moneda;
    const c = porCamp[f[1]] = porCamp[f[1]] || { campania: String(f[1]), impresiones: 0, clics: 0, costo: 0, conversiones: 0 };
    const d = porDia[fecha] = porDia[fecha] || { fecha: fecha, clics: 0, costo: 0, conversiones: 0 };
    Object.keys(x).forEach(k => { c[k] += x[k]; tot[k] += x[k]; if (d[k] !== undefined) d[k] += x[k]; });
  });
  const red = o => { Object.keys(o).forEach(k => { if (typeof o[k] === 'number') o[k] = redondear2(o[k]); }); return o; };
  return { moneda: moneda, actualizado: actualizado ? String(actualizado) : '', total: red(tot),
    campanias: Object.keys(porCamp).map(k => red(porCamp[k])).sort((a, b) => b.costo - a.costo),
    porDia: Object.keys(porDia).sort().map(k => red(porDia[k])) };
}

function cambiarEstado(id, estado) {
  if (ESTADOS.indexOf(estado) < 0) throw new Error('Estado inválido');
  const c = bloqueado(() => {
    const t = tabla('Clientes'), i = indice(t, id);
    const antes = t.filas[i].estado;
    t.filas[i].estado = estado;
    if (estado === 'ACTIVO' && t.filas[i].vence < hoy()) t.filas[i].vence = sumarDias(hoy(), 30);
    if (estado === 'ACTIVO') t.filas[i].plan = t.filas[i].plan === 'Prueba gratis' ? 'Mensual' : t.filas[i].plan;
    guardarFila(t, i); evento(id, 'estado', antes + ' → ' + estado);
    return t.filas[i];
  });
  limpiarCacheResumen();
  llamarApp(c, estado === 'ACTIVO' || estado === 'PRUEBA' ? 'activar' : 'suspender');
  sincronizarGrupo(c);
  return c;
}

function extender(id, dias) {
  if (!(dias >= 1 && dias <= 366)) throw new Error('Días inválidos');
  const c = bloqueado(() => {
    const t = tabla('Clientes'), i = indice(t, id), base = t.filas[i].vence > hoy() ? t.filas[i].vence : hoy();
    t.filas[i].vence = sumarDias(base, dias);
    if (t.filas[i].estado === 'SUSPENDIDO') t.filas[i].estado = t.filas[i].plan === 'Prueba gratis' ? 'PRUEBA' : 'ACTIVO';
    guardarFila(t, i); evento(id, 'vence', '+' + dias + ' días → ' + t.filas[i].vence);
    return t.filas[i];
  });
  limpiarCacheResumen();
  llamarApp(c, 'activar');
  sincronizarGrupo(c);
  return c;
}

function editar(id, campos) {
  const permitidos = { notas: 500, plan: 30, telefono: 20, negocio: 60, acceso: 200 };
  return bloqueado(() => {
    const t = tabla('Clientes'), i = indice(t, id);
    Object.keys(campos).forEach(k => { if (permitidos[k]) t.filas[i][k] = texto(campos[k], permitidos[k]); });
    guardarFila(t, i); evento(id, 'edición', Object.keys(campos).join(', '));
    return t.filas[i];
  });
}

function eventosDe(id) {
  return tabla('Eventos').filas.filter(f => f.cliente_id === id).slice(-50).reverse();
}

/* ═════════════════ PUENTE CON LAS APPS (etapa 2) ═════════════════ */

/** Pide a la app que cree la cuenta del cliente. Si la app no está conectada, queda PENDIENTE. */
function aprovisionar(c) {
  if (!c) throw new Error('Cliente inexistente');
  const r = llamarApp(c, 'crear');
  if (!r) return c;
  return bloqueado(() => {
    const t = tabla('Clientes'), i = indice(t, c.id);
    t.filas[i].acceso = texto(r.acceso || 'CREADO', 200);
    if (r.codigoApp) t.filas[i].slug = texto(r.codigoApp, 40);   // el código que usa la app para ese negocio
    guardarFila(t, i); evento(c.id, 'puente', 'Cuenta creada en la app');
    // La clave inicial NO se guarda en la planilla: solo viaja en el mail de bienvenida
    return Object.assign({}, t.filas[i], { _clave: r.clave ? String(r.clave) : '' });
  });
}

function llamarApp(c, operacion) {
  const p = PropertiesService.getScriptProperties(), url = p.getProperty('URL_APP_' + c.app);
  if (!url) { evento(c.id, 'puente', 'App sin conectar: ' + operacion + ' pendiente'); return null; }
  const cuerpo = JSON.stringify({ operacion: operacion, ts: Date.now(),
    datos: { slug: c.slug, negocio: c.negocio, nombre: c.nombre, email: c.email, telefono: c.telefono, vence: c.vence } });
  const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'text/plain;charset=utf-8', muteHttpExceptions: true,
    payload: JSON.stringify({ accion: 'hub', cuerpo: cuerpo, firma: firmar(cuerpo) }) });
  let r = {};
  try { r = JSON.parse(res.getContentText()); } catch (err) { r = { ok: false, error: 'Respuesta inválida' }; }
  if (!r.ok) { evento(c.id, 'puente', 'Error en ' + operacion + ': ' + (r.error || res.getResponseCode())); throw new Error('La app respondió: ' + (r.error || 'error')); }
  evento(c.id, 'puente', operacion + ' OK');
  return r;
}

function firmar(textoPlano) {
  const s = PropertiesService.getScriptProperties().getProperty('SECRETO_PUENTE');
  return Utilities.computeHmacSha256Signature(textoPlano, s).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function firmaValida(textoPlano, firma) {
  const a = firmar(textoPlano), b = String(firma || '');
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/* ═════════════════ MAILS Y VENCIMIENTOS (activador por hora) ═════════════════ */

// paso: 0 bienvenida · 1 día 2 · 2 faltan 3 días · 3 terminó la prueba
function procesarSeguimientos() {
  try { procesarAltas(); } catch (e) {}
  const h = hoy(), aMandar = [], aSuspender = [], aExperiencia = [];
  bloqueado(() => {
    const t = tabla('Clientes');
    t.filas.forEach((f, i) => {
      if (esSucursal(f) || f.estado === SIN_CONFIRMAR) return;   // las sucursales siguen a su principal; sin confirmar no recibe nada
      if (f.estado === 'PRUEBA' && f.vence < h) { f.estado = 'SUSPENDIDO'; guardarFila(t, i); evento(f.id, 'estado', 'Terminó la prueba → SUSPENDIDO'); aSuspender.push(f); }
      if (f.estado === 'ACTIVO' && f.vence < sumarDias(h, -3)) { f.estado = 'SUSPENDIDO'; guardarFila(t, i); evento(f.id, 'estado', 'Venció la suscripción (3 días de gracia) → SUSPENDIDO'); aSuspender.push(f); }
      // A la semana del alta (prueba o ya pagando): "¿cómo viene tu experiencia?" con ayuda personalizada.
      // Solo hasta 3 días tarde, para no mandárselo de golpe a clientes viejos.
      if (f.sin_mails !== 'SI' && !f.mail_experiencia && (f.estado === 'PRUEBA' || f.estado === 'ACTIVO') &&
          f.alta && sumarDias(f.alta, DIAS_MAIL_EXPERIENCIA) <= h && f.alta >= sumarDias(h, -(DIAS_MAIL_EXPERIENCIA + 3))) aExperiencia.push(f);
      if (f.sin_mails === 'SI' || f.plan !== 'Prueba gratis') return;
      const paso = Number(f.paso_mail || 0);
      if (paso < 1 && sumarDias(f.alta, 2) <= h) aMandar.push([f, 1]);
      else if (paso < 2 && sumarDias(f.vence, -3) <= h && f.vence >= h) aMandar.push([f, 2]);
      else if (paso < 3 && f.vence < h) aMandar.push([f, 3]);
    });
  });
  limpiarCacheResumen();
  aSuspender.forEach(f => { try { llamarApp(f, 'suspender'); } catch (e) {} sincronizarGrupo(f); });
  aMandar.forEach(([f, paso]) => { if (MailApp.getRemainingDailyQuota() > 5) try { enviarMail(f, paso); } catch (e) { evento(f.id, 'mail', 'Error: ' + e.message); } });
  aExperiencia.forEach(f => {
    if (aMandar.some(([x]) => x.id === f.id)) return;   // ya recibió otro mail hoy: este sale en la próxima vuelta
    if (MailApp.getRemainingDailyQuota() > 5) try { enviarMailExperiencia(f); } catch (e) { evento(f.id, 'mail', 'Error: ' + e.message); }
  });
}

/* ───────── Mail de la semana: ¿cómo viene tu experiencia? ─────────
 * Dos botones: "Me está yendo bien" y "Quiero ayuda personalizada". El link abre una página que pide
 * confirmar con un toque (así los antivirus que abren los links solos no cuentan como respuesta).
 * Si pide ayuda, llega un aviso a RESPONDER_A (o a la cuenta que manda los mails) con sus datos. */
const DIAS_MAIL_EXPERIENCIA = 7;
function enviarMailExperiencia(c) {
  if (c.sin_mails === 'SI' || !c.token_baja) return;
  const app = APPS[c.app].nombre, url = ScriptApp.getService().getUrl();
  const boton = (r, txt, color) => '<a href="' + url + '?exp=' + c.token_baja + '&r=' + r + '" style="display:inline-block;margin:4px 8px 4px 0;padding:12px 18px;border-radius:8px;background:' + color + ';color:#fff;text-decoration:none;font-weight:600">' + txt + '</a>';
  const acceso = c.acceso && /^https:\/\//.test(c.acceso) ? '<p><a href="' + esc(c.acceso) + '" style="color:#226db4;font-weight:600">Entrar a mi app</a>' +
    (APPS[c.app].manual ? ' · <a href="' + esc(APPS[c.app].manual) + '" style="color:#226db4;font-weight:600">Ver el manual</a>' : '') + '</p>' : '';
  const asunto = '¿Cómo viene tu experiencia con ' + app + '?';
  const html = '<p>Hola ' + esc(c.nombre) + ', ya pasó una semana desde que <b>' + esc(c.negocio) + '</b> empezó a usar ' + esc(app) + ' y queremos saber cómo te está yendo.</p>' +
    '<p>' + boton('bien', '👍 Me está yendo bien', '#089949') + boton('ayuda', '🙋 Quiero ayuda personalizada', '#226db4') + '</p>' +
    '<p>Si algo no te cierra, te damos una mano sin costo: lo vemos juntos por videollamada o por WhatsApp, te ayudamos a cargar tus productos y a dejar la app configurada a tu medida (empleados, caja, factura electrónica, catálogo).</p>' +
    '<p>También podés responder este mail y contarnos qué necesitás o qué le cambiarías: lo leemos nosotros.</p>' + acceso;
  mailACliente_(c, asunto, html);
  bloqueado(() => {
    const t = tabla('Clientes'), i = indice(t, c.id);
    t.filas[i].mail_experiencia = ahora(); t.filas[i].ultimo_mail = ahora();
    guardarFila(t, i);
  });
  evento(c.id, 'mail', asunto);
}
/** Página del link del mail de la semana. Sin "&c=1" solo pide confirmar; con "&c=1" guarda la respuesta. */
function respuestaExperiencia(q) {
  const r = String(q.r) === 'ayuda' ? 'ayuda' : 'bien', token = String(q.exp || '');
  const pagina = cuerpo => HtmlService.createHtmlOutput('<meta name="viewport" content="width=device-width,initial-scale=1"><base target="_top"><div style="font:18px/1.5 system-ui,sans-serif;padding:40px 20px;text-align:center;max-width:520px;margin:auto;color:#151b26">' + cuerpo + '</div>');
  const c = /^[a-f0-9]{16,64}$/.test(token) ? tabla('Clientes').filas.find(f => f.token_baja && f.token_baja === token) : null;
  if (!c) return pagina('El enlace no es válido.');
  if (String(q.c) !== '1') {
    const url = ScriptApp.getService().getUrl() + '?exp=' + token + '&r=' + r + '&c=1';
    return pagina(r === 'ayuda'
      ? '<p>¿Querés que te contactemos para ayudarte con ' + esc(APPS[c.app].nombre) + '?</p><p><a href="' + url + '" style="display:inline-block;padding:14px 22px;border-radius:10px;background:#226db4;color:#fff;text-decoration:none;font-weight:600">Sí, quiero ayuda personalizada</a></p>'
      : '<p>¿Te está yendo bien con ' + esc(APPS[c.app].nombre) + '?</p><p><a href="' + url + '" style="display:inline-block;padding:14px 22px;border-radius:10px;background:#089949;color:#fff;text-decoration:none;font-weight:600">Sí, me está yendo bien</a></p>');
  }
  let primeraAyuda = false;
  bloqueado(() => {
    const t = tabla('Clientes'), i = t.filas.findIndex(f => f.id === c.id);
    primeraAyuda = r === 'ayuda' && !/^ayuda/.test(t.filas[i].experiencia || '');
    t.filas[i].experiencia = r + ' ' + ahora(); guardarFila(t, i);
  });
  evento(c.id, 'experiencia', r === 'ayuda' ? 'Pidió ayuda personalizada' : 'Dijo que le está yendo bien');
  limpiarCacheResumen();
  try { cacheInvalidar_('panel'); } catch (e) {}
  if (primeraAyuda) {
    const p = PropertiesService.getScriptProperties(), a = p.getProperty('RESPONDER_A') || p.getProperty('CUENTA_ENVIO');
    if (a) try {
      mandarMail({ to: a, subject: '🙋 Pide ayuda: ' + c.negocio + ' (' + APPS[c.app].nombre + ')', name: 'Panel Tu App de Negocio',
        body: c.nombre + ' de ' + c.negocio + ' pidió ayuda personalizada desde el mail de la primera semana.\n\nApp: ' + APPS[c.app].nombre +
          '\nMail: ' + c.email + '\nTeléfono: ' + (c.telefono || '—') + '\nCiudad: ' + (c.ciudad || '—') + '\nEstado: ' + c.estado + ' (vence ' + fechaLinda(c.vence) + ')\nAlta: ' + fechaLinda(c.alta) });
    } catch (e) { evento(c.id, 'mail', 'Error avisando el pedido de ayuda: ' + e.message); }
  }
  return pagina(r === 'ayuda'
    ? '<p>✓ ¡Listo! Te vamos a escribir para coordinar la ayuda.</p><p style="color:#5a6577;font-size:15px">Si querés adelantarnos qué necesitás, respondé el mail que te mandamos.</p>'
    : '<p>✓ ¡Qué bueno! Gracias por contarnos.</p><p style="color:#5a6577;font-size:15px">Si en algún momento necesitás algo, respondé cualquiera de nuestros mails.</p>');
}

function enviarMail(c, paso) {
  if (c.sin_mails === 'SI') return;
  const app = APPS[c.app].nombre, p = PropertiesService.getScriptProperties();
  const baja = ScriptApp.getService().getUrl() + '?baja=' + c.token_baja;
  const acceso = c.acceso && c.acceso !== 'PENDIENTE' && /^https:\/\//.test(c.acceso)
    ? '<p><a href="' + esc(c.acceso) + '" style="background:#226db4;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">Entrar a mi app</a></p>' +
      (c._clave && paso === 0 ? '<p>Tu clave inicial: <b style="font-family:monospace;font-size:18px">' + esc(c._clave) + '</b><br><small>Cambiala desde la app la primera vez que entres.</small></p>' : '')
    : '<p>En menos de 24 horas te enviamos el enlace y la clave para entrar.</p>';
  const planesApp = leerPlanes()[c.app], mon = leerMoneda() === 'USD' ? 'US$ ' : '$ ';
  const botonesPago = Object.keys(PERIODOS).filter(per => planesApp[per].link).map(per =>
    '<a href="' + esc(planesApp[per].link) + '" style="display:inline-block;margin:4px 6px 4px 0;padding:10px 16px;border-radius:8px;background:#089949;color:#fff;text-decoration:none;font-weight:600">' +
    PERIODOS[per].nombre + (planesApp[per].precio ? ' · ' + mon + planesApp[per].precio : '') + '</a>').join('');
  const pagar = botonesPago ? '<p><b>Elegí tu plan</b> (los datos no se pierden):</p><p>' + botonesPago + '</p><p style="color:#5a6577;font-size:13px">Pagá con el mismo mail con el que te registraste: así tu cuenta se activa sola.</p>' : '';
  const manual = APPS[c.app].manual
    ? '<p><a href="' + esc(APPS[c.app].manual) + '" style="color:#226db4;font-weight:600">📖 Ver el manual de uso</a> (también lo podés descargar en Word)</p>' : '';
  const textos = [
    ['¡Bienvenido a ' + app + '!', '<p>Hola ' + esc(c.nombre) + ', ya registramos a <b>' + esc(c.negocio) + '</b>. Tenés <b>' + APPS[c.app].diasPrueba + ' días gratis</b> para usar todo, hasta el ' + fechaLinda(c.vence) + '.</p>' + acceso + manual],
    ['¿Cómo te está yendo con ' + app + '?', '<p>Hola ' + esc(c.nombre) + ', ¿pudiste cargar tus primeros datos? Si te trabaste en algo, el manual te explica cada paso, o respondé este mail y te ayudamos a dejarla andando.</p>' + acceso + manual],
    ['Te quedan 3 días de prueba', '<p>Hola ' + esc(c.nombre) + ', tu prueba de ' + app + ' termina el ' + fechaLinda(c.vence) + '. Para seguir usándola sin perder nada' + (pagar ? ', elegí tu plan:' : ', respondé este mail y te pasamos las opciones.') + '</p>' + pagar],
    ['Terminó tu prueba de ' + app, '<p>Hola ' + esc(c.nombre) + ', tu prueba terminó y tus datos quedan guardados. Si querés seguir, ' + (pagar ? 'elegí tu plan y se reactiva sola apenas se acredita el pago.' : 'respondé este mail y la reactivamos en el momento.') + '</p>' + pagar]
  ][paso];
  mailACliente_(c, textos[0], textos[1]);
  bloqueado(() => {
    const t = tabla('Clientes'), i = indice(t, c.id);
    t.filas[i].paso_mail = Math.max(Number(t.filas[i].paso_mail || 0), paso); t.filas[i].ultimo_mail = ahora();
    guardarFila(t, i);
  });
  evento(c.id, 'mail', textos[0]);
}

/** Manda un mail a un cliente con el pie de baja (versión HTML y texto plano). */
function mailACliente_(c, asunto, html) {
  const app = APPS[c.app].nombre, p = PropertiesService.getScriptProperties();
  const baja = ScriptApp.getService().getUrl() + '?baja=' + c.token_baja;
  const textoPlano = html.replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, '$2: $1').replace(/<br>/g, '\n').replace(/<\/p>/g, '\n\n').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'") +
    '\nPara no recibir más mails: ' + baja;
  mandarMail({
    to: c.email, subject: asunto, body: textoPlano, name: p.getProperty('REMITENTE') || 'Soporte',
    replyTo: p.getProperty('RESPONDER_A') || undefined,
    htmlBody: '<div style="font:16px/1.5 system-ui,sans-serif;max-width:560px;color:#151b26">' + html +
      '<p style="color:#5a6577;font-size:13px;margin-top:28px">Recibís este mail porque te registraste en ' + esc(app) + '. <a href="' + baja + '">No quiero recibir más mails</a>.</p></div>'
  });
}

/* ═════════════════ PLANILLA (lectura en bloque, escritura por fila) ═════════════════ */

function hoja(nombre) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(nombre);
  if (!h) {
    h = ss.insertSheet(nombre);
    h.getRange(1, 1, 1, HOJAS[nombre].length).setValues([HOJAS[nombre]]).setFontWeight('bold');
    h.setFrozenRows(1);
    h.getRange('A:Z').setNumberFormat('@');   // todo como texto: sin fechas ni números "adivinados"
  } else if (h.getLastColumn() < HOJAS[nombre].length) {
    // Hoja de una versión anterior: se agregan al final las columnas nuevas
    const cab = h.getRange(1, 1, 1, Math.max(h.getLastColumn(), 1)).getValues()[0].map(String);
    HOJAS[nombre].forEach(c => { if (cab.indexOf(c) < 0) { cab.push(c); h.getRange(1, cab.length).setValue(c).setFontWeight('bold'); } });
  }
  return h;
}

/** Lee la hoja entera de una sola vez (lo más rápido en Apps Script). */
function tabla(nombre) {
  const h = hoja(nombre), valores = h.getDataRange().getValues();
  const cab = valores.shift().map(String);
  return { h: h, cab: cab, filas: valores.filter(v => v[0] !== '').map(v => { const o = {}; cab.forEach((c, i) => { o[c] = celdaTexto(c, v[i]); }); return o; }) };
}
/** Si la planilla convirtió una fecha en Date (columna sin formato texto), se vuelve a texto ISO. */
const COLUMNAS_FECHA_HORA = ['fecha', 'ultimo_mail', 'actualizado'];
function celdaTexto(columna, v) {
  if (v === null || v === undefined) return '';
  const formato = COLUMNAS_FECHA_HORA.indexOf(columna) >= 0 ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd';
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, 'America/Argentina/Buenos_Aires', formato);
  // Fechas que quedaron guardadas como texto largo ("Fri Dec 18 2026 00:00:00 GMT-0300 ...") por versiones anteriores
  const t = String(v);
  if (/^[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \d{4}\b/.test(t)) {
    const d = new Date(t.replace(/\s*\(.*\)\s*$/, ''));
    if (!isNaN(d.getTime())) return Utilities.formatDate(d, 'America/Argentina/Buenos_Aires', formato);
  }
  return t;
}
function fila(t, o) { return t.cab.map(c => o[c] === undefined ? '' : String(o[c])); }
function agregarFila(t, o) { t.h.appendRow(fila(t, o)); t.filas.push(o); }
function guardarFila(t, i) { t.filas[i].actualizado = ahora(); t.h.getRange(i + 2, 1, 1, t.cab.length).setValues([fila(t, t.filas[i])]); }
function indice(t, id) { const i = t.filas.findIndex(f => f.id === id); if (i < 0) throw new Error('No existe ese cliente'); return i; }
function buscar(id) { return tabla('Clientes').filas.find(f => f.id === id); }
function evento(id, tipo, detalle) { hoja('Eventos').appendRow([ahora(), id, tipo, texto(detalle, 300)]); }

function slugUnico(t, negocio) {
  const base = negocio.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 25).replace(/-$/, '') || 'negocio';
  let s = base + '-' + Utilities.getUuid().slice(0, 4);   // sufijo al azar: los links no se pueden adivinar
  while (t.filas.some(f => f.slug === s)) s = base + '-' + Utilities.getUuid().slice(0, 4);
  return s;
}

/* ═════════════════ AUXILIARES ═════════════════ */

function bloqueado(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function limpiarCacheResumen() { CacheService.getScriptCache().remove('resumen'); }

/** Limpia texto: sin caracteres de control, largo máximo y sin "=+-@" al inicio (evita fórmulas en la planilla). */
function texto(v, max) {
  let s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function hash(s) {
  const sal = PropertiesService.getScriptProperties().getProperty('SAL') || '';
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + '|' + s, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
const LECTURAS_PANEL = ['resumen', 'clientes', 'eventos', 'config', 'pagos', 'equipoAdmin', 'comisionesConf', 'comisiones', 'promos'];
let CLAVE_RESP_PANEL = '', INVALIDAR_PANEL = false;
function json(o) {
  if (CLAVE_RESP_PANEL && o && o.ok) cacheGuardar_(CLAVE_RESP_PANEL, o, 120);
  if (INVALIDAR_PANEL) cacheInvalidar_('panel');
  CLAVE_RESP_PANEL = ''; INVALIDAR_PANEL = false;
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function hoy() { return Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd'); }
function ahora() { return Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd HH:mm'); }
function sumarDias(f, n) { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function sumarMeses(f, n) {
  const d = new Date(f + 'T12:00:00Z'), dia = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimo));
  return d.toISOString().slice(0, 10);
}
function fechaLinda(f) { return f.slice(8, 10) + '/' + f.slice(5, 7) + '/' + f.slice(0, 4); }


/* ═════════════════ MAILS DESDE hola@ Y ESPACIO EN DRIVE ═════════════════
 * Los mails salen desde la dirección de ENVIAR_DESDE (por defecto hola@tuappdenegocio.com.ar)
 * si está agregada en Gmail como "Enviar como"; si no, salen como antes desde la cuenta de Google.
 * Ejecutá autorizar() una vez en el editor para dar los permisos de Gmail y Drive.
 */
function autorizar() {
  Logger.log('Alias de Gmail: ' + GmailApp.getAliases().join(', '));
  Logger.log('Drive usado: ' + DriveApp.getStorageUsed() + ' de ' + DriveApp.getStorageLimit());
}
function desdeAlias() {
  const cache = CacheService.getScriptCache(), g = cache.get('alias_envio');
  if (g !== null) return g;
  const quiero = (PropertiesService.getScriptProperties().getProperty('ENVIAR_DESDE') || 'hola@tuappdenegocio.com.ar').toLowerCase();
  let alias = '';
  try { alias = GmailApp.getAliases().map(a => a.toLowerCase()).indexOf(quiero) >= 0 ? quiero : ''; } catch (e) { return ''; }   // sin permiso todavía: no guardar
  cache.put('alias_envio', alias, alias ? 21600 : 600);
  return alias;
}
function mandarMail(op) {
  const desde = desdeAlias();
  if (desde) {
    try {
      GmailApp.sendEmail(op.to, op.subject, op.body || '', { from: desde, name: op.name || 'Tu App de Negocio', replyTo: op.replyTo || undefined, htmlBody: op.htmlBody || undefined });
      return;
    } catch (e) { /* si Gmail falla, sale como antes */ }
  }
  MailApp.sendEmail(op);
}
/** Espacio usado en el Drive de la cuenta (fotos y logos de los negocios). Aviso desde el 80 %. */
function espacioDrive() {
  const cache = CacheService.getScriptCache(), g = cache.get('espacio_drive');
  if (g) return JSON.parse(g);
  let r = null;
  try {
    const usado = DriveApp.getStorageUsed(), total = DriveApp.getStorageLimit();
    r = { usado: usado, total: total, porcentaje: total > 0 ? Math.round(usado * 1000 / total) / 10 : 0 };
  } catch (e) { return { error: 'Falta autorizar el permiso de Drive (ejecutá autorizar en el editor)' }; }
  cache.put('espacio_drive', JSON.stringify(r), 3600);
  return r;
}


/* ═════════════════ PRECIOS PÚBLICOS (los usan las páginas de venta) ═════════════════
 * Sin clave: solo precios y moneda (los links de pago ya son públicos en las páginas).
 * Lo que se guarda en Configuración › Planes es lo que ven las páginas (caché de 10 minutos).
 */
function preciosPublicos() {
  const cache = CacheService.getScriptCache(), g = cache.get('precios_publicos');
  if (g) return JSON.parse(g);
  const planes = leerPlanes(), r = { moneda: leerMoneda(), apps: {} };
  Object.keys(APPS).forEach(k => {
    r.apps[k] = {};
    Object.keys(PERIODOS).forEach(per => { r.apps[k][per] = planes[k][per].precio || 0; });
  });
  cache.put('precios_publicos', JSON.stringify(r), 600);
  return r;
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

/* ═════════════════ EQUIPO DE VENTAS (gerentes y vendedores) ═════════════════
 * - Cada persona tiene un código: su link (?ref=CODIGO) marca los registros que trae.
 * - También puede anotar prospectos (mail del cliente) desde el portal socios.html.
 * - Comisiones (las configura solo el dueño del panel):
 *     Vendedor: solo el sobreprecio de sus propuestas, en el primer pago (no tiene %).
 *     Gerente (socio): % de CADA pago (50 por defecto) de los clientes que trajo él o sus vendedores.
 *               En el primer pago de un cliente de un vendedor, cobra solo si está activada esa opción.
 * - Las comisiones se calculan por mes a partir de la hoja Pagos; "Marcar pagada" guarda la liquidación.
 */
HOJAS.Equipo = ['id', 'nombre', 'email', 'telefono', 'rol', 'gerente_id', 'codigo', 'pct_primer', 'pct_mensual', 'clave_hash', 'activo', 'creado', 'actualizado'];
HOJAS.Prospectos = ['id', 'fecha', 'persona_id', 'app', 'negocio', 'nombre', 'email', 'telefono', 'notas', 'cliente_id', 'estado', 'actualizado'];
HOJAS.Liquidaciones = ['id', 'mes', 'persona_id', 'monto', 'estado', 'pagado', 'detalle', 'actualizado'];
['vendedor_id', 'gerente_id'].forEach(c => { if (HOJAS.Clientes.indexOf(c) < 0) HOJAS.Clientes.push(c); });
const ROLES_EQUIPO = ['GERENTE', 'VENDEDOR'];
const SESION_EQUIPO_SEG = 6 * 3600;

function comisionesConf() {
  let c = {};
  try { c = JSON.parse(PropertiesService.getScriptProperties().getProperty('COMISIONES') || '{}') || {}; } catch (e) { c = {}; }
  return { pctVendedor: 0, pctGerente: num_(c.pctGerente, 50), gerenteEnPrimerPagoVendedor: c.gerenteEnPrimerPagoVendedor === true };
}
function num_(v, def) { const n = Number(v); return isFinite(n) && n >= 0 && n <= 100 ? n : def; }
function guardarComisionesConf(d) {
  const c = comisionesConf();
  if (d.pctVendedor !== undefined) c.pctVendedor = pctValido_(d.pctVendedor);
  if (d.pctGerente !== undefined) c.pctGerente = pctValido_(d.pctGerente);
  if (d.gerenteEnPrimerPagoVendedor !== undefined) c.gerenteEnPrimerPagoVendedor = d.gerenteEnPrimerPagoVendedor === true;
  PropertiesService.getScriptProperties().setProperty('COMISIONES', JSON.stringify(c));
  return c;
}
function pctValido_(v) { const n = Math.round(Number(v) * 100) / 100; if (!(n >= 0 && n <= 100)) throw new Error('El porcentaje tiene que estar entre 0 y 100'); return n; }

/** Porcentaje que le toca a una persona (el suyo propio o el general). */
function pctDe_(p, tipo) {
  const c = comisionesConf();
  const propio = String(tipo === 'primer' ? p.pct_primer : p.pct_mensual);
  if (tipo === 'primer') return 0;   // el vendedor gana solo con el sobreprecio
  if (propio !== '' && isFinite(Number(propio))) return Number(propio);
  return tipo === 'primer' ? c.pctVendedor : c.pctGerente;
}

/* ───────── administración (solo el dueño, con su sesión del panel) ───────── */
function equipoParaAdmin() {
  const eq = tabla('Equipo').filas, cl = tabla('Clientes').filas;
  return { conf: comisionesConf(), personas: eq.map(p => ({ id: p.id, nombre: p.nombre, email: p.email, telefono: p.telefono, rol: p.rol, gerente_id: p.gerente_id,
    codigo: p.codigo, pct_primer: p.pct_primer, pct_mensual: p.pct_mensual, activo: p.activo !== 'NO', creado: p.creado,
    clientes: cl.filter(c => c.vendedor_id === p.id || (p.rol === 'GERENTE' && c.gerente_id === p.id)).length })) };
}
function guardarPersonaEquipo(d) {
  const nombre = texto(d.nombre, 60), email = String(d.email || '').trim().toLowerCase().slice(0, 120);
  const rol = ROLES_EQUIPO.indexOf(d.rol) >= 0 ? d.rol : '';
  if (!nombre) throw new Error('Falta el nombre');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('El mail no es válido');
  if (!rol) throw new Error('Elegí el rol: gerente o vendedor');
  const pct = v => (v === '' || v === undefined || v === null) ? '' : String(pctValido_(v));
  return bloqueado(() => {
    const t = tabla('Equipo');
    let i = d.id ? t.filas.findIndex(f => f.id === String(d.id)) : -1;
    if (t.filas.some((f, j) => j !== i && f.email === email)) throw new Error('Ya hay otra persona con ese mail');
    const gerente = rol === 'VENDEDOR' ? t.filas.find(f => f.id === String(d.gerente_id || '') && f.rol === 'GERENTE') : null;
    if (rol === 'VENDEDOR' && !gerente) throw new Error('Elegí el gerente de este vendedor');
    let p;
    if (i < 0) {
      if (!d.clave || String(d.clave).length < 8) throw new Error('La clave inicial tiene que tener al menos 8 caracteres');
      p = { id: 'E' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), creado: hoy(), codigo: codigoEquipo_(nombre, t.filas) };
      agregarFila(t, p); i = t.filas.length - 1;
    } else p = t.filas[i];
    Object.assign(p, { nombre: nombre, email: email, telefono: texto(d.telefono, 30), rol: rol, gerente_id: gerente ? gerente.id : '',
      pct_primer: pct(d.pct_primer), pct_mensual: pct(d.pct_mensual), activo: d.activo === false ? 'NO' : 'SI' });
    if (d.clave) { if (String(d.clave).length < 8) throw new Error('La clave tiene que tener al menos 8 caracteres'); p.clave_hash = hashGuardar(String(d.clave)); }
    guardarFila(t, i);
    return equipoParaAdmin();
  });
}
function codigoEquipo_(nombre, filas) {
  const base = String(nombre).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'socio';
  let c;
  do { c = base + Math.floor(100 + Math.random() * 900); } while (filas.some(f => f.codigo === c));
  return c;
}

/** Comisiones de un mes (AAAA-MM): por persona, con el detalle de cada pago. */
function comisionesDelMes(mes) {
  if (!/^\d{4}-\d{2}$/.test(String(mes))) throw new Error('Mes inválido');
  const conf = comisionesConf();
  const eq = {}; tabla('Equipo').filas.forEach(p => { eq[p.id] = p; });
  const clientes = {}; tabla('Clientes').filas.forEach(c => { clientes[c.id] = c; });
  const promos = {}; tabla('Promos').filas.forEach(x => { promos[x.id] = x; });
  const pagos = tabla('Pagos').filas.filter(p => p.cliente_id && Number(p.monto) > 0)
    .sort((a, b) => (a.fecha + a.id < b.fecha + b.id ? -1 : 1));
  const primero = {}; pagos.forEach(p => { if (!primero[p.cliente_id]) primero[p.cliente_id] = p.id; });
  const primeroPromo = {}; pagos.forEach(p => { if (p.promo_id) { const k = p.promo_id + '|' + p.cliente_id; if (!primeroPromo[k]) primeroPromo[k] = p.id; } });
  const res = {};
  const anotar = (persona, pago, c, base, pct, monto, tipo) => {
    if (!persona || !(monto > 0)) return;
    const r = res[persona.id] = res[persona.id] || { persona_id: persona.id, nombre: persona.nombre, rol: persona.rol, monto: 0, items: [] };
    monto = Math.round(monto * 100) / 100;
    r.monto = Math.round((r.monto + monto) * 100) / 100;
    r.items.push({ fecha: pago.fecha, negocio: c.negocio, app: c.app, pago: base, pct: pct, comision: monto, tipo: tipo });
  };
  pagos.filter(p => String(p.fecha).slice(0, 7) === mes).forEach(p => {
    const c = clientes[p.cliente_id]; if (!c) return;
    const monto = Number(p.monto), vend = eq[c.vendedor_id], ger = eq[c.gerente_id];
    const esPrimero = primero[p.cliente_id] === p.id;
    // Vendedor: solo el sobreprecio de su propuesta, en el primer pago
    const pr = p.promo_id ? promos[p.promo_id] : null;
    let sobreVendedor = 0;
    if (pr && vend && pr.persona_id === vend.id && primeroPromo[p.promo_id + '|' + p.cliente_id] === p.id) {
      sobreVendedor = Math.min(monto, Number(p.sobreprecio) || 0);
      anotar(vend, p, c, monto, null, sobreVendedor, 'sobreprecio (primer pago)');
    }
    // Gerente (socio): su % de lo que paga el cliente. En el primer pago de un cliente de un vendedor, solo si la opción está activada.
    if (ger && (!vend || !esPrimero || conf.gerenteEnPrimerPagoVendedor)) {
      const base = Math.round((monto - sobreVendedor) * 100) / 100, pct = pctDe_(ger, 'mensual');
      anotar(ger, p, c, base, pct, base * pct / 100, esPrimero ? 'primer pago' : 'pago mensual');
    }
  });
  const liq = tabla('Liquidaciones').filas.filter(l => l.mes === mes);
  return Object.keys(res).map(k => {
    const l = liq.find(x => x.persona_id === k);
    return Object.assign(res[k], { estado: l ? l.estado : 'PENDIENTE', pagado: l ? l.pagado : '', montoLiquidado: l ? Number(l.monto) : null });
  });
}
function liquidarComision(mes, personaId) {
  const r = comisionesDelMes(mes).find(x => x.persona_id === String(personaId));
  if (!r) throw new Error('Esa persona no tiene comisiones en ' + mes);
  return bloqueado(() => {
    const t = tabla('Liquidaciones'), i = t.filas.findIndex(l => l.mes === mes && l.persona_id === r.persona_id);
    const l = { id: i >= 0 ? t.filas[i].id : 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), mes: mes, persona_id: r.persona_id, monto: String(r.monto), estado: 'PAGADA', pagado: hoy(), detalle: JSON.stringify(r.items).slice(0, 45000) };
    if (i >= 0) { t.filas[i] = Object.assign(t.filas[i], l); guardarFila(t, i); } else agregarFila(t, l);
    return comisionesDelMes(mes);
  });
}
/** El dueño reasigna a mano quién trajo a un cliente. */
function asignarClienteEquipo(clienteId, personaId) {
  return bloqueado(() => {
    const t = tabla('Clientes'), i = indice(t, clienteId), p = personaId ? tabla('Equipo').filas.find(f => f.id === String(personaId)) : null;
    if (personaId && !p) throw new Error('No existe esa persona');
    t.filas[i].vendedor_id = p && p.rol === 'VENDEDOR' ? p.id : '';
    t.filas[i].gerente_id = p ? (p.rol === 'GERENTE' ? p.id : p.gerente_id) : '';
    guardarFila(t, i);
    evento(clienteId, 'equipo', p ? 'Asignado a ' + p.nombre + ' (' + p.rol.toLowerCase() + ')' : 'Sin vendedor');
    return t.filas[i];
  });
}

/* ───────── atribución al registrarse ───────── */
/** Devuelve { vendedor_id, gerente_id } según el código del link o un prospecto anotado con ese mail. */
function atribucionRegistro(ref, email, app) {
  const eq = tabla('Equipo').filas.filter(p => p.activo !== 'NO');
  const quien = p => p ? { vendedor_id: p.rol === 'VENDEDOR' ? p.id : '', gerente_id: p.rol === 'GERENTE' ? p.id : p.gerente_id } : null;
  const porRef = ref ? eq.find(p => p.codigo === String(ref).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20)) : null;
  if (porRef) return quien(porRef);
  const pm = tabla('Promos').filas.find(x => x.email === email && (x.estado === 'PENDIENTE' || x.estado === 'APROBADA') && String(x.apps).split(',').indexOf(app) >= 0);
  if (pm) { const q = eq.find(p => p.id === pm.persona_id); if (q) return quien(q); }
  const pr = tabla('Prospectos').filas.find(x => x.email === email && !x.cliente_id && (!x.app || x.app === app));
  return pr ? quien(eq.find(p => p.id === pr.persona_id)) : { vendedor_id: '', gerente_id: '' };
}
/** Después del alta: vincula el prospecto (si había) con el cliente nuevo. */
function vincularProspecto(c) {
  try {
    bloqueado(() => {
      const t = tabla('Prospectos'), i = t.filas.findIndex(x => x.email === c.email && !x.cliente_id && (!x.app || x.app === c.app));
      if (i < 0) return;
      t.filas[i].cliente_id = c.id; t.filas[i].estado = 'REGISTRADO'; guardarFila(t, i);
    });
  } catch (e) { /* no frena el registro */ }
}

/* ───────── portal de gerentes y vendedores (socios.html) ───────── */
function equipoIngresar(email, clave, equipo) {
  email = String(email || '').trim().toLowerCase();
  controlIntentos('equipo', equipo, false);
  const p = tabla('Equipo').filas.find(f => f.email === email && f.activo !== 'NO');
  if (!p || !clave || !claveCoincide(String(clave), p.clave_hash)) { controlIntentos('equipo', equipo, true); throw new Error('Mail o clave incorrectos'); }
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('eqs_' + token, p.id, SESION_EQUIPO_SEG);
  return { ok: true, token: token, datos: equipoDatos(p.id) };
}
function equipoSesion(token) {
  if (!/^[a-f0-9]{64}$/.test(String(token || ''))) return null;
  const cache = CacheService.getScriptCache(), id = cache.get('eqs_' + token);
  if (!id) return null;
  const p = tabla('Equipo').filas.find(f => f.id === id && f.activo !== 'NO');
  if (!p) return null;
  cache.put('eqs_' + token, id, SESION_EQUIPO_SEG);
  return p;
}
function equipoDatos(id) {
  const eq = tabla('Equipo').filas, p = eq.find(f => f.id === id);
  const conf = comisionesConf();
  const equipoIds = p.rol === 'GERENTE' ? eq.filter(f => f.gerente_id === p.id).map(f => f.id) : [];
  const mios = c => c.vendedor_id === p.id || (p.rol === 'GERENTE' && c.gerente_id === p.id);
  // Del cliente se muestra solo lo necesario para hacer el seguimiento (no mails ni teléfonos de otros)
  const clientes = tabla('Clientes').filas.filter(mios).map(c => ({ negocio: c.negocio, app: APPS[c.app] ? APPS[c.app].nombre : c.app, estado: c.estado, plan: c.plan, alta: c.alta, vence: c.vence,
    traido: c.vendedor_id && c.vendedor_id !== p.id ? (eq.find(f => f.id === c.vendedor_id) || {}).nombre || '' : 'vos' }));
  const prospectos = tabla('Prospectos').filas.filter(x => x.persona_id === p.id).map(x => ({ fecha: x.fecha, negocio: x.negocio, nombre: x.nombre, email: x.email, app: x.app, estado: x.estado }));
  const meses = [];
  const [ay, am] = hoy().split('-').map(Number);
  for (let k = 0; k < 6; k++) { const t = ay * 12 + (am - 1) - k; meses.push(Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0')); }
  const comisiones = meses.map(m => { const r = comisionesDelMes(m).find(x => x.persona_id === p.id); return { mes: m, monto: r ? r.monto : 0, estado: r ? r.estado : '', items: r ? r.items : [] }; });
  return { persona: { nombre: p.nombre, rol: p.rol, codigo: p.codigo, pctPrimer: p.rol === 'VENDEDOR' ? pctDe_(p, 'primer') : null, pctMensual: p.rol === 'GERENTE' ? pctDe_(p, 'mensual') : null,
      gerenteEnPrimerPagoVendedor: conf.gerenteEnPrimerPagoVendedor },
    equipo: eq.filter(f => equipoIds.indexOf(f.id) >= 0).map(f => ({ nombre: f.nombre, activo: f.activo !== 'NO', clientes: tabla('Clientes').filas.filter(c => c.vendedor_id === f.id).length })),
    clientes: clientes, prospectos: prospectos, comisiones: comisiones, apps: Object.keys(APPS).map(k => ({ id: k, nombre: APPS[k].nombre })),
    planes: preciosParaEquipo_(), moneda: leerMoneda(), periodos: Object.keys(PERIODOS).map(k => ({ id: k, nombre: PERIODOS[k].nombre, meses: PERIODOS[k].meses })),
    propuestas: propuestasDe_(p, equipoIds) };
}
function equipoAnotar(p, d) {
  const email = String(d.email || '').trim().toLowerCase().slice(0, 120), app = APPS[d.app] ? d.app : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('El mail del cliente no es válido');
  const negocio = texto(d.negocio, 80); if (!negocio) throw new Error('Falta el nombre del negocio');
  return bloqueado(() => {
    const t = tabla('Prospectos');
    const otro = t.filas.find(x => x.email === email && (!x.app || !app || x.app === app) && x.estado !== 'DESCARTADO');
    if (otro) throw new Error(otro.persona_id === p.id ? 'Ya lo tenías anotado' : 'Ese cliente ya lo anotó otra persona del equipo');
    if (tabla('Promos').filas.some(x => x.email === email && x.persona_id !== p.id && (x.estado === 'PENDIENTE' || x.estado === 'APROBADA'))) throw new Error('Ese cliente ya tiene una propuesta de otra persona del equipo');
    const cli = tabla('Clientes').filas.find(c => c.email === email && (!app || c.app === app) && c.estado !== 'BAJA');
    let estado = 'ANOTADO', clienteId = '';
    if (cli) {
      if (cli.vendedor_id || cli.gerente_id || tabla('Pagos').filas.some(x => x.cliente_id === cli.id)) estado = 'YA ERA CLIENTE';
      else { estado = 'REGISTRADO'; clienteId = cli.id; }   // se registró solo y todavía no pagó: queda para quien lo anotó
    }
    agregarFila(t, { id: 'R' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), fecha: hoy(), persona_id: p.id, app: app, negocio: negocio, nombre: texto(d.nombre, 60), email: email,
      telefono: texto(d.telefono, 30), notas: texto(d.notas, 300), cliente_id: clienteId, estado: estado, actualizado: ahora() });
    if (clienteId) asignarClienteEquipoSinCandado_(clienteId, p);
    return equipoDatos(p.id);
  });
}
function asignarClienteEquipoSinCandado_(clienteId, p) {
  const t = tabla('Clientes'), i = indice(t, clienteId);
  t.filas[i].vendedor_id = p.rol === 'VENDEDOR' ? p.id : ''; t.filas[i].gerente_id = p.rol === 'GERENTE' ? p.id : p.gerente_id;
  guardarFila(t, i); evento(clienteId, 'equipo', 'Anotado por ' + p.nombre);
}
function equipoCambiarClave(p, actual, nueva) {
  if (!claveCoincide(String(actual || ''), p.clave_hash)) throw new Error('La clave actual no coincide');
  if (!nueva || String(nueva).length < 8) throw new Error('La clave nueva tiene que tener al menos 8 caracteres');
  return bloqueado(() => { const t = tabla('Equipo'), i = t.filas.findIndex(f => f.id === p.id); t.filas[i].clave_hash = hashGuardar(String(nueva)); guardarFila(t, i); return { ok: true }; });
}

/* ═════════════════ PROPUESTAS: COMBOS Y PRECIOS PREFERENCIALES ═════════════════
 * - Gerentes y vendedores proponen desde el portal: una o varias apps (combo), período, precio ofrecido
 *   (igual o MAYOR al precio del dueño, que es el mínimo) y cuántos pagos dura (0 = siempre). Todo queda PENDIENTE.
 * - El dueño aprueba (puede ajustar el precio) cargando el link de pago que genera él, o rechaza con motivo.
 * - Cobro: un pago con el mail del cliente y el monto aprobado (o el ID de plan cargado) se aplica a la promo.
 *   En un combo se reparte entre las apps según el precio de lista y extiende el vencimiento de cada una.
 * - Reparto (comisionesDelMes): el vendedor gana SOLO el sobreprecio de su propuesta en el primer pago.
 *   El gerente (socio) se lleva su % (50 por defecto) de todo lo que pagan sus clientes y los de sus vendedores;
 *   en el primer pago de un cliente de un vendedor no cobra (salvo la opción), así que ese mes el precio base queda para el dueño.
 */
HOJAS.Promos = ['id', 'fecha', 'persona_id', 'negocio', 'nombre', 'email', 'telefono', 'apps', 'periodo', 'precio_lista', 'precio_ofrecido',
  'cuotas', 'nota', 'estado', 'precio_aprobado', 'link', 'plan_id', 'motivo', 'aprobada', 'pagos', 'actualizado'];
['base_comision', 'promo_id', 'sobreprecio'].forEach(c => { if (HOJAS.Pagos.indexOf(c) < 0) HOJAS.Pagos.push(c); });
const CUOTAS_PROMO = [0, 1, 2, 3, 6, 12];
const ESTADOS_PROMO = { PENDIENTE: 'Pendiente', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada', CANCELADA: 'Cancelada', FINALIZADA: 'Finalizada' };

function preciosParaEquipo_() {
  const pl = leerPlanes(), r = {};
  Object.keys(APPS).forEach(k => { r[k] = {}; Object.keys(PERIODOS).forEach(per => { r[k][per] = pl[k][per].precio || 0; }); });
  return r;
}
function listaDe_(apps, periodo) {
  const pl = leerPlanes();
  return apps.map(a => ({ app: a, precio: Number(pl[a][periodo].precio) || 0 }));
}
function promoPublica_(x, eq) {
  const apps = String(x.apps || '').split(',').filter(a => APPS[a]);
  const quien = (eq || []).find(f => f.id === x.persona_id) || {};
  return { id: x.id, fecha: x.fecha, persona_id: x.persona_id, persona: quien.nombre || '', rol: quien.rol || '', negocio: x.negocio, nombre: x.nombre, email: x.email, telefono: x.telefono,
    apps: apps, appsNombres: apps.map(a => APPS[a].nombre), periodo: x.periodo, periodoNombre: PERIODOS[x.periodo] ? PERIODOS[x.periodo].nombre : x.periodo,
    precioLista: Number(x.precio_lista) || 0, precioOfrecido: Number(x.precio_ofrecido) || 0, precioAprobado: Number(x.precio_aprobado) || 0,
    cuotas: Number(x.cuotas) || 0, nota: x.nota, estado: x.estado, link: x.estado === 'APROBADA' ? x.link : '', planId: x.plan_id, motivo: x.motivo,
    aprobada: x.aprobada, pagos: Number(x.pagos) || 0 };
}
function propuestasDe_(p, equipoIds) {
  const eq = tabla('Equipo').filas, ids = [p.id].concat(equipoIds || []);
  return tabla('Promos').filas.filter(x => ids.indexOf(x.persona_id) >= 0).map(x => {
    const o = promoPublica_(x, eq); o.mia = x.persona_id === p.id; return o; }).reverse();
}

/** Portal: nueva propuesta. */
function equipoProponer(p, d) {
  const apps = [...new Set((Array.isArray(d.apps) ? d.apps : []).map(String))].filter(a => APPS[a]);
  if (!apps.length) throw new Error('Elegí al menos una app');
  const periodo = PERIODOS[d.periodo] ? d.periodo : '';
  if (!periodo) throw new Error('Elegí el período');
  const lista = redondear2(listaDe_(apps, periodo).reduce((s, x) => s + x.precio, 0));
  if (!(lista > 0)) throw new Error('Todavía no hay precio de lista cargado para esa combinación');
  const ofrecido = redondear2(d.precio);
  if (!(ofrecido > 0)) throw new Error('Poné el precio al que lo vendés');
  if (ofrecido < lista) throw new Error('El precio no puede ser menor al mínimo (' + lista + ')');
  if (ofrecido > lista * 5) throw new Error('Revisá el precio: es más de 5 veces el mínimo');
  const cuotas = Number(d.cuotas);
  if (CUOTAS_PROMO.indexOf(cuotas) < 0) throw new Error('Elegí cuántos pagos dura la promo');
  const email = String(d.email || '').trim().toLowerCase().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('El mail del cliente no es válido');
  const negocio = texto(d.negocio, 80); if (!negocio) throw new Error('Falta el nombre del negocio');
  return bloqueado(() => {
    const t = tabla('Promos'), vivas = t.filas.filter(x => x.email === email && (x.estado === 'PENDIENTE' || x.estado === 'APROBADA'));
    if (vivas.some(x => x.persona_id !== p.id)) throw new Error('Ese cliente ya tiene una propuesta de otra persona del equipo');
    if (vivas.some(x => x.persona_id === p.id && x.estado === 'PENDIENTE')) throw new Error('Ya tenés una propuesta pendiente para ese cliente: cancelala primero si querés cambiarla');
    const otroPr = tabla('Prospectos').filas.find(x => x.email === email && x.persona_id !== p.id && x.estado !== 'DESCARTADO');
    if (otroPr) throw new Error('Ese cliente ya lo anotó otra persona del equipo');
    const cli = tabla('Clientes').filas.find(c => c.email === email && (c.vendedor_id || c.gerente_id) && c.vendedor_id !== p.id && c.gerente_id !== p.id);
    if (cli) throw new Error('Ese cliente ya es de otra persona del equipo');
    if (t.filas.filter(x => x.persona_id === p.id && x.estado === 'PENDIENTE').length >= 30) throw new Error('Tenés muchas propuestas pendientes: esperá que se revisen');
    agregarFila(t, { id: 'Q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), fecha: hoy(), persona_id: p.id, negocio: negocio, nombre: texto(d.nombre, 60),
      email: email, telefono: texto(d.telefono, 30), apps: apps.join(','), periodo: periodo, precio_lista: String(lista), precio_ofrecido: String(ofrecido),
      cuotas: String(cuotas), nota: texto(d.nota, 300), estado: 'PENDIENTE', precio_aprobado: '', link: '', plan_id: '', motivo: '', aprobada: '', pagos: '0', actualizado: ahora() });
    // Queda anotado como prospecto suyo (así el registro con ese mail le corresponde)
    const tp = tabla('Prospectos');
    if (!tp.filas.some(x => x.email === email && x.persona_id === p.id)) {
      const yaCli = tabla('Clientes').filas.find(c => c.email === email && c.estado !== 'BAJA' && !c.vendedor_id && !c.gerente_id && !tabla('Pagos').filas.some(x => x.cliente_id === c.id));
      agregarFila(tp, { id: 'R' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), fecha: hoy(), persona_id: p.id, app: apps.length === 1 ? apps[0] : '', negocio: negocio,
        nombre: texto(d.nombre, 60), email: email, telefono: texto(d.telefono, 30), notas: 'Propuesta de precio', cliente_id: yaCli ? yaCli.id : '', estado: yaCli ? 'REGISTRADO' : 'ANOTADO', actualizado: ahora() });
    }
    tabla('Clientes').filas.forEach(c => { if (c.email === email && c.estado !== 'BAJA' && !c.vendedor_id && !c.gerente_id && !tabla('Pagos').filas.some(x => x.cliente_id === c.id)) asignarClienteEquipoSinCandado_(c.id, p); });
    return equipoDatos(p.id);
  });
}
function equipoCancelarPropuesta(p, id) {
  return bloqueado(() => {
    const t = tabla('Promos'), i = t.filas.findIndex(x => x.id === id && x.persona_id === p.id);
    if (i < 0) throw new Error('No existe esa propuesta');
    if (t.filas[i].estado !== 'PENDIENTE') throw new Error('Solo se pueden cancelar las pendientes');
    t.filas[i].estado = 'CANCELADA'; t.filas[i].actualizado = ahora(); guardarFila(t, i);
    return equipoDatos(p.id);
  });
}

/* ───────── dueño ───────── */
function promosParaAdmin() {
  const eq = tabla('Equipo').filas, cl = tabla('Clientes').filas;
  return tabla('Promos').filas.map(x => {
    const o = promoPublica_(x, eq); o.link = x.link;
    o.faltan = o.apps.filter(a => !cl.some(c => c.email === x.email && c.app === a && c.estado !== 'BAJA' && !esSucursal(c))).map(a => APPS[a].nombre);
    return o;
  }).reverse();
}
function aprobarPromo(id, d) {
  const link = String(d.link || '').trim(), planId = String(d.planId || '').trim().slice(0, 80);
  if (!/^https:\/\/[^\s"'<>]+$/.test(link)) throw new Error('Pegá el link de pago (tiene que empezar con https://)');
  if (planId && !/^[\w.:-]+$/.test(planId)) throw new Error('ID de plan inválido');
  return bloqueado(() => {
    const t = tabla('Promos'), i = t.filas.findIndex(x => x.id === id);
    if (i < 0) throw new Error('No existe esa propuesta');
    const x = t.filas[i];
    if (x.estado !== 'PENDIENTE' && x.estado !== 'APROBADA') throw new Error('Esa propuesta ya está ' + (ESTADOS_PROMO[x.estado] || x.estado).toLowerCase());
    const precio = redondear2(d.precio !== undefined && d.precio !== '' ? d.precio : x.precio_ofrecido);
    if (!(precio > 0)) throw new Error('Precio inválido');
    const choca = t.filas.find((o, j) => j !== i && o.estado === 'APROBADA' && o.email === x.email && Math.abs(Number(o.precio_aprobado) - precio) < 0.01);
    if (choca) throw new Error('Ese cliente ya tiene otra promo aprobada con el mismo monto: cancelala o cambiá el precio');
    Object.assign(x, { estado: 'APROBADA', precio_aprobado: String(precio), link: link, plan_id: planId, motivo: '', aprobada: x.aprobada || hoy(), actualizado: ahora() });
    guardarFila(t, i);
    avisarPersonaPromo_(x, 'aprobada');
    return promosParaAdmin();
  });
}
function rechazarPromo(id, motivo) {
  return bloqueado(() => {
    const t = tabla('Promos'), i = t.filas.findIndex(x => x.id === id);
    if (i < 0) throw new Error('No existe esa propuesta');
    if (t.filas[i].estado !== 'PENDIENTE') throw new Error('Solo se pueden rechazar las pendientes');
    Object.assign(t.filas[i], { estado: 'RECHAZADA', motivo: texto(motivo, 200), actualizado: ahora() });
    guardarFila(t, i);
    avisarPersonaPromo_(t.filas[i], 'rechazada');
    return promosParaAdmin();
  });
}
function cancelarPromo(id) {
  return bloqueado(() => {
    const t = tabla('Promos'), i = t.filas.findIndex(x => x.id === id);
    if (i < 0) throw new Error('No existe esa propuesta');
    if (t.filas[i].estado !== 'APROBADA' && t.filas[i].estado !== 'PENDIENTE') throw new Error('Esa propuesta no está activa');
    Object.assign(t.filas[i], { estado: 'CANCELADA', actualizado: ahora() }); guardarFila(t, i);
    return promosParaAdmin();
  });
}
function avisarPersonaPromo_(x, que) {
  try {
    const p = tabla('Equipo').filas.find(f => f.id === x.persona_id); if (!p || !p.email) return;
    const apps = String(x.apps).split(',').filter(a => APPS[a]).map(a => APPS[a].nombre).join(' + ');
    const cuerpo = que === 'aprobada'
      ? 'Se aprobó tu propuesta para ' + x.negocio + ' (' + apps + ').\nPrecio: ' + x.precio_aprobado + ' (' + (PERIODOS[x.periodo] || {}).nombre + ')\nLink de pago para el cliente: ' + x.link + '\n\nTambién lo ves en tu portal: https://tuappdenegocio.com.ar/socios.html'
      : 'Tu propuesta para ' + x.negocio + ' (' + apps + ') no se aprobó.' + (x.motivo ? '\nMotivo: ' + x.motivo : '') + '\n\nPodés armar otra desde tu portal: https://tuappdenegocio.com.ar/socios.html';
    mandarMail({ to: p.email, subject: 'Tu propuesta para ' + x.negocio + ' fue ' + que, body: cuerpo, name: 'Tu App de Negocio' });
  } catch (e) { /* el aviso por mail no frena la aprobación */ }
}

/* ───────── cobro de una promo ───────── */
/** Promo aprobada a la que corresponde un pago (mail + monto, o ID de plan). */
function promoParaPago_(pg) {
  const vivas = tabla('Promos').filas.filter(x => x.estado === 'APROBADA' && (Number(x.cuotas) === 0 || Number(x.pagos || 0) < Number(x.cuotas)));
  if (pg.planId) { const porPlan = vivas.filter(x => x.plan_id && x.plan_id === pg.planId && (!pg.email || x.email === pg.email)); if (porPlan.length === 1) return porPlan[0]; }
  if (!pg.email) return null;
  const m = vivas.filter(x => x.email === pg.email && Math.abs(Number(x.precio_aprobado) - Number(pg.monto)) < 0.01);
  return m.length === 1 ? m[0] : null;
}
/** Aplica un pago a una promo: reparte el monto entre las apps del combo y extiende cada vencimiento. */
function registrarPagoPromo(id, d) {
  const x = tabla('Promos').filas.find(o => o.id === id);
  if (!x) throw new Error('No existe esa promo');
  if (x.estado !== 'APROBADA') throw new Error('La promo no está aprobada');
  if (Number(x.cuotas) > 0 && Number(x.pagos || 0) >= Number(x.cuotas)) throw new Error('La promo ya cumplió sus pagos');
  if (d.ref && tabla('Pagos').filas.some(f => f.ref && f.ref === d.ref && f.cliente_id)) throw new Error('Ese pago ya está registrado');
  const apps = String(x.apps).split(',').filter(a => APPS[a]);
  const cl = tabla('Clientes').filas;
  const destinos = apps.map(a => ({ app: a, c: cl.find(c => c.email === x.email && c.app === a && c.estado !== 'BAJA' && !esSucursal(c)) })).filter(z => z.c);
  if (!destinos.length) throw new Error('El cliente todavía no se registró con ' + x.email + ' en ' + apps.map(a => APPS[a].nombre).join(' ni en '));
  const lista = listaDe_(destinos.map(z => z.app), x.periodo), totalLista = lista.reduce((s, z) => s + z.precio, 0);
  const monto = Number(x.precio_aprobado), meses = PERIODOS[x.periodo].meses;
  let resto = monto;
  const persona = tabla('Equipo').filas.find(f => f.id === x.persona_id);
  const pagos = [], clientes = [];
  destinos.forEach((z, k) => {
    const parte = k === destinos.length - 1 ? redondear2(resto) : redondear2(totalLista ? monto * lista[k].precio / totalLista : monto / destinos.length);
    resto = redondear2(resto - parte);
    if (persona && !z.c.vendedor_id && !z.c.gerente_id) bloqueado(() => asignarClienteEquipoSinCandado_(z.c.id, persona));
    const r = registrarPago(z.c.id, { monto: parte, meses: meses, medio: MEDIOS_PAGO.indexOf(d.medio) >= 0 ? d.medio : 'Otro', ref: d.ref || '', promoId: x.id,
      baseComision: Math.min(lista[k].precio || parte, parte), sobreprecio: Math.max(0, redondear2(parte - (lista[k].precio || parte))), nota: texto((d.nota ? d.nota + ' · ' : '') + 'Promo ' + x.id + (destinos.length > 1 ? ' (combo)' : ''), 200) });
    pagos.push(r.pago); clientes.push(r.cliente.id);
  });
  bloqueado(() => {
    const t = tabla('Promos'), i = t.filas.findIndex(o => o.id === id), o = t.filas[i];
    o.pagos = String(Number(o.pagos || 0) + 1);
    if (Number(o.cuotas) > 0 && Number(o.pagos) >= Number(o.cuotas)) o.estado = 'FINALIZADA';
    o.actualizado = ahora(); guardarFila(t, i);
  });
  const faltan = apps.filter(a => !destinos.some(z => z.app === a)).map(a => APPS[a].nombre);
  if (faltan.length) evento(clientes[0], 'promo', 'Promo ' + x.id + ': falta que se registre en ' + faltan.join(', ') + ' (se repartió entre las apps que tiene)');
  return { pagos: pagos, clientes: clientes, faltan: faltan, promos: promosParaAdmin() };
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
