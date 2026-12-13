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
      const r = await ST_API.llamar({ accion: 'stDatos' });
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
    $('st-ajustes-btn').hidden = D.rol === 'tecnico';
    $('st-filtros').hidden = !(vista === 'lista' || vista === 'tablero');
    // filtro de técnicos
    const ft = $('st-f-tecnico'), val = ft.value;
    ft.innerHTML = '<option value="">Todos los técnicos</option>' + D.tecnicos.map(t => '<option value="' + esc(t.id) + '">' + esc(t.nombre) + '</option>').join('');
    ft.value = val; ft.hidden = D.rol === 'tecnico';
    if (vista === 'tablero') pintarTablero();
    else if (vista === 'lista') pintarLista();
    else if (vista === 'nueva') pintarFormulario(null);
    else if (vista === 'ajustes') pintarAjustes();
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
  function pintarTablero() {
    const l = filtradas();
    $('st-cuerpo').innerHTML = '<div class="st-tablero">' + ABIERTOS.map(e => {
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
        fotos: JSON.parse(f.dataset.fotos), tecnicoId: f.tecnicoId ? f.tecnicoId.value : '', fechaEstimada: f.fechaEstimada.value, notas: f.notas.value,
        consultaEnacom: f.consultaEnacom ? f.consultaEnacom.checked : undefined, registroAgc: f.registroAgc ? f.registroAgc.checked : undefined,
        ordenOriginal: f.dataset.original || ''
      };
      // mismas validaciones que el servidor, así sin conexión no se encola algo que después falla
      if (!datos.sinImei && !imeiValido(datos.imei)) { ST_API.avisar('El IMEI no es válido. Revisalo con *#06# o marcá "Sin IMEI".'); return; }
      if (datos.sinImei && datos.tipo === 'Celular') { ST_API.avisar('Un celular tiene que tener IMEI.'); return; }
      if (D.conf.caba && !datos.dni) { ST_API.avisar('En CABA el DNI es obligatorio.'); return; }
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
  function abrirOrden(id) {
    const o = D.ordenes.find(x => x.id === id); if (!o) { vista = 'tablero'; pintar(); return; }
    vista = 'orden';
    document.querySelectorAll('#st-sub button[data-st]').forEach(b => b.classList.remove('activa'));
    $('st-filtros').hidden = true;
    const hist = (D.historial || []).filter(h => h.orden === id);
    const siguientes = D.estados.filter(e => e !== o.estado && !(D.rol === 'tecnico' && e === 'Entregado'));
    const tel = String(o.telefono || '').replace(/\D/g, '');
    const wa = 'https://wa.me/' + (tel.length === 10 ? '549' + tel : tel) + '?text=' + encodeURIComponent('Hola ' + o.cliente.split(' ')[0] + ', te escribimos por tu ' + o.marca + ' ' + o.modelo + ' (orden ' + (o.numero ? '#' + o.numero : '') + '). Estado: ' + o.estado + '.');
    $('st-cuerpo').innerHTML = '<div class="st-detalle">' +
      '<div class="st-det-top"><button class="btn-sec" id="st-volver">← Volver</button><h3>Orden ' + numero(o) + ' <span class="chip" style="background:' + COLOR[o.estado] + '1a;color:' + COLOR[o.estado] + '">' + esc(o.estado) + '</span>' + (o.garantia ? ' <span class="chip c-warn">Garantía</span>' : '') + '</h3></div>' +
      '<div class="st-det-grid"><div><h4>Cliente</h4><p>' + esc(o.cliente) + '<br>' + esc(o.telefono) + (o.dni ? '<br>DNI ' + esc(o.dni) : '') + '</p></div>' +
      '<div><h4>Equipo</h4><p>' + esc(o.tipo + ' · ' + o.marca + ' ' + o.modelo) + (o.color ? ' · ' + esc(o.color) : '') + '<br>' + (o.imei ? 'IMEI ' + esc(o.imei) : 'Sin IMEI') + (o.serie ? '<br>Serie ' + esc(o.serie) : '') + '</p></div>' +
      '<div><h4>Falla</h4><p>' + esc(o.falla) + '</p>' + ((o.accesorios || []).length ? '<p><b>Deja:</b> ' + esc(o.accesorios.join(', ')) + '</p>' : '') + ((o.estadoFisico || []).length ? '<p><b>Estado:</b> ' + esc(o.estadoFisico.join(', ')) + '</p>' : '') + '</div>' +
      '<div><h4>Taller</h4><p>Ingresó ' + esc(o.fecha) + (o.tecnico ? '<br>Técnico: ' + esc(o.tecnico) : '<br>Sin técnico asignado') + (o.fechaEstimada ? '<br>Estimado: ' + esc(o.fechaEstimada) : '') + '</p></div></div>' +
      ((o.fotos || []).length ? '<div class="st-fotos">' + o.fotos.map(u => '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="Foto del equipo"></a>').join('') + '</div>' : '') +
      '<h4>Cambiar estado</h4><div class="st-estados">' + siguientes.map(e => '<button class="btn-sec" data-estado="' + esc(e) + '" style="border-color:' + COLOR[e] + ';color:' + COLOR[e] + '">' + esc(e) + '</button>').join('') + '</div>' +
      '<div class="st-acciones"><a class="btn" href="' + esc(wa) + '" target="_blank" rel="noopener">💬 Avisar por WhatsApp</a> <button class="btn-sec" id="st-editar">Editar datos</button>' +
      (D.rol !== 'tecnico' && ['Entregado', 'Devuelto sin reparar'].indexOf(o.estado) >= 0 ? ' <button class="btn-sec" id="st-garantia">Reingreso por garantía</button>' : '') + '</div>' +
      '<p class="st-nota">WhatsApp necesita internet.</p>' +
      '<h4>Historial</h4><ol class="st-hist">' + hist.slice().reverse().map(h => '<li><b>' + esc(h.hacia) + '</b> · ' + esc(h.fecha) + ' · ' + esc(h.usuario) + (String(h.nota || '').replace(/\s*#\S+$/, '') ? '<br><small>' + esc(String(h.nota).replace(/\s*#\S+$/, '')) + '</small>' : '') + '</li>').join('') + '</ol></div>';
    $('st-volver').addEventListener('click', () => { vista = 'tablero'; pintar(); });
    $('st-editar').addEventListener('click', () => { vista = 'nueva'; pintarFormulario(o); });
    const g = $('st-garantia'); if (g) g.addEventListener('click', () => { vista = 'nueva'; pintarFormulario(Object.assign({}, o, { id: '', numero: '', fotos: [], falla: '', ordenOriginal: o.id })); $('st-form').dataset.original = o.id; });
    document.querySelectorAll('[data-estado]').forEach(b => b.addEventListener('click', async () => {
      const estado = b.dataset.estado, idCambio = 'c' + Date.now().toString(36);
      document.querySelectorAll('[data-estado]').forEach(x => x.disabled = true);
      try {
        const r = await ST_API.llamar({ accion: 'stEstado', id: o.id, estado: estado, idCambio: idCambio });
        if (r.offline) { o.estado = estado; guardarPendientes(pendientes().concat([{ tipo: 'estado', ref: o.id, id: o.id, estado: estado }])); ST_API.avisar('Sin conexión: el cambio se sube solo cuando vuelva internet.'); }
        else { D = r; ST_API.avisar('Estado: ' + estado); }
        abrirOrden(o.id);
      } catch (e) { ST_API.avisar(e.message); abrirOrden(o.id); }
    }));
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
      '<button class="btn" type="submit">Guardar</button></form>' +
      '<form id="st-tec" class="st-form"><h3>Técnicos</h3><p class="st-nota">Cada técnico entra al panel con su propia clave y solo ve sus órdenes (no ve caja, stock ni reportes de ingresos).</p><div id="st-tec-lista">' +
      D.tecnicos.map(t => filaTecnico(t)).join('') + '</div><button class="btn-sec" type="button" id="st-tec-mas">+ Agregar técnico</button> <button class="btn" type="submit">Guardar técnicos</button></form>';
    $('st-conf').addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target;
      try { const r = await ST_API.llamar({ accion: 'stConf', datos: { domicilio: f.domicilio.value, garantiaDias: f.garantiaDias.value, plazoRetiroDias: f.plazoRetiroDias.value, caba: f.caba.checked, condiciones: f.condiciones.value } }); D.conf = r.conf; ST_API.avisar('Datos del local guardados'); }
      catch (err) { ST_API.avisar(err.message); }
    });
    $('st-tec-mas').addEventListener('click', () => $('st-tec-lista').insertAdjacentHTML('beforeend', filaTecnico({ id: '', nombre: '' })));
    $('st-tec').addEventListener('submit', async e => {
      e.preventDefault();
      const lista = [...document.querySelectorAll('.st-tec-fila')].map(f => ({ id: f.dataset.id, nombre: f.querySelector('.t-nombre').value, clave: f.querySelector('.t-clave').value })).filter(t => t.nombre || t.clave);
      try { const r = await ST_API.llamar({ accion: 'stTecnicos', lista: lista }); D.tecnicos = r.tecnicos; ST_API.avisar('Técnicos guardados'); pintarAjustes(); }
      catch (err) { ST_API.avisar(err.message); }
    });
    document.getElementById('st-tec-lista').addEventListener('click', e => { const b = e.target.closest('[data-quitar]'); if (b) b.closest('.st-tec-fila').remove(); });
  }
  function filaTecnico(t) {
    return '<div class="st-tec-fila st-grid" data-id="' + esc(t.id) + '"><label class="campo">Nombre<input class="t-nombre" maxlength="40" value="' + esc(t.nombre) + '"></label>' +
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
