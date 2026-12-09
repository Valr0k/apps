/* Fotos y logos en el Google Drive DEL CLIENTE (no en el de Tu App de Negocio).
 *
 * El cliente toca "Conectar mi Google Drive" una vez: Google le pide permiso solo para
 * "ver y administrar los archivos que crea esta app" (drive.file). Las fotos se suben desde
 * su navegador directo a una carpeta de SU Drive y quedan visibles por link para el catálogo.
 * Nuestra cuenta no guarda ni ve nada de eso.
 *
 * Uso:
 *   if (DriveCliente.disponible()) { const url = await DriveCliente.subir(blobOBase64, 'foto.jpg'); }
 *   DriveCliente.botonConectar(elemento)  // pinta "Conectar / Conectado" dentro del elemento
 *
 * Necesita GOOGLE_CLIENT_ID en config (window.GOOGLE_CLIENT_ID); si está vacío, las apps
 * siguen subiendo como antes.
 */
// ID de cliente OAuth (tipo "Aplicación web") del proyecto de Google Cloud de Tu App de Negocio.
// Mientras esté vacío, las apps siguen guardando las fotos como antes.
const GOOGLE_CLIENT_ID_APPS = '269060336155-67mtamfqo6t2ck4bqa269okll0uluq0k.apps.googleusercontent.com';

