/**
 * PUENTE con el Panel de suscripciones — app de TELÉFONOS (versión multi-negocio)
 * ---------------------------------------------------------------------------
 * 1) Pegá este archivo como un archivo nuevo ("Puente") en el proyecto de Apps Script del kiosco.
 * 2) En Code.gs, función doPost, después de la línea  const accion = String(pedido.accion || '');  agregá:
 *        if (accion === 'hub') return responderJson(puenteHub(pedido));
 * 3) Configuración del proyecto → Propiedades del script → agregá SECRETO_PUENTE
 *    con el MISMO valor que tiene el Panel de suscripciones.
 * 4) Implementar → Gestionar implementaciones → ✏️ → Nueva versión.
 *
 * Solo responde a pedidos firmados por tu Panel (HMAC-SHA256, válidos 5 minutos y de un solo uso).
 */
// Link del panel de cada negocio (repo Negocios-Tecnologicos en GitHub Pages)
const URL_ADMIN_NEGOCIOS = 'https://valr0k.github.io/Negocios-Tecnologicos/admin.html?n=';

function puenteHub(p) {
  const op = verificarPuente(p);
  const d = op.datos || {};
  if (op.operacion === 'crear') {
    const clave = claveAlAzarPuente();
    const r = maestroCrear({ nombre: d.negocio, slug: d.slug, clave: clave, vence: d.vence,
      contacto: [d.nombre, d.email, d.telefono].filter(String).join(' · '), notas: 'Alta automática desde el panel' });
    return { ok: true, acceso: URL_ADMIN_NEGOCIOS + r.slug, clave: clave, codigoApp: r.slug };
  }
  if (op.operacion === 'suspender') { maestroActualizar(d.slug, { estado: 'SUSPENDIDO' }); return { ok: true }; }
  if (op.operacion === 'activar') { maestroActualizar(d.slug, d.vence ? { estado: 'ACTIVO', vence: d.vence } : { estado: 'ACTIVO' }); return { ok: true }; }
  throw new Error('Operación desconocida');
}

function verificarPuente(p) {
  const secreto = PropertiesService.getScriptProperties().getProperty('SECRETO_PUENTE');
  if (!secreto || secreto.length < 40) throw new Error('Puente sin configurar');
  const cuerpo = String(p.cuerpo || ''), firma = String(p.firma || '');
  const esperada = Utilities.computeHmacSha256Signature(cuerpo, secreto).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  let dif = esperada.length === firma.length ? 0 : 1;
  for (let i = 0; i < esperada.length && i < firma.length; i++) dif |= esperada.charCodeAt(i) ^ firma.charCodeAt(i);
  if (dif) throw new Error('Firma inválida');
  const op = JSON.parse(cuerpo);
  if (Math.abs(Date.now() - Number(op.ts)) > 5 * 60 * 1000) throw new Error('Pedido vencido');
  const cache = CacheService.getScriptCache();
  if (cache.get('hub_' + firma)) throw new Error('Pedido repetido');
  cache.put('hub_' + firma, '1', 600);
  return op;
}

function claveAlAzarPuente() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 10);
}
