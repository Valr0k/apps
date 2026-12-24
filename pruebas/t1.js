const { crear } = require('./sim');
const S = crear(process.argv[2]||'../apps-script/Panel.gs'); const { post, ctx, mails, hojas, fetches } = S;
let ok = 0, mal = 0; const c = (n, v, x) => { if (v) { ok++; console.log('✔', n); } else { mal++; console.log('✘', n, x === undefined ? '' : JSON.stringify(x)); } };
ctx.instalar();
const base = { accion: 'registrar', app: 'kioscos', negocio: 'Kiosco Ana', nombre: 'Ana', email: 'ana@mail.com', telefono: '+54 9 11 1234-5678', t: 8000, utm_source: 'instagram', utm_campaign: 'lanzamiento' };
c('registro válido', post(base).ok);
c('se guardó con estado PRUEBA y vence +14', hojas.Clientes.c.length === 2 && hojas.Clientes.c[1][7] === 'PRUEBA');
c('mail de bienvenida enviado con link de baja', mails.length === 1 && /baja=/.test(mails[0].htmlBody));
c('sin puente: acceso PENDIENTE', hojas.Clientes.c[1][15] === 'PENDIENTE');
c('honeypot: no guarda', post({ ...base, email: 'bot@x.com', web: 'http://spam' }).ok && hojas.Clientes.c.length === 2);
c('muy rápido: no guarda', post({ ...base, email: 'r@x.com', t: 500 }).ok && hojas.Clientes.c.length === 2);
c('duplicado no se crea', post(base).ok && hojas.Clientes.c.length === 2);
c('mail inválido', /mail/.test(post({ ...base, email: 'malo' }).error));
c('app desconocida', !post({ ...base, app: 'x', email: 'z@z.com' }).ok);
post({ ...base, email: 'f@x.com', negocio: '=HYPERLINK("http://mal")', nombre: '+cmd' });
c('inyección de fórmula neutralizada', hojas.Clientes.c[2][2].startsWith("'=") && hojas.Clientes.c[2][3].startsWith("'+"));
// login
c('sin token: SESION', post({ accion: 'clientes' }).codigo === 'SESION');
c('token falso: SESION', post({ accion: 'clientes', token: 'x'.repeat(72) }).codigo === 'SESION');
let L = post({ accion: 'ingresar', clave: 'cambiar-esta-clave' });
c('login con clave inicial avisa cambiarla', L.ok && L.claveInicial);
const T = L.token;
{ const S2 = require('./sim').crear(__dirname + '/../apps-script/Panel.gs'); S2.estricto = true; S2.ctx.instalar();
  const T2 = S2.post({ accion: 'ingresar', clave: 'cambiar-esta-clave' }).token;
  c('con la clave inicial no se ven los clientes', S2.post({ accion: 'clientes', token: T2 }).codigo === 'CLAVE_INICIAL');
  c('con la clave inicial no se ve la configuración', S2.post({ accion: 'config', token: T2 }).codigo === 'CLAVE_INICIAL');
  c('con la clave inicial se puede cambiar la clave', S2.post({ accion: 'cambiarClave', token: T2, actual: 'cambiar-esta-clave', nueva: 'OtraClaveSegura2026' }).ok);
  c('después de cambiarla, ya se ven los clientes', S2.post({ accion: 'clientes', token: T2 }).ok); }
