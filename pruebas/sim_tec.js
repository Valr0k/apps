// Simulador del backend de Tecnología (Code.gs + ServicioTecnico.gs) con hojas en memoria
const crypto = require('crypto'), fs = require('fs'), vm = require('vm');
class Hoja {
  constructor(n) { this.n = n; this.c = []; }
  getName() { return this.n; } getLastRow() { return this.c.length; } getLastColumn() { return Math.max(0, ...this.c.map(r => r.length)); }
  getRange(r, col, nr = 1, nc = 1) {
    const h = this; if (typeof r === 'string') return { setNumberFormat() { return this; } };
    return { getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const v = (h.c[r - 1 + i] || [])[col - 1 + j]; return v === undefined ? '' : v; })),
      getValue() { return this.getValues()[0][0]; },
      getDisplayValues() { return this.getValues().map(f => f.map(v => String(v))); },
      clearContent() { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (h.c[r - 1 + i]) h.c[r - 1 + i][col - 1 + j] = ''; return this; },
      setValues(vs) { vs.forEach((f, i) => f.forEach((v, j) => { while (h.c.length < r + i) h.c.push([]); h.c[r - 1 + i][col - 1 + j] = v; })); return this; },
      setValue(v) { return this.setValues([[v]]); }, setNumberFormat() { return this; }, setFontWeight() { return this; } };
  }
  appendRow(v) { this.c.push(v.slice()); } deleteRow(i) { this.c.splice(i - 1, 1); } deleteRows(i, k) { this.c.splice(i - 1, k); } setFrozenRows() {} hideSheet() {}
}
class Libro {
  constructor() { this.h = {}; }
  getSheetByName(n) { return this.h[n] || null; } insertSheet(n) { return (this.h[n] = new Hoja(n)); } getSheets() { return Object.values(this.h); } getId() { return 'L' + Math.random(); }
}
function crear() {
  const maestro = new Libro(), negocios = {};
  const neg = maestro.insertSheet('Negocios');
  neg.appendRow(['slug', 'nombre', 'planilla_id', 'estado', 'vence', 'clave_hash', 'sal', 'contacto', 'notas', 'creado']);
  const props = {}, cache = {};
  const B = v => Array.isArray(v) ? Buffer.from(v.map(x => x & 255)) : Buffer.from(String(v), 'utf8'), S = a => [...a].map(x => x > 127 ? x - 256 : x);
  const ctx = { console, Date, JSON, Math,
    SpreadsheetApp: { getActiveSpreadsheet: () => maestro, openById: id => negocios[id] || (negocios[id] = new Libro()) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; } }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = String(v); }, remove: k => { delete cache[k]; } }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
    Session: { getScriptTimeZone: () => 'America/Argentina/Buenos_Aires' }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { formatDate: (d, tz, f) => { const z = new Date(d.getTime() - 3 * 3600e3).toISOString(); return f === 'yyyy-MM-dd HH:mm' ? z.slice(0, 10) + ' ' + z.slice(11, 16) : z.slice(0, 10); },
      getUuid: () => crypto.randomUUID(), DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
      computeDigest: (a, t) => S(crypto.createHash('sha256').update(t).digest()),
      newBlob: b => ({ getBytes: () => S(Buffer.from(String(b), 'utf8')), getDataAsString: () => B(b).toString('utf8') }),
      computeHmacSha256Signature: (t, k) => S(crypto.createHmac('sha256', B(k)).update(B(t)).digest()),
      base64EncodeWebSafe: s => Buffer.from(String(s), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: s => S(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')) },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{}' }) } };
  vm.createContext(ctx);
  const dir = __dirname + '/../apps-script/telefonos/';
  vm.runInContext(fs.readFileSync(dir + 'Code.gs', 'utf8') + '\n' + fs.readFileSync(dir + 'ServicioTecnico.gs', 'utf8') + '\n' + fs.readFileSync(dir + '../Arca.gs', 'utf8'), ctx);
  vm.runInContext("leerConfig = () => ({ MONEDA: 'US$' });", ctx);
  const post = o => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(o) } }).t);
  const alta = (slug, clave) => { neg.appendRow([slug, slug, 'PL_' + slug, 'ACTIVO', '', ctx.hashGuardar(clave), '', '', '', '']); };
  return { ctx, post, alta, negocios, maestro, props, cache };
}
module.exports = { crear };
