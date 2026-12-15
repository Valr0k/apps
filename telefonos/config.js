// Pegá acá la URL de la implementación web de tu Apps Script (termina en /exec)
const URL_SCRIPT = 'https://script.google.com/macros/s/AKfycbx02fh7JbjZCafnV3n1wkEi8dkslMu-BMDuCr-Sm2ZtK2UzKiAr64IyxxzXmn7p6ERPdA/exec';

// Cada negocio se identifica por el link: catalogo.html?n=nombre-del-negocio
const NEGOCIO = (new URLSearchParams(location.search).get('n') || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
let MONEDA = 'US$';

/* Modo sin conexión: el stock y las cuentas se leen de lo guardado en el equipo, y las ventas,
 * cambios de stock y movimientos de cuentas hechos sin internet se suben solos cuando vuelve. */
const TEC_LECTURAS = ['stock', 'cuentas', 'ingresar', 'stDatos'], TEC_ESCRITURAS = ['editar', 'cuentaMovimiento', 'stGuardarOrden', 'stEstado'];
const claveTec = n => 'tec_' + n + '_' + (typeof NEGOCIO !== 'undefined' ? NEGOCIO : '');
function leerTec(n, def) { try { const v = JSON.parse(localStorage.getItem(claveTec(n)) || 'null'); return v === null ? def : v; } catch (e) { return def; } }
function guardarTec(n, v) { try { v === null ? localStorage.removeItem(claveTec(n)) : localStorage.setItem(claveTec(n), JSON.stringify(v)); } catch (e) {} }
function colaTec() { return leerTec('cola', []); }
let subiendoTec = false;
const sinClave = c => { const x = Object.assign({}, c); delete x.clave; return x; };
// Identificador al azar de este navegador: los bloqueos por clave incorrecta son por equipo
const EQUIPO_ID = (() => { try { let e = localStorage.getItem('tadn_equipo'); if (!e) { e = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); localStorage.setItem('tadn_equipo', e); } return e; } catch (err) { return ''; } })();
// En el equipo se guarda el pase de sesión que da el servidor al entrar, nunca la clave
const LLAVE_SESION_TEC = 'catalogo_sesion_' + NEGOCIO;
async function subirColaTec() {
  let c = colaTec();
  const claveAhora = typeof claveActualTec === 'function' ? claveActualTec() : '';
  if (subiendoTec || !c.length || !navigator.onLine || !claveAhora) return 0;
  subiendoTec = true; let n = 0;
  try {
    while (c.length) {
      let json;
      try { json = await fetch(URL_SCRIPT, { method: 'POST', body: JSON.stringify(Object.assign({}, c[0], { clave: claveAhora })) }).then(r => r.json()); }
      catch (e) { break; }
      c = colaTec(); c.shift(); guardarTec('cola', c.length ? c : null); n++;
      if (!json.ok && typeof avisar === 'function') avisar('Un cambio hecho sin conexión no se pudo guardar: ' + (json.error || 'error'));
    }
  } finally { subiendoTec = false; if (typeof pintarRedTec === 'function') pintarRedTec(); }
  if (n && typeof alSubirColaTec === 'function') alSubirColaTec(n);
  return n;
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { subirColaTec(); if (typeof pintarRedTec === 'function') pintarRedTec(); });
  window.addEventListener('offline', () => { if (typeof pintarRedTec === 'function') pintarRedTec(); });
  setInterval(subirColaTec, 20000);
}

/**
 * alRefrescar (opcional): si este equipo ya tiene la lectura guardada, sale al instante y la nueva se pide por detrás;
 * cuando llega y es distinta, se llama alRefrescar(respuestaNueva) para volver a dibujar.
 */