c('lista clientes sin token_baja', post({ accion: 'clientes', token: T }).datos.every(x => !('token_baja' in x)));
c('clave nueva corta rechazada', /12/.test(post({ accion: 'cambiarClave', token: T, actual: 'cambiar-esta-clave', nueva: 'corta1' }).error));
c('cambio de clave', post({ accion: 'cambiarClave', token: T, actual: 'cambiar-esta-clave', nueva: 'MiClaveSegura2026' }).ok);
c('clave vieja ya no entra', !post({ accion: 'ingresar', clave: 'cambiar-esta-clave' }).ok);
c('clave nueva entra', post({ accion: 'ingresar', clave: 'MiClaveSegura2026' }).ok);
for (let i = 0; i < 5; i++) post({ accion: 'ingresar', clave: 'mala' });
c('5 fallos: bloqueado aunque ponga la buena', /Demasiados/.test(post({ accion: 'ingresar', clave: 'MiClaveSegura2026' }).error));
S.avanzar(16 * 60e3);
c('después de 15 min vuelve a entrar', post({ accion: 'ingresar', clave: 'MiClaveSegura2026' }).ok);
const T2 = post({ accion: 'ingresar', clave: 'MiClaveSegura2026' }).token;
const id = post({ accion: 'clientes', token: T2 }).datos[0].id;
c('resumen', post({ accion: 'resumen', token: T2 }).datos.porApp.kioscos.PRUEBA === 2);
c('activar', post({ accion: 'cambiarEstado', token: T2, id, estado: 'ACTIVO' }).datos.estado === 'ACTIVO');
c('estado inválido', !post({ accion: 'cambiarEstado', token: T2, id, estado: 'HACKEADO' }).ok);
c('extender 30', post({ accion: 'extender', token: T2, id, dias: 30 }).ok);
c('editar solo campos permitidos', (() => { const r = post({ accion: 'editar', token: T2, id, campos: { notas: 'pagó', email: 'otro@x.com', estado: 'BAJA' } }).datos; return r.notas === 'pagó' && r.email === 'ana@mail.com' && r.estado === 'ACTIVO'; })());
c('eventos registrados', post({ accion: 'eventos', token: T2, id }).datos.length >= 4);
// baja de mails
const tok = hojas.Clientes.c[1][20];
c('baja de mails por link', /no vas a recibir/.test(ctx.doGet({ parameter: { baja: tok } }).h) && hojas.Clientes.c[1][19] === 'SI');
c('link de baja falso', /no es válido/.test(ctx.doGet({ parameter: { baja: 'xxx' } }).h));
// seguimiento y vencimiento
const nMails = mails.length;
S.avanzar(3 * 86400e3); ctx.procesarSeguimientos();
c('día 2: mail de seguimiento solo a quien no se dio de baja', mails.length === nMails + 1);
S.avanzar(9 * 86400e3); ctx.procesarSeguimientos();
c('faltan 3 días: aviso', mails.some(m => /quedan 3 días/i.test(m.subject)));
S.avanzar(4 * 86400e3); ctx.procesarSeguimientos();
const f2 = hojas.Clientes.c[2];
c('prueba vencida → SUSPENDIDO', f2[7] === 'SUSPENDIDO', f2[7]);
c('mail de fin de prueba', mails.some(m => /Terminó tu prueba/.test(m.subject)));
c('el activo no se suspende (vence más tarde)', hojas.Clientes.c[1][7] === 'ACTIVO');
// puente
S.props.URL_APP_telefonos = 'https://script.google.com/macros/s/APP/exec';
S.ctx.__respuestaApp={ok:true,acceso:'https://app.ejemplo/x',clave:'abc123XYZ',codigoApp:'tech-store-zz99'};
post({ ...base, app: 'telefonos', email: 'tel@x.com', negocio: 'Tech Store' });
const ult = hojas.Clientes.c[hojas.Clientes.c.length - 1];
c('con puente: pide crear con firma y guarda acceso', fetches.length === 1 && JSON.parse(fetches[0].o.payload).firma.length === 64 && ult[15].startsWith('https://'));
const firma = ctx.firmar(ult[14]);
c('mail de bienvenida con clave y el código de la app', mails.some(m=>/abc123XYZ/.test(m.htmlBody)) && ult[14]==='tech-store-zz99' && !JSON.stringify(hojas).includes('abc123XYZ'));
c('estado firmado para las apps', JSON.parse(ctx.doGet({ parameter: { estado: ult[14], firma } }).t).activo === true);
c('estado con firma falsa rechazado', !JSON.parse(ctx.doGet({ parameter: { estado: ult[14], firma: 'f'.repeat(64) } }).t).ok);

