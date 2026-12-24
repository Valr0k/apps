/* ═════════════════ SERVICIO TÉCNICO (parte de la app Tecnología) ═════════════════
 * Órdenes de reparación de celulares, tablets y notebooks.
 * Hojas en la planilla de cada negocio: "ST Ordenes", "ST Historial" y "Clientes".
 * Técnicos (clave propia) y condiciones del local: en el Baúl de la planilla maestra.
 * Nunca se guarda el código ni el patrón de desbloqueo del equipo.
 */
const ST_ESTADOS = ['Ingresado', 'En diagnóstico', 'Presupuestado', 'Aprobado', 'Rechazado', 'En reparación',
  'Esperando repuesto', 'Listo para retirar', 'Entregado', 'Devuelto sin reparar'];
const ST_CERRADOS = ['Entregado', 'Devuelto sin reparar'];
const ST_TIPOS = ['Celular', 'Tablet', 'Notebook'];
const ST_ACCESORIOS = ['Cargador', 'Funda', 'Chip', 'Tarjeta SD'];
const ST_FISICO = ['Pantalla rota', 'Rayones', 'Humedad', 'Tapa dañada'];
const ST_COLS = ['id', 'numero', 'token', 'fecha', 'tecnicoId', 'tecnico', 'clienteId', 'cliente', 'telefono', 'dni',
  'tipo', 'marca', 'modelo', 'color', 'imei', 'serie', 'sinImei', 'falla', 'accesorios', 'estadoFisico', 'fotos',
  'estado', 'presupuesto', 'sena', 'total', 'fechaEstimada', 'entregado', 'garantiaDias', 'venceGarantia',
  'ordenOriginal', 'garantia', 'facturaId', 'registroAgc', 'consultaEnacom', 'notas', 'creado', 'actualizado', 'listoDesde', 'pagos', 'stockDescontado', 'factura', 'notaCredito',
  'email', 'checklist', 'checklistSalida', 'fotosSalida', 'firma', 'firmaFecha'];
const ST_JSON = ['accesorios', 'estadoFisico', 'fotos', 'presupuesto', 'pagos', 'factura', 'notaCredito', 'checklist', 'checklistSalida', 'fotosSalida'];
/** Prueba de funcionamiento al recibir y al entregar el equipo: cada ítem "ok", "falla" o sin probar. */
const ST_CHECKLIST = ['Enciende', 'Pantalla y táctil', 'Cámaras', 'Carga', 'Audio y micrófono', 'Wi-Fi y Bluetooth', 'Señal / chip', 'Face ID / huella', 'Botones'];
/** Estados en los que se le avisa al cliente por mail (si dejó su mail). */
const ST_ESTADOS_AVISO = ['Presupuestado', 'Esperando repuesto', 'Listo para retirar', 'Entregado'];
const ST_SITIO = 'https://tuappdenegocio.com.ar';
const ST_FOTO_RE = /^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+$/;
function stChecklist_(x) {
  const r = {};
  if (x && typeof x === 'object') ST_CHECKLIST.forEach(k => { if (x[k] === 'ok' || x[k] === 'falla') r[k] = x[k]; });
  return r;
}
const ST_MEDIOS = ['Efectivo', 'Mercado Pago', 'Transferencia', 'Débito', 'Crédito', 'Otro'];
const ST_HIST_COLS = ['orden', 'fecha', 'usuario', 'desde', 'hacia', 'nota'];
const CLI_COLS = ['id', 'nombre', 'telefono', 'dni', 'notas', 'creado'];

/** Usuario de este pedido: { rol: 'dueno' | 'tecnico', id, nombre }. Lo completa el router. */
let USUARIO_ACTUAL = { rol: 'dueno', id: '', nombre: 'Dueño' };

