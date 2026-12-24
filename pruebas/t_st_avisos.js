// Servicio técnico: mail automático al cliente, checklist de ingreso y salida, firma
const { crear } = require('./sim_tec');
const S = crear(); S.alta('taller', 'clave-dueno-1');
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x).slice(0, 400))); };
const mails = []; let cuota = 100;
S.ctx.MailApp = { sendEmail: o => { mails.push(o); }, getRemainingDailyQuota: () => cuota };
const P = o => S.post(Object.assign({ negocio: 'taller', equipo: 'pc' }, o));
const D = P({ accion: 'ingresar', clave: 'clave-dueno-1' }).sesion;
const base = { cliente: 'Carla Pérez', telefono: '11 5555-1234', tipo: 'Celular', marca: 'Samsung', modelo: 'A54', imei: '490154203237518', falla: 'Pantalla rota' };
let r = P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({ id: 'ord-con-mail', email: 'Carla@Gmail.com', checklist: { 'Enciende': 'ok', 'Cámaras': 'falla', 'Inventado': 'ok', 'Carga': 'raro' } }, base) });
c('guarda la orden con mail', r.ok, r);
let o = r.ordenes.find(x => x.id === 'ord-con-mail');
c('mail en minúsculas', o.email === 'carla@gmail.com', o.email);
c('checklist filtrado (solo ítems y valores válidos)', JSON.stringify(o.checklist) === JSON.stringify({ 'Enciende': 'ok', 'Cámaras': 'falla' }), o.checklist);
c('mail inválido → error', !P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({ email: 'nomail' }, base) }).ok);
c('la lista de prueba llega a la pantalla', (r.checklist || []).includes('Face ID / huella'));
// cambio de estado sin aviso (En diagnóstico) y con aviso (Esperando repuesto)
P({ accion: 'stEstado', clave: D, id: 'ord-con-mail', estado: 'En diagnóstico' });
c('En diagnóstico: no manda mail', mails.length === 0);
P({ accion: 'stPresupuesto', clave: D, id: 'ord-con-mail', items: [{ tipo: 'mano', desc: 'Cambio de módulo', cant: 1, precio: 45000 }] });
c('presupuesto → mail "Presupuestado"', mails.length === 1 && /Presupuestado/.test(mails[0].subject) && mails[0].to === 'carla@gmail.com', mails[0]);
c('el mail trae el link para aprobar', /orden\.html\?n=taller&t=/.test(mails[0].body) && /aprobar/.test(mails[0].htmlBody));
c('el mail sale con el nombre del negocio', mails[0].name && mails[0].name.length > 0, mails[0].name);
r = P({ accion: 'stEstado', clave: D, id: 'ord-con-mail', estado: 'Listo para retirar' });
c('Listo para retirar → mail', mails.length === 2 && /listo para retirar/i.test(mails[1].body), mails[1] && mails[1].body);
c('queda anotado en el historial', r.historial.some(h => /Aviso enviado por mail/.test(h.nota)));
// orden sin mail: no manda
P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({ id: 'ord-sin-mail' }, base) });
P({ accion: 'stEstado', clave: D, id: 'ord-sin-mail', estado: 'Listo para retirar' });
c('sin mail del cliente: no manda', mails.length === 2);
// avisos apagados
P({ accion: 'stConf', clave: D, datos: { avisosMail: false, emailRespuesta: 'local@gmail.com' } });
P({ accion: 'stEstado', clave: D, id: 'ord-con-mail', estado: 'Esperando repuesto' });
c('avisos apagados: no manda', mails.length === 2);
P({ accion: 'stConf', clave: D, datos: { avisosMail: true } });
P({ accion: 'stEstado', clave: D, id: 'ord-con-mail', estado: 'Listo para retirar' });
c('responder a: el mail del local', mails.length === 3 && mails[2].replyTo === 'local@gmail.com', mails[2]);
c('mail de respuesta inválido → error', !P({ accion: 'stConf', clave: D, datos: { emailRespuesta: 'x@' } }).ok);
// cuota agotada: el estado cambia igual
cuota = 1; r = P({ accion: 'stEstado', clave: D, id: 'ord-con-mail', estado: 'Esperando repuesto' });
c('sin cuota: cambia el estado y avisa en el historial', r.ok && mails.length === 3 && r.historial.some(h => /límite diario/.test(h.nota)), r.error);
cuota = 100;
// si el mail falla, el estado igual cambia
S.ctx.MailApp.sendEmail = () => { throw new Error('servicio caído'); };
r = P({ accion: 'stEstado', clave: D, id: 'ord-con-mail', estado: 'Listo para retirar' });
c('mail con error: el estado cambia igual', r.ok && r.ordenes.find(x => x.id === 'ord-con-mail').estado === 'Listo para retirar' && r.historial.some(h => /No se pudo mandar/.test(h.nota)), r);
S.ctx.MailApp.sendEmail = o => mails.push(o);
// firma
const firma = 'data:image/png;base64,' + 'iVBORw0KGgo'.padEnd(800, 'A');
c('firma inválida → error', !P({ accion: 'stFirma', clave: D, id: 'ord-con-mail', firma: 'data:image/jpeg;base64,xx' }).ok);
c('firma enorme → error', !P({ accion: 'stFirma', clave: D, id: 'ord-con-mail', firma: 'data:image/png;base64,' + 'A'.repeat(50000) }).ok);
r = P({ accion: 'stFirma', clave: D, id: 'ord-con-mail', firma });
o = r.ordenes.find(x => x.id === 'ord-con-mail');
c('firma guardada: la lista muestra "firmada" pero no la imagen', r.ok && o.firmada === true && o.firma === undefined && o.firmaFecha, o);
c('no se puede firmar dos veces', !P({ accion: 'stFirma', clave: D, id: 'ord-con-mail', firma }).ok);
const fv = P({ accion: 'stFirmaVer', clave: D, id: 'ord-con-mail' });
c('stFirmaVer devuelve la imagen', fv.ok && fv.firma === firma);
r = P({ accion: 'stGuardarOrden', clave: D, datos: Object.assign({ id: 'ord-con-mail', email: 'carla@gmail.com' }, base) });
c('editar la orden no borra la firma', P({ accion: 'stFirmaVer', clave: D, id: 'ord-con-mail' }).firma === firma);
c('editar sin mandar checklist lo conserva', JSON.stringify(r.ordenes.find(x => x.id === 'ord-con-mail').checklist) === JSON.stringify({ 'Enciende': 'ok', 'Cámaras': 'falla' }));
// control de salida
const foto = 'https://lh3.googleusercontent.com/d/abc123';
r = P({ accion: 'stSalida', clave: D, id: 'ord-con-mail', datos: { checklistSalida: { 'Enciende': 'ok', 'Cámaras': 'ok' }, fotosSalida: [foto, 'https://malo.com/x.jpg'] } });
o = r.ordenes.find(x => x.id === 'ord-con-mail');
c('control de salida guardado (solo fotos de Drive)', r.ok && o.checklistSalida['Cámaras'] === 'ok' && o.fotosSalida.length === 1 && o.fotosSalida[0] === foto, o);
// técnico
P({ accion: 'stTecnicos', clave: D, lista: [{ nombre: 'Tito', clave: 'clave-tecnico-1', rol: 'tecnico' }] });
const T = P({ accion: 'ingresar', clave: 'clave-tecnico-1' }).sesion;
P({ accion: 'stGuardarOrden', clave: T, datos: Object.assign({ id: 'ord-tec' }, base) });
c('el técnico puede hacer el control de salida', P({ accion: 'stSalida', clave: T, id: 'ord-tec', datos: { checklistSalida: { 'Enciende': 'ok' } } }).ok);
c('el técnico puede guardar la firma', P({ accion: 'stFirma', clave: T, id: 'ord-tec', firma }).ok);
console.log(`t_st_avisos: ${n} ok, ${m} mal`); process.exit(m ? 1 : 0);