async function llamarScript(datos, alRefrescar) {
  if (alRefrescar && TEC_LECTURAS.includes(datos.accion) && datos.accion !== 'ingresar' && !colaTec().length) {
    const g = leerTec('lectura_' + datos.accion, null);
    if (g) {
      llamarScript(datos).then(nuevo => { if (JSON.stringify(nuevo) !== JSON.stringify(g)) alRefrescar(nuevo); }).catch(() => {});
      return Object.assign({ guardado: true }, g);
    }
  }
  const cuerpo = Object.assign({ negocio: NEGOCIO, equipo: EQUIPO_ID }, datos);
  if (TEC_ESCRITURAS.includes(datos.accion) && colaTec().length) {   // respetar el orden: va detrás de lo que espera
    guardarTec('cola', colaTec().concat([sinClave(cuerpo)])); subirColaTec();
    return { ok: true, offline: true };
  }
  let respuesta;
  try {
    if (!navigator.onLine) throw new TypeError('sin conexión');
    respuesta = await fetch(URL_SCRIPT, { method: 'POST', body: JSON.stringify(cuerpo) });
  } catch (e) {
    if (TEC_ESCRITURAS.includes(datos.accion)) { guardarTec('cola', colaTec().concat([sinClave(cuerpo)])); if (typeof pintarRedTec === 'function') pintarRedTec(); return { ok: true, offline: true }; }
    // abrir el panel sin internet: solo con la misma clave que ya ingresó en este equipo
    const claveGuardada = (() => { try { return localStorage.getItem(LLAVE_SESION_TEC) || ''; } catch (e) { return ''; } })();
    if (datos.accion === 'ingresar' && (!claveGuardada || datos.clave !== claveGuardada)) throw new Error('Sin conexión a internet. Probá de nuevo cuando vuelva.');
    if (TEC_LECTURAS.includes(datos.accion)) { const g = leerTec('lectura_' + datos.accion, null); if (g) return Object.assign({ offline: true }, g); }
    throw new Error('Sin conexión a internet. Probá de nuevo cuando vuelva.');
  }
  const json = await respuesta.json();
  if (json.ok && TEC_LECTURAS.includes(datos.accion)) { const g = Object.assign({}, json); delete g.cache; delete g.sesion; guardarTec('lectura_' + datos.accion, g); delete json.cache; }
  if (!json.ok) {
    const error = new Error(json.error || 'Error desconocido');
    error.suspendido = !!json.suspendido;
    error.sesionVencida = !!json.sesionVencida;
    if (error.sesionVencida && datos.accion !== 'ingresar') { try { localStorage.removeItem(LLAVE_SESION_TEC); } catch (e) {} setTimeout(() => location.reload(), 1800); }
    throw error;
  }
  return json;
}

