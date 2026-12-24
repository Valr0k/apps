/* Servicio técnico — pantalla dentro del panel de Tecnología.
 * Usa window.ST_API (lo arma admin.html): llamar(datos), avisar(texto), achicarImagen(archivo, max), rol, usuario.
 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = v => escaparHtml(v);
  let D = null;            // último stDatos
  let vista = 'tablero';
  const ABIERTOS = ['Ingresado', 'En diagnóstico', 'Presupuestado', 'Aprobado', 'En reparación', 'Esperando repuesto', 'Listo para retirar'];
  const COLOR = { 'Ingresado': '#64748b', 'En diagnóstico': '#7c3aed', 'Presupuestado': '#b45309', 'Aprobado': '#0e7490', 'Rechazado': '#b91c1c',
    'En reparación': '#1d4ed8', 'Esperando repuesto': '#c2410c', 'Listo para retirar': '#15803d', 'Entregado': '#334155', 'Devuelto sin reparar': '#6b7280' };

  const plata = n => '$ ' + Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  const pagado = o => (o.pagos || []).reduce((s, p) => s + (Number(p.monto) || 0), 0);
  const idUnico = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const linkConsulta = o => o.token ? location.origin + '/telefonos/orden.html?n=' + encodeURIComponent(NEGOCIO) + '&t=' + o.token : '';
  const diasDesde = f => f ? Math.floor((Date.now() - new Date(f + 'T12:00:00').getTime()) / 864e5) : 0;

  /* ───────── IMEI (mismo algoritmo que el servidor) ───────── */
  function imeiValido(imei) {
    const s = String(imei || '').replace(/\D/g, '');
    if (!/^\d{15}$/.test(s)) return false;
    let suma = 0;
    for (let i = 0; i < 15; i++) { let d = Number(s[14 - i]); if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; } suma += d; }
    return suma % 10 === 0;
  }
  window.stImeiValido = imeiValido;

  /* ───────── datos ───────── */
  async function cargar() {
    try {
      const r = await ST_API.llamar({ accion: 'stDatos' }, nuevo => { D = nuevo; aplicarPendientes(); pintar(); });   // al instante si hay datos guardados
      D = r; aplicarPendientes(); pintar();
      if (r.offline) aviso('Sin conexión: ves lo último que se cargó en este equipo.');
    } catch (e) { $('st-cuerpo').innerHTML = '<div class="vacio">' + esc(e.message) + '</div>'; }
  }
  // Cambios hechos sin conexión que todavía no subieron: se muestran igual (con número provisorio)
  function pendientes() { try { return JSON.parse(localStorage.getItem('st_pendientes_' + NEGOCIO) || '[]'); } catch (e) { return []; } }
  function guardarPendientes(l) { try { localStorage.setItem('st_pendientes_' + NEGOCIO, JSON.stringify(l)); } catch (e) {} }
  function aplicarPendientes() {
    const cola = (typeof colaTec === 'function' ? colaTec() : []).map(x => (x.datos && x.datos.id) || x.id);
    const lista = pendientes().filter(p => cola.indexOf(p.ref) >= 0);   // lo que ya subió se descarta
    guardarPendientes(lista);
    lista.forEach(p => {
      if (p.tipo === 'orden' && !D.ordenes.some(o => o.id === p.orden.id)) D.ordenes.push(p.orden);
      if (p.tipo === 'estado') { const o = D.ordenes.find(x => x.id === p.id); if (o) o.estado = p.estado; }
    });
  }
  function aviso(t) { const a = $('st-aviso'); a.textContent = t; a.hidden = !t; }

  /* ───────── pintar ───────── */
  function pintar() {
    if (!D) return;
    document.querySelectorAll('#st-sub button[data-st]').forEach(b => b.classList.toggle('activa', b.dataset.st === vista));
    $('st-ajustes-btn').hidden = D.rol !== 'dueno';
    const bc = $('st-caja-btn'); if (bc) bc.hidden = D.rol !== 'dueno';
    const br = $('st-registro-btn'); if (br) br.hidden = D.rol === 'tecnico';
    const bp = $('st-reportes-btn'); if (bp) bp.hidden = D.rol !== 'dueno';
    $('st-filtros').hidden = !(vista === 'lista' || vista === 'tablero');
    // filtro de técnicos
    const ft = $('st-f-tecnico'), val = ft.value;
    ft.innerHTML = '<option value="">Todos los técnicos</option>' + D.tecnicos.map(t => '<option value="' + esc(t.id) + '">' + esc(t.nombre) + '</option>').join('');
    ft.value = val; ft.hidden = D.rol === 'tecnico';
    if (vista === 'tablero') pintarTablero();
    else if (vista === 'lista') pintarLista();
    else if (vista === 'nueva') pintarFormulario(null);
    else if (vista === 'ajustes') pintarAjustes();
    else if (vista === 'caja') pintarCaja();
    else if (vista === 'registro') pintarRegistro();
    else if (vista === 'reportes') pintarReportes();
  }
  function filtradas() {
    const q = $('st-buscar').value.trim().toLowerCase(), e = $('st-f-estado').value, t = $('st-f-tecnico').value;
    const desde = $('st-f-desde').value, hasta = $('st-f-hasta').value;
    return D.ordenes.filter(o => (!e || o.estado === e) && (!t || o.tecnicoId === t) && (!desde || o.fecha >= desde) && (!hasta || o.fecha <= hasta) &&
      (!q || [o.numero, o.imei, o.telefono, o.cliente, o.modelo, o.marca].some(x => String(x || '').toLowerCase().indexOf(q.replace(/^#/, '')) >= 0)))
      .sort((a, b) => (Number(b.numero) || 0) - (Number(a.numero) || 0));
  }
  function numero(o) { return o.numero ? '#' + o.numero : '<span title="Se asigna al volver la conexión">P-' + esc(String(o.id).slice(-4)) + '</span>'; }
  function dias(desde) { if (!desde) return ''; const d = Math.floor((Date.now() - new Date(desde + 'T12:00:00').getTime()) / 864e5); return d <= 0 ? 'hoy' : d === 1 ? 'hace 1 día' : 'hace ' + d + ' días'; }
  function tarjeta(o) {
    return '<button class="st-card" data-orden="' + esc(o.id) + '"><div class="st-card-top"><b>' + numero(o) + '</b><span>' + esc(dias(o.fecha)) + '</span></div>' +
      '<div class="st-card-eq">' + esc(o.marca + ' ' + o.modelo) + '</div><div class="st-card-cli">' + esc(o.cliente) + '</div>' +
      (o.tecnico ? '<div class="st-card-tec">🔧 ' + esc(o.tecnico) + '</div>' : '') + (o.garantia ? '<span class="chip c-warn">Garantía</span>' : '') + '</button>';
  }
  function bloqueSinRetirar() {
    const plazo = Number(D.conf.plazoRetiroDias) || 30;
    const l = D.ordenes.filter(o => o.estado === 'Listo para retirar' && diasDesde(o.listoDesde) >= 30).sort((a, b) => diasDesde(b.listoDesde) - diasDesde(a.listoDesde));
    if (!l.length) return '';
    const n = d => l.filter(o => diasDesde(o.listoDesde) >= d).length;
    return '<details class="st-alerta st-sinretirar"><summary>⏰ <b>' + l.length + ' equipo(s) sin retirar</b> hace más de 30 días' + (n(60) ? ' · ' + n(60) + ' con más de 60' : '') + (n(90) ? ' · <b>' + n(90) + ' con más de 90</b>' : '') + ' (tu plazo: ' + plazo + ' días)</summary>' +
      l.map(o => { const tel = String(o.telefono || '').replace(/\D/g, ''), d = diasDesde(o.listoDesde);
        const msj = 'Hola ' + String(o.cliente).split(' ')[0] + ', tu ' + o.marca + ' ' + o.modelo + ' (orden #' + o.numero + ') está listo desde hace ' + d + ' días. Recordá que el plazo para retirarlo es de ' + plazo + ' días. ' + linkConsulta(o);
        return '<div class="st-sr-fila"><button class="st-link" data-orden="' + esc(o.id) + '">#' + esc(o.numero) + ' ' + esc(o.marca + ' ' + o.modelo) + ' · ' + esc(o.cliente) + '</button> <span class="chip' + (d >= 90 ? ' c-mal' : d >= 60 ? ' c-warn' : '') + '">' + d + ' días</span> ' +
          '<a class="btn-sec" target="_blank" rel="noopener" href="https://wa.me/' + (tel.length === 10 ? '549' + tel : tel) + '?text=' + encodeURIComponent(msj) + '">💬 Recordar</a></div>'; }).join('') + '</details>';
  }
  function pintarTablero() {
    const l = filtradas();
    $('st-cuerpo').innerHTML = bloqueSinRetirar() + '<div class="st-tablero">' + ABIERTOS.map(e => {
      const de = l.filter(o => o.estado === e);
      return '<div class="st-col"><h4><span class="st-punto" style="background:' + COLOR[e] + '"></span>' + esc(e) + ' <small>' + de.length + '</small></h4>' + (de.map(tarjeta).join('') || '<div class="st-vacio">—</div>') + '</div>';
    }).join('') + '</div>';
  }
  function pintarLista() {
    const l = filtradas();
    $('st-cuerpo').innerHTML = !l.length ? '<div class="vacio">No hay órdenes con esos filtros.</div>' :
      '<div class="st-lista">' + l.map(o => '<button class="st-fila" data-orden="' + esc(o.id) + '"><b>' + numero(o) + '</b><span>' + esc(o.fecha) + '</span>' +
        '<span class="st-fila-eq">' + esc(o.marca + ' ' + o.modelo) + '<small>' + esc(o.cliente) + ' · ' + esc(o.telefono) + '</small></span>' +
        '<span class="chip" style="background:' + COLOR[o.estado] + '1a;color:' + COLOR[o.estado] + '">' + esc(o.estado) + '</span></button>').join('') + '</div>';
  }

  /* ───────── formulario de ingreso ───────── */
  const CHECK = () => D.checklist || ['Enciende', 'Pantalla y táctil', 'Cámaras', 'Carga', 'Audio y micrófono', 'Wi-Fi y Bluetooth', 'Señal / chip', 'Face ID / huella', 'Botones'];
  /** Prueba de funcionamiento: cada ítem "Sin probar", "Funciona" o "Falla". */
  function camposChecklist(nombre, valores) {
    valores = valores || {};
    return '<div class="st-check" data-check="' + nombre + '">' + CHECK().map(k => '<label class="st-check-item"><span>' + esc(k) + '</span><select data-item="' + esc(k) + '">' +
      '<option value="">Sin probar</option><option value="ok"' + (valores[k] === 'ok' ? ' selected' : '') + '>✓ Funciona</option><option value="falla"' + (valores[k] === 'falla' ? ' selected' : '') + '>✗ Falla</option></select></label>').join('') + '</div>';
  }
  function leerChecklist(cont) { const r = {}; if (cont) cont.querySelectorAll('select[data-item]').forEach(s => { if (s.value) r[s.dataset.item] = s.value; }); return r; }
  function textoChecklist(v) { const l = Object.keys(v || {}); return l.map(k => (v[k] === 'ok' ? '✓ ' : '✗ ') + k).join(' · '); }
  async function subirFotoA(lista, cont) {
    if (!navigator.onLine) { ST_API.avisar('Las fotos necesitan internet.'); return null; }
    if (!(window.DriveCliente && DriveCliente.disponible())) { ST_API.avisar('Las fotos se guardan en tu Google Drive: el dueño tiene que conectarlo una vez.'); return null; }
    return true;
  }
  function pintarFormulario(o) {
    const x = o || { tipo: 'Celular', accesorios: [], estadoFisico: [], fotos: [] };
    const chk = (nombre, lista, sel) => lista.map(v => '<label class="st-chk"><input type="checkbox" name="' + nombre + '" value="' + esc(v) + '"' + (sel.indexOf(v) >= 0 ? ' checked' : '') + '> ' + esc(v) + '</label>').join('');
    const conDni = D.conf.caba;
    $('st-cuerpo').innerHTML = '<form id="st-form" class="st-form" autocomplete="off">' +
      '<h3>' + (o ? 'Editar orden ' + numero(o) : 'Nueva orden de ingreso') + '</h3>' +
      '<fieldset><legend>Cliente</legend><div class="st-grid">' +
      '<label class="campo">Nombre y apellido<input name="cliente" list="st-clientes" required maxlength="80" value="' + esc(x.cliente || '') + '"></label>' +
      '<label class="campo">Teléfono (WhatsApp)<input name="telefono" type="tel" inputmode="tel" required maxlength="20" value="' + esc(x.telefono || '') + '" placeholder="11 5555-1234"></label>' +
      '<label class="campo">DNI ' + (conDni ? '(obligatorio en CABA)' : '(opcional)') + '<input name="dni" inputmode="numeric" maxlength="11"' + (conDni ? ' required' : '') + ' value="' + esc(x.dni || '') + '"></label>' +
      '<label class="campo">Mail (opcional, para avisarle solo)<input name="email" type="email" inputmode="email" maxlength="120" value="' + esc(x.email || '') + '" placeholder="cliente@gmail.com"></label>' +
      '</div><datalist id="st-clientes">' + D.clientes.map(c => '<option value="' + esc(c.nombre) + '">' + esc(c.telefono) + '</option>').join('') + '</datalist></fieldset>' +
      '<fieldset><legend>Equipo</legend><div class="st-grid">' +
      '<label class="campo">Tipo<select name="tipo">' + D.tipos.map(t => '<option' + (t === x.tipo ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
      '<label class="campo">Marca<input name="marca" required maxlength="40" value="' + esc(x.marca || '') + '" placeholder="Samsung, Apple, Motorola…"></label>' +
      '<label class="campo">Modelo<input name="modelo" required maxlength="60" value="' + esc(x.modelo || '') + '"></label>' +
      '<label class="campo">Color<input name="color" maxlength="30" value="' + esc(x.color || '') + '"></label>' +
      '<label class="campo">IMEI <small id="st-imei-estado"></small><input name="imei" inputmode="numeric" maxlength="17" value="' + esc(x.imei || '') + '" placeholder="Marcá *#06# para verlo"></label>' +
      '<label class="campo">N.º de serie<input name="serie" maxlength="40" value="' + esc(x.serie || '') + '"></label>' +
      '</div><label class="st-chk"><input type="checkbox" name="sinImei"' + (x.sinImei ? ' checked' : '') + '> Sin IMEI (notebooks y tablets Wi-Fi)</label></fieldset>' +
      '<div class="st-alerta">🔒 <b>No anotes el código ni el patrón de desbloqueo.</b> Si hace falta, pedilo en el momento y no lo guardes en ningún lado.</div>' +
      '<fieldset><legend>Falla y estado</legend>' +
      '<label class="campo">Falla que cuenta el cliente<textarea name="falla" required maxlength="400" rows="2">' + esc(x.falla || '') + '</textarea></label>' +
      '<div class="st-chks"><b>Accesorios que deja:</b> ' + chk('accesorios', D.accesorios, x.accesorios || []) + '</div>' +
      '<div class="st-chks"><b>Estado físico:</b> ' + chk('estadoFisico', D.fisico, x.estadoFisico || []) + '</div>' +
      '<div class="st-chks"><b>Prueba al recibirlo:</b> <small class="st-nota">lo que funciona y lo que no, delante del cliente</small></div>' + camposChecklist('ingreso', x.checklist) +
      '<div class="st-fotos" id="st-fotos">' + (x.fotos || []).map(u => '<img src="' + esc(u) + '" alt="Foto del equipo">').join('') + '</div>' +
      '<label class="btn-sec st-subir">📷 Agregar foto<input type="file" accept="image/*" capture="environment" id="st-foto" hidden></label> <small class="st-nota">Las fotos se guardan en tu Google Drive y necesitan internet.</small>' +
      '</fieldset>' +
      '<fieldset><legend>Taller</legend><div class="st-grid">' +
      (D.rol === 'tecnico' ? '' : '<label class="campo">Técnico<select name="tecnicoId"><option value="">Sin asignar</option>' + D.tecnicos.map(t => '<option value="' + esc(t.id) + '"' + (t.id === x.tecnicoId ? ' selected' : '') + '>' + esc(t.nombre) + '</option>').join('') + '</select></label>') +
      '<label class="campo">Fecha estimada<input name="fechaEstimada" type="date" value="' + esc(x.fechaEstimada || '') + '"></label>' +
      '<label class="campo">Notas internas<input name="notas" maxlength="400" value="' + esc(x.notas || '') + '"></label></div>' +
      (D.conf.caba ? '<label class="st-chk"><input type="checkbox" name="consultaEnacom"' + (x.consultaEnacom ? ' checked' : '') + '> Consulté el IMEI en ENACOM (no está denunciado)</label> <label class="st-chk"><input type="checkbox" name="registroAgc"' + (x.registroAgc ? ' checked' : '') + '> Lo cargué en el registro de la AGC</label>' : '') +
      '</fieldset>' +
      '<div class="st-acciones"><button class="btn" type="submit">' + (o ? 'Guardar cambios' : 'Crear orden') + '</button> <button class="btn-sec" type="button" id="st-cancelar">Cancelar</button></div></form>';
    const f = $('st-form');
    f.dataset.id = o ? o.id : '';
    f.dataset.fotos = JSON.stringify(x.fotos || []);
    const revisarImei = () => {
      const v = f.imei.value.replace(/\D/g, ''), sin = f.sinImei.checked;
      f.imei.disabled = sin;
      $('st-imei-estado').textContent = sin || !v ? '' : imeiValido(v) ? '✓ válido' : (v.length < 15 ? v.length + '/15' : '✕ no es válido');
      $('st-imei-estado').style.color = imeiValido(v) ? '#15803d' : '#b91c1c';
    };
    f.imei.addEventListener('input', revisarImei); f.sinImei.addEventListener('change', revisarImei); revisarImei();
    f.cliente.addEventListener('change', () => { const c = D.clientes.find(c => c.nombre === f.cliente.value); if (c) { f.telefono.value = c.telefono; if (c.dni) f.dni.value = c.dni; } });
    $('st-cancelar').addEventListener('click', () => { vista = 'tablero'; pintar(); });
    $('st-foto').addEventListener('change', async ev => {
      const archivo = ev.target.files[0]; ev.target.value = ''; if (!archivo) return;
      if (!navigator.onLine) { ST_API.avisar('Las fotos necesitan internet.'); return; }
      if (!(window.DriveCliente && DriveCliente.disponible())) { ST_API.avisar('Las fotos se guardan en tu Google Drive: el dueño tiene que conectarlo una vez.'); return; }
      try {
        ST_API.avisar('Subiendo foto…');
        const url = await DriveCliente.subir(await ST_API.achicarImagen(archivo, 1200), 'orden-' + Date.now() + '.jpg');
        const fotos = JSON.parse(f.dataset.fotos); fotos.push(url); f.dataset.fotos = JSON.stringify(fotos);
        $('st-fotos').insertAdjacentHTML('beforeend', '<img src="' + esc(url) + '" alt="Foto del equipo">'); ST_API.avisar('Foto guardada');
      } catch (e) { ST_API.avisar(e.message); }
    });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const datos = {
        id: f.dataset.id || ('o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)),
        cliente: f.cliente.value, telefono: f.telefono.value, dni: f.dni.value, tipo: f.tipo.value, marca: f.marca.value, modelo: f.modelo.value,
        color: f.color.value, imei: f.imei.value, serie: f.serie.value, sinImei: f.sinImei.checked, falla: f.falla.value,
        accesorios: [...f.querySelectorAll('[name=accesorios]:checked')].map(c => c.value), estadoFisico: [...f.querySelectorAll('[name=estadoFisico]:checked')].map(c => c.value),
        email: f.email.value.trim(), checklist: leerChecklist(f.querySelector('[data-check="ingreso"]')),
        fotos: JSON.parse(f.dataset.fotos), tecnicoId: f.tecnicoId ? f.tecnicoId.value : '', fechaEstimada: f.fechaEstimada.value, notas: f.notas.value,
        consultaEnacom: f.consultaEnacom ? f.consultaEnacom.checked : undefined, registroAgc: f.registroAgc ? f.registroAgc.checked : undefined,
        ordenOriginal: f.dataset.original || ''
      };
      // mismas validaciones que el servidor, así sin conexión no se encola algo que después falla
      if (!datos.sinImei && !imeiValido(datos.imei)) { ST_API.avisar('El IMEI no es válido. Revisalo con *#06# o marcá "Sin IMEI".'); return; }
      if (datos.sinImei && datos.tipo === 'Celular') { ST_API.avisar('Un celular tiene que tener IMEI.'); return; }
      if (D.conf.caba && !datos.dni) { ST_API.avisar('En CABA el DNI es obligatorio.'); return; }
      if (datos.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email)) { ST_API.avisar('El mail del cliente no es válido.'); return; }
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        const r = await ST_API.llamar({ accion: 'stGuardarOrden', datos: datos });
        if (r.offline) {
          const local = Object.assign({}, datos, { numero: '', estado: 'Ingresado', fecha: new Date().toISOString().slice(0, 10), tecnico: (D.tecnicos.find(t => t.id === datos.tecnicoId) || {}).nombre || (D.rol === 'tecnico' ? D.usuario : '') });
          if (!f.dataset.id) { guardarPendientes(pendientes().concat([{ tipo: 'orden', ref: datos.id, orden: local }])); D.ordenes.push(local); }
          ST_API.avisar('Sin conexión: la orden quedó guardada con número provisorio y se sube sola.');
        } else { D = r; ST_API.avisar(f.dataset.id ? 'Orden guardada' : 'Orden #' + (r.ordenes.find(o => o.id === datos.id) || {}).numero + ' creada'); }
        abrirOrden(datos.id);
      } catch (err) { ST_API.avisar(err.message); btn.disabled = false; }
    });
  }

  /* ───────── detalle de una orden ───────── */
  function abrirOrden(id, cambio) {
    const o = D.ordenes.find(x => x.id === id); if (!o) { vista = 'tablero'; pintar(); return; }
    vista = 'orden';
    document.querySelectorAll('#st-sub button[data-st]').forEach(b => b.classList.remove('activa'));
    $('st-filtros').hidden = true;
    const hist = (D.historial || []).filter(h => h.orden === id);
    const cerrada = ['Entregado', 'Devuelto sin reparar'].indexOf(o.estado) >= 0;
    const siguientes = cerrada ? [] : D.estados.filter(e => e !== o.estado && e !== 'Entregado' && e !== 'Devuelto sin reparar');
    const tel = String(o.telefono || '').replace(/\D/g, '');
    const wa = 'https://wa.me/' + (tel.length === 10 ? '549' + tel : tel) + '?text=' + encodeURIComponent(mensajeWhatsapp(o));
    const avisoMail = cambio && o.email && D.conf.avisosMail !== false && ['Presupuestado', 'Esperando repuesto', 'Listo para retirar', 'Entregado'].indexOf(o.estado) >= 0;
    const avisarAhora = cambio && ['Presupuestado', 'Esperando repuesto', 'Listo para retirar', 'Entregado'].indexOf(o.estado) >= 0;
    $('st-cuerpo').innerHTML = '<div class="st-detalle">' +
      (avisarAhora ? '<div class="st-avisar"><b>Avisale al cliente:</b> ' + (avisoMail ? '📧 ya le mandamos un mail a ' + esc(o.email) + '. ' : '') + '<a class="btn" href="' + esc(wa) + '" target="_blank" rel="noopener">💬 Mandar WhatsApp</a></div>' : '') +
      '<div class="st-det-top"><button class="btn-sec" id="st-volver">← Volver</button><h3>Orden ' + numero(o) + ' <span class="chip" style="background:' + COLOR[o.estado] + '1a;color:' + COLOR[o.estado] + '">' + esc(o.estado) + '</span>' + (o.garantia ? ' <span class="chip c-warn">Garantía</span>' : '') + '</h3></div>' +
      '<div class="st-det-grid"><div><h4>Cliente</h4><p>' + esc(o.cliente) + '<br>' + esc(o.telefono) + (o.dni ? '<br>DNI ' + esc(o.dni) : '') + '</p></div>' +
      '<div><h4>Equipo</h4><p>' + esc(o.tipo + ' · ' + o.marca + ' ' + o.modelo) + (o.color ? ' · ' + esc(o.color) : '') + '<br>' + (o.imei ? 'IMEI ' + esc(o.imei) : 'Sin IMEI') + (o.serie ? '<br>Serie ' + esc(o.serie) : '') + '</p></div>' +
      '<div><h4>Falla</h4><p>' + esc(o.falla) + '</p>' + ((o.accesorios || []).length ? '<p><b>Deja:</b> ' + esc(o.accesorios.join(', ')) + '</p>' : '') + ((o.estadoFisico || []).length ? '<p><b>Estado:</b> ' + esc(o.estadoFisico.join(', ')) + '</p>' : '') + (textoChecklist(o.checklist) ? '<p><b>Al recibirlo:</b> ' + esc(textoChecklist(o.checklist)) + '</p>' : '') + '</div>' +
      '<div><h4>Taller</h4><p>Ingresó ' + esc(o.fecha) + (o.tecnico ? '<br>Técnico: ' + esc(o.tecnico) : '<br>Sin técnico asignado') + (o.fechaEstimada ? '<br>Estimado: ' + esc(o.fechaEstimada) : '') + '</p></div></div>' +
      ((o.fotos || []).length ? '<div class="st-fotos">' + o.fotos.map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="Foto del equipo"></a>').join('') + '</div>' : '') +
      bloqueFirma(o) + bloquePresupuesto(o) + bloqueCobros(o) + bloqueFactura(o) + bloqueSalida(o) +
      (cerrada ? '' : '<h4>Cambiar estado</h4>') + '<div class="st-estados">' + siguientes.map(e => '<button class="btn-sec" data-estado="' + esc(e) + '" style="border-color:' + COLOR[e] + ';color:' + COLOR[e] + '">' + esc(e) + '</button>').join('') + '</div>' +
      '<div class="st-acciones"><a class="btn" href="' + esc(wa) + '" target="_blank" rel="noopener">💬 Avisar por WhatsApp</a> <button class="btn-sec" id="st-editar">Editar datos</button>' +
      (D.rol !== 'tecnico' && ['Entregado', 'Devuelto sin reparar'].indexOf(o.estado) >= 0 ? ' <button class="btn-sec" id="st-garantia">Reingreso por garantía</button>' : '') + '</div>' +
      '<div class="st-acciones st-imprimir"><select id="st-formato"><option value="80">Ticket 80 mm</option><option value="58">Ticket 58 mm</option><option value="a4">Hoja A4</option></select>' +
      ' <button class="btn-sec" id="st-imp-ingreso">🖨 Comprobante de ingreso</button>' + (cerrada ? ' <button class="btn-sec" id="st-imp-entrega">🖨 Comprobante de entrega</button>' : '') + '</div>' +
      '<p class="st-nota">WhatsApp necesita internet.</p>' +
      '<h4>Historial</h4><ol class="st-hist">' + hist.slice().reverse().map(h => '<li><b>' + esc(h.hacia) + '</b> · ' + esc(h.fecha) + ' · ' + esc(h.usuario) + (String(h.nota || '').replace(/\s*#\S+$/, '') ? '<br><small>' + esc(String(h.nota).replace(/\s*#\S+$/, '')) + '</small>' : '') + '</li>').join('') + '</ol></div>';
    $('st-volver').addEventListener('click', () => { vista = 'tablero'; pintar(); });
    $('st-editar').addEventListener('click', () => { vista = 'nueva'; pintarFormulario(o); });
    const g = $('st-garantia'); if (g) g.addEventListener('click', () => { vista = 'nueva'; pintarFormulario(Object.assign({}, o, { id: '', numero: '', fotos: [], falla: '', ordenOriginal: o.id })); $('st-form').dataset.original = o.id; });
    activarPresupuesto(o); activarCobros(o); activarFactura(o); activarFirma(o); activarSalida(o);
    try { const fmt = localStorage.getItem('st_formato'); if (fmt) $('st-formato').value = fmt; } catch (e) {}
    $('st-formato').addEventListener('change', e => { try { localStorage.setItem('st_formato', e.target.value); } catch (er) {} });
    $('st-imp-ingreso').addEventListener('click', () => imprimir(o, 'ingreso'));
    const ie = $('st-imp-entrega'); if (ie) ie.addEventListener('click', () => imprimir(o, 'entrega'));
    document.querySelectorAll('[data-estado]').forEach(b => b.addEventListener('click', async () => {
      const estado = b.dataset.estado, idCambio = 'c' + Date.now().toString(36);
      document.querySelectorAll('[data-estado]').forEach(x => x.disabled = true);
      try {
        const r = await ST_API.llamar({ accion: 'stEstado', id: o.id, estado: estado, idCambio: idCambio });
        if (r.offline) { o.estado = estado; guardarPendientes(pendientes().concat([{ tipo: 'estado', ref: o.id, id: o.id, estado: estado }])); ST_API.avisar('Sin conexión: el cambio se sube solo cuando vuelva internet.'); }
        else { D = r; ST_API.avisar('Estado: ' + estado); }
        abrirOrden(o.id, true);
      } catch (e) { ST_API.avisar(e.message); abrirOrden(o.id); }
    }));
  }

  /* ───────── firma del cliente ───────── */
  function bloqueFirma(o) {
    if (o.firmada) return '<p class="st-firmada">✍ El cliente firmó la conformidad' + (o.firmaFecha ? ' el ' + esc(o.firmaFecha) : '') + '.</p>';
    if (!o.numero || ['Entregado', 'Devuelto sin reparar'].indexOf(o.estado) >= 0) return '';
    return '<details class="st-firma-caja" id="st-firma-caja"><summary>✍ Firma del cliente <small>(conformidad con las condiciones)</small></summary>' +
      '<p class="st-nota">' + esc(D.conf.condiciones || '') + '</p>' +
      '<canvas id="st-firma" width="600" height="200" aria-label="Recuadro para firmar"></canvas>' +
      '<div class="st-acciones"><button class="btn-sec" type="button" id="st-firma-borrar">Borrar</button> <button class="btn" type="button" id="st-firma-guardar">Guardar firma</button></div></details>';
  }
  function activarFirma(o) {
    const cv = $('st-firma'); if (!cv) return;
    const ctx = cv.getContext('2d'); let dibujando = false, trazos = 0;
    ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111';
    const punto = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener('pointerdown', e => { dibujando = true; cv.setPointerCapture(e.pointerId); const [x, y] = punto(e); ctx.beginPath(); ctx.moveTo(x, y); e.preventDefault(); });
    cv.addEventListener('pointermove', e => { if (!dibujando) return; const [x, y] = punto(e); ctx.lineTo(x, y); ctx.stroke(); trazos++; e.preventDefault(); });
    const fin = () => { dibujando = false; };
    cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin);
    $('st-firma-borrar').addEventListener('click', () => { ctx.clearRect(0, 0, cv.width, cv.height); trazos = 0; });
    $('st-firma-guardar').addEventListener('click', async () => {
      if (trazos < 8) { ST_API.avisar('Pedile al cliente que firme en el recuadro.'); return; }
      // achicar a 300 × 100 para que entre en la planilla
      const ch = document.createElement('canvas'); ch.width = 300; ch.height = 100;
      const c2 = ch.getContext('2d'); c2.fillStyle = '#fff'; c2.fillRect(0, 0, 300, 100); c2.drawImage(cv, 0, 0, 300, 100);
      try { D = await ST_API.llamar({ accion: 'stFirma', id: o.id, firma: ch.toDataURL('image/png') }); if (D.offline) { ST_API.avisar('La firma necesita internet.'); return; } ST_API.avisar('Firma guardada'); abrirOrden(o.id); }
      catch (e) { ST_API.avisar(e.message); }
    });
  }

  /* ───────── control de salida: prueba y fotos al entregar ───────── */
  function bloqueSalida(o) {
    if (['Ingresado', 'En diagnóstico', 'Presupuestado', 'Rechazado'].indexOf(o.estado) >= 0 && !(o.fotosSalida || []).length && !Object.keys(o.checklistSalida || {}).length) return '';
    const hecho = Object.keys(o.checklistSalida || {}).length || (o.fotosSalida || []).length;
    return '<details class="st-salida"' + (o.estado === 'Listo para retirar' && !hecho ? ' open' : '') + '><summary>🔎 Control de salida <small>' + (hecho ? '(' + esc(textoChecklist(o.checklistSalida) || ((o.fotosSalida || []).length + ' fotos')) + ')' : '(prueba y fotos al entregar)') + '</small></summary>' +
      camposChecklist('salida', o.checklistSalida) +
      '<div class="st-fotos" id="st-fotos-salida">' + (o.fotosSalida || []).map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="Foto al entregar"></a>').join('') + '</div>' +
      '<div class="st-acciones"><label class="btn-sec st-subir">📷 Foto de cómo se entrega<input type="file" accept="image/*" capture="environment" id="st-foto-salida" hidden></label> <button class="btn" type="button" id="st-salida-guardar">Guardar control</button></div></details>';
  }
  function activarSalida(o) {
    const g = $('st-salida-guardar'); if (!g) return;
    let fotos = (o.fotosSalida || []).slice();
    $('st-foto-salida').addEventListener('change', async ev => {
      const archivo = ev.target.files[0]; ev.target.value = ''; if (!archivo) return;
      if (!(await subirFotoA())) return;
      try {
        ST_API.avisar('Subiendo foto…');
        const url = await DriveCliente.subir(await ST_API.achicarImagen(archivo, 1200), 'salida-' + Date.now() + '.jpg');
        fotos.push(url); $('st-fotos-salida').insertAdjacentHTML('beforeend', '<img src="' + esc(url) + '" alt="Foto al entregar">'); ST_API.avisar('Foto guardada: tocá "Guardar control"');
      } catch (e) { ST_API.avisar(e.message); }
    });
    g.addEventListener('click', async () => {
      try { const r = await ST_API.llamar({ accion: 'stSalida', id: o.id, datos: { checklistSalida: leerChecklist(document.querySelector('[data-check="salida"]')), fotosSalida: fotos } });
        if (r.offline) { ST_API.avisar('El control de salida necesita internet.'); return; } D = r; ST_API.avisar('Control de salida guardado'); abrirOrden(o.id); }
      catch (e) { ST_API.avisar(e.message); }
    });
  }

  /* ───────── mensajes de WhatsApp según el estado ───────── */
  function mensajeWhatsapp(o) {
    const link = linkConsulta(o), base = mensajeBase(o);
    if (!link) return base;
    return base + (o.estado === 'Presupuestado' ? ' Podés verlo y aprobarlo acá: ' : ' Seguí tu orden acá: ') + link;
  }
  function mensajeBase(o) {
    const nom = String(o.cliente || '').split(' ')[0], eq = o.marca + ' ' + o.modelo, num = o.numero ? ' (orden #' + o.numero + ')' : '';
    const saldo = Number(o.total || 0) - pagado(o);
    switch (o.estado) {
      case 'Presupuestado': return 'Hola ' + nom + ', ya revisamos tu ' + eq + num + '. El presupuesto es de ' + plata(o.total) + (o.presupuesto && o.presupuesto.items ? ': ' + o.presupuesto.items.map(i => i.desc).join(', ') : '') + '. ¿Lo aprobás así lo reparamos?';
      case 'Esperando repuesto': return 'Hola ' + nom + ', tu ' + eq + num + ' está esperando un repuesto. Te avisamos apenas llegue.';
      case 'Listo para retirar': return 'Hola ' + nom + ', ¡tu ' + eq + num + ' ya está listo para retirar!' + (saldo > 0 && D.rol !== 'tecnico' ? ' Saldo a pagar: ' + plata(saldo) + '.' : '') + (D.conf.domicilio ? ' Te esperamos en ' + D.conf.domicilio + '.' : '') + (D.conf.plazoRetiroDias ? ' Tenés ' + D.conf.plazoRetiroDias + ' días para retirarlo.' : '');
      case 'Entregado': return 'Hola ' + nom + ', gracias por confiar en nosotros. Tu ' + eq + num + ' tiene garantía' + (o.venceGarantia ? ' hasta el ' + o.venceGarantia : '') + '. Cualquier cosa, escribinos.';
      default: return 'Hola ' + nom + ', te escribimos por tu ' + eq + num + '. Estado: ' + o.estado + '.';
    }
  }

  /* ───────── presupuesto ───────── */
  function bloquePresupuesto(o) {
    const p = o.presupuesto, cerrada = ['Entregado', 'Devuelto sin reparar'].indexOf(o.estado) >= 0;
    return '<h4>Presupuesto</h4>' + (p && p.items ? '<table class="st-pres"><tbody>' + p.items.map(i => '<tr><td>' + (i.tipo === 'repuesto' ? '🔩 ' : '🛠 ') + esc(i.desc) + (i.cant > 1 ? ' × ' + i.cant : '') + (i.stockId ? ' <small>(stock)</small>' : '') + '</td><td class="r">' + plata(i.cant * i.precio) + '</td></tr>').join('') +
      '<tr><td><b>Total</b></td><td class="r"><b>' + plata(p.total) + '</b></td></tr></tbody></table><p class="st-nota">Cargado por ' + esc(p.por) + ' · ' + esc(p.fecha) + (p.nota ? ' · ' + esc(p.nota) : '') + '</p>' : '<p class="st-nota">Todavía no tiene presupuesto.</p>') +
      (cerrada ? '' : '<button class="btn-sec" id="st-pres-editar">' + (p ? 'Editar presupuesto' : 'Cargar presupuesto') + '</button><div id="st-pres-form"></div>');
  }
  function filaItem(i) {
    const opciones = (D.stock || []).map(s => '<option value="' + esc(s.id) + '"' + (s.id === i.stockId ? ' selected' : '') + ' data-precio="' + s.precio + '" data-nombre="' + esc(s.nombre) + '">' + (s.repuesto ? '🔩 ' : '') + esc(s.nombre) + ' (' + s.cantidad + ')</option>').join('');
    return '<div class="st-item st-grid"><label class="campo">Tipo<select class="i-tipo"><option value="mano"' + (i.tipo !== 'repuesto' ? ' selected' : '') + '>Mano de obra</option><option value="repuesto"' + (i.tipo === 'repuesto' ? ' selected' : '') + '>Repuesto</option></select></label>' +
      (D.rol !== 'tecnico' && opciones ? '<label class="campo i-stock-c"' + (i.tipo === 'repuesto' ? '' : ' hidden') + '>Del stock<select class="i-stock"><option value="">No (repuesto suelto)</option>' + opciones + '</select></label>' : '') +
      '<label class="campo">Descripción<input class="i-desc" maxlength="120" value="' + esc(i.desc || '') + '"></label>' +
      '<label class="campo">Cant.<input class="i-cant" type="number" min="1" max="99" value="' + esc(i.cant || 1) + '"></label>' +
      '<label class="campo">Precio unitario<input class="i-precio" type="number" min="0" step="0.01" value="' + esc(i.precio === undefined ? '' : i.precio) + '"></label>' +
      '<button class="btn-sec" type="button" data-quitar-item>Quitar</button></div>';
  }
  function activarPresupuesto(o) {
    const b = $('st-pres-editar'); if (!b) return;
    b.addEventListener('click', () => {
      const items = (o.presupuesto && o.presupuesto.items) || [{ tipo: 'mano', desc: '', cant: 1 }];
      $('st-pres-form').innerHTML = '<form id="st-pres" class="st-form"><div id="st-items">' + items.map(filaItem).join('') + '</div>' +
        '<button class="btn-sec" type="button" id="st-item-mas">+ Agregar ítem</button><label class="campo">Nota para el cliente<input name="nota" maxlength="300" value="' + esc((o.presupuesto && o.presupuesto.nota) || '') + '"></label>' +
        '<p><b>Total: <span id="st-pres-total"></span></b></p><button class="btn" type="submit">Guardar presupuesto</button></form>';
      b.hidden = true;
      const f = $('st-pres'), total = () => { $('st-pres-total').textContent = plata(leerItems().reduce((s, i) => s + i.cant * i.precio, 0)); };
      const leerItems = () => [...f.querySelectorAll('.st-item')].map(x => ({ tipo: x.querySelector('.i-tipo').value, stockId: x.querySelector('.i-stock') && x.querySelector('.i-tipo').value === 'repuesto' ? x.querySelector('.i-stock').value : '',
        desc: x.querySelector('.i-desc').value, cant: Number(x.querySelector('.i-cant').value) || 1, precio: Number(x.querySelector('.i-precio').value) || 0 }));
      f.addEventListener('input', total);
      f.addEventListener('change', e => {
        const it = e.target.closest('.st-item'); if (!it) return;
        if (e.target.classList.contains('i-tipo')) { const c = it.querySelector('.i-stock-c'); if (c) c.hidden = e.target.value !== 'repuesto'; }
        if (e.target.classList.contains('i-stock') && e.target.value) { const op = e.target.selectedOptions[0]; it.querySelector('.i-desc').value = op.dataset.nombre; it.querySelector('.i-precio').value = op.dataset.precio; }
        total();
      });
      f.addEventListener('click', e => { if (e.target.closest('[data-quitar-item]')) { e.target.closest('.st-item').remove(); total(); } });
      $('st-item-mas').addEventListener('click', () => { $('st-items').insertAdjacentHTML('beforeend', filaItem({ tipo: 'repuesto', cant: 1 })); });
      total();
      f.addEventListener('submit', async e => {
        e.preventDefault(); const btn = f.querySelector('[type=submit]'); btn.disabled = true;
        try { D = await ST_API.llamar({ accion: 'stPresupuesto', id: o.id, items: leerItems(), nota: f.nota.value }); ST_API.avisar('Presupuesto guardado'); abrirOrden(o.id); }
        catch (err) { ST_API.avisar(err.message); btn.disabled = false; }
      });
    });
  }

  /* ───────── cobros y entrega (solo dueño) ───────── */
  function bloqueCobros(o) {
    if (D.rol === 'tecnico') return '';
    const cerrada = ['Entregado', 'Devuelto sin reparar'].indexOf(o.estado) >= 0, pg = pagado(o), saldo = Math.max(0, Number(o.total || 0) - pg);
    const medios = (D.medios || ['Efectivo']).map(m => '<option>' + esc(m) + '</option>').join('');
    return '<h4>Cobros</h4><p>Total ' + plata(o.total) + ' · pagado ' + plata(pg) + ' · <b>saldo ' + plata(Number(o.total || 0) - pg) + '</b></p>' +
      ((o.pagos || []).length ? '<ul class="st-pagos">' + o.pagos.map(p => '<li>' + esc(p.fecha) + ' · ' + esc(p.tipo) + ' · ' + plata(p.monto) + ' (' + esc(p.medio) + ')</li>').join('') + '</ul>' : '') +
      (cerrada ? (o.venceGarantia ? '<p>🛡 Garantía hasta el <b>' + esc(o.venceGarantia) + '</b> (' + esc(o.garantiaDias) + ' días)</p>' : '') :
      '<div class="st-cobros"><form id="st-sena" class="st-grid"><label class="campo">Seña / pago a cuenta<input name="monto" type="number" min="1" step="0.01" required></label><label class="campo">Medio<select name="medio">' + medios + '</select></label><button class="btn-sec">Registrar seña</button></form>' +
      '<form id="st-entrega" class="st-grid"><label class="campo">Cobra al entregar<input name="cobro" type="number" min="0" step="0.01" value="' + saldo + '"></label><label class="campo">Medio<select name="medio">' + medios + '</select></label>' +
      '<label class="campo">Garantía (días)<input name="garantiaDias" type="number" min="0" max="730" value="' + esc(D.conf.garantiaDias) + '"></label>' +
      (D.arca && D.arca.configurada ? '<label class="st-chk"><input type="checkbox" name="facturar"' + (D.arca.automatica ? ' checked' : '') + '> Emitir factura ' + esc(D.arca.tipo) + '</label><label class="campo">DNI o CUIT (vacío = consumidor final)<input name="docNro" inputmode="numeric" maxlength="13" value="' + esc(o.dni || '') + '"></label>' : '') +
      '<button class="btn">Entregar equipo</button></form>' +
      '<form id="st-sinrep" class="st-grid"><label class="campo">Cargo por revisión<input name="cargo" type="number" min="0" step="0.01" value="0"></label><label class="campo">Medio<select name="medio">' + medios + '</select></label><button class="btn-sec">Devolver sin reparar</button></form></div>' +
      '<p class="st-nota">Al entregar se descuentan del stock los repuestos del presupuesto. Los cobros necesitan internet.</p>');
  }
  function activarCobros(o) {
    const confirmar = b => { if (b.dataset.ok) return true; b.dataset.ok = '1'; const t = b.textContent; b.textContent = '¿Confirmás? Tocá de nuevo'; setTimeout(() => { delete b.dataset.ok; b.textContent = t; }, 4000); return false; };
    const enviar = async (f, accion, datos, msj) => {
      const b = f.querySelector('button'); if (!confirmar(b)) return; b.disabled = true;
      try { const r = await ST_API.llamar(Object.assign({ accion: accion, id: o.id }, { datos: datos })); D = r; ST_API.avisar(msj + (r.factura ? ' · Factura ' + r.factura.letra + ' ' + r.factura.numero : '') + (r.avisoFactura ? ' · ' + r.avisoFactura : '') + ((r.avisosStock || []).length ? ' · Stock: ' + r.avisosStock.join('; ') : '')); abrirOrden(o.id); }
      catch (err) { ST_API.avisar(err.message); b.disabled = false; }
    };
    const s = $('st-sena'); if (s) s.addEventListener('submit', e => { e.preventDefault(); enviar(s, 'stCobrar', { monto: s.monto.value, medio: s.medio.value, idPago: s.dataset.id || (s.dataset.id = idUnico('p')) }, 'Seña registrada'); });
    const en = $('st-entrega'); if (en) en.addEventListener('submit', e => { e.preventDefault(); enviar(en, 'stEntregar', { cobro: en.cobro.value, medio: en.medio.value, garantiaDias: en.garantiaDias.value, idPago: en.dataset.id || (en.dataset.id = idUnico('e')),
      facturar: !!(en.facturar && en.facturar.checked), docNro: en.docNro ? en.docNro.value : '' }, 'Equipo entregado'); });
    const sr = $('st-sinrep'); if (sr) sr.addEventListener('submit', e => { e.preventDefault(); enviar(sr, 'stEntregar', { sinReparar: true, cargo: sr.cargo.value, medio: sr.medio.value, idPago: sr.dataset.id || (sr.dataset.id = idUnico('d')) }, 'Devuelto sin reparar'); });
  }

  function qrSvg(texto) { try { if (!window.qrcode) return ''; const q = qrcode(0, 'M'); q.addData(texto); q.make(); return q.createSvgTag({ cellSize: 2, margin: 0 }); } catch (e) { return ''; } }

  /* ───────── factura electrónica (ARCA) ───────── */
  function emisorArca() { const a = D.arca || {}; return { razonSocial: a.razonSocial, cuit: a.cuit, domicilio: a.domicilio, condicionIva: a.tipo === 'B' ? 'Responsable inscripto' : 'Monotributo', inicioActividades: a.inicioActividades, nombre: (window.ST_API && ST_API.negocio) || '' }; }
  function itemsFactura(o, total) {
    const p = o.presupuesto, its = p && p.items ? p.items.map(i => ({ producto: i.desc, cantidad: i.cant, precio: i.precio })) : [];
    const suma = its.reduce((s, i) => s + i.cantidad * i.precio, 0);
    return its.length && Math.abs(suma - total) < 0.01 ? its : [{ producto: 'Reparación ' + o.marca + ' ' + o.modelo + ' (orden #' + o.numero + ')', cantidad: 1, precio: total }];
  }
  function bloqueFactura(o) {
    if (D.rol === 'tecnico' || !D.arca) return '';
    const cerrada = ['Entregado', 'Devuelto sin reparar'].indexOf(o.estado) >= 0;
    if (o.factura && o.factura.cae) return '<h4>Factura</h4><p>Factura ' + esc(o.facturaId || o.factura.letra + ' ' + o.factura.numero) + ' · CAE ' + esc(o.factura.cae) + ' · ' + plata(o.factura.total) + (o.factura.ambiente === 'Pruebas' ? ' <span class="chip c-warn">pruebas</span>' : '') + '</p>' +
      '<div class="st-acciones"><button class="btn-sec" id="st-fac-imp">🧾 Imprimir factura</button>' + (o.notaCredito && o.notaCredito.cae ? ' <button class="btn-sec" id="st-nc-imp">Imprimir nota de crédito</button>' : D.rol === 'dueno' ? ' <button class="btn-sec" id="st-nc">Anular con nota de crédito</button>' : '') + '</div>';
    if (!cerrada || !pagado(o)) return '';
    if (!D.arca.configurada) return '<p class="st-nota">Para facturar, configurá ARCA en Servicio técnico › Ajustes.</p>';
    return '<h4>Factura</h4><form id="st-fac" class="st-grid"><label class="campo">DNI o CUIT (vacío = consumidor final)<input name="docNro" inputmode="numeric" maxlength="13" value="' + esc(o.dni || '') + '"></label><button class="btn-sec">Emitir factura ' + esc(D.arca.tipo) + ' por ' + plata(pagado(o)) + '</button></form>';
  }
  function activarFactura(o) {
    const f = $('st-fac');
    if (f) f.addEventListener('submit', async e => {
      e.preventDefault(); const b = f.querySelector('button'); b.disabled = true; ST_API.avisar('Pidiendo CAE a ARCA…');
      try { const r = await ST_API.llamar({ accion: 'stFacturar', id: o.id, datos: { docNro: f.docNro.value } }); D = r.datos; ST_API.avisar('Factura ' + r.factura.letra + ' ' + r.factura.numero + ' emitida'); abrirOrden(o.id); imprimirFactura(D.ordenes.find(x => x.id === o.id), 'factura'); }
      catch (err) { ST_API.avisar('No se pudo facturar: ' + err.message); b.disabled = false; }
    });
    const fi = $('st-fac-imp'); if (fi) fi.addEventListener('click', () => imprimirFactura(o, 'factura'));
    const ni = $('st-nc-imp'); if (ni) ni.addEventListener('click', () => imprimirFactura(o, 'nc'));
    const nc = $('st-nc');
    if (nc) nc.addEventListener('click', async () => {
      if (!nc.dataset.ok) { nc.dataset.ok = '1'; nc.textContent = '¿Seguro? Tocá de nuevo'; setTimeout(() => { delete nc.dataset.ok; nc.textContent = 'Anular con nota de crédito'; }, 4000); return; }
      nc.disabled = true;
      try { const r = await ST_API.llamar({ accion: 'stNotaCredito', id: o.id }); D = r.datos; ST_API.avisar('Nota de crédito emitida'); abrirOrden(o.id); }
      catch (err) { ST_API.avisar(err.message); nc.disabled = false; }
    });
  }
  function imprimirFactura(o, cual) {
    if (!window.ArcaCliente) { ST_API.avisar('No se pudo cargar el módulo de facturas'); return; }
    const f = cual === 'nc' ? o.notaCredito : o.factura;
    ArcaCliente.imprimir(Object.assign({}, f, { items: itemsFactura(o, Number(f.total)), nombreCliente: o.cliente }), emisorArca());
  }
  function panelArca() {
    const c = D.arca || {};
    return '<form id="st-arca" class="st-form"><h3>🧾 Factura electrónica (ARCA)</h3><p class="st-nota">Factura C (monotributo) o B (responsable inscripto) con CAE y QR, directo con ARCA y sin costo. Si ya la configuraste en otra app, igual hay que hacerlo acá (cada app usa su certificado).</p><div class="st-grid">' +
      '<label class="campo">CUIT<input name="cuit" inputmode="numeric" maxlength="13" value="' + esc(c.cuit || '') + '"></label>' +
      '<label class="campo">Razón social<input name="razonSocial" maxlength="80" value="' + esc(c.razonSocial || '') + '"></label>' +
      '<label class="campo">Domicilio comercial<input name="domicilio" maxlength="120" value="' + esc(c.domicilio || '') + '"></label>' +
      '<label class="campo">Condición<select name="tipo"><option value="C">Monotributo (Factura C)</option><option value="B"' + (c.tipo === 'B' ? ' selected' : '') + '>Responsable inscripto (Factura B)</option></select></label>' +
      '<label class="campo">Punto de venta<input name="puntoVenta" type="number" min="1" value="' + esc(c.puntoVenta || 1) + '"></label>' +
      '<label class="campo">Ambiente<select name="produccion"><option value="">Pruebas (homologación)</option><option value="1"' + (c.produccion ? ' selected' : '') + '>Producción</option></select></label>' +
      '<label class="campo">Inicio de actividades<input name="inicioActividades" type="date" value="' + esc(c.inicioActividades || '') + '"></label></div>' +
      '<label class="st-chk"><input type="checkbox" name="automatica"' + (c.automatica ? ' checked' : '') + '> Marcar "Emitir factura" por defecto al entregar</label>' +
      '<button class="btn" type="submit">Guardar datos</button>' +
      '<ol class="st-pasos"><li><b>Generá el pedido de certificado</b> (se crea en este equipo): <button class="btn-sec" type="button" id="st-arca-csr">Generar y descargar .csr</button></li>' +
      '<li>En <a href="https://auth.afip.gob.ar/contribuyente_/login.xhtml" target="_blank" rel="noopener">ARCA</a> › Administración de certificados digitales › agregá el alias <b>tuappdenegocio' + esc(String(c.cuit || '').slice(-4)) + '</b>, subí el .csr y descargá el .crt.</li>' +
      '<li>ARCA › Administrador de relaciones › Nueva relación › <b>Facturación electrónica</b> para ese alias. Creá el punto de venta tipo <b>Web Services</b>.</li>' +
      '<li><b>Subí el certificado:</b> <input type="file" id="st-arca-crt" accept=".crt,.pem,.cer"></li>' +
      '<li><button class="btn-sec" type="button" id="st-arca-probar">Probar conexión</button> <span id="st-arca-estado">' + (c.configurada ? '✓ Certificado cargado, vence ' + esc(c.certVence) + ' · ' + (c.produccion ? 'Producción' : 'Pruebas') : c.tieneClave ? 'Falta subir el certificado' : 'Sin configurar') + '</span></li></ol></form>';
  }
  function activarArca() {
    const f = $('st-arca'); if (!f) return;
    const datos = () => ({ cuit: f.cuit.value, razonSocial: f.razonSocial.value, domicilio: f.domicilio.value, tipo: f.tipo.value, puntoVenta: Number(f.puntoVenta.value) || 1, produccion: f.produccion.value === '1', inicioActividades: f.inicioActividades.value, automatica: f.automatica.checked });
    const guardar = async extra => { const r = await ST_API.llamar({ accion: 'arcaGuardar', datos: Object.assign(datos(), extra || {}) }); D.arca = r.arca; pintarAjustes(); };
    f.addEventListener('submit', async e => { e.preventDefault(); try { await guardar(); ST_API.avisar('Datos de facturación guardados'); } catch (err) { ST_API.avisar(err.message); } });
    $('st-arca-csr').addEventListener('click', async ev => {
      const b = ev.target, d = datos(); if (!d.razonSocial || !d.cuit) { ST_API.avisar('Completá CUIT y razón social'); return; }
      if (D.arca && D.arca.tieneClave && !b.dataset.ok) { b.dataset.ok = '1'; b.textContent = 'El certificado anterior dejará de servir. Tocá de nuevo'; return; }
      try { const p = await ArcaCliente.generarPedido(d); await guardar({ clave: p.clavePem }); ArcaCliente.descargar('pedido-arca-' + d.cuit.replace(/\D/g, '') + '.csr', p.csrPem); ST_API.avisar('Pedido descargado: seguí en ARCA'); }
      catch (err) { ST_API.avisar(err.message); }
    });
    $('st-arca-crt').addEventListener('change', async ev => {
      const a = ev.target.files[0]; ev.target.value = ''; if (!a) return;
      const texto = await a.text(); if (!/BEGIN CERTIFICATE/.test(texto)) { ST_API.avisar('Ese archivo no es un certificado .crt de ARCA'); return; }
      try { await guardar({ cert: texto }); ST_API.avisar('Certificado cargado'); } catch (err) { ST_API.avisar(err.message); }
    });
    $('st-arca-probar').addEventListener('click', async () => {
      $('st-arca-estado').textContent = 'Conectando…';
      try { const r = await ST_API.llamar({ accion: 'arcaProbar' }); $('st-arca-estado').textContent = '✓ Conectado (' + r.ambiente + '). Último comprobante: ' + r.ultimo; }
      catch (err) { $('st-arca-estado').textContent = err.message; }
    });
  }

  /* ───────── reportes del taller (solo dueño) ───────── */
  const APROBADAS = ['Aprobado', 'En reparación', 'Esperando repuesto', 'Listo para retirar', 'Entregado'];
  function calcularReportes(desde, hasta) {
    const enRango = f => f && f >= desde && f <= hasta;
    const ingresadas = D.ordenes.filter(o => o.numero && enRango(o.fecha));
    const entregadas = D.ordenes.filter(o => o.estado === 'Entregado' && enRango(o.entregado));
    const dias = o => Math.max(0, Math.round((new Date(o.entregado + 'T12:00:00') - new Date(o.fecha + 'T12:00:00')) / 864e5));
    const prom = l => l.length ? Math.round(l.reduce((s, o) => s + dias(o), 0) / l.length * 10) / 10 : 0;
    const conPres = ingresadas.filter(o => o.presupuesto && o.presupuesto.items);
    const respondidas = conPres.filter(o => APROBADAS.indexOf(o.estado) >= 0 || o.estado === 'Rechazado' || o.estado === 'Devuelto sin reparar');
    const aprobadas = respondidas.filter(o => APROBADAS.indexOf(o.estado) >= 0);
    let mano = 0, repuestos = 0;
    entregadas.forEach(o => ((o.presupuesto && o.presupuesto.items) || []).forEach(i => { const v = i.cant * i.precio; if (i.tipo === 'repuesto') repuestos += v; else mano += v; }));
    let cobrado = 0; D.ordenes.forEach(o => (o.pagos || []).forEach(p => { if (enRango(p.fecha)) cobrado += Number(p.monto) || 0; }));
    const porEstado = {}; D.ordenes.filter(o => ['Entregado', 'Devuelto sin reparar', 'Rechazado'].indexOf(o.estado) < 0).forEach(o => { porEstado[o.estado] = (porEstado[o.estado] || 0) + 1; });
    const tec = {}; const nombreTec = id => ((D.tecnicos || []).find(t => t.id === id) || {}).nombre || (id ? 'Técnico' : 'Sin asignar');
    ingresadas.forEach(o => { const k = nombreTec(o.tecnicoId); (tec[k] = tec[k] || { ingresadas: 0, entregadas: [], mano: 0 }).ingresadas++; });
    entregadas.forEach(o => { const k = nombreTec(o.tecnicoId), t = (tec[k] = tec[k] || { ingresadas: 0, entregadas: [], mano: 0 }); t.entregadas.push(o);
      ((o.presupuesto && o.presupuesto.items) || []).forEach(i => { if (i.tipo !== 'repuesto') t.mano += i.cant * i.precio; }); });
    const contar = (lista, clave) => { const m = {}; lista.forEach(x => { const k = clave(x); if (k) m[k] = (m[k] || 0) + 1; }); return Object.keys(m).map(k => [k, m[k]]).sort((a, b) => b[1] - a[1]).slice(0, 8); };
    return { ingresadas: ingresadas.length, entregadas: entregadas.length, promDias: prom(entregadas), aprobacion: respondidas.length ? Math.round(aprobadas.length / respondidas.length * 100) : null,
      respondidas: respondidas.length, mano, repuestos, cobrado, porEstado,
      tecnicos: Object.keys(tec).map(k => ({ nombre: k, ingresadas: tec[k].ingresadas, entregadas: tec[k].entregadas.length, promDias: prom(tec[k].entregadas), mano: tec[k].mano })).sort((a, b) => b.entregadas - a.entregadas),
      equipos: contar(ingresadas, o => (o.marca + ' ' + o.modelo).trim()),
      trabajos: contar([].concat(...entregadas.map(o => ((o.presupuesto && o.presupuesto.items) || []).filter(i => i.tipo !== 'repuesto'))), i => String(i.desc || '').trim().toLowerCase().replace(/^./, c => c.toUpperCase())),
      garantias: ingresadas.filter(o => o.garantia).length };
  }
  function pintarReportes() {
    const hoy = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), mes = hoy.slice(0, 8) + '01';
    const desde = ($('st-rep-desde') || {}).value || mes, hasta = ($('st-rep-hasta') || {}).value || hoy;
    const r = calcularReportes(desde, hasta), tot = r.mano + r.repuestos;
    const kpi = (t, v, sub) => '<div class="st-kpi"><span>' + esc(t) + '</span><b>' + v + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
    const barra = (l, max) => l.map(x => '<div class="st-barra"><span>' + esc(x[0]) + '</span><i style="width:' + Math.max(4, Math.round(x[1] / max * 100)) + '%"></i><b>' + x[1] + '</b></div>').join('');
    $('st-cuerpo').innerHTML = '<div class="st-form"><h3>Reportes del taller</h3><div class="st-grid"><label class="campo">Desde<input type="date" id="st-rep-desde" value="' + esc(desde) + '"></label><label class="campo">Hasta<input type="date" id="st-rep-hasta" value="' + esc(hasta) + '"></label></div>' +
      '<div class="st-kpis">' + kpi('Ingresaron', r.ingresadas, r.garantias ? r.garantias + ' por garantía' : '') + kpi('Entregados', r.entregadas) + kpi('Días promedio', r.entregadas ? String(r.promDias).replace('.', ',') : '—', 'del ingreso a la entrega') +
        kpi('Aprobación', r.aprobacion === null ? '—' : r.aprobacion + '%', r.respondidas ? 'de ' + r.respondidas + ' presupuestos respondidos' : 'sin presupuestos respondidos') + kpi('Cobrado', plata(r.cobrado), 'según la caja') + '</div>' +
      '<h4>Mano de obra y repuestos (equipos entregados)</h4>' + (tot ? '<div class="st-split"><i style="width:' + Math.round(r.mano / tot * 100) + '%"></i></div><p>Mano de obra <b>' + plata(r.mano) + '</b> (' + Math.round(r.mano / tot * 100) + '%) · Repuestos <b>' + plata(r.repuestos) + '</b> (' + Math.round(r.repuestos / tot * 100) + '%)</p>' : '<p class="st-nota">Sin entregas con presupuesto en estas fechas.</p>') +
      '<h4>Por técnico</h4>' + (r.tecnicos.length ? '<table class="st-pres"><thead><tr><th>Técnico</th><th class="r">Ingresaron</th><th class="r">Entregados</th><th class="r">Días prom.</th><th class="r">Mano de obra</th></tr></thead><tbody>' +
        r.tecnicos.map(t => '<tr><td>' + esc(t.nombre) + '</td><td class="r">' + t.ingresadas + '</td><td class="r">' + t.entregadas + '</td><td class="r">' + (t.entregadas ? String(t.promDias).replace('.', ',') : '—') + '</td><td class="r">' + plata(t.mano) + '</td></tr>').join('') + '</tbody></table>' : '<p class="st-nota">Sin órdenes en estas fechas.</p>') +
      '<h4>Equipos que más entran</h4>' + (r.equipos.length ? barra(r.equipos, r.equipos[0][1]) : '<p class="st-nota">—</p>') +
      '<h4>Trabajos más hechos</h4>' + (r.trabajos.length ? barra(r.trabajos, r.trabajos[0][1]) : '<p class="st-nota">—</p>') +
      '<h4>En el taller ahora</h4><p>' + (Object.keys(r.porEstado).length ? Object.keys(r.porEstado).map(k => esc(k) + ': <b>' + r.porEstado[k] + '</b>').join(' · ') : 'No hay equipos en curso.') + '</p></div>';
    ['st-rep-desde', 'st-rep-hasta'].forEach(id => $(id).addEventListener('change', pintarReportes));
  }

  /* ───────── registro para la Ley 6.009 (CABA) ───────── */
  const COLS_REGISTRO = [['numero', 'Orden'], ['fecha', 'Fecha de recepción'], ['hora', 'Hora'], ['operacion', 'Operación'], ['cliente', 'Entrega el equipo'], ['dni', 'DNI'], ['telefono', 'Teléfono'],
    ['tipo', 'Tipo'], ['marca', 'Marca'], ['modelo', 'Modelo'], ['color', 'Color'], ['imei', 'IMEI'], ['serie', 'N.º de serie'], ['estadoFisico', 'Estado y signos'], ['accesorios', 'Accesorios'],
    ['falla', 'Falla declarada'], ['repuestos', 'Repuestos usados'], ['estado', 'Estado'], ['egreso', 'Fecha de egreso'], ['consultaEnacom', 'Consulta ENACOM'], ['registroAgc', 'Cargado en AGC'], ['tecnico', 'Técnico']];
  function filasRegistro(desde, hasta) {
    return D.ordenes.filter(o => o.numero && (!desde || o.fecha >= desde) && (!hasta || o.fecha <= hasta)).sort((a, b) => Number(a.numero) - Number(b.numero)).map(o => ({
      numero: o.numero, fecha: o.fecha, hora: o.creado ? new Date(Number(o.creado)).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : '', operacion: o.garantia ? 'Reparación (garantía)' : 'Reparación',
      cliente: o.cliente, dni: o.dni, telefono: o.telefono, tipo: o.tipo, marca: o.marca, modelo: o.modelo, color: o.color, imei: o.imei, serie: o.serie,
      estadoFisico: (o.estadoFisico || []).join(', '), accesorios: (o.accesorios || []).join(', '), falla: o.falla,
      repuestos: ((o.presupuesto && o.presupuesto.items) || []).filter(i => i.tipo === 'repuesto').map(i => i.desc + (i.cant > 1 ? ' x' + i.cant : '')).join(', '),
      estado: o.estado, egreso: o.entregado || '', consultaEnacom: o.consultaEnacom ? 'Sí' : 'No', registroAgc: o.registroAgc ? 'Sí' : 'No', tecnico: o.tecnico || '' }));
  }
  function pintarRegistro() {
    const hoy = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10), mes = hoy.slice(0, 8) + '01';
    const desde = ($('st-reg-desde') || {}).value || mes, hasta = ($('st-reg-hasta') || {}).value || hoy;
    const filas = filasRegistro(desde, hasta), faltan = filas.filter(f => f.registroAgc === 'No').length;
    $('st-cuerpo').innerHTML = '<div class="st-form"><h3>Registro de equipos recibidos</h3><p class="st-nota">Libro con los datos que pide la Ley 6.009 de CABA (art. 20): identificación del equipo, de quien lo entrega, fechas de recepción y egreso, y repuestos usados. ' +
      '<b>No reemplaza la carga en el registro oficial de la AGC</b>: te lo deja armado para cargarlo o presentarlo.</p><div class="st-grid">' +
      '<label class="campo">Desde<input type="date" id="st-reg-desde" value="' + esc(desde) + '"></label><label class="campo">Hasta<input type="date" id="st-reg-hasta" value="' + esc(hasta) + '"></label></div>' +
      '<p><b>' + filas.length + '</b> equipo(s)' + (faltan ? ' · <span class="chip c-warn">' + faltan + ' sin marcar como cargado en AGC</span>' : '') + '</p>' +
      '<div class="st-acciones"><button class="btn" id="st-reg-xlsx">Descargar Excel</button> <button class="btn-sec" id="st-reg-csv">Descargar CSV</button> <button class="btn-sec" id="st-reg-pdf">Imprimir / PDF</button></div>' +
      (filas.length ? '<div class="st-reg-tabla"><table class="st-pres"><thead><tr><th>Orden</th><th>Fecha</th><th>Equipo</th><th>IMEI / serie</th><th>Entrega</th><th>Egreso</th><th>AGC</th></tr></thead><tbody>' +
        filas.map(f => '<tr><td>#' + esc(f.numero) + '</td><td>' + esc(f.fecha) + '</td><td>' + esc(f.marca + ' ' + f.modelo) + '</td><td>' + esc(f.imei || f.serie) + '</td><td>' + esc(f.cliente) + (f.dni ? '<br><small>DNI ' + esc(f.dni) + '</small>' : '') + '</td><td>' + esc(f.egreso || '—') + '</td><td>' + esc(f.registroAgc) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="st-nota">No hay equipos recibidos en esas fechas.</p>') + '</div>';
    ['st-reg-desde', 'st-reg-hasta'].forEach(id => $(id).addEventListener('change', pintarRegistro));
    const nombre = 'registro-equipos-' + desde + '-a-' + hasta;
    $('st-reg-csv').addEventListener('click', () => {
      const celda = v => { let t = String(v ?? ''); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
      const csv = '\ufeff' + [COLS_REGISTRO.map(c => celda(c[1])).join(';')].concat(filas.map(f => COLS_REGISTRO.map(c => celda(f[c[0]])).join(';'))).join('\r\n');
      descargarArchivo(nombre + '.csv', new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    });
    $('st-reg-xlsx').addEventListener('click', async () => {
      try {
        if (!window.XLSX) await new Promise((ok, mal) => { const sc = document.createElement('script'); sc.src = '/vendor/xlsx-0.20.3.full.min.js'; sc.onload = ok; sc.onerror = () => mal(new Error('No se pudo cargar Excel (¿sin internet?)')); document.head.appendChild(sc); });
        const hoja = XLSX.utils.aoa_to_sheet([COLS_REGISTRO.map(c => c[1])].concat(filas.map(f => COLS_REGISTRO.map(c => String(f[c[0]] ?? '')))));
        const libro = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(libro, hoja, 'Registro'); XLSX.writeFile(libro, nombre + '.xlsx');
      } catch (err) { ST_API.avisar(err.message); }
    });
    $('st-reg-pdf').addEventListener('click', () => {
      const negocio = (window.ST_API && ST_API.negocio) || '';
      const html = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(nombre) + '</title><style>@page{size:A4 landscape;margin:10mm}body{font:9px/1.3 system-ui,Arial,sans-serif}h1{font-size:14px;margin:0}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #999;padding:3px;vertical-align:top;text-align:left}th{background:#eee}</style></head><body>' +
        '<h1>Registro de equipos recibidos para reparación — ' + esc(negocio) + '</h1><div>' + esc(D.conf.domicilio || '') + ' · Período ' + esc(desde) + ' a ' + esc(hasta) + ' · Ley 6.009 CABA (art. 20)</div>' +
        '<table><thead><tr>' + COLS_REGISTRO.map(c => '<th>' + esc(c[1]) + '</th>').join('') + '</tr></thead><tbody>' + filas.map(f => '<tr>' + COLS_REGISTRO.map(c => '<td>' + esc(f[c[0]]) + '</td>').join('') + '</tr>').join('') + '</tbody></table></body></html>';
      let fr = document.getElementById('st-print'); if (fr) fr.remove();
      fr = document.createElement('iframe'); fr.id = 'st-print'; fr.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(fr);
      fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) {} }; fr.srcdoc = html;
    });
  }
  function descargarArchivo(nombre, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

  /* ───────── comprobantes (ticket 58/80 mm o A4) ───────── */
  async function imprimir(o, tipo) {
    let firma = '';
    if (o.firmada && navigator.onLine) { try { firma = (await ST_API.llamar({ accion: 'stFirmaVer', id: o.id })).firma || ''; } catch (e) {} }
    const fmt = $('st-formato').value, ancho = fmt === 'a4' ? '190mm' : fmt + 'mm', chico = fmt !== 'a4';
    const negocio = (window.ST_API && ST_API.negocio) || document.title.replace(/·.*$/, '').trim();
    const p = o.presupuesto, pg = pagado(o), c = D.conf;
    const filas = (p && p.items ? p.items : []).map(i => '<tr><td>' + esc(i.desc) + (i.cant > 1 ? ' × ' + i.cant : '') + '</td><td class="r">' + plata(i.cant * i.precio) + '</td></tr>').join('');
    const html = '<!doctype html><html><head><meta charset="utf-8"><title>Orden ' + esc(o.numero) + '</title><style>@page{size:' + (chico ? ancho + ' auto' : 'A4') + ';margin:' + (chico ? '2mm' : '12mm') + '}' +
      'body{font:' + (fmt === '58' ? '11px' : chico ? '12px' : '13px') + '/1.35 system-ui,Arial,sans-serif;width:' + ancho + ';margin:0 auto;color:#000}h1{font-size:1.3em;margin:0 0 4px}h2{font-size:1.05em;margin:10px 0 4px;border-bottom:1px solid #000}' +
      'table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}.r{text-align:right}.mut{color:#333;font-size:.9em}.firma{margin-top:28px;border-top:1px solid #000;padding-top:2px;width:70%}</style></head><body>' +
      '<h1>' + esc(negocio) + '</h1>' + (c.domicilio ? '<div class="mut">' + esc(c.domicilio) + '</div>' : '') +
      '<h2>' + (tipo === 'ingreso' ? 'Orden de ingreso' : 'Comprobante de entrega') + ' #' + esc(o.numero || '') + '</h2>' +
      '<table><tr><td>Fecha</td><td class="r">' + esc(tipo === 'ingreso' ? o.fecha : o.entregado) + '</td></tr><tr><td>Cliente</td><td class="r">' + esc(o.cliente) + '</td></tr><tr><td>Teléfono</td><td class="r">' + esc(o.telefono) + '</td></tr>' + (o.dni ? '<tr><td>DNI</td><td class="r">' + esc(o.dni) + '</td></tr>' : '') + '</table>' +
      '<h2>Equipo</h2><div>' + esc(o.tipo + ' ' + o.marca + ' ' + o.modelo + (o.color ? ' · ' + o.color : '')) + '</div><div>' + (o.imei ? 'IMEI ' + esc(o.imei) : 'Serie ' + esc(o.serie || '—')) + '</div>' +
      (tipo === 'ingreso' ? '<div><b>Falla:</b> ' + esc(o.falla) + '</div>' + ((o.accesorios || []).length ? '<div><b>Deja:</b> ' + esc(o.accesorios.join(', ')) + '</div>' : '') + ((o.estadoFisico || []).length ? '<div><b>Estado:</b> ' + esc(o.estadoFisico.join(', ')) + '</div>' : '') + (textoChecklist(o.checklist) ? '<div><b>Prueba al recibirlo:</b> ' + esc(textoChecklist(o.checklist)) + '</div>' : '') + (o.fechaEstimada ? '<div>Fecha estimada: ' + esc(o.fechaEstimada) + '</div>' : '') : '') +
      (filas ? '<h2>' + (tipo === 'ingreso' ? 'Presupuesto' : 'Detalle') + '</h2><table>' + filas + '<tr><td><b>Total</b></td><td class="r"><b>' + plata(o.total) + '</b></td></tr>' + (pg ? '<tr><td>Pagado</td><td class="r">' + plata(pg) + '</td></tr><tr><td>Saldo</td><td class="r">' + plata(Number(o.total || 0) - pg) + '</td></tr>' : '') + '</table>' : '') +
      (tipo === 'entrega' && textoChecklist(o.checklistSalida) ? '<div><b>Prueba al entregarlo:</b> ' + esc(textoChecklist(o.checklistSalida)) + '</div>' : '') +
      (tipo === 'entrega' ? (o.venceGarantia ? '<h2>Garantía</h2><div>' + esc(o.garantiaDias) + ' días, hasta el ' + esc(o.venceGarantia) + '. Cubre la reparación realizada; no cubre golpes, humedad ni intervención de terceros.</div>' : '<div>Equipo devuelto sin reparar.</div>') : '') +
      (tipo === 'ingreso' && c.condiciones ? '<h2>Condiciones</h2><div class="mut">' + esc(c.condiciones).replace(/\n/g, '<br>') + '</div>' : '') +
      (tipo === 'ingreso' && c.plazoRetiroDias ? '<div class="mut">Plazo para retirar: ' + esc(c.plazoRetiroDias) + ' días desde el aviso.</div>' : '') +
      (tipo === 'ingreso' && linkConsulta(o) ? '<h2>Seguí tu reparación</h2><div style="display:flex;gap:8px;align-items:center">' + qrSvg(linkConsulta(o)) + '<div class="mut">Escaneá el código o entrá a tuappdenegocio.com.ar/telefonos/orden.html con tu número de orden y los últimos 4 de tu teléfono.</div></div>' : '') +
      (firma && tipo === 'ingreso' ? '<div style="margin-top:10px"><img src="' + firma + '" alt="Firma" style="width:60%;max-width:240px;display:block"><div class="firma" style="margin-top:0">Firma del cliente' + (o.firmaFecha ? ' · ' + esc(o.firmaFecha) : '') + '</div></div>' : '<div class="firma">Firma del cliente</div>') + '</body></html>';
    let fr = document.getElementById('st-print'); if (fr) fr.remove();
    fr = document.createElement('iframe'); fr.id = 'st-print'; fr.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(fr);
    fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { ST_API.avisar('No se pudo abrir la impresión'); } };
    fr.srcdoc = html;
  }

  /* ───────── caja del servicio técnico (solo dueño) ───────── */
  async function pintarCaja() {
    const hoy = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
    const desde = ($('st-caja-desde') || {}).value || hoy, hasta = ($('st-caja-hasta') || {}).value || desde;
    $('st-cuerpo').innerHTML = '<div class="vacio">Cargando caja…</div>';
    try {
      const r = await ST_API.llamar({ accion: 'stCaja', desde: desde, hasta: hasta });
      $('st-cuerpo').innerHTML = '<div class="st-form"><h3>Caja del servicio técnico</h3><div class="st-grid"><label class="campo">Desde<input type="date" id="st-caja-desde" value="' + esc(r.desde) + '"></label><label class="campo">Hasta<input type="date" id="st-caja-hasta" value="' + esc(r.hasta) + '"></label></div>' +
        '<p><b>Total cobrado: ' + plata(r.total) + '</b>' + Object.keys(r.porMedio).map(k => ' · ' + esc(k) + ' ' + plata(r.porMedio[k])).join('') + '</p>' +
        (r.movimientos.length ? '<table class="st-pres"><tbody>' + r.movimientos.map(m => '<tr><td>' + esc(m.fecha) + ' · #' + esc(m.numero) + ' ' + esc(m.cliente) + '<br><small>' + esc(m.equipo) + ' · ' + esc(m.tipo) + ' · ' + esc(m.medio) + '</small></td><td class="r">' + plata(m.monto) + '</td></tr>').join('') + '</tbody></table>' : '<p class="st-nota">Sin cobros en esas fechas.</p>') +
        '<h4>Saldos pendientes</h4>' + (r.saldos.length ? '<table class="st-pres"><tbody>' + r.saldos.map(x => '<tr><td>#' + esc(x.numero) + ' ' + esc(x.cliente) + ' <small>(' + esc(x.estado) + ')</small></td><td class="r">' + plata(x.saldo) + '</td></tr>').join('') + '</tbody></table>' : '<p class="st-nota">Nadie debe nada.</p>') + '</div>';
      ['st-caja-desde', 'st-caja-hasta'].forEach(id => $(id).addEventListener('change', pintarCaja));
    } catch (e) { $('st-cuerpo').innerHTML = '<div class="vacio">' + esc(e.message) + '</div>'; }
  }

  /* ───────── ajustes (solo dueño) ───────── */
  function pintarAjustes() {
    const c = D.conf;
    $('st-cuerpo').innerHTML = '<form id="st-conf" class="st-form"><h3>Datos del local</h3><div class="st-grid">' +
      '<label class="campo">Domicilio del local<input name="domicilio" maxlength="160" value="' + esc(c.domicilio) + '"></label>' +
      '<label class="campo">Garantía general (días)<input name="garantiaDias" type="number" min="0" max="730" value="' + esc(c.garantiaDias) + '"></label>' +
      '<label class="campo">Plazo para retirar (días)<input name="plazoRetiroDias" type="number" min="1" max="365" value="' + esc(c.plazoRetiroDias) + '"></label></div>' +
      '<label class="st-chk"><input type="checkbox" name="caba"' + (c.caba ? ' checked' : '') + '> El local está en CABA (Ley 6.009: DNI obligatorio y casillas de ENACOM y AGC)</label>' +
      '<label class="campo">Condiciones que salen en el comprobante<textarea name="condiciones" rows="4" maxlength="1200">' + esc(c.condiciones) + '</textarea></label>' +
      '<label class="st-chk"><input type="checkbox" name="avisosMail"' + (c.avisosMail !== false ? ' checked' : '') + '> Avisarle por mail al cliente cuando la orden pasa a Presupuestado, Esperando repuesto, Listo para retirar o Entregado (si dejó su mail)</label>' +
      '<label class="campo">Mail para las respuestas de los clientes (opcional)<input name="emailRespuesta" type="email" maxlength="120" value="' + esc(c.emailRespuesta || '') + '" placeholder="tulocal@gmail.com"></label>' +
      '<button class="btn" type="submit">Guardar</button></form>' +
      '<form id="st-tec" class="st-form"><h3>Usuarios: técnicos y empleados</h3><p class="st-nota">Cada uno entra al panel con el mismo link y su propia clave. <b>Técnico</b>: solo ve sus órdenes (no ve caja, stock ni plata). <b>Empleado</b>: vende, atiende el servicio técnico, cobra y anota cuentas; no ve costos ni ganancias, no carga listados, no cambia precios ni configuración y no ve la caja.</p><div id="st-tec-lista">' +
      (D.usuarios && D.usuarios.length ? D.usuarios : D.tecnicos).map(t => filaTecnico(t)).join('') + '</div><button class="btn-sec" type="button" id="st-tec-mas">+ Agregar usuario</button> <button class="btn" type="submit">Guardar usuarios</button></form>' + panelArca();
    $('st-conf').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target;
      try { const r = await ST_API.llamar({ accion: 'stConf', datos: { domicilio: f.domicilio.value, garantiaDias: f.garantiaDias.value, plazoRetiroDias: f.plazoRetiroDias.value, caba: f.caba.checked, condiciones: f.condiciones.value, avisosMail: f.avisosMail.checked, emailRespuesta: f.emailRespuesta.value.trim() } }); D.conf = r.conf; ST_API.avisar('Datos del local guardados'); }
      catch (err) { ST_API.avisar(err.message); }
    });
    $('st-tec-mas').addEventListener('click', () => $('st-tec-lista').insertAdjacentHTML('beforeend', filaTecnico({ id: '', nombre: '' })));
    $('st-tec').addEventListener('submit', async e => {
      e.preventDefault();
      const lista = [...document.querySelectorAll('.st-tec-fila')].map(f => ({ id: f.dataset.id, nombre: f.querySelector('.t-nombre').value, clave: f.querySelector('.t-clave').value, rol: f.querySelector('.t-rol').value })).filter(t => t.nombre || t.clave);
      try { const r = await ST_API.llamar({ accion: 'stTecnicos', lista: lista }); D.tecnicos = r.tecnicos; D.usuarios = r.usuarios || []; ST_API.avisar('Usuarios guardados'); pintarAjustes(); }
      catch (err) { ST_API.avisar(err.message); }
    });
    document.getElementById('st-tec-lista').addEventListener('click', e => { const b = e.target.closest('[data-quitar]'); if (b) b.closest('.st-tec-fila').remove(); });
    activarArca();
  }
  function filaTecnico(t) {
    return '<div class="st-tec-fila st-grid" data-id="' + esc(t.id) + '"><label class="campo">Nombre<input class="t-nombre" maxlength="40" value="' + esc(t.nombre) + '"></label>' +
      '<label class="campo">Perfil<select class="t-rol"><option value="tecnico"' + (t.rol !== 'empleado' ? ' selected' : '') + '>Técnico</option><option value="empleado"' + (t.rol === 'empleado' ? ' selected' : '') + '>Empleado</option></select></label>' +
      '<label class="campo">Clave<input class="t-clave" type="password" minlength="8" autocomplete="new-password" placeholder="' + (t.id ? 'Vacío = no se cambia' : 'Mínimo 8') + '"></label>' +
      '<button class="btn-sec" type="button" data-quitar>Quitar</button></div>';
  }

  /* ───────── eventos generales ───────── */
  document.addEventListener('click', e => {
    const b = e.target.closest('#st-sub button[data-st]');
    if (b) { vista = b.dataset.st; pintar(); return; }
    const card = e.target.closest('[data-orden]');
    if (card && $('vista-st').contains(card)) abrirOrden(card.dataset.orden);
  });
  ['st-buscar', 'st-f-estado', 'st-f-tecnico', 'st-f-desde', 'st-f-hasta'].forEach(id => $(id).addEventListener('input', () => { if (vista === 'lista' || vista === 'tablero') pintar(); }));
  window.stCargar = () => { if (vista === 'orden' || vista === 'nueva') vista = 'tablero'; return cargar(); };
  window.stEstadoActual = () => D;
})();