// ingresos
const T4 = post({ accion: 'ingresar', clave: 'MiClaveSegura2026' }).token;
let cf = post({ accion: 'guardarConfig', token: T4, datos: { precios: { kioscos: 15000, camisetas: 18000, telefonos: 29.99 }, remitente: 'Apps de Nicolás', responderA: 'Ventas@Mis-Apps.com' } });
c('guarda precios, remitente y responder-a', cf.ok && cf.datos.apps[0].precio === 15000 && cf.datos.responderA === 'ventas@mis-apps.com' && cf.datos.envia === 'ventas.apps@gmail.com', cf);
c('precio negativo rechazado', !post({ accion: 'guardarConfig', token: T4, datos: { precios: { kioscos: -1, camisetas: 1, telefonos: 1 } } }).ok);
c('responder-a inválido rechazado', !post({ accion: 'guardarConfig', token: T4, datos: { responderA: 'nada' } }).ok);
const idT = ult[0];
let pg = post({ accion: 'registrarPago', token: T4, id: idT, datos: { monto: 30, meses: 3, medio: 'Mercado Pago', nota: '=HACK()' } });
c('registrar pago: activa, corre vence 3 meses', pg.ok && pg.datos.cliente.estado === 'ACTIVO' && pg.datos.cliente.plan === 'Trimestral' && pg.datos.cliente.vence > ctx.sumarDias(ctx.hoy(), 80), pg);
c('pago guardado sin fórmula', hojas.Pagos.c.length === 2 && String(hojas.Pagos.c[1][8]).startsWith("'"));
c('pago pide activar a la app', JSON.parse(JSON.parse(fetches[fetches.length - 1].o.payload).cuerpo).operacion === 'activar');
c('monto inválido rechazado', !post({ accion: 'registrarPago', token: T4, id: idT, datos: { monto: 0, meses: 1 } }).ok);
c('meses inválidos rechazados', !post({ accion: 'registrarPago', token: T4, id: idT, datos: { monto: 10, meses: 5 } }).ok);
c('pago sin sesión rechazado', post({ accion: 'registrarPago', id: idT, datos: { monto: 10, meses: 1 } }).codigo === 'SESION');
const rs = post({ accion: 'resumen', token: T4 }).datos;
c('resumen con ingresos por app y mensual estimado', rs.porApp.telefonos.ingresosMes === 30 && rs.porApp.telefonos.mrr === 29.99 && rs.moneda === 'USD' && Object.keys(rs.ingresosPorMes).length === 6, rs.porApp.telefonos);
c('lista de pagos', post({ accion: 'pagos', token: T4, id: idT }).datos.length === 1);
mails.length = 0; ctx.enviarMail(Object.assign({}, ctx.buscar(idT), { sin_mails: '' }), 1);
c('mails con responder-a', mails[0] && mails[0].replyTo === 'ventas@mis-apps.com' && mails[0].name === 'Apps de Nicolás');
c('sumarMeses fin de mes', ctx.sumarMeses('2026-01-31', 1) === '2026-02-28' && ctx.sumarMeses('2026-12-15', -1) === '2026-11-15');

// fechas convertidas por la planilla (hoja copiada sin formato texto)
const filaD = hojas.Clientes.c[1]; const venceOrig = filaD[10]; filaD[10] = new Date(venceOrig + 'T12:00:00-03:00');
const leido = ctx.tabla('Clientes').filas[0];
c('fecha Date se lee como yyyy-MM-dd', leido.vence === venceOrig, leido.vence);
filaD[10] = venceOrig;
mails.length = 0; ctx.enviarMail(Object.assign({}, ctx.buscar(idT), { sin_mails: '' }), 1);
c('mail con link al manual', /manual\.html/.test(mails[0].htmlBody) && /Ver el manual/.test(mails[0].body));
mails.length = 0; ctx.enviarMail(Object.assign({}, ctx.buscar(idT), { sin_mails: '' }), 2);
c('mail con texto plano y fecha linda', mails[0] && /\d{2}\/\d{2}\/\d{4}/.test(mails[0].body) && !/<p>/.test(mails[0].body), mails[0] && mails[0].body);

// ── Planes y cobro automático ──
const T5 = post({ accion: 'ingresar', clave: 'MiClaveSegura2026' }).token;
const planes = { kioscos: { mensual: { precio: 25, link: 'https://pagar.ej/k1', planId: 'pk1' }, trimestral: { precio: 67.5, link: 'https://pagar.ej/k3', planId: 'pk3' }, anual: { precio: 250, link: 'https://pagar.ej/k12', planId: '' } },
  camisetas: { mensual: { precio: 20 }, trimestral: {}, anual: {} }, telefonos: { mensual: { precio: 30 }, trimestral: {}, anual: {} } };
