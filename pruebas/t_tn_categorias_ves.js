// Indumentaria: Tiendanube arma bien camisetas, prendas y calzado (talles, nombre, categoría con subcategoría)
const fs = require('fs'), vm = require('vm');
const tn = { cats: [{ id: 5, name: { es: 'Camisetas' }, parent: 0 }], sig: 100, pedidos: [] };
const ctx = { console, Utilities: { sleep() {} }, UrlFetchApp: { fetch: (url, op) => {
  const ruta = url.replace(/^.*\/v1\/\d+/, ''), body = op.payload ? JSON.parse(op.payload) : null; tn.pedidos.push(op.method + ' ' + ruta);
  let r = {};
  if (/^\/categories\?/.test(ruta)) r = tn.cats;
  else if (ruta === '/categories') { r = { id: tn.sig++, name: body.name, parent: body.parent || 0 }; tn.cats.push(r); }
  return { getResponseCode: () => 200, getContentText: () => JSON.stringify(r) };
} } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/camisetas/Codigo.gs', 'utf8'), ctx);
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 400))); };
const cam = ctx.tnArmar({ club: 'Boca', liga: 'Liga Profesional', temporada: '2026', modelo: 'Titular', version: 'Hincha', talles: { S: 2, M: 0, '3XL': 1 }, tallesActivos: ['S', 'M'], precio: 100 }, 'Mi tienda');
c('camiseta: nombre y categoría con liga', cam.nombre === 'Boca 2026 Titular Hincha' && cam.ruta.join(' > ') === 'Camisetas > Liga Profesional', cam);
c('camiseta: talles activos y con stock (incluye 3XL)', cam.variantes.map(v => v.valores[0]).join() === 'S,M,3XL', cam.variantes);
const zap = ctx.tnArmar({ categoria: '', tipoTalle: 'c:hombre', marcaProd: 'Topper', club: 'Rival', colores: ['Negro'], talles: { 'Negro · 41': 3, 'Negro · 42': 1 }, precio: 50 }, 'Mi tienda');
c('calzado: categoría Calzado > marca', zap.ruta.join(' > ') === 'Calzado > Topper', zap.ruta);
c('calzado: nombre marca + modelo y marca del producto', zap.nombre === 'Topper Rival' && zap.marca === 'Topper', zap);
c('calzado: variantes color y número', zap.variantes.length === 2 && zap.variantes[0].valores.join() === 'Negro,41', zap.variantes);
const jean = ctx.tnArmar({ categoria: 'Pantalones', tipoTalle: 'numero', club: 'Jean recto', marcaProd: 'Levis', talles: { '40': 2 }, precio: 80 }, 'Mi tienda');
c('pantalón: categoría sola, talle número', jean.ruta.join() === 'Pantalones' && jean.variantes[0].valores[0] === '40' && jean.nombre === 'Jean recto Levis', jean);
const gorra = ctx.tnArmar({ categoria: 'Accesorios', tipoTalle: 'unico', club: 'Gorra', talles: { 'Único': 4 }, precio: 20 }, '');
c('talle único', gorra.variantes.length === 1 && gorra.variantes[0].valores[0] === 'Único', gorra.variantes);
// categorías
const conf = { tienda: '1', token: 'x' };
const id1 = ctx.tnCategoria(conf, cam.ruta), id2 = ctx.tnCategoria(conf, zap.ruta), id3 = ctx.tnCategoria(conf, ['Camisetas', 'Liga Profesional']);
const padreLiga = tn.cats.find(k => k.name.es === 'Liga Profesional');
c('usa "Camisetas" existente y crea la liga debajo', padreLiga && padreLiga.parent === 5 && String(padreLiga.id) === id1, tn.cats);
c('crea Calzado > Topper', tn.cats.some(k => k.name.es === 'Topper' && String(k.id) === id2));
c('no repite y recuerda', id3 === id1 && tn.cats.filter(k => k.name.es === 'Liga Profesional').length === 1 && tn.pedidos.filter(x => /categories\?/.test(x)).length === 1, tn.pedidos);
console.log(`t_tn_categorias_ves: ${n} ok, ${m} mal`); process.exit(m ? 1 : 0);
