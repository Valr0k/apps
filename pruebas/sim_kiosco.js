// Simulador de Google Apps Script para probar el backend de Kioscos (varias planillas, Drive, caché, propiedades)
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');

function crear(rutaGs, extras) {
  const libros = {}, props = {}, cache = {}, fetches = [], archivosDrive = {};
  let nId = 0;
  const ZONA = 'America/Argentina/Buenos_Aires';

  function formatDate(d, zona, fmt) {
    const partes = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: zona || ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
      .formatToParts(d).forEach(p => { partes[p.type] = p.value; });
    if (partes.hour === '24') partes.hour = '00';
    return fmt.replace('yyyy', partes.year).replace('MM', partes.month).replace('dd', partes.day)
      .replace('HH', partes.hour).replace('mm', partes.minute).replace(/\bH\b/, String(Number(partes.hour))).replace('Z', '-0300');
  }

  class Rango {
    constructor(h, r, c, nr, nc) { Object.assign(this, { h, r, c, nr: nr || 1, nc: nc || 1 }); }
    celdas(f) { const out = []; for (let i = 0; i < this.nr; i++) { const fila = []; for (let j = 0; j < this.nc; j++) fila.push(f(this.r + i, this.c + j)); out.push(fila); } return out; }
    getValues() { return this.celdas((r, c) => this.h.val(r, c)); }
    getDisplayValues() { return this.celdas((r, c) => String(this.h.val(r, c))); }
    getNumberFormats() { return this.celdas(() => ''); }
    setValues(v) { v.forEach((fila, i) => fila.forEach((x, j) => this.h.set(this.r + i, this.c + j, x))); return this; }
    setValue(x) { this.h.set(this.r, this.c, x); return this; }
    clearContent() { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) this.h.set(this.r + i, this.c + j, ''); return this; }
    setNumberFormats() { return this; } setNumberFormat() { return this; } setFontWeight() { return this; } setBackground() { return this; }
    setFontColor() { return this; } setDataValidation() { return this; }
    createTextFinder(texto) {
      const self = this; let entera = false;
      return { matchEntireCell(b) { entera = b; return this; }, findNext() {
        for (let i = 0; i < self.nr; i++) { const v = String(self.h.val(self.r + i, self.c)); if (entera ? v === texto : v.indexOf(texto) >= 0) return { getRow: () => self.r + i }; }
        return null; } };
    }
  }
  class Hoja {
    constructor(nombre) { this.nombre = nombre; this.g = []; this.maxR = 1000; this.maxC = 26; }
    val(r, c) { const f = this.g[r - 1]; return f && f[c - 1] !== undefined ? f[c - 1] : ''; }
    set(r, c, x) { while (this.g.length < r) this.g.push([]); this.g[r - 1][c - 1] = x; if (r > this.maxR) this.maxR = r; if (c > this.maxC) this.maxC = c; }
    getName() { return this.nombre; }
    getLastRow() { for (let i = this.g.length; i > 0; i--) if ((this.g[i - 1] || []).some(x => x !== '' && x !== undefined)) return i; return 0; }
    getLastColumn() { let m = 0; this.g.forEach(f => { for (let j = f.length; j > 0; j--) if (f[j - 1] !== '' && f[j - 1] !== undefined) { m = Math.max(m, j); break; } }); return m; }
    getMaxRows() { return this.maxR; } getMaxColumns() { return this.maxC; }
    insertRowsAfter(_, n) { this.maxR += n; } insertColumnsAfter(_, n) { this.maxC += n; }
    getRange(r, c, nr, nc) {
      if (typeof r === 'string') return new Rango(this, 1, 1, 1, 1);
      return new Rango(this, r, c, nr, nc);
    }
    getDataRange() { return new Rango(this, 1, 1, Math.max(this.getLastRow(), 1), Math.max(this.getLastColumn(), 1)); }
    appendRow(f) { const r = this.getLastRow() + 1; f.forEach((x, j) => this.set(r, j + 1, x)); }
    deleteRow(r) { this.g.splice(r - 1, 1); } deleteRows(r, n) { this.g.splice(r - 1, n); }
    hideColumns() {} setFrozenRows() {} hideSheet() {}
  }
  class Libro {
    constructor(nombre) { this.id = 'L' + (++nId); this.nombre = nombre; this.hojas = []; libros[this.id] = this; }
    getId() { return this.id; } getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id; }
    getSheetByName(n) { return this.hojas.find(h => h.nombre === n) || null; }
    insertSheet(n, i) { const h = new Hoja(n); if (i === 0) this.hojas.unshift(h); else this.hojas.push(h); return h; }
    getSheets() { return this.hojas.slice(); } deleteSheet(h) { this.hojas = this.hojas.filter(x => x !== h); }
    getSpreadsheetTimeZone() { return ZONA; } setSpreadsheetTimeZone() {} setSpreadsheetLocale() {} getSpreadsheetLocale() { return 'es_AR'; }
  }
  const copias = [];
  const panel = new Libro('Panel');
  const validacion = { requireValueInList() { return this; }, setAllowInvalid() { return this; }, requireDate() { return this; }, build() { return {}; } };
  const ctx = {
    console, JSON, Math, Date, Object, Array, String, Number, RegExp, Error, isNaN,
    SpreadsheetApp: { getActive: () => panel, create: n => { const l = new Libro(n); l.insertSheet('Hoja 1'); return l; },
      openById: id => { if (!libros[id]) throw new Error('No existe'); return libros[id]; }, flush() {}, newDataValidation: () => validacion },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: k => { delete props[k]; }, getProperties: () => Object.assign({}, props) }) },
    CacheService: { getScriptCache: () => ({ get: k => (k in cache ? cache[k] : null), put: (k, v) => { cache[k] = String(v); }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(), formatDate, sleep() {},
      computeHmacSha256Signature: (t, k) => { const B = v => Array.isArray(v) ? Buffer.from(v.map(x => x & 255)) : Buffer.from(String(v), 'utf8'); return Array.from(crypto.createHmac('sha256', B(k)).update(B(t)).digest()).map(b => (b > 127 ? b - 256 : b)); },
      newBlob: (bytes, tipo, nombre) => ({ bytes, tipo, nombre, getBytes: () => Array.from(Buffer.from(String(bytes), 'utf8')).map(b => (b > 127 ? b - 256 : b)), getDataAsString: () => Buffer.from(bytes.map ? bytes.map(x => x & 255) : bytes).toString('utf8') }),
      base64Decode: b => Array.from(Buffer.from(b, 'base64')),
      base64EncodeWebSafe: s => Buffer.from(String(s), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      base64DecodeWebSafe: s => Array.from(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')).map(b => (b > 127 ? b - 256 : b))
    },
    DriveApp: {
      Access: { ANYONE_WITH_LINK: 'A' }, Permission: { VIEW: 'V' },
      getFoldersByName: () => ({ hasNext: () => false }),
      createFolder: () => ({ createFile: blob => { const id = 'F' + (++nId) + 'xxxxxxxxxxxxxxxxxxxx'; archivosDrive[id] = blob; return { getId: () => id, setSharing() {} }; } }),
      getFileById: id => ({ moveTo() {}, isTrashed: () => false, makeCopy: (nombre) => {
        const o = libros[id]; if (!o) throw new Error('No existe'); copias.push(nombre);
        const l = new Libro(nombre); o.hojas.forEach(h => { const n = l.insertSheet(h.nombre); n.g = JSON.parse(JSON.stringify(h.g)); n.maxR = h.maxR; n.maxC = h.maxC; });
        return { getId: () => l.id }; } })
    },
    UrlFetchApp: { fetch: (u, o) => { fetches.push({ u, o }); return { getContentText: () => JSON.stringify((extras && extras.respuesta) || { ok: true }), getResponseCode: () => 200 }; } },
    ContentService: { createTextOutput: t => ({ t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    HtmlService: { createTemplateFromFile() { throw new Error('sin Pagina'); } },
    ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/KIO/exec' }) }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(rutaGs, 'utf8') + '\n;this.__exp = { procesarPedido, crearKiosco, leerClientes, inicializar, hojaClientes, prepararDemo: typeof prepararDemo === "function" ? prepararDemo : null };', ctx);
  const pedir = o => ctx.__exp.procesarPedido(JSON.parse(JSON.stringify(o)));
  return { ctx, libros, panel, props, cache, fetches, archivosDrive, pedir, copias };
}
module.exports = { crear };