(function () {
  const ALCANCE = 'https://www.googleapis.com/auth/drive.file';
  const CARPETA = 'Tu App de Negocio – fotos';
  const CLAVE = 'drive_cliente_v1';
  let token = null, vence = 0, cliente = null, cargando = null;

  const idCliente = () => (typeof window.GOOGLE_CLIENT_ID === 'string' && window.GOOGLE_CLIENT_ID) || GOOGLE_CLIENT_ID_APPS;
  const estado = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || '{}'); } catch (e) { return {}; } };
  const guardarEstado = e => { try { localStorage.setItem(CLAVE, JSON.stringify(e)); } catch (x) {} };

  function cargarGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (cargando) return cargando;
    cargando = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = ok; s.onerror = () => { cargando = null; mal(new Error('No se pudo cargar el acceso de Google. Revisá la conexión.')); };
      document.head.appendChild(s);
    });
    return cargando;
  }

  // Pide (o renueva) el permiso. Con "pedir: true" abre la ventana de Google; si no, intenta en silencio.
  async function obtenerToken(pedir) {
    if (token && Date.now() < vence - 60000) return token;
    await cargarGis();
    return new Promise((ok, mal) => {
      cliente = google.accounts.oauth2.initTokenClient({
        client_id: idCliente(), scope: ALCANCE, prompt: pedir ? 'consent' : '',
        callback: r => {
          if (r.error || !r.access_token) { mal(new Error(r.error === 'access_denied' ? 'No se dio permiso para usar tu Google Drive.' : 'No se pudo conectar con Google Drive.')); return; }
          token = r.access_token; vence = Date.now() + (Number(r.expires_in) || 3600) * 1000;
          const e = estado(); e.conectado = true; guardarEstado(e);
          ok(token);
        },
        error_callback: () => mal(new Error('Se cerró la ventana de Google antes de dar permiso.'))
      });
      cliente.requestAccessToken();
    });
  }

  async function api(metodo, url, cuerpo, tipo) {
    const t = await obtenerToken(false);
    const r = await fetch(url, { method: metodo, headers: Object.assign({ Authorization: 'Bearer ' + t }, tipo ? { 'Content-Type': tipo } : {}), body: cuerpo });
    if (r.status === 401) { token = null; throw new Error('Se venció el permiso de Google Drive. Volvé a tocar "Conectar mi Google Drive".'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || 'Google Drive respondió ' + r.status);
    return j;
  }

  async function carpeta() {
    const e = estado();
    if (e.carpeta) {
      try { const f = await api('GET', 'https://www.googleapis.com/drive/v3/files/' + e.carpeta + '?fields=id,trashed'); if (!f.trashed) return e.carpeta; } catch (x) { /* la borraron: se crea otra */ }
    }
    const nueva = await api('POST', 'https://www.googleapis.com/drive/v3/files?fields=id', JSON.stringify({ name: CARPETA, mimeType: 'application/vnd.google-apps.folder' }), 'application/json');
    e.carpeta = nueva.id; guardarEstado(e);
    return nueva.id;
  }

  function aBlob(dato, tipo) {
    if (dato instanceof Blob) return dato;
    const s = String(dato || ''), m = s.match(/^data:([^;]+);base64,(.*)$/);
    const b64 = m ? m[2] : s, bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: (m && m[1]) || tipo || 'image/jpeg' });
  }

  // Sube la imagen a la carpeta del cliente, la deja visible por link y devuelve la URL para mostrarla.
  async function subir(dato, nombre) {
    const blob = aBlob(dato);
    if (blob.size > 5 * 1024 * 1024) throw new Error('La imagen pesa más de 5 MB.');
    const padre = await carpeta();
    const meta = { name: nombre || ('foto-' + Date.now() + '.jpg'), parents: [padre] };
    const limite = 'tadn' + Math.random().toString(36).slice(2);
    const cuerpo = new Blob(['--' + limite + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + limite + '\r\nContent-Type: ' + (blob.type || 'image/jpeg') + '\r\n\r\n', blob, '\r\n--' + limite + '--']);
    const f = await api('POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', cuerpo, 'multipart/related; boundary=' + limite);
    await api('POST', 'https://www.googleapis.com/drive/v3/files/' + f.id + '/permissions', JSON.stringify({ role: 'reader', type: 'anyone' }), 'application/json');
    return 'https://lh3.googleusercontent.com/d/' + f.id;
  }

  // Sube pidiendo el permiso si hace falta. Como Google abre una ventana, eso necesita un toque del usuario:
  // si no hay permiso vigente se muestra un cartel con el botón "Autorizar y subir".
  function subirConToque(dato, nombre) {
    if (token && Date.now() < vence - 60000) return subir(dato, nombre);
    return new Promise((ok, mal) => {
      const fondo = document.createElement('div');
      fondo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:3000;display:flex;align-items:center;justify-content:center;padding:16px';
      fondo.innerHTML = '<div style="background:#fff;color:#111;border-radius:14px;max-width:380px;padding:18px;font:15px system-ui">' +
        '<b>Guardar la foto en tu Google Drive</b><p style="margin:8px 0 14px;color:#444">Google te va a pedir permiso para que la app guarde las fotos en una carpeta de tu Drive. Solo puede ver los archivos que ella crea.</p>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-no style="padding:8px 12px">Cancelar</button><button type="button" data-si style="padding:8px 12px;font-weight:700;background:#1a73e8;color:#fff;border:0;border-radius:8px">Autorizar y subir</button></div></div>';
      document.body.appendChild(fondo);
      fondo.querySelector('[data-no]').onclick = () => { fondo.remove(); mal(new Error('Subida cancelada.')); };
      fondo.querySelector('[data-si]').onclick = async () => {
        fondo.remove();
        try { await obtenerToken(!estado().conectado); ok(await subir(dato, nombre)); } catch (e) { mal(e); }
      };
    });
  }

  /* ── Modo servidor: el permiso queda guardado para siempre (se autoriza una sola vez) ──
   * La app registra cómo llamar a su servidor; el servidor guarda el permiso permanente del cliente
   * y sube las fotos a su Drive. Si el servidor todavía no tiene las credenciales, se usa el modo navegador. */
  let servidor = null, estadoServidor = null;
  function usarServidor(fn) { servidor = fn; estadoServidor = null; }
  async function estadoDelServidor(forzar) {
    if (!estadoServidor || forzar) { const r = await servidor('driveEstado', {}); estadoServidor = (r && r.drive) || { disponible: false }; }
    return estadoServidor;
  }
  function pedirCodigo() {
    return cargarGis().then(() => new Promise((ok, mal) => {
      const c = google.accounts.oauth2.initCodeClient({
        client_id: idCliente(), scope: ALCANCE, ux_mode: 'popup',
        callback: r => { if (r.error || !r.code) mal(new Error(r.error === 'access_denied' ? 'No se dio permiso para usar tu Google Drive.' : 'No se pudo conectar con Google Drive.')); else ok(r.code); },
        error_callback: () => mal(new Error('Se cerró la ventana de Google antes de dar permiso.'))
      });
      c.requestCode();
    }));
  }
  function cartelConectar() {
    return new Promise((ok, mal) => {
      const fondo = document.createElement('div');
      fondo.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:3000;display:flex;align-items:center;justify-content:center;padding:16px';
      fondo.innerHTML = '<div style="background:#fff;color:#111;border-radius:14px;max-width:380px;padding:18px;font:15px system-ui">' +
        '<b>Conectá tu Google Drive (una sola vez)</b><p style="margin:8px 0 14px;color:#444">Las fotos se guardan en una carpeta de tu Drive. Google te pide permiso una única vez; la app solo puede ver los archivos que ella crea.</p>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-no style="padding:8px 12px">Cancelar</button><button type="button" data-si style="padding:8px 12px;font-weight:700;background:#1a73e8;color:#fff;border:0;border-radius:8px">Conectar y subir</button></div></div>';
      document.body.appendChild(fondo);
      fondo.querySelector('[data-no]').onclick = () => { fondo.remove(); mal(new Error('Subida cancelada.')); };
      fondo.querySelector('[data-si]').onclick = async () => {
        fondo.remove();
        try { const codigo = await pedirCodigo(); const r = await servidor('driveConectar', { codigo: codigo }); estadoServidor = r.drive; ok(); } catch (e) { mal(e); }
      };
    });
  }
  async function subirPorServidor(dato, nombre) {
    const s = String(dato instanceof Blob ? '' : dato || '');
    const tipo = (s.match(/^data:([^;]+);/) || [])[1] || 'image/jpeg';
    const prefijo = /^logo/.test(nombre || '') ? 'logo' : 'foto';
    for (let intento = 0; intento < 2; intento++) {
      const e = await estadoDelServidor();
      if (!e.conectado) await cartelConectar();
      try { return (await servidor('driveSubir', { archivo: { tipo: tipo, base64: s }, prefijo: prefijo })).url; }
      catch (err) { if (/DRIVE_SIN_CONECTAR/.test(err.message || '') && intento === 0) { estadoServidor = { disponible: true, conectado: false }; continue; } throw err; }
    }
  }
  async function subirElegido(dato, nombre) {
    if (servidor && !(dato instanceof Blob)) {
      let e = null; try { e = await estadoDelServidor(); } catch (x) { /* servidor viejo: modo navegador */ }
      if (e && e.disponible) return subirPorServidor(dato, nombre);
    }
    return subirConToque(dato, nombre);
  }

  function botonConectar(caja) {
    if (!caja || !idCliente()) return;
    const pintar = () => {
      const c = !!estado().conectado;
      caja.innerHTML = c
        ? '<span style="font-size:13px">✓ Las fotos se guardan en tu Google Drive (carpeta "' + CARPETA + '").</span> <button type="button" style="font-size:12px;padding:2px 8px">Cambiar de cuenta</button>'
        : '<button type="button" style="font-weight:600">Conectar mi Google Drive</button> <span style="font-size:13px">Tus fotos se guardan en tu propio Drive.</span>';
      caja.querySelector('button').onclick = async () => {
        try { token = null; await obtenerToken(true); pintar(); } catch (e) { alert(e.message); }
      };
    };
    pintar();
  }

  window.DriveCliente = {
    disponible: () => !!idCliente(),
    conectado: () => !!estado().conectado,
    conectar: () => obtenerToken(true),
    subir: subirElegido,
    usarServidor: usarServidor,
    botonConectar: botonConectar
  };
})();
