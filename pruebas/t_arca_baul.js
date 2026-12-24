// El ticket de acceso de ARCA (Indumentaria y Tecnología) se guarda en el Baúl, no en Propiedades del script.
const fs = require('fs'), vm = require('vm');
let ok = 0, mal = 0; const chk = (c, m) => { c ? ok++ : mal++; console.log((c ? '✔ ' : '✘ ') + m); };
for (const [app, ruta] of [['Indumentaria', '../apps-script/camisetas/Codigo.gs'], ['Tecnología', '../apps-script/telefonos/Code.gs']]) {
  const src = fs.readFileSync(ruta, 'utf8');
  const tomar = n => { const i = src.indexOf('function ' + n + '('); let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && !--d) break; } return src.slice(i, j + 1); };
  const filas = [['clave', 'valor']], props = { arca_ta_prueba_20111111112: JSON.stringify({ token: 'viejo', sign: 's', vence: Date.now() + 3600e3 }) }, cache = {};
  const hoja = { getLastRow: () => filas.length, getRange: (f, c, n) => ({ getValues: () => n ? filas.slice(f - 1, f - 1 + n).map(r => [r[c - 1]]) : [[filas[f - 1][c - 1]]], setValue: v => { filas[f - 1][c - 1] = v; }, setValues() {}, setNumberFormat() {} }), appendRow: r => filas.push(r), deleteRow: f => filas.splice(f - 1, 1), hideSheet() {} };
  const ctx = { SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => hoja, insertSheet: () => hoja }) }, CacheService: { getScriptCache: () => ({ get: k => k in cache ? cache[k] : null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => k in props ? props[k] : null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: k => { delete props[k]; } }) } };
  vm.createContext(ctx);
  vm.runInContext("const HOJA_BAUL='Baúl (no tocar)';" + ['hojaBaul_', 'filaBaul_', 'baulLeer', 'baulGuardar', 'almacenBaul_'].map(tomar).join('\n'), ctx);
  const st = vm.runInContext('almacenBaul_()', ctx);
  chk(JSON.parse(st.getProperty('arca_ta_prueba_20111111112')).token === 'viejo', app + ': lee el acceso que estaba en Propiedades');
  chk(!('arca_ta_prueba_20111111112' in props), app + ': lo saca de Propiedades al pasarlo al Baúl');
  st.setProperty('arca_ta_produccion_20111111112', JSON.stringify({ token: 'nuevo' }));
  chk(filas.some(r => r[0] === 'arca_ta_produccion_20111111112') && !('arca_ta_produccion_20111111112' in props), app + ': el acceso nuevo queda en el Baúl, no en Propiedades');
  chk(JSON.parse(st.getProperty('arca_ta_produccion_20111111112')).token === 'nuevo', app + ': lo vuelve a leer');
}
// Errores internos: mensaje genérico
const src = fs.readFileSync('../apps-script/telefonos/Code.gs', 'utf8'), i = src.indexOf('function mensajeParaUsuario(');
const ctx2 = { console: { error() {} } }; vm.createContext(ctx2); vm.runInContext(src.slice(i, src.indexOf('\n}\n', i) + 2), ctx2);
chk(!/getRange/.test(vm.runInContext("mensajeParaUsuario(new TypeError(\"Cannot read properties of null (reading 'getRange')\"))", ctx2)), 'error interno → mensaje genérico');
chk(vm.runInContext("mensajeParaUsuario(new Error('Clave incorrecta'))", ctx2) === 'Clave incorrecta', 'mensaje pensado para el usuario se mantiene');
for (const [f, re] of [['../apps-script/Panel.gs', /webhook[\s\S]{0,200}mensajeParaUsuario\(err\)/], ['../apps-script/telefonos/Code.gs', /obtenerCatalogo\(\)\);\s*\} catch \(err\) \{\s*return responderJson\(\{ ok: false, error: mensajeParaUsuario\(err\)/]])
  chk(re.test(fs.readFileSync(f, 'utf8')), 'usa el mensaje genérico: ' + f.split('/').pop());
console.log('t_arca_baul: ' + ok + ' ok, ' + mal + ' mal');
