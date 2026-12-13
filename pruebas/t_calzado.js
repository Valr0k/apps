// Calzado (backend Vestuario): marca con rubro y curvas, columnas nuevas, movimientos, catálogo con todos los talles
// Reutiliza el simulador de camisetas_multi (todo lo anterior a sus pruebas) y le agrega estas.
if (!process.env.T_CALZADO_DENTRO) {
  const fs = require('fs'), path = require('path');
  const src = fs.readFileSync(__dirname + '/camisetas_multi.js', 'utf8');
  const yo = fs.readFileSync(__filename, 'utf8');
  const tmp = path.join(require('os').tmpdir(), 't_calzado_run.js');
  fs.writeFileSync(tmp, src.slice(0, src.indexOf('vm.createContext(ctx);')).replace("__dirname", JSON.stringify(__dirname)) + '\nconst __D = ' + JSON.stringify(__dirname) + ';\n' + yo.slice(yo.lastIndexOf('/*PRUEBAS*/')));
  process.env.T_CALZADO_DENTRO = '1'; require(tmp); return;
}
/*PRUEBAS*/
vm.createContext(ctx); vm.runInContext(fs.readFileSync(__D + '/../apps-script/camisetas/Codigo.gs', 'utf8') + '\n' + fs.readFileSync(__D + '/../apps-script/Arca.gs', 'utf8'), ctx);
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 300))); };
const X = code => vm.runInContext(code, ctx);
c('marca por defecto: sin rubro, curvas base, 30 días de cambio, 3 de reserva', (r => r.rubro === '' && r.curvas.length === 3 && r.plazoCambioDias === 30 && r.diasReserva === 3)(X(`leerMarca('')`)));
let r = X(`guardarMarca('', { nombre: 'Pasos', rubro: 'calzado', plazoCambioDias: 15, diasReserva: 5, curvas: [{ id: 'dama', nombre: 'Dama', talles: ['35','35½','36'] }, { id: 'x', nombre: '', talles: ['1'] }] })`);
c('guarda rubro, plazos y curvas válidas (descarta la vacía)', r.rubro === 'calzado' && r.plazoCambioDias === 15 && r.diasReserva === 5 && r.curvas.length === 1 && r.curvas[0].talles[1] === '35½', r);
r = X(`guardarMarca('', { rubro: 'otra cosa', curvas: 'no' })`);
c('rubro inválido → vacío; curvas inválidas → las base', r.rubro === '' && r.curvas.length === 3);
X(`LIBRO = SpreadsheetApp.getActiveSpreadsheet()`);
X(`aplicarCambios([{ col: 'productos', tipo: 'guardar', obj: { id: 'Z1', club: 'Running Pro', marcaProd: 'Fila', articulo: 'R-220', tipoTalle: 'c:hombre', costo: 1, precio: 2, talles: { 'Gris · 41': 2, 'Gris · 42': 0 }, tallesActivos: ['Gris · 41', 'Gris · 42'], colores: ['Gris'] } }])`);
const p = X(`leerColeccion('productos')`)[0];
c('producto con marca y artículo', p.marcaProd === 'Fila' && p.articulo === 'R-220' && p.tipoTalle === 'c:hombre', p);
X(`aplicarCambios([{ col: 'movimientos', tipo: 'guardar', obj: { id: 'M1', fecha: '2026-12-13', productoId: 'Z1', talle: 'Gris · 41', cantidad: 2, motivo: 'Alta', creado: 1 } }])`);
c('movimientos se guardan', X(`leerColeccion('movimientos')`).length === 1);
let err = ''; try { X(`aplicarCambios([{ col: 'movimientos', tipo: 'guardar', obj: { id: 'M2', cantidad: 0 } }])`); } catch (e) { err = e.message; }
c('movimiento con cantidad 0 → error', /mayor a 0/.test(err), err);
X(`aplicarCambios([{ col: 'ventas', tipo: 'guardar', obj: { id: 'V1', fecha: '2026-12-13', estado: 'Reservada', sena: 5000, vence: '2026-12-16', items: [{ productoId: 'Z1', talle: 'Gris · 41', cant: 1, precio: 2 }], cambios: [{ de: 'a', a: 'b', diferencia: 0 }], total: 2 } }])`);
const v = X(`leerColeccion('ventas')`)[0];
c('venta reservada con seña, vencimiento y cambios', v.sena === 5000 && v.vence === '2026-12-16' && v.cambios.length === 1, v);
X(`aplicarCambios([{ col: 'clientes', tipo: 'guardar', obj: { id: 'C1', nombre: 'Laura', saldoFavor: 8000 } }])`);
c('saldo a favor del cliente', X(`leerColeccion('clientes')`)[0].saldoFavor === 8000);
err = ''; try { X(`aplicarCambios([{ col: 'clientes', tipo: 'guardar', obj: { id: 'C2', nombre: 'X', saldoFavor: -1 } }])`); } catch (e) { err = e.message; }
c('saldo a favor negativo → error', /negativo/.test(err));
console.log(`\n${n} ok, ${m} mal`);
