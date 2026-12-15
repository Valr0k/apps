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
  // Sesión interna del panel que dura 10 minutos y se borra al terminar
  const token = 'medicion' + Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('ses_' + token, '1', 600);
  const filas = [];
  ['resumen', 'clientes', 'pagos', 'config', 'marketing', 'equipoAdmin', 'comisionesConf', 'promos'].forEach(function (a) { filas.push(medirUna_(a, { accion: a, token: token })); });
  filas.push(medirUna_('comisiones', { accion: 'comisiones', token: token, mes: Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM') }));
  filas.push(medirUna_('preciosPublicos (público)', { accion: 'preciosPublicos' }));
  CacheService.getScriptCache().remove('ses_' + token);
  return imprimirMedicion_('PANEL', filas);
}

/** Revisa que TURNSTILE_SECRET y REBILL_API_KEY sean válidas sin mostrarlas ni tocar pagos.
 *  Turnstile: se manda un token inventado; si la clave es buena Cloudflare rechaza solo el token.
 *  Rebill: consulta de solo lectura (lista de 1 pago); 200 = clave aceptada, 401/403 = clave rechazada. */
function verificarClaves() {
  const p = PropertiesService.getScriptProperties();
  const out = ['VERIFICAR CLAVES'];
  const ts = p.getProperty('TURNSTILE_SECRET') || '';
  if (!ts) out.push('Turnstile falta');
  else {
    const r = UrlFetchApp.fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'post', muteHttpExceptions: true, payload: { secret: ts, response: 'token-de-prueba' } });
    let d = {}; try { d = JSON.parse(r.getContentText()); } catch (e) {}
    const c = (d['error-codes'] || []).join(' ');
    out.push('Turnstile ' + (/invalid-input-secret|missing-input-secret/.test(c) ? 'CLAVE RECHAZADA' : /invalid-input-response/.test(c) ? 'clave OK' : 'respuesta rara ' + r.getResponseCode() + ' ' + c) + (ts !== ts.trim() ? ' (tiene espacios)' : ''));
  }
  const rk = p.getProperty('REBILL_API_KEY') || '';
  if (!rk) out.push('Rebill falta');
  else {
    const pruebas = ['/payments' + String.fromCharCode(63) + 'limit' + String.fromCharCode(61) + '1', '/payments/pay_verificacion0000'];
    pruebas.forEach((ruta, i) => {
      const r = UrlFetchApp.fetch('https://api.rebill.com/v3' + ruta, { headers: { 'x-api-key': rk.trim() }, muteHttpExceptions: true });
      out.push('Rebill ' + (i ? 'pago inexistente' : 'lista') + ' codigo ' + r.getResponseCode());
    });
    out.push('Rebill empieza con sk ' + (rk.trim().indexOf('sk_') === 0) + (rk !== rk.trim() ? ' (tiene espacios)' : ''));
  }
  Logger.log(out.join(' | '));
}