/* ───────── hojas ───────── */
function stHoja_(nombre, cols) {
  const ss = libro();
  let h = ss.getSheetByName(nombre);
  if (!h) {
    h = ss.insertSheet(nombre);
    h.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    h.setFrozenRows(1);
  }
  return h;
}
function stLeer_(nombre, cols) {
  const h = stHoja_(nombre, cols);
  if (h.getLastRow() < 2) return [];
  return h.getRange(2, 1, h.getLastRow() - 1, cols.length).getValues().map((f, i) => {
    const o = { _fila: i + 2 };
    cols.forEach((c, j) => {
      let v = f[j];
      if (v instanceof Date) v = Utilities.formatDate(v, 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd');
      if (ST_JSON.indexOf(c) >= 0 && nombre === 'ST Ordenes') { try { v = v ? JSON.parse(v) : (c === 'presupuesto' ? null : []); } catch (e) { v = c === 'presupuesto' ? null : []; } }
      o[c] = v;
    });
    return o;
  }).filter(o => o[cols[0]]);
}
function stFila_(o, cols) {
  return cols.map(c => {
    const v = o[c];
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
  });
}
function stEscribir_(nombre, cols, o) {
  const h = stHoja_(nombre, cols);
  const fila = filaSinFormulas(stFila_(o, cols));
  if (o._fila) h.getRange(o._fila, 1, 1, cols.length).setNumberFormat('@').setValues([fila]);
  else h.getRange(h.getLastRow() + 1, 1, 1, cols.length).setNumberFormat('@').setValues([fila]);
}
function stHoy_() { return Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd'); }
function stAhora_() { return Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd HH:mm'); }

/* ───────── configuración del local y técnicos (Baúl) ───────── */
function stConf(slug) {
  let c = {};
  try { c = JSON.parse(baulLeer('ST_CONF_' + slug) || '{}') || {}; } catch (e) { c = {}; }
  return {
    domicilio: String(c.domicilio || ''), caba: c.caba === true, garantiaDias: Number(c.garantiaDias) >= 0 ? Number(c.garantiaDias) : 30,
    plazoRetiroDias: Number(c.plazoRetiroDias) > 0 ? Number(c.plazoRetiroDias) : 90,
    condiciones: String(c.condiciones || 'El equipo se retira con este comprobante. Pasados los días de plazo sin retirar, el local no se responsabiliza por el equipo. La garantía cubre solo la reparación realizada.'),
    avisosMail: c.avisosMail !== false, emailRespuesta: String(c.emailRespuesta || '')
  };
}
function stGuardarConf(slug, d) {
  const c = stConf(slug);
  if (d.domicilio !== undefined) c.domicilio = limpiarTexto(d.domicilio).slice(0, 160);
  if (d.caba !== undefined) c.caba = d.caba === true;
  if (d.garantiaDias !== undefined) c.garantiaDias = Math.max(0, Math.min(730, Math.round(Number(d.garantiaDias) || 0)));
  if (d.plazoRetiroDias !== undefined) c.plazoRetiroDias = Math.max(1, Math.min(365, Math.round(Number(d.plazoRetiroDias) || 90)));
  if (d.condiciones !== undefined) c.condiciones = String(d.condiciones || '').replace(/\s+\n/g, '\n').trim().slice(0, 1200);
  if (d.avisosMail !== undefined) c.avisosMail = d.avisosMail !== false;
  if (d.emailRespuesta !== undefined) { const m = String(d.emailRespuesta || '').trim().toLowerCase().slice(0, 120); if (m && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) throw new Error('El mail para respuestas no es válido'); c.emailRespuesta = m; }
  baulGuardar('ST_CONF_' + slug, JSON.stringify(c));
  return c;
}
function stTecnicos_(slug) {
  try { return (JSON.parse(baulLeer('ST_TEC_' + slug) || '[]') || []).filter(t => t && t.id && t.hash); } catch (e) { return []; }
}
/** Lista para la pantalla: nunca devuelve las claves. */
function stTecnicosPublicos(slug) { return stTecnicos_(slug).filter(t => t.rol !== 'empleado').map(t => ({ id: t.id, nombre: t.nombre })); }
/** Todos los usuarios (técnicos y empleados) para la pantalla del dueño. */
function stUsuariosPublicos(slug) { return stTecnicos_(slug).map(t => ({ id: t.id, nombre: t.nombre, rol: t.rol === 'empleado' ? 'empleado' : 'tecnico' })); }
/** Guarda la lista de técnicos. Cada uno: { id?, nombre, clave? } (clave vacía = no se cambia). */
function stGuardarTecnicos(slug, lista, claveNegocioGuardada) {
  if (!Array.isArray(lista) || lista.length > 30) throw new Error('Lista de técnicos inválida');
  const actuales = stTecnicos_(slug);
  const nuevos = lista.map((t, i) => {
    const nombre = limpiarTexto(t.nombre).slice(0, 40);
    if (!nombre) throw new Error('Falta el nombre del usuario ' + (i + 1));
    const previo = actuales.find(x => t.id && x.id === String(t.id));
    const rol = t.rol === 'empleado' ? 'empleado' : 'tecnico';
    if (!t.clave && previo) return { id: previo.id, nombre: nombre, hash: previo.hash, rol: rol };
    if (!t.clave) throw new Error('Falta la clave de ' + nombre);
    if (String(t.clave).length < 8) throw new Error('La clave de ' + nombre + ' tiene que tener al menos 8 caracteres');
    if (claveCoincide(String(t.clave), claveNegocioGuardada)) throw new Error('La clave de ' + nombre + ' no puede ser igual a la del negocio');
    return { id: (previo && previo.id) || Utilities.getUuid().slice(0, 8), nombre: nombre, hash: hashGuardar(String(t.clave)), rol: rol, _plano: String(t.clave) };
  });
  // dos técnicos no pueden tener la misma clave (la clave identifica a cada uno)
  nuevos.forEach((t, i) => {
    if (!t._plano) return;
    nuevos.forEach((o, j) => { if (i !== j && (o._plano ? o._plano === t._plano : claveCoincide(t._plano, o.hash))) throw new Error('Dos usuarios no pueden tener la misma clave'); });
  });
  baulGuardar('ST_TEC_' + slug, JSON.stringify(nuevos.map(t => ({ id: t.id, nombre: t.nombre, hash: t.hash, rol: t.rol }))));
  return { tecnicos: stTecnicosPublicos(slug), usuarios: stUsuariosPublicos(slug) };
}
/** Busca el técnico dueño de esa clave. */
function stBuscarTecnicoPorClave(slug, clave) {
  return stTecnicos_(slug).find(t => claveCoincide(String(clave), t.hash)) || null;
}
function stTecnicoPorId(slug, id) { return stTecnicos_(slug).find(t => t.id === id) || null; }

/* ───────── validaciones ───────── */
/** IMEI: 15 dígitos con dígito verificador de Luhn. */
function imeiValido(imei) {
  const s = String(imei || '').replace(/\D/g, '');
  if (!/^\d{15}$/.test(s)) return false;
  let suma = 0;
  for (let i = 0; i < 15; i++) {
    let d = Number(s[14 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    suma += d;
  }
  return suma % 10 === 0;
}
function stTelefono_(t) { return String(t || '').replace(/[^\d+]/g, '').slice(0, 20); }

/* ───────── datos para la pantalla ───────── */
function stVisible_(o) { return USUARIO_ACTUAL.rol !== 'tecnico' || o.tecnicoId === USUARIO_ACTUAL.id; }
function stLimpiarParaPantalla_(o) {
  const x = Object.assign({}, o); delete x._fila;
  x.firmada = !!o.firma; delete x.firma;   // la imagen de la firma se pide aparte (stFirmaVer) para no agrandar la lista
  if (USUARIO_ACTUAL.rol === 'tecnico') { delete x.sena; delete x.pagos; delete x.factura; delete x.notaCredito; }   // el técnico no ve la plata cobrada
  return x;
}
function stDatos(slug) {
  const ordenes = stLeer_('ST Ordenes', ST_COLS).filter(stVisible_);
  const ids = {}; ordenes.forEach(o => { ids[o.id] = true; });
  const hist = stLeer_('ST Historial', ST_HIST_COLS).filter(h => ids[h.orden]).map(h => { const x = Object.assign({}, h); delete x._fila; return x; });
  return {
    ok: true, rol: USUARIO_ACTUAL.rol, usuario: USUARIO_ACTUAL.nombre,
    ordenes: ordenes.map(stLimpiarParaPantalla_), historial: hist,
    clientes: stLeer_('Clientes', CLI_COLS).map(c => ({ id: c.id, nombre: c.nombre, telefono: c.telefono, dni: c.dni })),
    tecnicos: stTecnicosPublicos(slug), usuarios: USUARIO_ACTUAL.rol === 'dueno' ? stUsuariosPublicos(slug) : [], conf: stConf(slug),
    estados: ST_ESTADOS, tipos: ST_TIPOS, accesorios: ST_ACCESORIOS, fisico: ST_FISICO, medios: ST_MEDIOS, checklist: ST_CHECKLIST,
    // repuestos del stock (solo el dueño: el técnico no ve stock ni precios de costo)
    stock: USUARIO_ACTUAL.rol === 'tecnico' ? [] : stStockParaRepuestos_(),
    arca: USUARIO_ACTUAL.rol === 'tecnico' ? null : arcaConfPublica(stArcaConf_(slug))
  };
}

/* ───────── alta / edición de orden ───────── */
function stGuardarOrden(slug, d) {
  d = d || {};
  const conf = stConf(slug);
  const id = /^[\w-]{6,40}$/.test(String(d.id || '')) ? String(d.id) : Utilities.getUuid().slice(0, 12);
  const cliente = limpiarTexto(d.cliente).slice(0, 80);
  const telefono = stTelefono_(d.telefono);
  const dni = String(d.dni || '').replace(/\D/g, '').slice(0, 11);
  const tipo = ST_TIPOS.indexOf(d.tipo) >= 0 ? d.tipo : 'Celular';
  const sinImei = d.sinImei === true;
  const imei = String(d.imei || '').replace(/\D/g, '');
  const email = String(d.email || '').trim().toLowerCase().slice(0, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('El mail del cliente no es válido');
  if (!cliente) throw new Error('Falta el nombre del cliente');
  if (telefono.replace(/\D/g, '').length < 8) throw new Error('Falta el teléfono del cliente (con WhatsApp)');
  if (conf.caba && !dni) throw new Error('En CABA el DNI es obligatorio (Ley 6.009: identificación de quien entrega el equipo)');
  if (dni && (dni.length < 7 || dni.length > 11)) throw new Error('El DNI no es válido');
  if (!limpiarTexto(d.marca) || !limpiarTexto(d.modelo)) throw new Error('Faltan la marca y el modelo del equipo');
  if (!sinImei && !imeiValido(imei)) throw new Error('El IMEI no es válido (15 dígitos). Revisalo con *#06# o marcá "sin IMEI"');
  if (sinImei && tipo === 'Celular') throw new Error('Un celular tiene que tener IMEI');
  if (!limpiarTexto(d.falla)) throw new Error('Escribí la falla que cuenta el cliente');
  const tecnico = d.tecnicoId ? stTecnicoPorId(slug, String(d.tecnicoId)) : null;
  if (USUARIO_ACTUAL.rol === 'tecnico' && d.tecnicoId && d.tecnicoId !== USUARIO_ACTUAL.id) throw new Error('Solo podés asignarte órdenes a vos');

  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const ordenes = stLeer_('ST Ordenes', ST_COLS);
    const previa = ordenes.find(o => o.id === id);
    if (previa && !stVisible_(previa)) throw new Error('Esa orden no es tuya');
    const clienteId = stCliente_(cliente, telefono, dni);
    const o = previa || { id: id, numero: ordenes.reduce((m, x) => Math.max(m, Number(x.numero) || 0), 0) + 1,
      token: Utilities.getUuid().replace(/-/g, ''), fecha: /^\d{4}-\d{2}-\d{2}$/.test(String(d.fecha || '')) ? String(d.fecha) : stHoy_(),
      estado: 'Ingresado', creado: Date.now(), presupuesto: null, sena: 0, total: 0, fotos: [] };
    Object.assign(o, {
      clienteId: clienteId, cliente: cliente, telefono: telefono, dni: dni, tipo: tipo, email: email,
      checklist: d.checklist !== undefined ? stChecklist_(d.checklist) : (o.checklist || {}),
      marca: limpiarTexto(d.marca).slice(0, 40), modelo: limpiarTexto(d.modelo).slice(0, 60), color: limpiarTexto(d.color).slice(0, 30),
      imei: sinImei ? '' : imei, sinImei: sinImei ? 'sí' : '', serie: limpiarTexto(d.serie).slice(0, 40),
      falla: limpiarTexto(d.falla).slice(0, 400),
      accesorios: (Array.isArray(d.accesorios) ? d.accesorios : []).filter(a => ST_ACCESORIOS.indexOf(a) >= 0),
      estadoFisico: (Array.isArray(d.estadoFisico) ? d.estadoFisico : []).filter(a => ST_FISICO.indexOf(a) >= 0),
      fotos: (Array.isArray(d.fotos) ? d.fotos : o.fotos || []).filter(u => ST_FOTO_RE.test(String(u))).slice(0, 8),
      tecnicoId: tecnico ? tecnico.id : (USUARIO_ACTUAL.rol === 'tecnico' ? USUARIO_ACTUAL.id : ''),
      tecnico: tecnico ? tecnico.nombre : (USUARIO_ACTUAL.rol === 'tecnico' ? USUARIO_ACTUAL.nombre : ''),
      fechaEstimada: /^\d{4}-\d{2}-\d{2}$/.test(String(d.fechaEstimada || '')) ? String(d.fechaEstimada) : (o.fechaEstimada || ''),
      registroAgc: d.registroAgc === true ? 'sí' : (d.registroAgc === false ? '' : (o.registroAgc || '')),
      consultaEnacom: d.consultaEnacom === true ? 'sí' : (d.consultaEnacom === false ? '' : (o.consultaEnacom || '')),
      notas: limpiarTexto(d.notas).slice(0, 400), actualizado: Date.now()
    });
    if (d.ordenOriginal && !previa) {
      const orig = ordenes.find(x => x.id === String(d.ordenOriginal));
      if (!orig) throw new Error('No encontré la orden original');
      o.ordenOriginal = orig.id; o.garantia = (orig.venceGarantia && orig.venceGarantia >= stHoy_()) ? 'sí' : '';
    }
    stEscribir_('ST Ordenes', ST_COLS, o);
    if (!previa) stHistorial_(o.id, '', 'Ingresado', o.garantia ? 'Reingreso por garantía de la orden ' + (ordenes.find(x => x.id === o.ordenOriginal) || {}).numero : '');
  } finally { candado.releaseLock(); }
  return Object.assign(stDatos(slug), { guardada: id });
}

/** Busca el cliente por teléfono (o crea uno nuevo). Devuelve su id. */
function stCliente_(nombre, telefono, dni) {
  const clientes = stLeer_('Clientes', CLI_COLS);
  const dig = telefono.replace(/\D/g, '');
  let c = clientes.find(x => String(x.telefono).replace(/\D/g, '') === dig && dig);
  if (!c) { c = { id: Utilities.getUuid().slice(0, 8), nombre: nombre, telefono: telefono, dni: dni, notas: '', creado: Date.now() }; stEscribir_('Clientes', CLI_COLS, c); }
  else if ((dni && !c.dni) || c.nombre !== nombre) { c.nombre = nombre; if (dni) c.dni = dni; stEscribir_('Clientes', CLI_COLS, c); }
  return c.id;
}

function stHistorial_(orden, desde, hacia, nota) {
  stEscribir_('ST Historial', ST_HIST_COLS, { orden: orden, fecha: stAhora_(), usuario: USUARIO_ACTUAL.nombre + (USUARIO_ACTUAL.rol === 'tecnico' ? ' (técnico)' : USUARIO_ACTUAL.rol === 'empleado' ? ' (empleado)' : ''), desde: desde, hacia: hacia, nota: limpiarTexto(nota).slice(0, 300) });
}

/* ───────── cambio de estado ───────── */
function stCambiarEstado(slug, id, estado, nota, idCambio) {
  if (ST_ESTADOS.indexOf(estado) < 0) throw new Error('Estado inválido');
  let aviso = null;
  if (USUARIO_ACTUAL.rol === 'tecnico' && estado === 'Entregado') throw new Error('La entrega (con el cobro) la hace el dueño');
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const o = stLeer_('ST Ordenes', ST_COLS).find(x => x.id === String(id));
    if (!o || !stVisible_(o)) throw new Error('No encontré esa orden');
    // un cambio hecho sin conexión que se reenvía no se anota dos veces
    if (idCambio && stLeer_('ST Historial', ST_HIST_COLS).some(h => h.orden === o.id && String(h.nota).indexOf('#' + idCambio) >= 0)) return stDatos(slug);
    if (o.estado === estado) return stDatos(slug);
    if (ST_CERRADOS.indexOf(o.estado) >= 0 && USUARIO_ACTUAL.rol === 'tecnico') throw new Error('La orden ya está cerrada');
    const desde = o.estado;
    o.estado = estado; o.actualizado = Date.now();
    if (estado === 'Listo para retirar') o.listoDesde = stHoy_();
    if (ST_CERRADOS.indexOf(estado) >= 0 && !o.entregado) { o.entregado = stHoy_(); if (estado === 'Entregado') o.venceGarantia = stSumarDias_(stHoy_(), Number(o.garantiaDias || stConf(slug).garantiaDias) || 0); }
    stEscribir_('ST Ordenes', ST_COLS, o);
    stHistorial_(o.id, desde, estado, (nota || '') + (idCambio ? ' #' + idCambio : ''));
    aviso = o;
  } finally { candado.releaseLock(); }
  if (aviso) stAvisarCliente_(slug, aviso);
  return stDatos(slug);
}

/* ───────── aviso automático al cliente por mail ───────── */
function stMensajeAviso_(slug, o) {
  const conf = stConf(slug), nom = String(o.cliente || '').split(' ')[0], eq = o.marca + ' ' + o.modelo, num = ' (orden #' + o.numero + ')';
  const saldo = stRedondear_(Number(o.total || 0) - stPagado_(o)), plata = v => '$' + Math.round(Number(v) || 0).toLocaleString('es-AR');
  switch (o.estado) {
    case 'Presupuestado': return 'Hola ' + nom + ', ya revisamos tu ' + eq + num + '. El presupuesto es de ' + plata(o.total) + '. Podés verlo y aprobarlo desde el link.';
    case 'Esperando repuesto': return 'Hola ' + nom + ', tu ' + eq + num + ' está esperando un repuesto. Te avisamos apenas llegue.';
    case 'Listo para retirar': return 'Hola ' + nom + ', ¡tu ' + eq + num + ' ya está listo para retirar!' + (saldo > 0 ? ' Saldo a pagar: ' + plata(saldo) + '.' : '') + (conf.domicilio ? ' Te esperamos en ' + conf.domicilio + '.' : '') + ' Tenés ' + conf.plazoRetiroDias + ' días para retirarlo.';
    case 'Entregado': return 'Hola ' + nom + ', gracias por confiar en nosotros. Tu ' + eq + num + ' tiene garantía' + (o.venceGarantia ? ' hasta el ' + o.venceGarantia.split('-').reverse().join('/') : '') + '. Cualquier cosa, respondé este mail.';
  }
  return '';
}
/** Manda el mail del estado nuevo si el cliente dejó su mail y el negocio no lo apagó. Nunca corta el cambio de estado. */
function stAvisarCliente_(slug, o) {
  try {
    const conf = stConf(slug);
    if (!o.email || !conf.avisosMail || ST_ESTADOS_AVISO.indexOf(o.estado) < 0 || !o.numero) return false;
    if (MailApp.getRemainingDailyQuota() < 3) { stHistorial_(o.id, o.estado, o.estado, 'No se mandó el mail al cliente: se llegó al límite diario de mails'); return false; }
    const negocio = (NEGOCIO_ACTUAL && NEGOCIO_ACTUAL.nombre) || 'Servicio técnico';
    const texto = stMensajeAviso_(slug, o);
    const link = o.token ? ST_SITIO + '/telefonos/orden.html?n=' + encodeURIComponent((NEGOCIO_ACTUAL && NEGOCIO_ACTUAL.slug) || slug) + '&t=' + o.token : '';
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const html = '<div style="font:15px/1.5 Arial,sans-serif;color:#111;max-width:520px">' +
      '<p style="font-size:13px;color:#555;margin:0 0 6px">' + esc(negocio) + ' · Servicio técnico</p>' +
      '<h2 style="margin:0 0 12px;font-size:20px">' + esc(o.estado) + '</h2><p>' + esc(texto) + '</p>' +
      (link ? '<p><a href="' + esc(link) + '" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;font-weight:700">' + (o.estado === 'Presupuestado' ? 'Ver y aprobar el presupuesto' : 'Ver mi orden') + '</a></p>' : '') +
      '<p style="font-size:12px;color:#777;margin-top:18px">Te llega este mail porque dejaste tu dirección al dejar el equipo.</p></div>';
    const opciones = { to: o.email, subject: o.estado + ' · Orden #' + o.numero + ' · ' + negocio, htmlBody: html, body: texto + (link ? '\n\n' + link : ''), name: negocio.slice(0, 60) };
    if (conf.emailRespuesta) opciones.replyTo = conf.emailRespuesta;
    MailApp.sendEmail(opciones);
    stHistorial_(o.id, o.estado, o.estado, '📧 Aviso enviado por mail a ' + o.email);
    return true;
  } catch (e) {
    try { stHistorial_(o.id, o.estado, o.estado, 'No se pudo mandar el mail al cliente: ' + e.message); } catch (e2) {}
    return false;
  }
}

/** Control de salida: prueba de funcionamiento y fotos de cómo se entrega el equipo. */
function stGuardarSalida(slug, id, d) {
  d = d || {};
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const o = stOrden_(id);
    if (d.checklistSalida !== undefined) o.checklistSalida = stChecklist_(d.checklistSalida);
    if (Array.isArray(d.fotosSalida)) o.fotosSalida = d.fotosSalida.filter(u => ST_FOTO_RE.test(String(u))).slice(0, 8);
    o.actualizado = Date.now();
    stEscribir_('ST Ordenes', ST_COLS, o);
    stHistorial_(o.id, o.estado, o.estado, 'Control de salida: ' + Object.keys(o.checklistSalida || {}).length + ' pruebas, ' + (o.fotosSalida || []).length + ' fotos');
  } finally { candado.releaseLock(); }
  return stDatos(slug);
}

function stVerFirma(slug, id) {
  const o = stOrden_(id);
  return { ok: true, firma: o.firma || '', firmaFecha: o.firmaFecha || '' };
}
/** Firma del cliente (aceptación de las condiciones al dejar el equipo). PNG chico en base64. */
function stGuardarFirma(slug, id, firma) {
  const f = String(firma || '');
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(f) || f.length < 200) throw new Error('La firma no es válida');
  if (f.length > 45000) throw new Error('La firma es muy grande: probá de nuevo');
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const o = stOrden_(id);
    if (o.firma) throw new Error('Esa orden ya está firmada');
    o.firma = f; o.firmaFecha = stAhora_(); o.actualizado = Date.now();
    stEscribir_('ST Ordenes', ST_COLS, o);
    stHistorial_(o.id, o.estado, o.estado, '✍ El cliente firmó la conformidad');
  } finally { candado.releaseLock(); }
  return stDatos(slug);
}

/** Acciones que puede usar un técnico (el resto, solo el dueño). */
const ST_ACCIONES_TECNICO = ['ingresar', 'stDatos', 'stGuardarOrden', 'stEstado', 'stPresupuesto', 'driveEstado', 'driveSubir', 'stSalida', 'stFirma', 'stFirmaVer'];

/* ═════════════ ETAPA 2: presupuesto, cobros (seña y saldo) y entrega con garantía ═════════════ */
function stSumarDias_(fecha, dias) { const d = new Date(fecha + 'T12:00:00'); d.setDate(d.getDate() + Number(dias || 0)); return Utilities.formatDate(d, 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd'); }
function stRedondear_(v) { return Math.round(Number(v) * 100) / 100; }
function stStockParaRepuestos_() {
  try {
    return leerStock().filter(e => Number(e.cantidad) > 0).map(e => ({ id: String(e.id), nombre: [e.marca, e.modelo, e.capacidad_gb ? e.capacidad_gb + 'GB' : '', e.color].filter(Boolean).join(' '),
      precio: Number(e.precio_venta) || 0, cantidad: Number(e.cantidad) || 0, repuesto: e.categoria === 'Repuestos' }))
      .sort((a, b) => (b.repuesto ? 1 : 0) - (a.repuesto ? 1 : 0) || a.nombre.localeCompare(b.nombre)).slice(0, 2000);
  } catch (e) { return []; }
}
function stPagado_(o) { return stRedondear_((o.pagos || []).reduce((s, p) => s + (Number(p.monto) || 0), 0)); }
function stOrden_(id) {
  const o = stLeer_('ST Ordenes', ST_COLS).find(x => x.id === String(id));
  if (!o || !stVisible_(o)) throw new Error('No encontré esa orden');
  return o;
}

/** Presupuesto: mano de obra + repuestos (del stock o sueltos). Lo puede cargar el técnico o el dueño. */
function stGuardarPresupuesto(slug, id, items, nota) {
  if (!Array.isArray(items) || !items.length) throw new Error('Agregá al menos un ítem al presupuesto');
  if (items.length > 30) throw new Error('Demasiados ítems');
  const stock = USUARIO_ACTUAL.rol === 'tecnico' ? [] : stStockParaRepuestos_();
  const limpios = items.map(it => {
    const tipo = it.tipo === 'repuesto' ? 'repuesto' : 'mano';
    const cant = Math.max(1, Math.min(99, Math.round(Number(it.cant) || 1)));
    const precio = stRedondear_(it.precio);
    if (!(precio >= 0) || precio > 1e8) throw new Error('Revisá los precios del presupuesto');
    const desc = limpiarTexto(it.desc).slice(0, 120);
    if (!desc) throw new Error('Cada ítem necesita una descripción');
    const st = tipo === 'repuesto' && it.stockId ? stock.find(x => x.id === String(it.stockId)) : null;
    if (tipo === 'repuesto' && it.stockId && !st) throw new Error('El repuesto "' + desc + '" ya no está en el stock');
    return { tipo: tipo, desc: desc, cant: cant, precio: precio, stockId: st ? st.id : '' };
  });
  const total = stRedondear_(limpios.reduce((s, it) => s + it.cant * it.precio, 0));
  let aviso = null;
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const o = stOrden_(id);
    if (ST_CERRADOS.indexOf(o.estado) >= 0) throw new Error('La orden ya está cerrada');
    o.presupuesto = { items: limpios, total: total, fecha: stAhora_(), por: USUARIO_ACTUAL.nombre, nota: limpiarTexto(nota).slice(0, 300) };
    o.total = total; o.actualizado = Date.now();
    const desde = o.estado;
    if (['Ingresado', 'En diagnóstico'].indexOf(o.estado) >= 0) o.estado = 'Presupuestado';
    stEscribir_('ST Ordenes', ST_COLS, o);
    stHistorial_(o.id, desde, o.estado, 'Presupuesto: $' + total);
    if (desde !== o.estado) aviso = o;
  } finally { candado.releaseLock(); }
  if (aviso) stAvisarCliente_(slug, aviso);
  return stDatos(slug);
}

/** Cobro de una seña o pago parcial (solo el dueño). idPago evita duplicados al reintentar. */
function stCobrar(slug, id, d) {
  if (USUARIO_ACTUAL.rol === 'tecnico') throw new Error('Los cobros los hace el dueño');
  const monto = stRedondear_(d.monto), medio = ST_MEDIOS.indexOf(d.medio) >= 0 ? d.medio : 'Otro';
  if (!(monto > 0) || monto > 1e8) throw new Error('El monto tiene que ser mayor a 0');
  const idPago = /^[\w-]{4,40}$/.test(String(d.idPago || '')) ? String(d.idPago) : Utilities.getUuid().slice(0, 10);
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const o = stOrden_(id);
    if (ST_CERRADOS.indexOf(o.estado) >= 0) throw new Error('La orden ya está cerrada');
    o.pagos = o.pagos || [];
    if (o.pagos.some(p => p.id === idPago)) return stDatos(slug);
    if (o.total > 0 && stPagado_(o) + monto > Number(o.total) + 0.01) throw new Error('Con ese monto se pasa del total del presupuesto');
    o.pagos.push({ id: idPago, fecha: stHoy_(), monto: monto, medio: medio, tipo: 'seña', por: USUARIO_ACTUAL.nombre });
    o.sena = stPagado_(o); o.actualizado = Date.now();
    stEscribir_('ST Ordenes', ST_COLS, o);
    stHistorial_(o.id, o.estado, o.estado, 'Seña $' + monto + ' (' + medio + ')');
  } finally { candado.releaseLock(); }
  return stDatos(slug);
}

/** Entrega: cobra el saldo, cierra la orden, fija la garantía y descuenta los repuestos del stock.
 *  sinReparar = true → "Devuelto sin reparar" (con un cargo de revisión opcional, sin garantía). */
function stEntregar(slug, id, d) {
  if (USUARIO_ACTUAL.rol === 'tecnico') throw new Error('La entrega (con el cobro) la hace el dueño');
  const conf = stConf(slug), sinReparar = d.sinReparar === true;
  const medio = ST_MEDIOS.indexOf(d.medio) >= 0 ? d.medio : 'Efectivo';
  const garantiaDias = sinReparar ? 0 : Math.max(0, Math.min(730, Math.round(Number(d.garantiaDias !== undefined && d.garantiaDias !== '' ? d.garantiaDias : conf.garantiaDias) || 0)));
  const idPago = /^[\w-]{4,40}$/.test(String(d.idPago || '')) ? String(d.idPago) : Utilities.getUuid().slice(0, 10);
  let descontar = [], entregada = null;
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const o = stOrden_(id);
    if (ST_CERRADOS.indexOf(o.estado) >= 0) { if ((o.pagos || []).some(p => p.id === idPago)) return stDatos(slug); throw new Error('La orden ya está cerrada'); }
    o.pagos = o.pagos || [];
    const total = sinReparar ? stRedondear_(d.cargo || 0) : Number(o.total) || 0;
    if (!(total >= 0) || total > 1e8) throw new Error('Cargo inválido');
    const saldo = stRedondear_(total - stPagado_(o));
    const cobro = d.cobro === undefined || d.cobro === '' ? Math.max(0, saldo) : stRedondear_(d.cobro);
    if (!(cobro >= 0)) throw new Error('Cobro inválido');
    if (cobro > 0) o.pagos.push({ id: idPago, fecha: stHoy_(), monto: cobro, medio: medio, tipo: sinReparar ? 'revisión' : 'saldo', por: USUARIO_ACTUAL.nombre });
    const pagado = stPagado_(o), desde = o.estado;
    if (sinReparar) o.total = total;
    o.sena = pagado; o.estado = sinReparar ? 'Devuelto sin reparar' : 'Entregado';
    o.entregado = stHoy_(); o.garantiaDias = garantiaDias; o.venceGarantia = garantiaDias ? stSumarDias_(stHoy_(), garantiaDias) : '';
    o.actualizado = Date.now();
    if (!sinReparar && !o.stockDescontado) {
      descontar = ((o.presupuesto && o.presupuesto.items) || []).filter(it => it.tipo === 'repuesto' && it.stockId);
      if (descontar.length) o.stockDescontado = 'sí';
    }
    stEscribir_('ST Ordenes', ST_COLS, o);
    const debe = stRedondear_(Number(o.total || 0) - pagado);
    entregada = o;
    stHistorial_(o.id, desde, o.estado, (cobro > 0 ? 'Cobró $' + cobro + ' (' + medio + ')' : 'Sin cobro') + (debe > 0 ? ' · queda debiendo $' + debe : '') + (garantiaDias ? ' · garantía ' + garantiaDias + ' días' : '') + (d.nota ? ' · ' + d.nota : ''));
  } finally { candado.releaseLock(); }
  if (entregada) stAvisarCliente_(slug, entregada);
  // fuera del candado de la orden (editarEquipo usa el suyo)
  const avisos = [];
  descontar.forEach(it => {
    try {
      const eq = leerStock().find(e => String(e.id) === it.stockId);
      if (!eq) { avisos.push(it.desc + ': ya no está en el stock'); return; }
      editarEquipo(eq.id, { cantidad: Math.max(0, Number(eq.cantidad) - it.cant) });
    } catch (e) { avisos.push(it.desc + ': ' + e.message); }
  });
  let factura = null, avisoFactura = '';
  if (d.facturar === true && !sinReparar) {
    try { factura = stFacturar(slug, id, { docTipo: d.docTipo, docNro: d.docNro }).factura; }
    catch (e) { avisoFactura = 'El equipo se entregó, pero la factura no salió: ' + e.message; }
  }
  return Object.assign(stDatos(slug), { avisosStock: avisos, factura: factura, avisoFactura: avisoFactura });
}

