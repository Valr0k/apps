// Los arneses de medición corren sin errores en los simuladores (Tecnología y Panel)
const vm = require('vm'), fs = require('fs');
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 500))); };
const R = __dirname + '/../apps-script/rendimiento/';
{ const S = require('./sim_tec').crear(); S.alta('demo', 'demo1234');
  vm.runInContext(`ContentService.createTextOutput = t => ({ t, getContent() { return t; }, setMimeType() { return this; } });`, S.ctx);
  vm.runInContext(fs.readFileSync(R + 'Rendimiento_tecnologia.gs', 'utf8'), S.ctx);
  S.ctx.console = { log() {}, error() {} };
  const f = vm.runInContext('medirRendimiento()', S.ctx);
  c('tecnología: mide todas', f.length >= 11, f.length);
  c('tecnología: lecturas ok', f.filter(x => !/escribe|público|Estado/.test(x.accion)).every(x => x.ok === true), f.filter(x => x.ok !== true));
  c('tecnología: no devuelve pases', !JSON.stringify(f).match(/[A-Za-z0-9_-]{20,}\.[a-f0-9]{64}/));
}
{ const S = require('./sim').crear(__dirname + '/../apps-script/Panel.gs');
  vm.runInContext(`ContentService.createTextOutput = t => ({ t, getContent() { return t; }, setMimeType() { return this; } });`, S.ctx);
  vm.runInContext(fs.readFileSync(R + 'Rendimiento_panel.gs', 'utf8'), S.ctx);
  S.ctx.console = { log() {}, error() {} };
  const f = vm.runInContext('medirRendimiento()', S.ctx);
  c('panel: lecturas ok', f.every(x => x.ok === true), f.filter(x => x.ok !== true));
  c('panel: la sesión de medición se borra', !Object.keys(S.cache || {}).some(k => k.startsWith('ses_medicion')));
}
console.log(`\n${n} ok, ${m} mal`);
{ const RUTA = '/home/claude/kio/Codigo.gs', S = require('./sim_kiosco').crear(RUTA);
  const ALTA = (fs.readFileSync(RUTA, 'utf8').match(/CODIGO_DE_ALTA = '([^']*)'/) || [])[1] || '';
  S.ctx.__exp.inicializar(); S.props.URL_HUB = 'https://panel/exec'; S.props.SECRETO_PUENTE = 'x'.repeat(64);
  S.pedir({ accion: 'crearKiosco', datos: { negocio: 'Demo', responsable: 'D', email: 'd@k.com', telefono: '11', claveAdmin: 'clave-demo1', codigoAlta: ALTA, codigo: 'demo' } });
  vm.runInContext(`ContentService.createTextOutput = t => ({ t, getContent() { return t; }, setMimeType() { return this; } });`, S.ctx);
  vm.runInContext(fs.readFileSync(R + 'Rendimiento_kioscos.gs', 'utf8'), S.ctx);
  S.ctx.console = { log() {}, error() {} };
  let f; try { f = vm.runInContext('medirRendimiento()', S.ctx); } catch (e) { f = String(e); }
  c('kioscos: corre', Array.isArray(f), f);
  if (Array.isArray(f)) c('kioscos: lecturas ok', f.filter(x => !/escribe|Estado|estadoArchivo|catalogoBase/.test(x.accion)).every(x => x.ok === true), f.filter(x => x.ok !== true));
}
console.log(`\n${n} ok, ${m} mal (kioscos)`);