function escaparHtml(valor) {
  return String(valor === null || valor === undefined ? '' : valor)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function formatoUsd(valor) {
  const n = Number(valor);
  if (!isFinite(n)) return '—';
  return MONEDA + ' ' + n.toLocaleString('es-AR', { maximumFractionDigits: 2 });
}

function nombreEquipo(eq) {
  return [eq.modelo, eq.detalle, eq.capacidad_gb ? (eq.capacidad_gb >= 1024 ? eq.capacidad_gb / 1024 + 'TB' : eq.capacidad_gb + 'GB') : '', eq.color]
    .filter(Boolean).join(' · ');
}

/** Chip de Mac/iPad (M3, M2 Pro...). Es parte del producto: un M2 y un M3 son productos distintos. */
function chipDe(detalle) {
  const m = String(detalle || '').match(/\bM\d+(?:\s?(?:Pro|Max|Ultra))?\b/i);
  return m ? m[0].toUpperCase().replace(/\s?(PRO|MAX|ULTRA)$/, (x, s) => ' ' + s.charAt(0) + s.slice(1).toLowerCase()) : '';
}

/** Lo que queda del detalle sin el chip: RAM, pantalla, Wi-Fi/Cellular (la "configuración"). */
function configDe(detalle) {
  const sinChip = String(detalle || '').replace(/\bM\d+(?:\s?(?:Pro|Max|Ultra))?\b/i, '');
  return sinChip.replace(/^[\s·,|\/-]+|[\s·,|\/-]+$/g, '').replace(/\s*[·,|]\s*[·,|]\s*/g, ' · ');
}

function textoCapacidad(gb) {
  return gb ? (gb >= 1024 ? gb / 1024 + ' TB' : gb + ' GB') : '';
}

/** Un producto = mismo tipo, marca, modelo y chip (RAM, capacidad y color son variantes). */
/** La foto es la misma para nuevo y usado: marca + modelo + chip. */
function claveFoto(eq) {
  return [eq.marca, eq.modelo, chipDe(eq.detalle)].join('|').toLowerCase().trim();
}

function claveProducto(eq) {
  return [eq.tipo, eq.marca, eq.modelo, chipDe(eq.detalle)].join('|').toLowerCase();
}

/* =================== COLORES DE CADA NEGOCIO =================== */

function hexARgb(hex) {
  const h = String(hex || '').replace('#', '');
  return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) || 0);
}
function rgbAHex(rgb) {
  return '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
}
/** Mezcla dos colores: t = 0 devuelve a, t = 1 devuelve b. */
function mezclar(a, b, t) {
  const x = hexARgb(a), y = hexARgb(b);
  return rgbAHex(x.map((v, i) => v + (y[i] - v) * t));
}
function luminancia(hex) {
  const c = hexARgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contraste(a, b) {
  const la = luminancia(a), lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const TIPOGRAFIAS = {
  elegante: "'Cinzel', Georgia, serif",
  clasica: "'Playfair Display', Georgia, serif",
  moderna: "'Geist', system-ui, sans-serif"
};

/**
 * Arma toda la paleta a partir de 2 colores (principal y fondo).
 * Garantiza que los textos se lean: si el color principal no contrasta con el fondo,
 * para los textos usa una versión más clara u oscura del mismo color.
 */
function calcularTema(colorPrincipal, colorFondo, tipografia) {
  const fondo = /^#[0-9a-f]{6}$/i.test(colorFondo) ? colorFondo : '#0a0a0a';
  const prin = /^#[0-9a-f]{6}$/i.test(colorPrincipal) ? colorPrincipal : '#c9a24b';
  const oscuro = luminancia(fondo) < 0.3;
  const ink = oscuro ? '#f4efe4' : '#17181b';
  let acentoTexto = prin;
  for (let t = 0.1; contraste(acentoTexto, fondo) < 4.5 && t <= 1; t += 0.1) acentoTexto = mezclar(prin, ink, t);
  const sobreAcento = contraste('#0a0a0a', prin) >= contraste('#ffffff', prin) ? '#0a0a0a' : '#ffffff';
  const claro = mezclar(prin, '#ffffff', 0.35), osc = mezclar(prin, '#000000', 0.35);
  return {
    oscuro: oscuro,
    vars: {
      '--bg': fondo, '--ink': ink, '--ink2': mezclar(ink, fondo, 0.15), '--suave': mezclar(ink, fondo, 0.4),
      '--panel': mezclar(fondo, ink, 0.05), '--panel2': mezclar(fondo, ink, 0.09), '--campo': mezclar(fondo, ink, oscuro ? 0.03 : 0.04),
      '--linea': mezclar(fondo, ink, oscuro ? 0.14 : 0.13), '--borde2': mezclar(fondo, ink, 0.25),
      '--oro': prin, '--oro-claro': claro, '--oro-osc': osc, '--acento-texto': acentoTexto, '--sobre-acento': sobreAcento,
      '--fondo-controles': fondo + 'f0', '--hero-luz': mezclar(fondo, prin, oscuro ? 0.18 : 0.1), '--aviso-luz': mezclar(fondo, prin, 0.1),
      '--grad-texto': oscuro
        ? 'linear-gradient(100deg,' + mezclar(acentoTexto, '#000000', 0.15) + ',' + mezclar(acentoTexto, '#ffffff', 0.35) + ' 42%,' + acentoTexto + ' 68%,' + mezclar(acentoTexto, '#000000', 0.15) + ')'
        : 'linear-gradient(0deg,' + acentoTexto + ',' + acentoTexto + ')',
      '--titulo': TIPOGRAFIAS[tipografia] || TIPOGRAFIAS.elegante
    },
    contrastePrincipal: contraste(prin, fondo)
  };
}

function aplicarTema(tienda, elemento) {
  const tema = calcularTema(tienda.colorPrincipal, tienda.colorFondo, tienda.tipografia);
  const raiz = elemento || document.documentElement;
  Object.keys(tema.vars).forEach(k => raiz.style.setProperty(k, tema.vars[k]));
  if (!elemento) {
    raiz.style.colorScheme = tema.oscuro ? 'dark' : 'light';
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', tema.vars['--bg']);
  }
  return tema;
}
