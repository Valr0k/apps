/**
 * PUENTE con el Panel de suscripciones — app de KIOSCOS (versión MODO_MULTI = true)
 * ---------------------------------------------------------------------------
 * 1) Pegá este archivo como un archivo nuevo ("Puente") en el proyecto de Apps Script del kiosco.
 * 2) En Codigo.gs, función procesarPedido, agregá como PRIMERA línea dentro del try:
 *        if (pedido.accion === 'hub') return puenteHub(pedido);
 * 3) Configuración del proyecto → Propiedades del script → agregá SECRETO_PUENTE
 *    con el MISMO valor que tiene el Panel de suscripciones.
 * 4) Implementar → Gestionar implementaciones → ✏️ → Nueva versión.
 *
 * Solo responde a pedidos firmados por tu Panel (HMAC-SHA256, válidos 5 minutos y de un solo uso).
 */
// Página de la app en tu dominio (repo apps, carpeta kioscos/app)
const URL_APP_KIOSCOS = 'https://tuappdenegocio.com.ar/kioscos/app/?k=';

function puenteHub(p) {
  const op = verificarPuente(p);
  const d = op.datos || {};
  if (op.operacion === 'crear') {
    const clave = claveAlAzarPuente();
    const r = crearKiosco({ negocio: d.negocio, responsable: d.nombre, email: d.email, telefono: d.telefono,
      claveAdmin: clave, codigo: d.slug, codigoAlta: CODIGO_DE_ALTA });
    return { ok: true, acceso: URL_APP_KIOSCOS + encodeURIComponent(r.codigo), clave: clave, codigoApp: r.codigo };
  }
  if (op.operacion === 'suspender' || op.operacion === 'activar') {
    conCandado(function () {
      const hoja = hojaClientes();
      const titulos = hoja.getRange(1, 1, 1, hoja.getLastColumn()).getValues()[0].map(String);
      const cliente = leerClientes().filter(function (c) { return c.codigo === normalizarCodigo(d.slug); })[0];
      if (!cliente) throw new Error('No existe el kiosco ' + d.slug);
      hoja.getRange(cliente.fila, titulos.indexOf('Estado') + 1).setValue(op.operacion === 'suspender' ? 'Suspendido' : 'Activo');
      if (op.operacion === 'activar' && /^\d{4}-\d{2}-\d{2}$/.test(d.vence || '')) hoja.getRange(cliente.fila, titulos.indexOf('Vence') + 1).setValue(fechaComoDate(d.vence));
      CacheService.getScriptCache().remove('cliente_' + cliente.codigo);
    });
    return { ok: true };
  }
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