/** Caja del servicio técnico: lo cobrado en un rango de fechas, por medio de pago (solo dueño). */
function stCaja(desde, hasta) {
  if (USUARIO_ACTUAL.rol === 'tecnico' || USUARIO_ACTUAL.rol === 'empleado') throw new Error('Solo el dueño ve la caja');
  const ok = f => /^\d{4}-\d{2}-\d{2}$/.test(String(f || ''));
  const d = ok(desde) ? desde : stHoy_(), h = ok(hasta) ? hasta : d;
  const movs = [];
  stLeer_('ST Ordenes', ST_COLS).forEach(o => (o.pagos || []).forEach(p => { if (p.fecha >= d && p.fecha <= h) movs.push({ fecha: p.fecha, numero: o.numero, cliente: o.cliente, equipo: o.marca + ' ' + o.modelo, monto: Number(p.monto), medio: p.medio, tipo: p.tipo }); }));
  const porMedio = {}; movs.forEach(m => { porMedio[m.medio] = stRedondear_((porMedio[m.medio] || 0) + m.monto); });
  const deben = stLeer_('ST Ordenes', ST_COLS).filter(o => Number(o.total) > 0 && stRedondear_(Number(o.total) - stPagado_(o)) > 0 && o.estado !== 'Rechazado')
    .map(o => ({ numero: o.numero, cliente: o.cliente, estado: o.estado, total: Number(o.total), pagado: stPagado_(o), saldo: stRedondear_(Number(o.total) - stPagado_(o)) }));
  return { ok: true, desde: d, hasta: h, movimientos: movs.sort((a, b) => a.fecha < b.fecha ? 1 : -1), porMedio: porMedio, total: stRedondear_(movs.reduce((s, m) => s + m.monto, 0)), saldos: deben };
}