c('guardar planes', post({ accion: 'guardarConfig', token: T5, datos: { planes } }).ok);
c('link no https rechazado', !post({ accion: 'guardarConfig', token: T5, datos: { planes: { ...planes, kioscos: { ...planes.kioscos, mensual: { precio: 25, link: 'javascript:alert(1)' } } } } }).ok);
const cfg = post({ accion: 'config', token: T5 }).datos;
c('config trae planes y webhook', cfg.planes.kioscos.trimestral.precio === 67.5 && /webhook=/.test(cfg.webhook));
const tokW = cfg.webhook.split('webhook=')[1];
const wh = (b, t, prov) => JSON.parse(ctx.doPost({ parameter: { webhook: t === undefined ? tokW : t, proveedor: prov || '' }, postData: { contents: JSON.stringify(b) } }).t);
const idK = ctx.tabla('Clientes').filas.find(f => f.app === 'kioscos' && f.estado !== 'BAJA');
const pagosAntes = hojas.Pagos.c.length;
c('webhook con token falso rechazado', !wh({ id: 'x1', status: 'SUCCEEDED', amount: 25 }, 'falso').ok && hojas.Pagos.c.length === pagosAntes);
c('webhook pago rechazado se ignora', wh({ payment: { id: 'r1', status: 'FAILED', amount: 25, customer: { email: idK.email } } }).ignorado);
const venceAntes = idK.vence;
let w = wh({ type: 'SubscriptionPayment', payment: { id: 'r2', status: 'SUCCEEDED', amount: 67.5, customer: { email: idK.email }, subscription: { planId: 'pk3' } } });
const k2 = ctx.buscar(idK.id);
c('aviso de Rebill sin verificar: no activa solo, queda para asignar a mano', /sin verificar/.test(w.sinAsignar || '') && k2.plan !== 'Trimestral', [w, k2.plan, k2.vence]);
c('webhook repetido no duplica', wh({ payment: { id: 'r2', status: 'SUCCEEDED', amount: 67.5, customer: { email: idK.email } } }).repetido && hojas.Pagos.c.length === pagosAntes + 1);
w = wh({ data: { id: 'r3', status: 'paid', amount: 250, customer: { email: idK.email.toUpperCase() } } });
c('aviso por monto (anual) y mail en mayúsculas: también queda para confirmar', /sin verificar/.test(w.sinAsignar || '') && ctx.buscar(idK.id).plan !== 'Anual', w);
w = wh({ payment: { id: 'r4', status: 'SUCCEEDED', amount: 25, customer: { email: 'desconocido@x.com' } } });
c('pago de mail desconocido queda sin asignar', !!w.sinAsignar && hojas.Pagos.c.length === pagosAntes + 3);
w = wh({ payment: { id: 'r5', status: 'SUCCEEDED', amount: 99, customer: { email: idK.email } } });
c('monto que no coincide queda sin asignar', /no coincide/.test(w.sinAsignar || ''), w);
const rs2 = post({ accion: 'resumen', token: T5 }).datos;
c('resumen muestra pagos sin asignar', rs2.sinAsignar.length === 4, rs2.sinAsignar.length);
c('MRR anual cuenta /12', rs2.porApp.kioscos.mrr >= 250 / 12 - 0.01, rs2.porApp.kioscos);
const pSin = rs2.sinAsignar.find(p => p.ref === 'r4');
c('asignar a mano', post({ accion: 'asignarPago', token: T5, pagoId: pSin.id, clienteId: idK.id }).ok && !ctx.tabla('Pagos').filas.some(f => f.id === pSin.id) && ctx.tabla('Pagos').filas.some(f => f.ref === 'r4' && f.cliente_id === idK.id));
mails.length = 0; ctx.enviarMail(Object.assign({}, ctx.buscar(idK.id), { sin_mails: '' }), 2);
c('mail de fin de prueba con botones de planes', /pagar\.ej\/k3/.test(mails[0].htmlBody) && /Trimestral/.test(mails[0].htmlBody), mails[0] && mails[0].htmlBody);
// Mercado Pago: sin token no procesa
c('mercadopago sin token avisa', /MP_ACCESS_TOKEN/.test(wh({ type: 'payment', data: { id: '123' } }, undefined, 'mercadopago').error || ''));

