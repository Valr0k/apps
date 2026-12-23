// Tecnología: la sincronización con Tiendanube asigna categorías (usa las existentes o las crea, con subcategorías)
const { crear } = require('./sim_tec');
const S = crear(); S.alta('tech', 'clave-dueno-1');
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 400))); };
// Tiendanube falso
const tn = { cats: [{ id: 10, name: { es: 'iPhone' }, parent: 0 }], prods: {}, sig: 100, pedidos: [] };
S.ctx.Utilities.sleep = () => {};
S.ctx.UrlFetchApp.fetch = (url, op) => {
  const ruta = url.replace(/^.*\/v1\/\d+/, ''), met = op.method, body = op.payload ? JSON.parse(op.payload) : null;
  tn.pedidos.push(met + ' ' + ruta);
  let r = {};
  if (ruta === '/store') r = { name: { es: 'Mi tienda' }, original_domain: 'mitienda.com' };
  else if (/^\/categories\?/.test(ruta)) r = tn.cats;
  else if (ruta === '/categories' && met === 'post') { r = { id: tn.sig++, name: body.name, parent: body.parent || 0 }; tn.cats.push(r); }
  else if (ruta === '/products' && met === 'post') { const id = tn.sig++; r = { id, categories: (body.categories || []).map(x => ({ id: x })), variants: body.variants.map((v, i) => ({ id: id * 10 + i, values: v.values || [], price: v.price, stock: v.stock })) }; tn.prods[id] = r; }
  else if (/^\/products\/\d+$/.test(ruta) && met === 'get') r = tn.prods[ruta.split('/')[2]];
  else if (/^\/products\/\d+$/.test(ruta) && met === 'put') { const p = tn.prods[ruta.split('/')[2]]; if (body.categories) p.categories = body.categories.map(x => ({ id: x })); r = p; }
  else r = {};
  return { getResponseCode: () => 200, getContentText: () => JSON.stringify(r) };
};
const P = o => S.post(Object.assign({ negocio: 'tech', equipo: 'pc' }, o));
const D = P({ accion: 'ingresar', clave: 'clave-dueno-1' }).sesion;
let r = P({ accion: 'tiendanubeConectar', clave: D, datos: { tienda: '123', token: 'x'.repeat(30), cotizacion: 0 } });
c('conecta', r.ok && r.tiendanube.conectada, r);
const prod = (clave, nombre, categoria) => ({ clave, nombre, categoria, marca: 'M', descripcion: '', variantes: [{ props: [['Color', 'Negro']], precio: 100, stock: 1, sku: clave }] });
r = P({ accion: 'tiendanubeSincronizar', clave: D, productos: [prod('a', 'iPhone 15', 'iPhone'), prod('b', 'Galaxy S24', 'Android > Samsung'), prod('c', 'Galaxy A15 Usado', 'Android > Samsung > Usados'), prod('d', 'Sin cat', '')] });
c('sincroniza sin errores', r.ok && r.creadas === 4 && !r.errores.length, r);
const idDe = nombre => (Object.values(tn.prods).find(p => p.variants && p.variants[0] && tn.pedidos) || {}).id;
const cat = path => { let padre = 0, id = null; path.forEach(nm => { const x = tn.cats.find(k => k.name.es === nm && Number(k.parent) === Number(padre)); id = x && x.id; padre = id; }); return id; };
const prods = Object.values(tn.prods);
c('usa la categoría que ya existía (iPhone)', prods[0].categories[0].id === 10 && tn.cats.filter(k => k.name.es === 'iPhone').length === 1, prods[0].categories);
c('crea Android y Samsung como subcategoría', cat(['Android', 'Samsung']) && prods[1].categories[0].id === cat(['Android', 'Samsung']), tn.cats);
c('tres niveles: Android > Samsung > Usados', prods[2].categories[0].id === cat(['Android', 'Samsung', 'Usados']));
c('no repite Android ni Samsung', tn.cats.filter(k => k.name.es === 'Android').length === 1 && tn.cats.filter(k => k.name.es === 'Samsung').length === 1);
c('sin categoría: no manda categories', !prods[3].categories.length);
// segunda vez: no vuelve a pedir la lista de categorías (las recuerda) y suma la categoría a un producto que no la tenía, sin sacar las del dueño
prods[1].categories = [{ id: 999 }];
tn.pedidos = [];
r = P({ accion: 'tiendanubeSincronizar', clave: D, productos: [prod('a', 'iPhone 15', 'iPhone'), prod('b', 'Galaxy S24', 'Android > Samsung')] });
c('segunda sincronización ok', r.ok && !r.errores.length, r);
c('recuerda los ids (no lista categorías de nuevo)', !tn.pedidos.some(x => /categories/.test(x)), tn.pedidos);
c('suma la categoría y conserva la del dueño', prods[1].categories.map(x => x.id).sort().join() === [cat(['Android', 'Samsung']), 999].sort().join(), prods[1].categories);
c('si ya la tiene, no toca el producto', !tn.pedidos.includes('put /products/' + prods[0].id));
console.log(`t_tn_categorias: ${n} ok, ${m} mal`); process.exit(m ? 1 : 0);
