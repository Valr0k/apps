/* ═════════ Medición de rapidez (solo se corre a mano desde el editor; no está expuesta en la web) ═════════
 * Llama a doPost como lo haría la página y anota cuánto tarda el servidor en cada acción.
 * La sesión de medición se arma acá adentro: no usa ni muestra ninguna clave. */
function medirUna_(nombre, cuerpo, veces) {
  const ms = []; let ok = null, error = '', bytes = 0;
  for (let i = 0; i < (veces || 3); i++) {
    const t0 = Date.now();
    const out = doPost({ postData: { contents: JSON.stringify(cuerpo) }, parameter: {} });
    ms.push(Date.now() - t0);
    const txt = out.getContent(); bytes = txt.length;
    try { const j = JSON.parse(txt); ok = j.ok; error = j.error || ''; } catch (e) { ok = '?'; }
  }
  return { accion: nombre, ok: ok, error: String(error).slice(0, 80), ms: ms, kb: Math.round(bytes / 1024) };
}
function imprimirMedicion_(app, filas) {
  console.log('MEDICION ' + app + ' ' + JSON.stringify(filas));
  return filas;
}
function medirRendimiento() {
  // Demo (se restaura cada noche): sesión interna de administración, sin clave
  abrirKiosco(CODIGO_DEMO);
  const s = ingresar({ rol: 'admin', nombre: 'Medición' }, '');
  const c = function (accion, extra) { return Object.assign({ accion: accion, kiosco: CODIGO_DEMO, sesion: s.sesion, equipo: '' }, extra || {}); };
  const filas = [];
  ['datosVenta', 'misVentas', 'resumenCaja', 'saldosFiado', 'listarTodo', 'leerConfiguracion', 'catalogoBase', 'estadoArchivo', 'driveEstado'].forEach(function (a) { filas.push(medirUna_(a, c(a))); });
  const hoy = Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd');
  filas.push(medirUna_('ventasDelMes', c('ventasDelMes', { mes: hoy.slice(0, 7) })));
  filas.push(medirUna_('ventasPorDia (30 días)', c('ventasPorDia', { desde: Utilities.formatDate(new Date(Date.now() - 29 * 864e5), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd'), hasta: hoy })));
  filas.push(medirUna_('datosPublicos (público)', { accion: 'datosPublicos', kiosco: CODIGO_DEMO }));
  // Una venta en la demo con el primer producto con stock
  try {
    const dv = JSON.parse(doPost({ postData: { contents: JSON.stringify(c('datosVenta')) } }).getContent()).datos;
    const p = (dv.productos || []).find(function (x) { return Number(x.stock) > 0 && Number(x.precio) > 0; }) || (dv.productos || []).find(function (x) { return Number(x.precio) > 0; });
    if (p) filas.push(medirUna_('registrarVenta (escribe)', c('registrarVenta', { datos: { ticket: 'MED-' + Date.now(), medio: 'Efectivo', items: [{ producto: p.nombre, categoria: p.categoria, cantidad: 1, precio: Number(p.precio) }] } }), 1));
  } catch (e) { filas.push({ accion: 'registrarVenta', ok: false, error: String(e) }); }
  borrarSesion(s.sesion);
  return imprimirMedicion_('KIOSCOS', filas);
}
