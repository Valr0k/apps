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

// 3b) Opcional: captcha de Cloudflare Turnstile en el formulario de registro.
// Pegá acá la "Site Key" del widget (es pública). La "Secret Key" va SOLO en el Panel: Propiedades del script → TURNSTILE_SECRET.
// Vacío = sin captcha (el registro igual pide confirmar el mail).
const TURNSTILE_SITEKEY = '0x4AAAAAAGroyR89YFWGAXAf';

// 4) Precios que se muestran en el sitio (en dólares). Tienen que coincidir con los del panel.
const PRECIOS_PUBLICOS = {
  kioscos:   { mensual: 45000, trimestral: 120000, anual: 450000 },
  camisetas: { mensual: 35000, trimestral: 90000, anual: 350000 },
  telefonos: { mensual: 55000, trimestral: 140000, anual: 550000 }
};
// Respaldo si el panel no responde: precios en pesos (dólar blue $1.670 del 9/12/2026). Los vigentes salen de Configuración › Planes del panel.
const MONEDA_PUBLICA = 'ARS';
const DOLAR_REFERENCIA = 1475;
