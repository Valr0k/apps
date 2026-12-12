const { crear } = require('./sim');
const S = crear(__dirname + '/../apps-script/Panel.gs');
let n = 0, m = 0; const c = (t, v, x) => { v ? n++ : (m++, console.log('✘', t, x === undefined ? '' : JSON.stringify(x))); };
S.ctx.instalar && S.ctx.instalar();
S.props.SECRETO_PUENTE = 'x'.repeat(64); S.autoConfirmar = false; S.props.URL_APP_kioscos = 'https://script.google.com/macros/s/APP/exec';
const reg = (email, extra = {}) => S.post(Object.assign({ accion: 'registrar', app: 'kioscos', nombre: 'Ana', negocio: 'Kiosco Ana', email, t: 5000 }, extra));
let r = reg('ana@mail.com');
c('registro responde ok y pide confirmar', r.ok && r.confirmar, r);
const cli = () => S.ctx.tabla('Clientes').filas;
c('queda SIN CONFIRMAR', cli()[0].estado === 'SIN CONFIRMAR', cli()[0]);
c('no se creó la app todavía', S.fetches.length === 0);
const mail = S.mails.find(x => x.to === 'ana@mail.com');
c('mail de confirmación', mail && /Confirmá tu mail/.test(mail.subject), S.mails.map(x => x.subject));
const token = (String((mail && (mail.htmlBody || mail.body)) || '').match(/\?alta=([a-f0-9]{32})/) || [])[1];
c('el mail trae el link', !!token);
c('no manda seguimientos sin confirmar', (S.ctx.procesarSeguimientos(), !S.mails.some(x => x.to === 'ana@mail.com' && x !== mail)));
const pag = S.ctx.doGet({ parameter: { alta: token } });
c('confirmar muestra listo', /Listo/.test(pag.h), pag.h);
c('pasa a PRUEBA', cli()[0].estado === 'PRUEBA', cli()[0]);
S.ctx.procesarAltas();
c('después de confirmar se crea la app', S.fetches.length >= 1, S.fetches.length);
c('link usado otra vez no duplica', /ya estaba/.test(S.ctx.doGet({ parameter: { alta: token } }).h));
c('link inventado', /no es válido/.test(S.ctx.doGet({ parameter: { alta: 'f'.repeat(32) } }).h));
// re-registro con el mismo mail: no revela nada
S.avanzar(11 * 60e3);
c('mismo mail ya confirmado: misma respuesta', reg('ana@mail.com').confirmar === true);
// tope diario
S.props.REG_DIA = S.ctx.hoy() + '|80';
c('tope diario', !reg('otro@mail.com').ok);
// captcha (solo si hay TURNSTILE_SECRET)
S.props.REG_DIA = ''; S.props.TURNSTILE_SECRET = 'secreto';
c('con captcha activo, sin token → error', /verificación/.test(reg('cap1@mail.com').error || ''));
S.ctx.__respuestaApp = { success: false };
c('token inválido → error', /robot/.test(reg('cap2@mail.com', { cf: 'tok' }).error || ''));
S.ctx.__respuestaApp = { success: true, hostname: 'tuappdenegocio.com.ar' };
c('token válido → registra', reg('cap3@mail.com', { cf: 'tok' }).confirmar === true);
const fc = S.fetches[S.fetches.length - 2] || {};
c('consulta siteverify', S.fetches.some(f => /turnstile\/v0\/siteverify/.test(f.u)));
S.ctx.__respuestaApp = { success: true, hostname: 'otro-sitio.com' };
c('token de otro sitio → error', /robot/.test(reg('cap4@mail.com', { cf: 'tok' }).error || ''));
delete S.props.TURNSTILE_SECRET;
// login admin con hash nuevo y bloqueo por equipo
S.props.ADMIN_HASH = S.ctx.hashGuardar('clave-admin-123');
for (let i = 0; i < 5; i++) S.post({ accion: 'ingresar', clave: 'mal', equipo: 'atac' });
c('atacante bloqueado', !S.post({ accion: 'ingresar', clave: 'clave-admin-123', equipo: 'atac' }).ok);
c('admin entra desde su equipo', S.post({ accion: 'ingresar', clave: 'clave-admin-123', equipo: 'pc' }).ok);
console.log(n, 'ok', m, 'mal');
