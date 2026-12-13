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
  'ordenOriginal', 'garantia', 'facturaId', 'registroAgc', 'consultaEnacom', 'notas', 'creado', 'actualizado', 'listoDesde'];
const ST_JSON = ['accesorios', 'estadoFisico', 'fotos', 'presupuesto'];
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
    condiciones: String(c.condiciones || 'El equipo se retira con este comprobante. Pasados los días de plazo sin retirar, el local no se responsabiliza por el equipo. La garantía cubre solo la reparación realizada.')
  };
}
function stGuardarConf(slug, d) {
  const c = stConf(slug);
  if (d.domicilio !== undefined) c.domicilio = limpiarTexto(d.domicilio).slice(0, 160);
  if (d.caba !== undefined) c.caba = d.caba === true;
  if (d.garantiaDias !== undefined) c.garantiaDias = Math.max(0, Math.min(730, Math.round(Number(d.garantiaDias) || 0)));
  if (d.plazoRetiroDias !== undefined) c.plazoRetiroDias = Math.max(1, Math.min(365, Math.round(Number(d.plazoRetiroDias) || 90)));
  if (d.condiciones !== undefined) c.condiciones = String(d.condiciones || '').replace(/\s+\n/g, '\n').trim().slice(0, 1200);
  baulGuardar('ST_CONF_' + slug, JSON.stringify(c));
  return c;
}
function stTecnicos_(slug) {
  try { return (JSON.parse(baulLeer('ST_TEC_' + slug) || '[]') || []).filter(t => t && t.id && t.hash); } catch (e) { return []; }
}
/** Lista para la pantalla: nunca devuelve las claves. */
function stTecnicosPublicos(slug) { return stTecnicos_(slug).map(t => ({ id: t.id, nombre: t.nombre })); }
/** Guarda la lista de técnicos. Cada uno: { id?, nombre, clave? } (clave vacía = no se cambia). */
function stGuardarTecnicos(slug, lista, claveNegocioGuardada) {
  if (!Array.isArray(lista) || lista.length > 30) throw new Error('Lista de técnicos inválida');
  const actuales = stTecnicos_(slug);
  const nuevos = lista.map((t, i) => {
    const nombre = limpiarTexto(t.nombre).slice(0, 40);
    if (!nombre) throw new Error('Falta el nombre del técnico ' + (i + 1));
    const previo = actuales.find(x => t.id && x.id === String(t.id));
    if (!t.clave && previo) return { id: previo.id, nombre: nombre, hash: previo.hash };
    if (!t.clave) throw new Error('Falta la clave de ' + nombre);
    if (String(t.clave).length < 8) throw new Error('La clave de ' + nombre + ' tiene que tener al menos 8 caracteres');
    if (claveCoincide(String(t.clave), claveNegocioGuardada)) throw new Error('La clave de ' + nombre + ' no puede ser igual a la del negocio');
    return { id: (previo && previo.id) || Utilities.getUuid().slice(0, 8), nombre: nombre, hash: hashGuardar(String(t.clave)), _plano: String(t.clave) };
  });
  // dos técnicos no pueden tener la misma clave (la clave identifica a cada uno)
  nuevos.forEach((t, i) => {
    if (!t._plano) return;
    nuevos.forEach((o, j) => { if (i !== j && (o._plano ? o._plano === t._plano : claveCoincide(t._plano, o.hash))) throw new Error('Dos técnicos no pueden tener la misma clave'); });
  });
  baulGuardar('ST_TEC_' + slug, JSON.stringify(nuevos.map(t => ({ id: t.id, nombre: t.nombre, hash: t.hash }))));
  return stTecnicosPublicos(slug);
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
  if (USUARIO_ACTUAL.rol === 'tecnico') { delete x.sena; }   // el técnico no ve la plata cobrada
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
    tecnicos: stTecnicosPublicos(slug), conf: stConf(slug),
    estados: ST_ESTADOS, tipos: ST_TIPOS, accesorios: ST_ACCESORIOS, fisico: ST_FISICO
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
      clienteId: clienteId, cliente: cliente, telefono: telefono, dni: dni, tipo: tipo,
      marca: limpiarTexto(d.marca).slice(0, 40), modelo: limpiarTexto(d.modelo).slice(0, 60), color: limpiarTexto(d.color).slice(0, 30),
      imei: sinImei ? '' : imei, sinImei: sinImei ? 'sí' : '', serie: limpiarTexto(d.serie).slice(0, 40),
      falla: limpiarTexto(d.falla).slice(0, 400),
      accesorios: (Array.isArray(d.accesorios) ? d.accesorios : []).filter(a => ST_ACCESORIOS.indexOf(a) >= 0),
      estadoFisico: (Array.isArray(d.estadoFisico) ? d.estadoFisico : []).filter(a => ST_FISICO.indexOf(a) >= 0),
      fotos: (Array.isArray(d.fotos) ? d.fotos : o.fotos || []).filter(u => /^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+$/.test(String(u))).slice(0, 8),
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
  stEscribir_('ST Historial', ST_HIST_COLS, { orden: orden, fecha: stAhora_(), usuario: USUARIO_ACTUAL.nombre + (USUARIO_ACTUAL.rol === 'tecnico' ? ' (técnico)' : ''), desde: desde, hacia: hacia, nota: limpiarTexto(nota).slice(0, 300) });
}

/* ───────── cambio de estado ───────── */
function stCambiarEstado(slug, id, estado, nota, idCambio) {
  if (ST_ESTADOS.indexOf(estado) < 0) throw new Error('Estado inválido');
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
    stEscribir_('ST Ordenes', ST_COLS, o);
    stHistorial_(o.id, desde, estado, (nota || '') + (idCambio ? ' #' + idCambio : ''));
  } finally { candado.releaseLock(); }
  return stDatos(slug);
}

/** Acciones que puede usar un técnico (el resto, solo el dueño). */
const ST_ACCIONES_TECNICO = ['ingresar', 'stDatos', 'stGuardarOrden', 'stEstado', 'driveEstado', 'driveSubir'];
