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

// 4) Precios que se muestran en el sitio (en dólares). Tienen que coincidir con los del panel.
const PRECIOS_PUBLICOS = {
  kioscos:   { mensual: 25, trimestral: 65, anual: 250 },
  camisetas: { mensual: 20, trimestral: 50, anual: 200 },
  telefonos: { mensual: 30, trimestral: 75, anual: 300 }
};
// Dólar de referencia para mostrar el precio aproximado en pesos si dolarapi.com no responde
const DOLAR_REFERENCIA = 1475;
