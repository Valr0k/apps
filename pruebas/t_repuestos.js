// Categoría "Repuestos": se marca a mano, no se recalcula, no sale en el catálogo y va primero en el servicio técnico
const vm = require('vm');
const { crear } = require('./sim_tec');
const S = crear(); S.alta('taller', 'clave-dueno-1');
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
const P = o => S.post(Object.assign({ negocio: 'taller', equipo: 'pc' }, o));
const D = P({ accion: 'ingresar', clave: 'clave-dueno-1' }).sesion;
vm.runInContext(`(function(){ seleccionarNegocio(leerNegocios().find(x => x.slug === 'taller')); const h = libro().getSheetByName(HOJA_STOCK) || libro().insertSheet(HOJA_STOCK);
  if (h.getLastRow() < 1) h.appendRow(COLUMNAS); if (!libro().getSheetByName(HOJA_HISTORIAL)) libro().insertSheet(HOJA_HISTORIAL);
  const fila = o => COLUMNAS.map(k => o[k] === undefined ? '' : o[k]);
  h.appendRow(fila({ id: 'A1', clave: 'x1', tipo: 'Nuevo', marca: 'Samsung', modelo: 'Galaxy A54', capacidad_gb: 128, color: 'Negro', estado: '', precio_proveedor: 200, precio_venta: 280, cantidad: 2, disponible: 'SI', categoria: 'Android' }));
  h.appendRow(fila({ id: 'M1', clave: 'x2', tipo: 'Nuevo', marca: 'Samsung', modelo: 'Módulo A54 original', precio_proveedor: 20, precio_venta: 30, cantidad: 3, disponible: 'SI', categoria: 'Accesorios' })); })()`, S.ctx);
const cat = () => JSON.parse(S.ctx.doGet({ parameter: { n: 'taller' } }).t || S.ctx.doGet({ parameter: { n: 'taller' } }).getContent());
c('antes: el módulo sale en el catálogo', cat().equipos.some(e => e.id === 'M1'), cat());
let r = P({ accion: 'editar', clave: D, id: 'M1', cambios: { categoria: 'Repuestos' } });
c('editar → Repuestos', r.ok !== false, r);
c('ya no sale en el catálogo público', !cat().equipos.some(e => e.id === 'M1') && cat().equipos.some(e => e.id === 'A1'));
const st = P({ accion: 'stDatos', clave: D }).stock;
c('en el servicio técnico aparece primero y marcado', st[0].id === 'M1' && st[0].repuesto === true, st);

r = P({ accion: 'editar', clave: D, id: 'M1', cambios: { precio_proveedor: 25 } });
c('cambiar el costo no le quita la categoría', vm.runInContext(`leerStock().find(e => e.id === 'M1').categoria`, S.ctx) === 'Repuestos');
P({ accion: 'editar', clave: D, id: 'M1', cambios: { categoria: 'auto' } });
c('publicar → vuelve a su categoría por reglas y al catálogo', vm.runInContext(`leerStock().find(e => e.id === 'M1').categoria`, S.ctx) === 'Accesorios' && cat().equipos.some(e => e.id === 'M1'));
console.log(`\n${n} ok, ${m} mal`);