/* ═════════════ ETAPA 2b: FACTURA ELECTRÓNICA ARCA (usa Arca.gs, el mismo de Kioscos e Indumentaria) ═════════════
 * Configuración de cada negocio en el Baúl (arca_tec_<slug>). La clave privada nunca vuelve al navegador. */
function stArcaConf_(slug) { try { return JSON.parse(baulLeer('arca_tec_' + slug) || 'null'); } catch (e) { return null; } }
function stArcaGuardar(slug, d) {
  if (USUARIO_ACTUAL.rol === 'tecnico' || USUARIO_ACTUAL.rol === 'empleado') throw new Error('Solo el dueño configura la factura');
  const anterior = stArcaConf_(slug) || {};
  const conf = arcaValidarConf(d || {}, anterior);
  if (d.clave && d.clave !== anterior.clave) conf.cert = d.cert || '';   // pedido nuevo: el certificado viejo ya no sirve
  baulGuardar('arca_tec_' + slug, JSON.stringify(conf));
  return arcaConfPublica(conf);
}
function stArcaProbar(slug) {
  const conf = stArcaConf_(slug);
  if (!conf || !conf.cert || !conf.clave) throw new Error('Primero configurá la factura electrónica');
  return arcaProbar(conf, PropertiesService.getScriptProperties());
}
/** Factura lo que pagó el cliente por la orden (consumidor final, DNI o CUIT). No se emite dos veces. */
function stFacturar(slug, id, d) {
  if (USUARIO_ACTUAL.rol === 'tecnico') throw new Error('La factura la hace el dueño');
  const conf = stArcaConf_(slug);
  if (!conf || !conf.cert || !conf.clave) throw new Error('Primero configurá la factura electrónica en Servicio técnico › Ajustes');
  const o = stOrden_(id);
  if (o.factura && o.factura.cae) return { ok: true, yaEmitida: true, factura: o.factura, datos: stDatos(slug) };
  const total = stPagado_(o) || Number(o.total) || 0;
  if (!(total > 0)) throw new Error('La orden no tiene nada cobrado para facturar');
  const nro = String((d && d.docNro) || '').replace(/\D/g, '');
  const docTipo = !nro ? 99 : nro.length === 11 ? 80 : 96;
  const f = arcaFacturar(conf, PropertiesService.getScriptProperties(), { total: total, fecha: stHoy_(), docTipo: docTipo, docNro: nro });
  const reg = { letra: f.letra, tipo: f.tipo, puntoVenta: f.puntoVenta, numero: f.numero, cae: f.cae, venceCae: f.venceCae, fecha: f.fecha, total: f.total, neto: f.neto, iva: f.iva,
    docTipo: f.docTipo, docNro: f.docNro, qr: f.qr, ambiente: conf.produccion ? 'Producción' : 'Pruebas' };
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try {
    const x = stOrden_(id); x.factura = reg; x.facturaId = reg.letra + ' ' + String(reg.puntoVenta).padStart(4, '0') + '-' + String(reg.numero).padStart(8, '0'); x.actualizado = Date.now();
    stEscribir_('ST Ordenes', ST_COLS, x);
    stHistorial_(x.id, x.estado, x.estado, 'Factura ' + x.facturaId + ' (CAE ' + reg.cae + ')');
  } finally { candado.releaseLock(); }
  return { ok: true, factura: reg, datos: stDatos(slug) };
}
/** Nota de crédito que anula la factura de la orden. */
function stNotaCredito(slug, id) {
  if (USUARIO_ACTUAL.rol === 'tecnico' || USUARIO_ACTUAL.rol === 'empleado') throw new Error('La nota de crédito la hace el dueño');
  const conf = stArcaConf_(slug);
  if (!conf || !conf.cert || !conf.clave) throw new Error('La factura electrónica no está configurada');
  const o = stOrden_(id);
  if (!o.factura || !o.factura.cae) throw new Error('Esa orden no tiene factura');
  if (o.notaCredito && o.notaCredito.cae) return { ok: true, yaEmitida: true, factura: o.notaCredito, datos: stDatos(slug) };
  const f = o.factura;
  const r = arcaFacturar(conf, PropertiesService.getScriptProperties(), { total: Number(f.total), fecha: stHoy_(), docTipo: Number(f.docTipo) || 99, docNro: f.docNro,
    asociado: { tipo: Number(f.tipo), puntoVenta: f.puntoVenta, numero: f.numero, fecha: String(f.fecha).slice(0, 10) } });
  const reg = { letra: r.letra, tipo: r.tipo, puntoVenta: r.puntoVenta, numero: r.numero, cae: r.cae, venceCae: r.venceCae, fecha: r.fecha, total: r.total, neto: r.neto, iva: r.iva,
    docTipo: r.docTipo, docNro: r.docNro, qr: r.qr, ambiente: conf.produccion ? 'Producción' : 'Pruebas' };
  const candado = LockService.getScriptLock(); candado.waitLock(20000);
  try { const x = stOrden_(id); x.notaCredito = reg; x.actualizado = Date.now(); stEscribir_('ST Ordenes', ST_COLS, x); stHistorial_(x.id, x.estado, x.estado, 'Nota de crédito ' + reg.letra + ' ' + reg.numero); }
  finally { candado.releaseLock(); }
  return { ok: true, factura: reg, datos: stDatos(slug) };
}

