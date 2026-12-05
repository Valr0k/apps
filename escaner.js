/* Escáner de códigos de barras con la cámara del celular o la compu.
 * Uso: Escaner.abrir(codigo => { ... })  — devuelve el texto del código leído.
 * Usa el lector nativo del navegador (Chrome/Android) y, si no hay, ZXing (iPhone, Firefox).
 * Los lectores USB/Bluetooth no necesitan esto: escriben el código en el campo y dan Enter.
 */
(function () {
  const ZXING = 'https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/umd/zxing-browser.min.js';
  let estilos = false;
  function cargarZxing() {
    if (window.ZXingBrowser) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = ZXING; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar el lector')); document.head.appendChild(s); });
  }
  function ponerEstilos() {
    if (estilos) return; estilos = true;
    const st = document.createElement('style');
    st.textContent = `.esc-fondo{position:fixed;inset:0;background:rgba(10,8,30,.88);z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:16px}
.esc-cuadro{position:relative;width:min(92vw,480px);aspect-ratio:4/3;border-radius:16px;overflow:hidden;background:#000}
.esc-cuadro video{width:100%;height:100%;object-fit:cover}
.esc-linea{position:absolute;left:8%;right:8%;top:50%;height:2px;background:#ef4444;box-shadow:0 0 12px #ef4444;animation:escl 1.6s ease-in-out infinite}
@keyframes escl{0%,100%{transform:translateY(-60px)}50%{transform:translateY(60px)}}
.esc-txt{color:#fff;font:600 15px system-ui;text-align:center;max-width:480px}
.esc-btns{display:flex;gap:10px}.esc-btns button{font:700 15px system-ui;padding:10px 18px;border-radius:10px;border:0;cursor:pointer}
.esc-cerrar{background:#fff;color:#1e1b4b}.esc-manual{background:transparent;color:#fff;border:1px solid #fff!important}`;
    document.head.appendChild(st);
  }
  async function abrir(alLeer, opciones) {
    opciones = opciones || {};
    ponerEstilos();
    const fondo = document.createElement('div'); fondo.className = 'esc-fondo';
    fondo.innerHTML = `<div class="esc-cuadro"><video playsinline muted></video><div class="esc-linea"></div></div>
      <div class="esc-txt">${opciones.texto || 'Apuntá la cámara al código de barras'}</div>
      <div class="esc-btns"><button type="button" class="esc-manual">Escribirlo</button><button type="button" class="esc-cerrar">Cerrar</button></div>`;
    document.body.appendChild(fondo);
    const video = fondo.querySelector('video'), txt = fondo.querySelector('.esc-txt');
    let stream = null, controles = null, terminado = false, timer = null;
    const cerrar = () => {
      terminado = true; clearTimeout(timer);
      try { controles && controles.stop(); } catch (e) {}
      if (stream) stream.getTracks().forEach(t => t.stop());
      fondo.remove();
    };
    const leido = codigo => {
      if (terminado || !codigo) return;
      try { navigator.vibrate && navigator.vibrate(80); } catch (e) {}
      cerrar(); alLeer(String(codigo).trim());
    };
    fondo.querySelector('.esc-cerrar').onclick = cerrar;
    fondo.querySelector('.esc-manual').onclick = () => { const c = prompt('Código de barras'); if (c) leido(c); };
    try {
      if ('BarcodeDetector' in window) {
        const formatos = await window.BarcodeDetector.getSupportedFormats();
        if (formatos.length) {
          const det = new window.BarcodeDetector({ formats: formatos });
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
          video.srcObject = stream; await video.play();
          const ciclo = async () => {
            if (terminado) return;
            try { const r = await det.detect(video); if (r.length) return leido(r[0].rawValue); } catch (e) {}
            timer = setTimeout(ciclo, 180);
          };
          return ciclo();
        }
      }
      await cargarZxing();
      const lector = new window.ZXingBrowser.BrowserMultiFormatReader();
      controles = await lector.decodeFromConstraints({ video: { facingMode: 'environment' } }, video, (res) => { if (res) leido(res.getText()); });
    } catch (e) {
      txt.textContent = /Permission|NotAllowed/i.test(e.name + e.message)
        ? 'No hay permiso para usar la cámara. Habilitalo en el navegador o tocá «Escribirlo».'
        : 'No se pudo abrir la cámara (' + e.message + '). Tocá «Escribirlo».';
    }
  }
  window.Escaner = { abrir: abrir, disponible: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) };
})();