// ── Botón de arrepentimiento / baja ──
const cli = ctx.tabla('Clientes').filas.find(f => f.estado !== 'BAJA');
mails.length = 0;
c('solicitud sin tipo rechazada', !post({ accion: 'solicitud', email: cli.email, t: 5000 }).ok);
c('solicitud bot (rápida) no guarda', post({ accion: 'solicitud', tipo: 'BAJA', email: cli.email, t: 100 }).ok && (!hojas.Solicitudes || hojas.Solicitudes.c.length <= 1));
let sol = post({ accion: 'solicitud', tipo: 'BAJA', email: cli.email.toUpperCase(), app: cli.app, motivo: '=HACK()', t: 5000 });
c('solicitud de baja: código y pide confirmar', sol.ok && /^TA-\d{6}-[A-F0-9]{5}$/.test(sol.codigo) && sol.confirmar, sol);
c('mail al cliente con código y enlace', mails.some(m => m.to === cli.email && m.htmlBody.indexOf(sol.codigo) >= 0 && /confirmar=/.test(m.htmlBody)));
c('aviso al administrador', mails.some(m => /⚠️/.test(m.subject)));
c('motivo sin fórmula', String(hojas.Solicitudes.c[1][6]).startsWith("'"));
c('todavía no se dio de baja', ctx.buscar(cli.id).estado !== 'BAJA');
const tokSol = hojas.Solicitudes.c[1][8];
c('confirmar con token falso', /no es válido/.test(ctx.doGet({ parameter: { confirmar: 'f'.repeat(32) } }).h));
c('confirmar da de baja y corta mails', /quedó confirmada/.test(ctx.doGet({ parameter: { confirmar: tokSol } }).h) && ctx.buscar(cli.id).estado === 'BAJA' && ctx.buscar(cli.id).sin_mails === 'SI');
const sol2 = post({ accion: 'solicitud', tipo: 'ARREPENTIMIENTO', email: 'nadie@x.com', t: 5000 });
c('mail sin cuenta: código igual, sin confirmar', sol2.ok && sol2.codigo && !sol2.confirmar);
const T6 = post({ accion: 'ingresar', clave: 'MiClaveSegura2026' }).token;
const rs3 = post({ accion: 'resumen', token: T6 }).datos;
c('resumen lista solicitudes pendientes', rs3.solicitudes.length === 2 && !('token' in rs3.solicitudes[0]));
c('resolver solicitud', post({ accion: 'resolverSolicitud', token: T6, codigo: sol.codigo }).ok && post({ accion: 'resumen', token: T6 }).datos.solicitudes.length === 1);

const T3 = post({ accion: 'ingresar', clave: 'MiClaveSegura2026' }).token; const sa = post({ accion: 'salir', token: T3 }), re = post({ accion: 'resumen', token: T3 }); c('salir invalida el token', sa.ok && re.codigo === 'SESION', [sa, re.codigo, re.error]);
console.log(`\n${ok} ok, ${mal} mal`);
// fechas guardadas como texto largo
{ const S2 = require('./sim').crear('../apps-script/Panel.gs'); S2.ctx.instalar();
  S2.post({ accion: 'registrar', app: 'kioscos', negocio: 'K', nombre: 'A', email: 'fx@x.com', telefono: '1', t: 8000 });
  S2.hojas.Clientes.c[1][10] = 'Fri Dec 18 2026 00:00:00 GMT-0300 (hora estándar de Argentina)';
  const v = S2.ctx.tabla('Clientes').filas[0].vence;
  S2.ctx.instalar();
  console.log((v === '2026-12-18' && S2.hojas.Clientes.c[1][10] === '2026-12-18') ? '✔ fecha en texto largo se corrige' : '✘ fecha en texto largo ' + v + ' / ' + S2.hojas.Clientes.c[1][10]); }