/* ═════════════ ETAPA 3: CONSULTA PÚBLICA DEL ESTADO (sin clave) ═════════════
 * Página /telefonos/orden.html?n=<negocio>&t=<token>  (o número de orden + últimos 4 del teléfono).
 * Límites: 5 intentos fallidos por orden → 1 h; 300 consultas por negocio por hora. Muestra solo lo del equipo
 * (nunca DNI, nombre completo, IMEI entero ni notas internas). Con el token el cliente puede aprobar o rechazar el presupuesto. */
const ST_CONSULTA_MAX_FALLOS = 5, ST_CONSULTA_POR_HORA = 300;
function stConsultaContar_(clave, max, seg) {
  const cache = CacheService.getScriptCache(), n = Number(cache.get(clave) || 0);
  if (n >= max) return false;
  cache.put(clave, String(n + 1), seg); return true;
}
function stConsultaBuscar_(slug, p) {
  const ordenes = stLeer_('ST Ordenes', ST_COLS);
  const token = String(p.t || '').replace(/[^a-f0-9]/gi, '').slice(0, 40);
  if (token) {
    if (token.length < 24) return null;
    return ordenes.find(o => String(o.token) === token) || null;
  }
  const numero = Math.round(Number(String(p.orden || '').replace(/\D/g, '')));
  const ult4 = String(p.tel || '').replace(/\D/g, '').slice(-4);
  if (!(numero > 0) || ult4.length !== 4) throw new Error('Escribí el número de orden y los últimos 4 números de tu teléfono');
  const claveFallos = 'stcf_' + slug + '_' + numero, cache = CacheService.getScriptCache();
  if (Number(cache.get(claveFallos) || 0) >= ST_CONSULTA_MAX_FALLOS) throw new Error('Demasiados intentos con esa orden. Probá de nuevo en una hora.');
  const o = ordenes.find(x => Number(x.numero) === numero && String(x.telefono).replace(/\D/g, '').slice(-4) === ult4);
  if (!o) { cache.put(claveFallos, String(Number(cache.get(claveFallos) || 0) + 1), 3600); return null; }
  return o;
}
function stConsultaVista_(slug, o) {
  const conf = stConf(slug), c = leerConfig(), t = tiendaPublica(c);
  const pagos = stPagado_(o), p = o.presupuesto;
  return {
    negocio: { nombre: t.nombre, logo: t.logo, whatsapp: t.whatsapp, direccion: conf.domicilio || t.direccion, horario: t.horario, colorPrincipal: t.colorPrincipal, plazoRetiroDias: conf.plazoRetiroDias },
    orden: { numero: o.numero, fecha: o.fecha, cliente: String(o.cliente || '').split(' ')[0], equipo: o.tipo + ' ' + o.marca + ' ' + o.modelo, imei: o.imei ? '…' + String(o.imei).slice(-4) : '',
      falla: o.falla, estado: o.estado, fechaEstimada: o.fechaEstimada, listoDesde: o.listoDesde, entregado: o.entregado, venceGarantia: o.venceGarantia,
      presupuesto: p && p.items ? { items: p.items.map(i => ({ desc: i.desc, cant: i.cant, importe: stRedondear_(i.cant * i.precio) })), total: p.total, nota: p.nota } : null,
      pagado: pagos, saldo: stRedondear_(Math.max(0, Number(o.total || 0) - pagos)), puedeAprobar: o.estado === 'Presupuestado' },
    historial: stLeer_('ST Historial', ST_HIST_COLS).filter(h => h.orden === o.id && h.hacia !== h.desde).map(h => ({ fecha: h.fecha, estado: h.hacia }))
  };
}
/** Tope de consultas por hora del negocio (cuenta también las que salen de la cache). */
function stConsultaTope_(slug) {
  if (!stConsultaContar_('stch_' + slug + '_' + Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyyMMddHH'), ST_CONSULTA_POR_HORA, 3600))
    throw new Error('Hay muchas consultas en este momento. Probá en un rato.');
}
/** Orden bloqueada por intentos fallidos (vale también para lo que sale de la cache). */
function stConsultaBloqueada_(slug, p) {
  const numero = Math.round(Number(String(p.orden || '').replace(/\D/g, '')));
  if (numero > 0 && Number(CacheService.getScriptCache().get('stcf_' + slug + '_' + numero) || 0) >= ST_CONSULTA_MAX_FALLOS)
    throw new Error('Demasiados intentos con esa orden. Probá de nuevo en una hora.');
}
/** Clave de cache de una consulta: solo con datos completos (token, o número + últimos 4 del teléfono). */
function stConsultaClaveCache_(slug, p) {
  if (p.accion !== 'stConsulta') return '';
  const token = String(p.t || '').replace(/[^a-f0-9]/gi, '').slice(0, 40);
  const numero = Math.round(Number(String(p.orden || '').replace(/\D/g, '')));
  const ult4 = String(p.tel || '').replace(/\D/g, '').slice(-4);
  const datos = token.length >= 24 ? 't:' + token : (numero > 0 && ult4.length === 4 ? 'n:' + numero + '|' + ult4 : '');
  return datos ? cacheClave_('tec_' + slug, ['stConsulta', datos]) : '';
}
/** Entrada pública: { accion:'stConsulta', negocio, t } o { negocio, orden, tel }; { accion:'stConsultaResponder', t, respuesta:'aprobar'|'rechazar' }. */
function stConsultaPublica(n, p) {
  stConsultaTope_(n.slug);
  const o = stConsultaBuscar_(n.slug, p);
  if (!o) throw new Error('No encontramos esa orden. Revisá el número y los últimos 4 de tu teléfono.');
  if (p.accion === 'stConsultaResponder') {
    if (!p.t) throw new Error('Para responder usá el link que te mandamos por WhatsApp');
    const resp = p.respuesta === 'aprobar' ? 'Aprobado' : p.respuesta === 'rechazar' ? 'Rechazado' : '';
    if (!resp) throw new Error('Respuesta inválida');
    const candado = LockService.getScriptLock(); candado.waitLock(20000);
    try {
      USUARIO_ACTUAL = { rol: 'cliente', id: '', nombre: 'Cliente (desde la consulta)' };
      const x = stLeer_('ST Ordenes', ST_COLS).find(y => y.id === o.id);
      if (x.estado !== 'Presupuestado') throw new Error('Este presupuesto ya fue respondido');
      x.estado = resp; x.actualizado = Date.now(); stEscribir_('ST Ordenes', ST_COLS, x);
      stHistorial_(x.id, 'Presupuestado', resp, (resp === 'Aprobado' ? 'El cliente aprobó el presupuesto' : 'El cliente rechazó el presupuesto') + ' desde la consulta');
      return Object.assign({ ok: true, respondido: resp }, stConsultaVista_(n.slug, x));
    } finally { candado.releaseLock(); }
  }
  const vista = Object.assign({ ok: true }, stConsultaVista_(n.slug, o));
  const clave = stConsultaClaveCache_(n.slug, p);   // solo se guarda una consulta que salió bien
  if (clave) cacheGuardar_(clave, vista, CACHE_LECT_SEG);
  return vista;
}


/* ═════════════ DEMO: órdenes de ejemplo (las llama restaurarDemo cada noche) ═════════════
 * Técnico de prueba: Lean, clave tecnico1234. Todo es ficticio. */
function stSembrarDemo(slug, claveNegocioGuardada) {
  USUARIO_ACTUAL = { rol: 'dueno', id: '', nombre: 'Dueño' };
  ['ST Ordenes', 'ST Historial', 'Clientes'].forEach(n => { const h = libro().getSheetByName(n); if (h && h.getLastRow() > 1) h.deleteRows(2, h.getLastRow() - 1); });
  stGuardarConf(slug, { domicilio: 'Av. Siempreviva 742, CABA (local de ejemplo)', caba: true, garantiaDias: 90, plazoRetiroDias: 90,
    condiciones: 'Presupuesto sin cargo. Garantía de 90 días sobre la reparación realizada; no cubre golpes, humedad ni intervención de terceros. Pasados 90 días desde el aviso, el equipo se considera abandonado.' });
  const tecs = stGuardarTecnicos(slug, [{ nombre: 'Lean', clave: 'tecnico1234' }, { nombre: 'Sofi', clave: 'tecnico5678' }, { nombre: 'Caro', clave: 'empleado1234', rol: 'empleado' }], claveNegocioGuardada).tecnicos;
  // IMEI de ejemplo con dígito verificador válido
  const imei = base => { const d = String(base).slice(0, 14).split('').map(Number); let s = 0; d.forEach((x, i) => { let v = i % 2 ? x * 2 : x; if (v > 9) v -= 9; s += v; }); return base.slice(0, 14) + ((10 - s % 10) % 10); };
  const ord = (o) => { const r = stGuardarOrden(slug, o); return r.ordenes.find(x => x.cliente === o.cliente); };
  const M = (desc, precio) => ({ tipo: 'mano', desc: desc, cant: 1, precio: precio }), R = (desc, precio) => ({ tipo: 'repuesto', desc: desc, cant: 1, precio: precio });
  const datos = [
    { c: { cliente: 'Carla Méndez', telefono: '11 5555-0101', dni: '30111222', tipo: 'Celular', marca: 'Samsung', modelo: 'Galaxy A54', imei: imei('35467811223344'), falla: 'Pantalla rota, no responde el táctil', accesorios: ['Funda'], estadoFisico: ['Pantalla rota'], tecnicoId: tecs[0].id, consultaEnacom: true },
      pres: [M('Cambio de módulo', 25000), R('Módulo A54 original', 68000)], estados: ['Aprobado', 'En reparación'], sena: 40000 },
    { c: { cliente: 'Martín Ruiz', telefono: '11 5555-0102', dni: '28999888', tipo: 'Celular', marca: 'Apple', modelo: 'iPhone 12', imei: imei('35302711998877'), falla: 'La batería dura poco', estadoFisico: ['Rayas'], tecnicoId: tecs[1].id, consultaEnacom: true },
      pres: [M('Cambio de batería', 18000), R('Batería iPhone 12', 42000)] },
    { c: { cliente: 'Lucía Fernández', telefono: '11 5555-0103', dni: '35444555', tipo: 'Celular', marca: 'Motorola', modelo: 'Moto G84', imei: imei('35899022334455'), falla: 'No carga', accesorios: ['Cargador'], tecnicoId: tecs[0].id },
      pres: [M('Cambio de pin de carga', 22000)], estados: ['Aprobado', 'En reparación', 'Listo para retirar'], sena: 10000 },
    { c: { cliente: 'Diego Paz', telefono: '11 5555-0104', dni: '25666777', tipo: 'Notebook', marca: 'Lenovo', modelo: 'IdeaPad 3', sinImei: true, serie: 'PF3ABCDE', falla: 'Muy lenta, se apaga sola', accesorios: ['Cargador'], tecnicoId: tecs[1].id } },
    { c: { cliente: 'Ana Gómez', telefono: '11 5555-0105', dni: '32111000', tipo: 'Celular', marca: 'Xiaomi', modelo: 'Redmi Note 12', imei: imei('86412305556677'), falla: 'Se mojó', estadoFisico: ['Humedad'], tecnicoId: tecs[0].id, consultaEnacom: true, registroAgc: true },
      pres: [M('Limpieza por humedad', 15000)], estados: ['Aprobado', 'En reparación', 'Listo para retirar'], entregar: true },
    { c: { cliente: 'Pablo Ortiz', telefono: '11 5555-0106', dni: '27333444', tipo: 'Tablet', marca: 'Samsung', modelo: 'Galaxy Tab A8', imei: imei('35211099887766'), falla: 'Vidrio astillado', tecnicoId: tecs[1].id } }
  ];
  const creadas = datos.map(x => {
    const o = ord(x.c);
    if (x.pres) stGuardarPresupuesto(slug, o.id, x.pres, '');
    (x.estados || []).forEach(e => stCambiarEstado(slug, o.id, e, '', ''));
    if (x.sena) stCobrar(slug, o.id, { monto: x.sena, medio: 'Efectivo' });
    if (x.entregar) stEntregar(slug, o.id, { medio: 'Mercado Pago' });
    return o;
  });
  // fechas variadas para que el tablero, la alerta de sin retirar y los reportes tengan sentido
  const hoy = stHoy_(), dias = [-6, -2, -40, -1, -12, 0], ordenes = stLeer_('ST Ordenes', ST_COLS);
  ordenes.forEach(o => {
    const k = creadas.findIndex(c => c.id === o.id); if (k < 0) return;
    o.fecha = stSumarDias_(hoy, dias[k]);
    if (o.estado === 'Listo para retirar') o.listoDesde = stSumarDias_(hoy, dias[k] + 3);
    if (o.estado === 'Entregado') { o.entregado = stSumarDias_(hoy, dias[k] + 4); o.venceGarantia = stSumarDias_(o.entregado, 90); (o.pagos || []).forEach(p => { p.fecha = o.entregado; }); }
    stEscribir_('ST Ordenes', ST_COLS, o);
  });
  return creadas.length;
}

/** Ejecutar una vez desde el editor para autorizar el envío de mails a los clientes (avisos de estado). */
function autorizarMails() {
  Logger.log('Mails disponibles hoy: ' + MailApp.getRemainingDailyQuota());
}
