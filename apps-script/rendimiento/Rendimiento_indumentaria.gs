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
  // Tu negocio (One Touch, sin slug): pase interno, solo lecturas
  const claveDueno = PropertiesService.getScriptProperties().getProperty('CLAVE_DUENO') || '';
  const pase = crearPase('', 'dueno' + hashClave(claveDueno, 'dueno'));
  const filas = [];
  filas.push(medirUna_('leer (todo)', { accion: 'leer', clave: pase }));
  filas.push(medirUna_('tiendanubeEstado', { accion: 'tiendanubeEstado', clave: pase }));
  filas.push(medirUna_('driveEstado', { accion: 'driveEstado', clave: pase }));
  filas.push(medirUna_('marca (público)', { accion: 'marca' }));
  filas.push(medirUna_('catalogo (público)', { accion: 'catalogo' }));
  return imprimirMedicion_('INDUMENTARIA', filas);
}
