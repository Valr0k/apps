const S = require('./sim').crear('../apps-script/Panel.gs'); const { post, ctx, fetches } = S;
ctx.instalar();
post({ accion: 'registrar', app: 'kioscos', negocio: 'K1', nombre: 'A', email: 'g@x.com', telefono: '1', t: 8000 });
const id = S.hojas.Clientes.c[1][0];
ctx.PropertiesService.getScriptProperties().setProperty('GA4_API_SECRET', 'sec');
const antes = fetches.length;
ctx.registrarPago(id, { monto: 250, meses: 12, medio: 'Transferencia', ref: 'rb-1' });
const f = fetches.slice(antes).find(x => /mp\/collect/.test(x.u));
console.log(f ? f.u + '\n' + f.o.payload : 'NO ENVIADO');
