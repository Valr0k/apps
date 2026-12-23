// ── Configuración del sitio (landings + panel) ──
// 1) Pegá acá la URL de la implementación de Panel.gs (termina en /exec)
const URL_HUB = 'https://script.google.com/macros/s/AKfycbxYSU2WCKIMbUFKgOJoLuV3Uxz2aJ1-TZeCaxl_B80Yg0q-cklydsF3Pvkhw8gv7dxhHw/exec';

// 2) Dirección pública de cada landing (para armar los links de publicidad del panel)
const URL_LANDINGS = {
  kioscos:   'https://tuappdenegocio.com.ar/kioscos.html',
  camisetas: 'https://tuappdenegocio.com.ar/camisetas.html',
  telefonos: 'https://tuappdenegocio.com.ar/telefonos.html'
};

// 3) Opcional: medición de anuncios. Dejalos vacíos si no los usás (no se carga nada).
const GA4_ID = 'G-267JSLGVG0';          // Google Analytics 4, ej: 'G-ABC123XYZ'
const META_PIXEL_ID = '1191962553488867';
const GOOGLE_ADS_ID = 'AW-18614698212';                              // Google Ads (cuenta)
const GOOGLE_ADS_REGISTRO = 'AW-18614698212/Cym4CPanycUdEOSBl6xF';   // conversión "Registro prueba gratis"   // Píxel de Meta (Instagram/Facebook), ej: '123456789012345'

// 3a) Equipos propios: abrí cualquier página con ?interno=1 una vez en tu PC, celular o tablet y ese equipo deja de contar
// en Analytics, Google Ads y Meta (queda guardado en el equipo). Con ?interno=0 vuelve a contar.
function equipoInterno() {
  try {
    const q = new URLSearchParams(location.search).get('interno');
    if (q === '1') localStorage.setItem('tadn_interno', '1');
    if (q === '0') localStorage.removeItem('tadn_interno');
    return localStorage.getItem('tadn_interno') === '1';
  } catch (e) { return false; }
}
(function avisoInterno() {
  try {
    const q = new URLSearchParams(location.search).get('interno');
    if (q !== '1' && q !== '0') return;
    const mostrar = () => { const d = document.createElement('div'); d.textContent = q === '1' ? '✓ Este equipo ya no cuenta en las visitas ni en la publicidad' : 'Este equipo vuelve a contar en las visitas';
      d.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);background:#111;color:#fff;padding:10px 16px;border-radius:10px;font:600 14px system-ui,sans-serif;z-index:99999;box-shadow:0 6px 20px rgba(0,0,0,.25)';
      document.body.appendChild(d); setTimeout(() => d.remove(), 5000); };
    if (document.body) mostrar(); else document.addEventListener('DOMContentLoaded', mostrar);
  } catch (e) {}
})();

// 3b) Opcional: captcha de Cloudflare Turnstile en el formulario de registro.
// Pegá acá la "Site Key" del widget (es pública). La "Secret Key" va SOLO en el Panel: Propiedades del script → TURNSTILE_SECRET.
// Vacío = sin captcha (el registro igual pide confirmar el mail).
const TURNSTILE_SITEKEY = '0x4AAAAAAGroyR89YFWGAXAf';

// 4) Precios del sitio. Los vigentes salen del Panel (Configuración › Planes); estos son el respaldo si el Panel no responde.
// En la versión 2 (link de vendedor ?ref=, /v2/ o ?v=2) no se muestran precios.
const PRECIOS_PUBLICOS = {
  kioscos:   { mensual: 45000, trimestral: 120000, anual: 450000 },
  camisetas: { mensual: 35000, trimestral: 90000, anual: 350000 },
  telefonos: { mensual: 55000, trimestral: 140000, anual: 550000 }
};
const MONEDA_PUBLICA = 'ARS';

const DOLAR_REFERENCIA = 1475;
