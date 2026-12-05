const S = require('./sim').crear('../apps-script/Panel.gs'); const { post, ctx } = S;
ctx.instalar();
post({ accion: 'registrar', app: 'kioscos', negocio: 'K1', nombre: 'A', email: 'g@x.com', telefono: '1', t: 8000, utm_source: 'google' });
// sin GA4 ni hoja Ads
let r = ctx.marketing(30, true);
console.log(JSON.stringify({ ga4: r.ga4, ads: r.ads, reg: r.registros.total, g: r.registros.google }));
// con AnalyticsData simulado
ctx.PropertiesService.getScriptProperties().setProperty('GA4_PROPIEDAD', '123');
ctx.AnalyticsData = { Properties: { runReport: (b, prop) => ({ rows: b.dimensions ? (b.dimensions[0].name === 'date' ? [{ dimensionValues: [{ value: '20261204' }], metricValues: [{ value: '10' }, { value: '1' }] }] : [{ dimensionValues: [{ value: 'google / cpc' }], metricValues: [{ value: '5' }, { value: '4' }, { value: '1' }] }]) : [{ metricValues: [{ value: '10' }, { value: '12' }, { value: '0.5' }, { value: '1' }] }] }) } };
r = ctx.marketing(7, true);
console.log(JSON.stringify(r.ga4).slice(0, 300));
const h = S.hojas.Ads = new (Object.getPrototypeOf(S.hojas.Clientes).constructor)('Ads');
h.c = [['fecha','campania','impresiones','clics','costo','conversiones','moneda','','2026-12-05 06:00'],
  [ctx.sumarDias(ctx.hoy(), -1),'Kioscos - Búsqueda','100','8','1.75','1','USD'],[ctx.sumarDias(ctx.hoy(), -1),'Tecnología - Búsqueda','50','3','0.6','0','USD'],['2020-01-01','Vieja','9','9','9','9','USD']];
console.log(JSON.stringify(ctx.marketing(30, true).ads));