// ── Sucursal avisada por la app de kioscos ──
{ const S3 = require('./sim').crear('../apps-script/Panel.gs'); S3.ctx.instalar();
  S3.post({ accion: 'registrar', app: 'kioscos', negocio: 'Kiosco Ana', nombre: 'Ana', email: 'ana@k.com', telefono: '1', t: 8000 });
  const madre = S3.ctx.tabla('Clientes').filas[0];
  const firmar = c => require('crypto').createHmac('sha256', S3.props.SECRETO_PUENTE).update(c).digest('hex');
  const cuerpo = JSON.stringify({ ts: Date.now(), origen: madre.slug, codigo: madre.slug + '-centro', negocio: 'Kiosco Ana – Centro', link: 'https://tuappdenegocio.com.ar/kioscos/app/?k=x' });
  const r1 = S3.post({ accion: 'sucursal', cuerpo, firma: firmar(cuerpo) });
  const filas = S3.ctx.tabla('Clientes').filas;
  const ok1 = r1.ok && filas.length === 2 && filas[1].grupo === madre.id && filas[0].grupo === madre.id && filas[1].email === 'ana@k.com' && filas[1].estado === 'PRUEBA';
  const r2 = S3.post({ accion: 'sucursal', cuerpo, firma: 'f'.repeat(64) });
  const c2 = JSON.stringify({ ts: Date.now() - 10 * 60e3, origen: madre.slug, codigo: 'otro', negocio: 'x', link: '' });
  const r3 = S3.post({ accion: 'sucursal', cuerpo: c2, firma: firmar(c2) });
  console.log(ok1 ? '✔ sucursal: alta agrupada con la principal' : '✘ sucursal alta ' + JSON.stringify([r1, filas]));
  console.log(!r2.ok && !r3.ok ? '✔ sucursal: firma falsa o vencida rechazada' : '✘ sucursal seguridad');
}
// ── Un solo pago para todas las sucursales ──
{ const S4 = require('./sim').crear('../apps-script/Panel.gs'); S4.ctx.instalar();
  S4.post({ accion: 'registrar', app: 'kioscos', negocio: 'Kiosco Ana', nombre: 'Ana', email: 'ana@k.com', telefono: '1', t: 8000 });
  const madre = S4.ctx.tabla('Clientes').filas[0];
  const firmar = c => require('crypto').createHmac('sha256', S4.props.SECRETO_PUENTE).update(c).digest('hex');
  const cuerpo = JSON.stringify({ ts: Date.now(), origen: madre.slug, codigo: madre.slug + '-once', negocio: 'Kiosco Ana – Once', link: 'https://x/?k=1' });
  S4.post({ accion: 'sucursal', cuerpo, firma: firmar(cuerpo) });
  let suc = S4.ctx.tabla('Clientes').filas[1];
  const t = (n, v, x) => console.log((v ? '✔ ' : '✘ ') + n + (v ? '' : ' ' + JSON.stringify(x)));
  t('la sucursal copia estado y vencimiento y no recibe mails', suc.estado === madre.estado && suc.vence === madre.vence && suc.sin_mails === 'SI', suc);
  const T = S4.post({ accion: 'ingresar', clave: 'cambiar-esta-clave' }).token;
  S4.post({ accion: 'registrarPago', token: T, id: suc.id, datos: { monto: 250, meses: 12, medio: 'Transferencia' } });
  const filas = S4.ctx.tabla('Clientes').filas;
  t('pagar en la sucursal se aplica a la principal y arrastra a la sucursal', filas[0].estado === 'ACTIVO' && filas[0].plan === 'Anual' && filas[1].estado === 'ACTIVO' && filas[1].vence === filas[0].vence && S4.ctx.tabla('Pagos').filas.every(p => p.cliente_id === filas[0].id), filas);
  const rs = S4.post({ accion: 'resumen', token: T }).datos;
  t('el resumen no cuenta la sucursal como otro cliente', rs.porApp.kioscos.ACTIVO === 1 && rs.sucursales === 1, rs.porApp.kioscos);
  S4.post({ accion: 'cambiarEstado', token: T, id: filas[0].id, estado: 'SUSPENDIDO' });
  t('suspender la principal suspende la sucursal', S4.ctx.tabla('Clientes').filas[1].estado === 'SUSPENDIDO');
}
