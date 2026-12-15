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
  const n = leerNegocios().find(function (x) { return x.slug === SLUG_DEMO; });
  const pase = crearPase(n.slug, n.clave_hash);
  const c = function (accion, extra) { return Object.assign({ accion: accion, negocio: n.slug, clave: pase }, extra || {}); };
  const filas = [];
  ['stock', 'config', 'cuentas', 'stDatos', 'stCaja', 'stConf', 'tiendanubeEstado', 'driveEstado'].forEach(function (a) { filas.push(medirUna_(a, c(a))); });
  // Públicos
  const tg = []; for (let i = 0; i < 3; i++) { const t0 = Date.now(); doGet({ parameter: { accion: 'catalogo', n: n.slug } }); tg.push(Date.now() - t0); }
  filas.push({ accion: 'catalogo (público)', ok: true, ms: tg });
  filas.push(medirUna_('stConsulta (público)', { accion: 'stConsulta', negocio: n.slug, orden: '1', tel: '0101' }));
  // Escritura en la demo (se restaura cada noche): una orden nueva y su cambio de estado
  filas.push(medirUna_('stGuardarOrden (escribe)', c('stGuardarOrden', { datos: { cliente: 'Medición de rapidez', telefono: '1100000000', dni: '30111222', tipo: 'Celular', imei: '356938035643809', marca: 'Samsung', modelo: 'A10', falla: 'Prueba de rapidez (se borra con la demo)' } }), 1));
  return imprimirMedicion_('TECNOLOGIA', filas);
}
