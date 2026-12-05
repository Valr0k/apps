// Demostración del panel con datos de ejemplo (solo se carga si tocás "Ver demostración").
// Todo vive en memoria: al recargar la página vuelve a empezar.
(function () {
  const APPS = { kioscos: 'Gestión de Kioscos', camisetas: 'Gestión de Indumentaria Deportiva', telefonos: 'Stock y Catálogo de Tecnología' };
  const precios = { kioscos: 25, camisetas: 20, telefonos: 30 };
  const cfg = { remitente: 'Nicolás Ríos', responderA: '' };
  const iso = d => d.toISOString().slice(0, 10);
  const hoyD = new Date(); hoyD.setHours(12, 0, 0, 0);
  const hoy = iso(hoyD);
  const dias = (f, n) => { const d = new Date(f + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const meses = (f, n) => { const d = new Date(f + 'T12:00:00Z'), dia = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
    d.setUTCDate(Math.min(dia, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return iso(d); };

  const negocios = [
    ['kioscos', 'Maxi Kiosco El Sol', 'Diego', 'google', 'ACTIVO'], ['kioscos', 'Kiosco 24 Horas', 'Laura', 'instagram', 'ACTIVO'],
    ['kioscos', 'Drugstore Centro', 'Martín', 'facebook', 'PRUEBA'], ['kioscos', 'Kiosco La Esquina', 'Sofía', 'google', 'SUSPENDIDO'],
    ['kioscos', 'Maxikiosco Palermo', 'Pablo', 'mail', 'ACTIVO'], ['kioscos', 'Kiosco Avenida', 'Rocío', 'instagram', 'PRUEBA'],
    ['camisetas', 'Golazo Store', 'Franco', 'instagram', 'ACTIVO'], ['camisetas', 'La Diez Indumentaria', 'Julieta', 'instagram', 'ACTIVO'],
    ['camisetas', 'Retro Fútbol BA', 'Tomás', 'facebook', 'PRUEBA'], ['camisetas', 'Hincha Shop', 'Carla', 'google', 'ACTIVO'],
    ['camisetas', 'Vestuario Sur', 'Nahuel', 'directo', 'PRUEBA'],
    ['telefonos', 'Tech Point', 'Lucas', 'google', 'ACTIVO'], ['telefonos', 'iStore Belgrano', 'Agustina', 'google', 'ACTIVO'],
    ['telefonos', 'Cell House', 'Matías', 'instagram', 'PRUEBA'], ['telefonos', 'Mundo Celular', 'Valentina', 'facebook', 'SUSPENDIDO'],
    ['telefonos', 'Imports Premium', 'Joaquín', 'mail', 'ACTIVO']
  ];
  const clientes = [], pagos = [], eventos = [];
  negocios.forEach(([app, negocio, nombre, origen, estado], i) => {
    const alta = dias(hoy, -(estado === 'PRUEBA' ? 2 + i % 10 : 20 + i * 9));
    const vence = estado === 'PRUEBA' ? dias(alta, 14) : estado === 'SUSPENDIDO' ? dias(hoy, -6 - i) : dias(hoy, 3 + (i * 7) % 28);
    const c = { id: 'C' + (100 + i), app, negocio, nombre, email: nombre.toLowerCase() + '@ejemplo.com', telefono: '11' + (40000000 + i * 1371),
      ciudad: 'CABA', estado, plan: estado === 'PRUEBA' ? 'Prueba gratis' : 'Mensual', alta, vence, origen, campania: 'lanzamiento',
      medio: origen === 'google' ? 'cpc' : 'social', slug: negocio.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-a' + i, acceso: 'https://ejemplo.app/' + i, notas: '' };
    clientes.push(c);
    eventos.push({ fecha: alta + ' 10:00', cliente_id: c.id, tipo: 'alta', detalle: 'Registro desde ' + origen });
    if (estado !== 'PRUEBA') {
      // el último pago fue hace pocos días (o antes de suspenderse) y hacia atrás, uno por mes hasta el alta
      let f = estado === 'SUSPENDIDO' ? dias(vence, -30) : dias(hoy, -(i % 6));
      while (f >= dias(alta, 14)) {
        pagos.push({ id: 'P' + pagos.length, fecha: f, cliente_id: c.id, app, negocio, monto: String(precios[app]), meses: '1', medio: ['Mercado Pago', 'Transferencia', 'Efectivo'][pagos.length % 3], nota: '' });
        f = meses(f, -1);
      }
    }
  });

  function resumen() {
    const r = { porApp: {}, porOrigen: {}, porDia: {}, total: clientes.length, porVencer: [], precios: Object.assign({}, precios), ingresosPorMes: {}, moneda: 'USD' };
    Object.keys(APPS).forEach(k => { r.porApp[k] = { PRUEBA: 0, ACTIVO: 0, SUSPENDIDO: 0, BAJA: 0, registros: 0, ingresosMes: 0, ingresosMesAnterior: 0, ingresosTotal: 0, mrr: 0 }; });
    const mes = hoy.slice(0, 7), mesAnt = meses(mes + '-01', -1).slice(0, 7);
    for (let m = -5; m <= 0; m++) r.ingresosPorMes[meses(mes + '-01', m).slice(0, 7)] = {};
    pagos.forEach(p => {
      const a = r.porApp[p.app], monto = Number(p.monto), m = p.fecha.slice(0, 7);
      a.ingresosTotal += monto; if (m === mes) a.ingresosMes += monto; if (m === mesAnt) a.ingresosMesAnterior += monto;
      if (r.ingresosPorMes[m]) r.ingresosPorMes[m][p.app] = (r.ingresosPorMes[m][p.app] || 0) + monto;
    });
    const hace30 = dias(hoy, -29);
    clientes.forEach(f => {
      r.porApp[f.app][f.estado]++; r.porApp[f.app].registros++;
      const o = f.origen || 'directo'; r.porOrigen[o] = r.porOrigen[o] || { registros: 0, activos: 0 };
      r.porOrigen[o].registros++; if (f.estado === 'ACTIVO') r.porOrigen[o].activos++;
      if (f.alta >= hace30) r.porDia[f.alta] = (r.porDia[f.alta] || 0) + 1;
      if ((f.estado === 'PRUEBA' || f.estado === 'ACTIVO') && f.vence >= hoy && f.vence <= dias(hoy, 7)) r.porVencer.push({ id: f.id, app: f.app, negocio: f.negocio, estado: f.estado, vence: f.vence });
    });
    r.porVencer.sort((a, b) => a.vence < b.vence ? -1 : 1);
    Object.keys(r.porApp).forEach(k => { r.porApp[k].mrr = r.porApp[k].ACTIVO * precios[k]; });
    return r;
  }
  const buscar = id => { const c = clientes.find(x => x.id === id); if (!c) throw new Error('No existe ese cliente'); return c; };
  const ev = (id, tipo, detalle) => eventos.push({ fecha: hoy + ' ' + new Date().toTimeString().slice(0, 5), cliente_id: id, tipo, detalle });
  const config = () => ({ apps: Object.keys(APPS).map(k => ({ id: k, nombre: APPS[k], diasPrueba: 14, conectada: k !== 'camisetas', precio: precios[k] })),
    cuotaMails: 97, remitente: cfg.remitente, responderA: cfg.responderA, envia: 'tu-cuenta@gmail.com', mediosPago: ['Mercado Pago', 'Transferencia', 'Efectivo', 'Rebill', 'Otro'], moneda: 'USD',
    planes: planes, periodos: { mensual: { meses: 1, nombre: 'Mensual' }, trimestral: { meses: 3, nombre: 'Trimestral' }, anual: { meses: 12, nombre: 'Anual' } },
    webhook: 'https://script.google.com/macros/s/DEMO/exec?webhook=demo-token-secreto', mercadoPagoConectado: false });
  const planes = {}; Object.keys(precios).forEach(k => { planes[k] = { mensual: { precio: precios[k], link: '', planId: '' }, trimestral: { precio: precios[k] * 3 * 0.9, link: '', planId: '' }, anual: { precio: precios[k] * 10, link: '', planId: '' } }; });

  window.DEMO_API = async function (accion, d) {
    const ok = datos => ({ ok: true, datos });
    switch (accion) {
      case 'ingresar': return { ok: true, token: 'demo' };
      case 'resumen': return ok(resumen());
      case 'clientes': return ok(clientes.map(c => Object.assign({}, c)));
      case 'eventos': return ok(eventos.filter(e => e.cliente_id === d.id).slice().reverse());
      case 'pagos': return ok(pagos.filter(p => !d.id || p.cliente_id === d.id).slice().reverse());
      case 'config': return ok(config());
      case 'guardarConfig':
        if (d.datos.precios) Object.assign(precios, d.datos.precios);
        if (d.datos.planes) { Object.assign(planes, d.datos.planes); Object.keys(planes).forEach(k => { precios[k] = planes[k].mensual.precio; }); }
        if (d.datos.remitente !== undefined) cfg.remitente = d.datos.remitente;
        if (d.datos.responderA !== undefined) cfg.responderA = d.datos.responderA;
        return ok(config());
      case 'cambiarEstado': { const c = buscar(d.id); ev(c.id, 'estado', c.estado + ' → ' + d.estado); c.estado = d.estado;
        if (d.estado === 'ACTIVO' && c.vence < hoy) c.vence = dias(hoy, 30); if (d.estado === 'ACTIVO' && c.plan === 'Prueba gratis') c.plan = 'Mensual'; return ok(Object.assign({}, c)); }
      case 'extender': { const c = buscar(d.id); c.vence = dias(c.vence > hoy ? c.vence : hoy, d.dias); if (c.estado === 'SUSPENDIDO') c.estado = c.plan === 'Prueba gratis' ? 'PRUEBA' : 'ACTIVO';
        ev(c.id, 'vence', '+' + d.dias + ' días → ' + c.vence); return ok(Object.assign({}, c)); }
      case 'editar': { const c = buscar(d.id); Object.assign(c, d.campos); ev(c.id, 'edición', Object.keys(d.campos).join(', ')); return ok(Object.assign({}, c)); }
      case 'registrarPago': { const c = buscar(d.id), m = Number(d.datos.meses), monto = Math.round(Number(d.datos.monto) * 100) / 100;
        if (!(monto > 0)) throw new Error('Monto inválido');
        c.vence = meses(c.vence > hoy ? c.vence : hoy, m); c.estado = 'ACTIVO'; c.plan = { 1: 'Mensual', 3: 'Trimestral', 12: 'Anual' }[m] || m + ' meses';
        const p = { id: 'P' + pagos.length, fecha: hoy, cliente_id: c.id, app: c.app, negocio: c.negocio, monto: String(monto), meses: String(m), medio: d.datos.medio, nota: d.datos.nota || '' };
        pagos.push(p); ev(c.id, 'pago', 'US$' + monto + ' · ' + m + (m === 1 ? ' mes' : ' meses') + ' · ' + p.medio + ' → vence ' + c.vence);
        return ok({ cliente: Object.assign({}, c), pago: p }); }
      case 'marketing': {
        const n = Number(d.dias) || 30, hoyD = new Date(), porDia = [], adsDia = [], regDia = {};
        let u = 0, cl = 0, co = 0;
        for (let i = n - 1; i >= 0; i--) { const f = new Date(hoyD); f.setDate(f.getDate() - i); const k = f.toISOString().slice(0, 10);
          const us = 20 + Math.round(30 * Math.abs(Math.sin(i / 3))), c = Math.round(us * .45), g = Math.round(c * .22 * 100) / 100;
          porDia.push({ fecha: k, usuarios: us, conversiones: i % 4 ? 0 : 1 }); adsDia.push({ fecha: k, clics: c, costo: g, conversiones: i % 5 ? 0 : 1 });
          if (i % 4 === 0) regDia[k] = 1 + (i % 3 === 0 ? 1 : 0); u += us; cl += c; co += g; }
        const regs = Object.values(regDia).reduce((a, b) => a + b, 0);
        return ok({ dias: n, desde: porDia[0].fecha, hasta: porDia[n - 1].fecha, registros: { total: regs, google: Math.round(regs * .7), meta: 0, porDia: regDia },
          ga4: { usuarios: u, sesiones: Math.round(u * 1.3), interaccion: .58, conversiones: regs, porDia,
            canales: [{ canal: 'google / cpc', sesiones: Math.round(u * .6), conversiones: Math.round(regs * .7) }, { canal: '(direct) / (none)', sesiones: Math.round(u * .25), conversiones: 1 }, { canal: 'instagram / social', sesiones: Math.round(u * .15), conversiones: 1 }],
            paginas: [{ pagina: '/kioscos.html', sesiones: Math.round(u * .5), conversiones: 4 }, { pagina: '/camisetas.html', sesiones: Math.round(u * .25), conversiones: 2 }, { pagina: '/telefonos.html', sesiones: Math.round(u * .2), conversiones: 1 }] },
          ads: { moneda: 'USD', actualizado: hoy + ' 06:00', total: { impresiones: cl * 14, clics: cl, costo: Math.round(co * 100) / 100, conversiones: Math.round(regs * .7) }, porDia: adsDia,
            campanias: [{ campania: 'Kioscos - Búsqueda', impresiones: cl * 6, clics: Math.round(cl * .45), costo: Math.round(co * 45) / 100, conversiones: 3 },
              { campania: 'Indumentaria - Búsqueda', impresiones: cl * 4, clics: Math.round(cl * .3), costo: Math.round(co * 30) / 100, conversiones: 1 },
              { campania: 'Tecnología - Búsqueda', impresiones: cl * 4, clics: Math.round(cl * .25), costo: Math.round(co * 25) / 100, conversiones: 1 }] } });
      }
      case 'resolverSolicitud': return ok({});
      case 'asignarPago': throw new Error('En la demostración no hay pagos sin asignar');
      case 'reintentarAlta': return ok(Object.assign({}, buscar(d.id)));
      case 'cambiarClave': throw new Error('En la demostración no se cambia la clave');
      case 'salir': return { ok: true };
      default: throw new Error('Acción desconocida');
    }
  };
})();
