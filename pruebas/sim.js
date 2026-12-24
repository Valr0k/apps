// Simulador de Apps Script para probar Panel.gs sin Google (planilla, caché, propiedades, mail, fetch)
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');
function crear(rutaGs) {
  const hojas = {}, props = {}, cache = {}, mails = [], fetches = [];
  let reloj = Date.now();
  class Hoja {
    constructor(n) { this.n = n; this.c = []; }
    getLastRow() { return this.c.length; }
    getLastColumn() { return (this.c[0] || []).length; }
    getDataRange() { const h = this; return { getValues: () => h.c.map(f => f.slice()) }; }
    appendRow(f) { this.c.push(f.map(String)); }
    getRange(r, col, nr, nc) {
      const h = this;
      if (typeof r === 'string') return { setNumberFormat() { return this; } };
      return {
        setValues(vs) { vs.forEach((f, i) => { while (h.c.length < r + i) h.c.push([]); h.c[r - 1 + i] = f.map(String); }); return this; },
        setFontWeight() { return this; },
        setValue(v) { while (h.c.length < r) h.c.push([]); h.c[r - 1][col - 1] = String(v); return this; },
        getValue() { return (h.c[r - 1] || [])[col - 1] || ''; },
        getValues() { const out = []; for (let i = 0; i < (nr || 1); i++) out.push((h.c[r - 1 + i] || []).slice(col - 1, col - 1 + (nc || 1))); return out; }
      };
    }
    setFrozenRows() {}
    deleteRow(n) { this.c.splice(n - 1, 1); }
  }
  const hex = b => Array.from(b).map(x => (x > 127 ? x - 256 : x));
  const ctx = {
    console,
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => hojas[n] || null, insertSheet: n => (hojas[n] = new Hoja(n)) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({
      get: k => (cache[k] && cache[k].hasta > reloj ? cache[k].v : null),
      put: (k, v, s) => { cache[k] = { v: String(v), hasta: reloj + (s || 600) * 1000 }; },
      remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (a, s) => hex(crypto.createHash('sha256').update(s, 'utf8').digest()),
      computeHmacSha256Signature: (s, k) => { const B = v => Array.isArray(v) ? Buffer.from(v.map(x => x & 255)) : Buffer.from(String(v), 'utf8'); return hex(crypto.createHmac('sha256', B(k)).update(B(s)).digest()); },
      newBlob: b => ({ getBytes: () => hex(Buffer.from(String(b), 'utf8')), getDataAsString: () => Buffer.from(b.map ? b.map(x => x & 255) : b).toString('utf8') }),
      base64EncodeWebSafe: s => Buffer.from(String(s), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: s => hex(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
      formatDate: (d, tz, f) => { const x = new Date(d.getTime() - 3 * 3600e3).toISOString(); return f === 'yyyy-MM-dd' ? x.slice(0, 10) : x.slice(0, 10) + ' ' + x.slice(11, 16); },
      sleep: () => {}
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'ventas.apps@gmail.com' }) },
    MailApp: { sendEmail: o => mails.push(o), getRemainingDailyQuota: () => 95 },
    GmailApp: { sendEmail: (to, subject, body, o) => mails.push(Object.assign({ to, subject, body }, o)), getAliases: () => [] },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/HUB/exec' }), getProjectTriggers: () => [], deleteTrigger() {},
      newTrigger: () => ({ timeBased: () => ({ everyHours: () => ({ create() {} }) }) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
    HtmlService: { createHtmlOutput: h => ({ h }) },
    UrlFetchApp: { fetch: (u, o) => { fetches.push({ u, o }); const r = ctx.__respuestaApp || { ok: true, acceso: 'https://app.ejemplo/' + 'x' }; return { getContentText: () => JSON.stringify(r), getResponseCode: () => 200 }; } },
    Logger: { log() {} }
  };
  ctx.Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super(reloj); } static now() { return reloj; } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(rutaGs, 'utf8'), ctx);
  const api = { ctx, hojas, props, cache, mails, fetches, autoConfirmar: true, avanzar: ms => { reloj += ms; } };
  // Registro con confirmación de mail: por defecto el simulador toca el link solo (como haría la persona)
  api.post = o => {
    // Las pruebas viejas entran con la clave inicial: salvo api.estricto, no se exige cambiarla antes de usar el panel
    if (!api.estricto && o.accion !== 'ingresar' && o.token && Object.keys(cache).some(k => k.indexOf('ses_' + o.token) >= 0)) delete props.CLAVE_INICIAL;
    const r = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(o) } }).t);
    if (o.accion === 'registrar' && r.ok && api.autoConfirmar) {
      const n = mails.length;
      ctx.tabla('Clientes').filas.filter(f => f.estado === 'SIN CONFIRMAR' && f.token_alta).forEach(f => ctx.doGet({ parameter: { alta: f.token_alta } }));
      for (let i = mails.length - 1; i >= 0; i--) if (/Confirmá tu mail/.test(mails[i].subject || '')) mails.splice(i, 1);
    }
    return r;
  };
  return api;
}
module.exports = { crear };
