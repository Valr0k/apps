/**
 * VESTUARIO — Gestión de indumentaria deportiva · versión MULTI-NEGOCIO
 * ---------------------------------------------------------------------------
 * Esta planilla es la TUYA (One Touch) y además el panel de todos los negocios:
 *   - Tu negocio sigue funcionando igual: la página sin ?n= usa esta planilla y la clave CLAVE_DUENO de las Propiedades del script.
 *   - Cada negocio nuevo (alta automática desde el Panel de suscripciones) tiene su propia planilla,
 *     su propia clave (guardada con hash) y su link: .../index.html?n=codigo-del-negocio
 *
 * Instalar:
 * 1) Reemplazá el Codigo.gs viejo por este y pegá también Puente.gs (viene abajo en este mismo archivo).
 * 2) Ejecutá una vez la función instalar (crea la hoja "Negocios").
 * 3) Propiedades del script: CLAVE_DUENO = tu clave actual (así la sacás del código) y
 *    SECRETO_PUENTE = el mismo valor que tiene el Panel de suscripciones.
 * 4) Implementar → Gestionar implementaciones → ✏️ → Nueva versión (la URL /exec no cambia).
 */
const URL_PAGINA = "https://tuappdenegocio.com.ar/vestuario/index.html?n=";   // página en el repo apps (carpeta vestuario)
const CARPETA_NEGOCIOS = "Vestuario - planillas de negocios";
const HOJA_NEGOCIOS = "Negocios";
const COLUMNAS_NEGOCIOS = ["slug", "nombre", "planilla_id", "estado", "vence", "clave_hash", "sal", "contacto", "creado"];
const DIAS_DE_GRACIA = 3;

// [campo en la página, tipo, título de la columna en la planilla]
const ESQUEMA = {
  productos: { hoja: "Productos", campos: [
    ["id", "texto", "ID"], ["club", "texto", "Club"], ["liga", "texto", "Liga"], ["temporada", "texto", "Temporada"],
    ["modelo", "texto", "Modelo"], ["version", "texto", "Versión"], ["tipoTalle", "texto", "Tipo de talle"],
    ["costo", "numero", "Costo"], ["precio", "numero", "Precio"], ["stock", "numero", "Stock total"],
    ["talles", "json", "Talles (no editar)"], ["tallesActivos", "json", "Talles que manejo (no editar)"],
    ["notas", "texto", "Notas"], ["creado", "numero", "Creado"], ["codigo", "texto", "Código de barras"],
    ["colores", "json", "Colores (no editar)"], ["imagen", "texto", "Imagen"],
    ["marcaProd", "texto", "Marca"], ["articulo", "texto", "Código de artículo"], ["categoria", "texto", "Categoría"]] },
  ventas: { hoja: "Ventas", campos: [
    ["id", "texto", "ID"], ["fecha", "texto", "Fecha"], ["clienteNombre", "texto", "Cliente"], ["clienteId", "texto", "ID cliente"],
    ["detalle", "texto", "Detalle"], ["unidades", "numero", "Unidades"], ["total", "numero", "Total"],
    ["descuento", "numero", "Descuento"], ["envio", "numero", "Envío"], ["canal", "texto", "Canal"],
    ["medioPago", "texto", "Medio de pago"], ["estado", "texto", "Estado"], ["encargo", "logico", "Encargo"],
    ["descontoStock", "logico", "Descontó stock"], ["nota", "texto", "Nota"], ["items", "json", "Ítems (no editar)"],
    ["creado", "numero", "Creado"], ["vence", "texto", "Vence la reserva"], ["sena", "numero", "Seña"], ["cambios", "json", "Cambios (no editar)"]] },
  clientes: { hoja: "Clientes", campos: [
    ["id", "texto", "ID"], ["nombre", "texto", "Nombre"], ["telefono", "texto", "Teléfono"], ["instagram", "texto", "Instagram"],
    ["ciudad", "texto", "Ciudad"], ["notas", "texto", "Notas"], ["creado", "numero", "Creado"], ["saldoFavor", "numero", "Saldo a favor"]] },
  // Ingresos de stock (para comparar la curva comprada con la vendida)
  movimientos: { hoja: "Movimientos", campos: [
    ["id", "texto", "ID"], ["fecha", "texto", "Fecha"], ["productoId", "texto", "ID producto"], ["talle", "texto", "Talle"],
    ["cantidad", "numero", "Cantidad"], ["motivo", "texto", "Motivo"], ["creado", "numero", "Creado"]] },
  facturas: { hoja: "Facturas", campos: [
    ["id", "texto", "ID"], ["ventaId", "texto", "ID venta"], ["fecha", "texto", "Fecha"], ["letra", "texto", "Tipo"], ["puntoVenta", "numero", "Punto de venta"],
    ["numero", "numero", "Número"], ["total", "numero", "Total"], ["docTipo", "numero", "Doc. tipo"], ["docNro", "texto", "Doc. número"], ["cae", "texto", "CAE"],
    ["venceCae", "texto", "Vence CAE"], ["ambiente", "texto", "Ambiente"], ["qr", "texto", "QR"], ["creado", "numero", "Creado"]] },
  gastos: { hoja: "Gastos", campos: [
    ["id", "texto", "ID"], ["fecha", "texto", "Fecha"], ["categoria", "texto", "Categoría"],
    ["descripcion", "texto", "Descripción"], ["monto", "numero", "Monto"], ["creado", "numero", "Creado"]] },
  // Vínculo de cada camiseta con su producto en Tiendanube (lo escribe solo el servidor)
  tiendanube: { hoja: "Tiendanube", campos: [
    ["id", "texto", "ID camiseta"], ["tnId", "texto", "ID en Tiendanube"], ["variantes", "json", "Variantes (no editar)"], ["sincronizado", "numero", "Sincronizado"], ["foto", "json", "Foto (no editar)"]] },
};

let LIBRO = null;   // planilla del negocio que se está atendiendo

function instalar() { hojaNegocios(); }

function doGet() {
  return responder({ ok: true, mensaje: "Vestuario está conectado. Usá la página para ver tus datos." });
}

function doPost(e) {
  try {
    const pedido = JSON.parse(e.postData.contents);
    USUARIO_VES = { rol: "dueno", id: "", nombre: "Dueño" };
    if (pedido.accion === "hub") return responder(puenteHub(pedido));

    const slug = normalizarSlug(pedido.negocio);
    // Marca pública (nombre, logo y colores): la pantalla de ingreso la muestra antes de poner la clave
    if (pedido.accion === "marca") return responder({ ok: true, marca: leerMarca(slug) });
    // Catálogo público: solo lo que tiene stock, sin costos ni notas
    if (pedido.accion === "catalogo") return responder(catalogoPublico(slug));
    // La página manda un pase de sesión (en el campo "clave") o, al entrar, la clave real
    const credencial = String(pedido.clave || ""), equipo = String(pedido.equipo || "");
    const conPase = esPase(credencial);
    if (!conPase) controlIntentos(slug || "dueno", equipo, false);
    if (!slug) {
      // Tu negocio (One Touch): esta misma planilla y tu clave (Propiedades del script → CLAVE_DUENO)
      const claveDueno = PropertiesService.getScriptProperties().getProperty("CLAVE_DUENO") || "";
      if (claveDueno.length < 8) return responder({ ok: false, error: "clave", mensaje: "Falta configurar CLAVE_DUENO (8 caracteres o más) en las Propiedades del script." });
      const guardadoDueno = "dueno" + hashClave(claveDueno, "dueno");
      if (conPase ? !paseValido(credencial, "", guardadoDueno) : !igualSeguro(credencial, claveDueno)) {
        if (!entrarComoEmpleado_("", credencial, conPase)) {
          if (!conPase) controlIntentos("dueno", equipo, true);
          return responder({ ok: false, error: "clave" });
        }
      } else if (!conPase) PASE_NUEVO = crearPase("", guardadoDueno);
      LIBRO = SpreadsheetApp.getActiveSpreadsheet(); NEGOCIO_MEMO = "_dueno";
    } else {
      let n = buscarNegocio(slug);
      if (!n) { if (!conPase) controlIntentos(slug, equipo, true); return responder({ ok: false, error: "clave" }); }
      if (conPase) {
        if (!paseValido(credencial, slug, n.clave_hash) && !entrarComoEmpleado_(slug, credencial, true)) return responder({ ok: false, error: "clave" });
      } else {
        const v = verificarClaveNegocio(n, credencial);
        if (v) { n = v; PASE_NUEVO = crearPase(slug, n.clave_hash); }
        else if (!entrarComoEmpleado_(slug, credencial, false)) { controlIntentos(slug, equipo, true); return responder({ ok: false, error: "clave" }); }
      }
      if (!negocioActivo(n)) return responder({ ok: false, error: "suspendido", mensaje: "Tu cuenta está suspendida o vencida." });
      if (USUARIO_VES.rol === "empleado" && ACCIONES_EMPLEADO_VES.indexOf(pedido.accion) === -1) return responder({ ok: false, error: "Tu usuario de empleado no tiene acceso a esto. Pedíselo al dueño." });
      if (pedido.accion === "leer") {   // respuesta guardada: sale sin abrir la planilla
        const g = cacheLeer_(cacheClave_("ves_" + slug, ["leer", USUARIO_VES.rol]));
        if (g) { g.cache = true; return responder(conUsuario_(g)); }
      }
      LIBRO = SpreadsheetApp.openById(n.planilla_id); NEGOCIO_MEMO = slug;
      if (pedido.accion === "cambiarClave") return responder(cambiarClave(n, pedido.claveNueva));
    }

    if (USUARIO_VES.rol === "empleado" && ACCIONES_EMPLEADO_VES.indexOf(pedido.accion) === -1) return responder({ ok: false, error: "Tu usuario de empleado no tiene acceso a esto. Pedíselo al dueño." });
    // Lecturas guardadas por negocio; cualquier otra acción (escribir, marca, ARCA, fotos…) las renueva
    const ambitoCache = "ves_" + (slug || "_dueno");
    if (pedido.accion === "leer") {
      const claveLeer = cacheClave_(ambitoCache, ["leer", USUARIO_VES.rol]);
      const guardado = cacheLeer_(claveLeer);
      if (guardado) { guardado.cache = true; return responder(conUsuario_(guardado)); }
      const r = { ok: true, datos: datosParaRol_(leerTodo()), marca: leerMarca(slug), arca: arcaConfPublica(leerArcaNegocio(slug)) };
      cacheGuardar_(claveLeer, r, CACHE_LECT_SEG);
      return responder(conUsuario_(r));
    }
    if (pedido.accion === "empleados") {   // solo el dueño (el empleado no llega acá)
      if (pedido.lista !== undefined) guardarEmpleadosVes_(slug, pedido.lista);
      return responder({ ok: true, empleados: empleadosVes_(slug).map(e => ({ id: e.id, nombre: e.nombre })) });
    }
    if (["tiendanubeEstado", "driveEstado"].indexOf(pedido.accion) === -1) AMBITO_INVALIDAR = ambitoCache;
    if (pedido.accion === "arcaGuardar") return responder({ ok: true, arca: guardarArcaNegocio(slug, pedido.datos || {}) });
    if (pedido.accion === "arcaProbar") return responder(Object.assign({ ok: true }, arcaProbar(leerArcaNegocio(slug), almacenBaul_())));
    if (pedido.accion === "facturarVenta") return responder({ ok: true, factura: facturarVenta(slug, pedido.datos || {}) });
    if (pedido.accion === "notaCreditoVenta") return responder({ ok: true, factura: notaCreditoVenta(slug, pedido.datos || {}) });
    if (pedido.accion === "guardarMarca") return responder({ ok: true, marca: guardarMarca(slug, pedido.marca || {}) });
    if (pedido.accion === "subirLogo") return responder({ ok: true, logo: subirLogo(slug, pedido.archivo || {}) });
    if (pedido.accion === "tiendanubeEstado") return responder({ ok: true, tiendanube: tnEstado(slug) });
    if (pedido.accion === "tiendanubeConectar") return responder({ ok: true, tiendanube: tnConectar(slug, pedido.datos || {}) });
    if (pedido.accion === "tiendanubeQuitar") { tnGuardarConf(slug, null); return responder({ ok: true, tiendanube: tnEstado(slug) }); }
    if (pedido.accion === "tiendanubeSincronizar") return responder(Object.assign({ ok: true }, tnSincronizar(slug, Number(pedido.desde) || 0)));
    if (pedido.accion === "subirImagen") return responder({ ok: true, url: subirLogo(slug, pedido.archivo || {}, "Vestuario - fotos", "foto") });
    if (pedido.accion === "driveEstado") return responder({ ok: true, drive: drvEstado(slug) });
    if (pedido.accion === "driveConectar") return responder({ ok: true, drive: drvConectar(slug, pedido.codigo) });
    if (pedido.accion === "driveQuitar") { drvGuardar(slug, null); return responder({ ok: true, drive: drvEstado(slug) }); }
    if (pedido.accion === "driveSubir") return responder({ ok: true, url: drvSubir(slug, pedido.archivo || {}, pedido.prefijo === "logo" ? "logo" : "foto") });
    if (pedido.accion === "escribir") {
      const candado = LockService.getScriptLock();
      candado.waitLock(25000); // si escriben la PC y el celular a la vez, van de a uno
      try {
        let ops = (pedido.ops || []).filter(op => op && op.col !== "facturas" && op.col !== "tiendanube");   // las facturas solo las escribe ARCA
        if (USUARIO_VES.rol === "empleado") ops = opsDeEmpleado_(ops);
        aplicarCambios(ops);
      } finally { candado.releaseLock(); }
      return responder(conUsuario_({ ok: true, datos: datosParaRol_(leerTodo()) }));
    }
    return responder({ ok: false, error: "accion" });
  } catch (err) {
    return responder({ ok: false, error: mensajeParaUsuario(err) });
  }
}

let PASE_NUEVO = "";   // se llena cuando alguien entra con su clave: la página lo guarda en lugar de la clave

let AMBITO_INVALIDAR = "";
function responder(objeto) {
  if (AMBITO_INVALIDAR) { cacheInvalidar_(AMBITO_INVALIDAR); AMBITO_INVALIDAR = ""; }
  if (PASE_NUEVO && objeto && objeto.ok) objeto.sesion = PASE_NUEVO;
  return ContentService.createTextOutput(JSON.stringify(objeto)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================== Factura electrónica (usa Arca.gs) ===================== */
// La configuración de cada negocio va en las propiedades del script: arca_<código del negocio> (arca_dueno para el tuyo).
function claveArca(slug) { return "arca_" + (slug || "dueno"); }
function leerArcaNegocio(slug) { try { return JSON.parse(baulLeer(claveArca(slug)) || "null"); } catch (e) { return null; } }
function guardarArcaNegocio(slug, d) {
  const anterior = leerArcaNegocio(slug) || {};
  const conf = arcaValidarConf(d, anterior);
  if (d.clave && d.clave !== anterior.clave) conf.cert = d.cert || "";
  baulGuardar(claveArca(slug), JSON.stringify(conf));
  return arcaConfPublica(conf);
}
function facturarVenta(slug, d) {
  const conf = leerArcaNegocio(slug);
  if (!conf || !conf.cert || !conf.clave) throw new Error("Primero configurá la factura electrónica en Mi marca › Factura electrónica");
  const venta = leerColeccion("ventas").filter(v => v.id === String(d.ventaId || ""))[0];
  if (!venta) throw new Error("No encontré esa venta (¿ya se guardó en la planilla?)");
  const ya = leerColeccion("facturas").filter(f => f.ventaId === venta.id && !/^NC/.test(f.letra))[0];
  if (ya) return Object.assign({ yaEmitida: true, tipo: ARCA.TIPOS[ya.letra] }, ya);
  const fecha = Utilities.formatDate(new Date(), "America/Argentina/Buenos_Aires", "yyyy-MM-dd");
  const f = arcaFacturar(conf, almacenBaul_(), { total: Number(venta.total), fecha: fecha, docTipo: d.docTipo, docNro: d.docNro });
  const candado = LockService.getScriptLock(); candado.waitLock(25000);
  try {
    aplicarCambios([{ col: "facturas", tipo: "guardar", obj: { id: Utilities.getUuid(), ventaId: venta.id, fecha: f.fecha, letra: f.letra, puntoVenta: f.puntoVenta, numero: f.numero,
      total: f.total, docTipo: f.docTipo, docNro: f.docNro, cae: f.cae, venceCae: f.venceCae, ambiente: conf.produccion ? "Producción" : "Pruebas", qr: f.qr, creado: Date.now() } }]);
  } finally { candado.releaseLock(); }
  return f;
}

function notaCreditoVenta(slug, d) {
  const conf = leerArcaNegocio(slug);
  if (!conf || !conf.cert || !conf.clave) throw new Error("La factura electrónica no está configurada");
  const fs = leerColeccion("facturas").filter(f => f.ventaId === String(d.ventaId || ""));
  const f = fs.filter(x => !/^NC/.test(x.letra))[0];
  if (!f) throw new Error("Esa venta no tiene factura");
  const nc = fs.filter(x => /^NC/.test(x.letra))[0];
  if (nc) return Object.assign({ yaEmitida: true, tipo: ARCA.TIPOS["NC_" + f.letra] }, nc);
  const fecha = Utilities.formatDate(new Date(), "America/Argentina/Buenos_Aires", "yyyy-MM-dd");
  const r = arcaFacturar(conf, almacenBaul_(), { total: Number(f.total), fecha: fecha, docTipo: Number(f.docTipo) || 99, docNro: f.docNro,
    asociado: { tipo: ARCA.TIPOS[f.letra], puntoVenta: f.puntoVenta, numero: f.numero, fecha: String(f.fecha).slice(0, 10) } });
  const candado = LockService.getScriptLock(); candado.waitLock(25000);
  try {
    aplicarCambios([{ col: "facturas", tipo: "guardar", obj: { id: Utilities.getUuid(), ventaId: f.ventaId, fecha: r.fecha, letra: r.letra, puntoVenta: r.puntoVenta, numero: r.numero,
      total: r.total, docTipo: r.docTipo, docNro: r.docNro, cae: r.cae, venceCae: r.venceCae, ambiente: conf.produccion ? "Producción" : "Pruebas", qr: r.qr, creado: Date.now() } }]);
  } finally { candado.releaseLock(); }
  return r;
}

/* ===================== Catálogo público ===================== */
function catalogoPublico(slug) {
  if (!slug) return { ok: false, error: "Falta el negocio en el link (?n=)" };
  const n = buscarNegocio(slug);
  if (!n) return { ok: false, error: "No encontramos ese catálogo" };
  if (!negocioActivo(n)) return { ok: false, error: "Este catálogo no está disponible por ahora." };
  const clave = cacheClave_("ves_" + slug, ["catalogo"]);
  const guardado = cacheLeer_(clave);
  if (guardado) return guardado;
  LIBRO = SpreadsheetApp.openById(n.planilla_id); NEGOCIO_MEMO = slug;
  const productos = leerColeccion("productos").map(p => {
    const talles = {};
    Object.keys(p.talles || {}).forEach(t => { const c = Math.floor(Number(p.talles[t]) || 0); if (c > 0) talles[t] = c; });
    return { id: p.id, club: p.club, categoria: p.categoria || "", liga: p.liga, temporada: p.temporada, modelo: p.modelo, version: p.version, tipoTalle: p.tipoTalle,
      marcaProd: p.marcaProd || "", articulo: p.articulo || "", tallesActivos: Array.isArray(p.tallesActivos) ? p.tallesActivos.slice(0, 300) : [],
      precio: Number(p.precio) || 0, talles: talles, colores: Array.isArray(p.colores) ? p.colores : [], imagen: /^https:\/\/lh3\.googleusercontent\.com\//.test(p.imagen || "") ? p.imagen : "" };
  }).filter(p => Object.keys(p.talles).length && p.precio > 0);
  const r = { ok: true, marca: leerMarca(slug), productos: productos };
  cacheGuardar_(clave, r, CACHE_LECT_SEG);
  return r;
}

/* ===================== Tiendanube =====================
 * El negocio crea una "Aplicación a medida" en su Tiendanube y pega acá el ID de la tienda y el token.
 * El token queda en las Propiedades del script (nunca vuelve a la página).
 * "Sincronizar" crea o actualiza cada camiseta en Tiendanube: nombre, talles/colores, precio y stock.
 */
const TN_API = "https://api.tiendanube.com/v1/";
const TN_AGENTE = "Tu App de Negocio (hola@tuappdenegocio.com.ar)";

function tnConf(slug) { try { return JSON.parse(baulLeer("TN_" + (slug || "dueno")) || "null"); } catch (e) { return null; } }
function tnGuardarConf(slug, c) {
  baulGuardar("TN_" + (slug || "dueno"), c ? JSON.stringify(c) : null);
}
function tnEstado(slug) {
  const c = tnConf(slug);
  return c ? { conectada: true, tienda: c.tienda, nombre: c.nombre || "", url: c.url || "", ultima: c.ultima || 0, resumen: c.resumen || "" } : { conectada: false };
}

function tnPedir(conf, metodo, ruta, cuerpo) {
  const op = { method: metodo, muteHttpExceptions: true, contentType: "application/json",
    headers: { "Authentication": "bearer " + conf.token, "User-Agent": TN_AGENTE } };
  if (cuerpo) op.payload = JSON.stringify(cuerpo);
  for (let intento = 0; intento < 3; intento++) {
    const r = UrlFetchApp.fetch(TN_API + conf.tienda + ruta, op), cod = r.getResponseCode();
    if (cod === 429) { Utilities.sleep(2000 * (intento + 1)); continue; }   // límite de pedidos: esperar y reintentar
    let json = null; try { json = JSON.parse(r.getContentText() || "null"); } catch (e) { /* sin cuerpo */ }
    if (cod === 401 || cod === 403) throw new Error("Tiendanube rechazó el token. Revisá que esté bien copiado y que la aplicación tenga permiso de Productos.");
    if (cod >= 400) throw new Error("Tiendanube respondió " + cod + ": " + ((json && (json.description || json.message)) || "error"));
    Utilities.sleep(350);
    return json;
  }
  throw new Error("Tiendanube está recibiendo demasiados pedidos. Probá de nuevo en un minuto.");
}

function tnConectar(slug, d) {
  const tienda = String(d.tienda || "").replace(/\D/g, ""), token = String(d.token || "").trim();
  if (!tienda || tienda.length > 12) throw new Error("Escribí el ID de tu tienda (solo números)");
  if (!/^[\w-]{20,200}$/.test(token)) throw new Error("El token no parece válido. Copialo completo desde Tiendanube.");
  const conf = { tienda: tienda, token: token };
  const info = tnPedir(conf, "get", "/store");
  conf.nombre = info && info.name ? (info.name.es || Object.values(info.name)[0] || "") : "";
  conf.url = info && info.original_domain ? "https://" + info.original_domain : "";
  tnGuardarConf(slug, conf);
  return tnEstado(slug);
}

function tnVarianteClave(valores) { return valores.map(v => String(v).trim().toLowerCase()).join("|"); }

/* Categoría del producto (igual que en la página): vacía = Camisetas, o Calzado si tiene una curva de calzado. */
function tnCategoriaDe(p) { return String((p && p.categoria) || "").trim() || (String((p && p.tipoTalle) || "").indexOf("c:") === 0 ? "Calzado" : "Camisetas"); }
function tnNorm(t) { return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }
/** Ruta de categorías en Tiendanube: ["Camisetas", "Liga Profesional"], ["Calzado", "Topper"], ["Remeras"]. */
function tnRutaCategoria(p) {
  const cat = tnCategoriaDe(p), n = tnNorm(cat);
  const sub = n === "camisetas" ? p.liga : n === "calzado" ? p.marcaProd : "";
  return [cat].concat(String(sub || "").trim() ? [String(sub).trim()] : []).map(x => x.slice(0, 60));
}

/**
 * Categoría de Tiendanube para una ruta: usa la que ya existe (mismo nombre y mismo padre) o la crea.
 * Recuerda los ids en conf.categorias para no volver a pedirlas. Devuelve el id o "".
 */
function tnCategoria(conf, ruta) {
  if (!ruta || !ruta.length) return "";
  conf.categorias = conf.categorias || {};
  const clave = ruta.map(tnNorm).join(" > ");
  if (conf.categorias[clave]) return conf.categorias[clave];
  if (!conf._existentes) {
    conf._existentes = [];
    try {
      for (let pagina = 1; pagina <= 5; pagina++) {
        const lote = tnPedir(conf, "get", "/categories?per_page=200&page=" + pagina) || [];
        conf._existentes = conf._existentes.concat(lote);
        if (lote.length < 200) break;
      }
    } catch (e) { if (!/404/.test(e.message)) throw e; }
  }
  let padre = 0; const camino = [];
  for (let i = 0; i < ruta.length; i++) {
    camino.push(tnNorm(ruta[i]));
    const k = camino.join(" > ");
    let id = conf.categorias[k];
    if (!id) {
      const ya = conf._existentes.find(c => Number(c.parent || 0) === Number(padre) && tnNorm((c.name && (c.name.es || Object.values(c.name)[0])) || "") === tnNorm(ruta[i]));
      if (ya) id = String(ya.id);
      else {
        const nueva = tnPedir(conf, "post", "/categories", padre ? { name: { es: ruta[i] }, parent: Number(padre) } : { name: { es: ruta[i] } });
        id = String(nueva.id); conf._existentes.push(nueva);
      }
      conf.categorias[k] = id;
    }
    padre = id;
  }
  return padre ? String(padre) : "";
}

/** Arma el producto como lo espera Tiendanube (camisetas, otras prendas y calzado). */
function tnArmar(p, marca) {
  const colores = Array.isArray(p.colores) ? p.colores.filter(Boolean) : [];
  // Talles activos (en su orden) y los que tengan stock, sea cual sea el tipo de talle (letras, niño, números, único o curva de calzado)
  const claves = [];
  (p.tallesActivos || []).concat(Object.keys(p.talles || {}).filter(k => Number(p.talles[k]) > 0)).forEach(k => { if (claves.indexOf(k) === -1) claves.push(k); });
  const atributos = colores.length ? [{ es: "Color" }, { es: "Talle" }] : [{ es: "Talle" }];
  const variantes = claves.map(k => {
    const partes = String(k).split(" · "), talle = partes.pop(), color = partes.join(" · ");
    const valores = colores.length ? [color, talle] : [talle];
    return { clave: tnVarianteClave(valores), valores: valores, precio: Number(p.precio) || 0, stock: Math.max(0, Math.floor(Number((p.talles || {})[k]) || 0)), sku: p.codigo || "" };
  });
  const cat = tnCategoriaDe(p), esCam = tnNorm(cat) === "camisetas", esCal = tnNorm(cat) === "calzado";
  const nombre = esCam ? [p.club, p.temporada, p.modelo, p.version] : (esCal ? [p.marcaProd, p.club] : [p.club, p.marcaProd]).concat(p.tipoTalle === "nino" ? "niño" : "");
  return {
    nombre: nombre.filter(Boolean).join(" ").slice(0, 120) || cat,
    descripcion: (esCam ? [p.club, p.liga, p.temporada, p.modelo, p.version] : [cat, p.club, p.marcaProd, p.articulo ? "Art. " + p.articulo : ""]).concat(p.tipoTalle === "nino" ? "Talle niño" : "").filter(Boolean).join(" · "),
    marca: p.marcaProd || marca || "", atributos: atributos, variantes: variantes, ruta: tnRutaCategoria(p)
  };
}

/** Foto del producto en Tiendanube: la sube si cambió (o si nunca se subió) y saca la anterior. */
function tnFoto(conf, tnId, url, previo) {
  previo = previo || {};
  if (!url || !/^https:\/\//.test(url) || url === previo.url) return previo.url ? previo : null;
  try {
    const img = tnPedir(conf, "post", "/products/" + tnId + "/images", { src: url, position: 1 });
    if (previo.id) { try { tnPedir(conf, "delete", "/products/" + tnId + "/images/" + previo.id); } catch (e) { /* ya no estaba */ } }
    return { url: url, id: String(img.id) };
  } catch (e) { return previo.url ? previo : null; }   // si Tiendanube no puede bajar la foto, se reintenta la próxima vez
}

function tnSincronizar(slug, desde) {
  const conf = tnConf(slug);
  if (!conf) throw new Error("Primero conectá tu Tiendanube");
  const inicio = Date.now(), marca = (leerMarca(slug) || {}).nombre || "";
  const vinculos = {}; leerColeccion("tiendanube").forEach(v => { vinculos[v.id] = v; });
  const productos = leerColeccion("productos");
  // primero las que nunca se subieron o cambiaron desde la última vez
  // las que nunca se subieron primero, después las sincronizadas hace más tiempo (así cada vuelta sigue donde quedó la anterior)
  const pendientes = productos.filter(p => !desde || !((Number((vinculos[p.id] || {}).sincronizado) || 0) >= desde)).sort((x, y) => (Number((vinculos[x.id] || {}).sincronizado) || 0) - (Number((vinculos[y.id] || {}).sincronizado) || 0));
  let hechas = 0, creadas = 0, errores = [];
  const nuevos = [];
  for (let i = 0; i < pendientes.length; i++) {
    if (Date.now() - inicio > 4.5 * 60 * 1000) break;   // Apps Script corta a los 6 minutos: seguimos en la próxima vuelta
    const p = pendientes[i], a = tnArmar(p, marca), v = vinculos[p.id];
    if (!a.variantes.length) { hechas++; continue; }
    try {
      let idCat = "";
      try { idCat = tnCategoria(conf, a.ruta); } catch (e) { if (/rechazó el token/.test(e.message)) throw e; errores.push("Categoría " + a.ruta.join(" > ") + ": " + e.message); }
      if (!v || !v.tnId) {
        const creado = tnPedir(conf, "post", "/products", { name: { es: a.nombre }, description: { es: a.descripcion }, brand: a.marca || undefined, attributes: a.atributos,
          categories: idCat ? [Number(idCat)] : undefined,
          variants: a.variantes.map(x => ({ values: x.valores.map(val => ({ es: val })), price: String(x.precio), stock: x.stock, stock_management: true, sku: x.sku || undefined })) });
        const mapa = {};
        (creado.variants || []).forEach(tv => { mapa[tnVarianteClave((tv.values || []).map(val => val.es || Object.values(val)[0]))] = String(tv.id); });
        nuevos.push({ col: "tiendanube", tipo: "guardar", obj: { id: p.id, tnId: String(creado.id), variantes: mapa, sincronizado: Date.now(), foto: tnFoto(conf, String(creado.id), p.imagen, null) || "" } });
        creadas++;
      } else {
        let actual;
        try { actual = tnPedir(conf, "get", "/products/" + v.tnId); }
        catch (e) { if (/404/.test(e.message)) { nuevos.push({ col: "tiendanube", tipo: "borrar", id: p.id }); continue; } throw e; }
        // suma la categoría si todavía no la tiene (las que el dueño puso a mano en Tiendanube se conservan)
        const cats = (actual.categories || []).map(c => Number(c.id || c));
        tnPedir(conf, "put", "/products/" + v.tnId, idCat && cats.indexOf(Number(idCat)) === -1 ? { name: { es: a.nombre }, categories: cats.concat(Number(idCat)) } : { name: { es: a.nombre } });
        const existentes = {};
        (actual.variants || []).forEach(tv => { existentes[tnVarianteClave((tv.values || []).map(val => val.es || Object.values(val)[0]))] = tv; });
        const mapa = {};
        a.variantes.forEach(x => {
          const tv = existentes[x.clave];
          if (tv) {
            if (Number(tv.price) !== x.precio || Number(tv.stock) !== x.stock)
              tnPedir(conf, "put", "/products/" + v.tnId + "/variants/" + tv.id, { price: String(x.precio), stock: x.stock, stock_management: true });
            mapa[x.clave] = String(tv.id); delete existentes[x.clave];
          } else {
            const nv = tnPedir(conf, "post", "/products/" + v.tnId + "/variants", { values: x.valores.map(val => ({ es: val })), price: String(x.precio), stock: x.stock, stock_management: true });
            mapa[x.clave] = String(nv.id);
          }
        });
        // las variantes que ya no manejás quedan sin stock (no se borran: Tiendanube guarda sus ventas)
        Object.keys(existentes).forEach(k => { const tv = existentes[k]; if (Number(tv.stock) !== 0) tnPedir(conf, "put", "/products/" + v.tnId + "/variants/" + tv.id, { stock: 0 }); });
        nuevos.push({ col: "tiendanube", tipo: "guardar", obj: { id: p.id, tnId: v.tnId, variantes: mapa, sincronizado: Date.now(), foto: tnFoto(conf, v.tnId, p.imagen, v.foto && typeof v.foto === "object" ? v.foto : null) || "" } });
      }
      hechas++;
    } catch (e) {
      errores.push((a.nombre || p.club || "Producto") + ": " + e.message);
      if (/rechazó el token/.test(e.message)) break;
      hechas++;
    }
  }
  if (nuevos.length) {
    const candado = LockService.getScriptLock(); candado.waitLock(25000);
    try { aplicarCambios(nuevos); } finally { candado.releaseLock(); }
  }
  const faltan = pendientes.length - hechas;
  delete conf._existentes;
  conf.ultima = Date.now();
  conf.resumen = hechas + " de " + pendientes.length + " productos sincronizados" + (creadas ? " (" + creadas + " nuevos)" : "") + (errores.length ? " · " + errores.length + " con error" : "");
  tnGuardarConf(slug, conf);
  return { hechas: hechas, total: pendientes.length, creadas: creadas, faltan: Math.max(0, faltan), errores: errores.slice(0, 10), tiendanube: tnEstado(slug) };
}

/* ===================== Mi marca ===================== */
// Se guarda en las propiedades del script: marca_<código del negocio> (marca_dueno para tu negocio).

function colorValido(c) { return /^#[0-9a-f]{6}$/i.test(String(c || "")) ? String(c).toLowerCase() : ""; }

function leerMarca(slug) {
  let m = {};
  try { m = JSON.parse(baulLeer("marca_" + (slug || "dueno")) || "{}") || {}; } catch (e) { m = {}; }
  const n = slug ? buscarNegocio(slug) : null;
  return { nombre: String(m.nombre || (n && n.nombre) || ""), logo: /^https:\/\//.test(m.logo || "") ? m.logo : "",
    colorPrincipal: colorValido(m.colorPrincipal), colorAcento: colorValido(m.colorAcento),
    whatsapp: String(m.whatsapp || ""), instagram: String(m.instagram || ""), aviso: String(m.aviso || ""),
    rubro: ["indumentaria", "calzado", "ambos"].indexOf(m.rubro) >= 0 ? m.rubro : "", curvas: curvasValidas(m.curvas),
    plazoCambioDias: Number(m.plazoCambioDias) >= 0 ? Number(m.plazoCambioDias) : 30, diasReserva: Number(m.diasReserva) > 0 ? Number(m.diasReserva) : 3 };
}

/** Curvas de talles de calzado: [{ id, nombre, talles: ["34", "34½", …] }]. Sin curvas guardadas, las de siempre. */
const CURVAS_BASE = [{ id: "dama", nombre: "Dama", talles: ["34", "35", "36", "37", "38", "39", "40", "41"] },
  { id: "hombre", nombre: "Hombre", talles: ["38", "39", "40", "41", "42", "43", "44", "45", "46"] },
  { id: "ninos", nombre: "Niños", talles: ["17", "18", "19", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "30", "31", "32", "33"] }];
function curvasValidas(c) {
  if (!Array.isArray(c) || !c.length) return CURVAS_BASE;
  const vistos = {};
  const r = c.slice(0, 12).map(x => ({
    id: String((x && x.id) || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20),
    nombre: String((x && x.nombre) || "").replace(/\s+/g, " ").trim().slice(0, 30),
    talles: (Array.isArray(x && x.talles) ? x.talles : []).map(t => String(t).replace(/·/g, "").trim().slice(0, 8)).filter(Boolean).filter((t, i, a) => a.indexOf(t) === i).slice(0, 40)
  })).filter(x => x.id && x.nombre && x.talles.length && !vistos[x.id] && (vistos[x.id] = true));
  return r.length ? r : CURVAS_BASE;
}

function guardarMarca(slug, m) {
  const c1 = String(m.colorPrincipal || ""), c2 = String(m.colorAcento || "");
  if ((c1 && !colorValido(c1)) || (c2 && !colorValido(c2))) throw new Error("Color inválido");
  const logo = String(m.logo || "").trim();
  if (logo && !/^https:\/\/[^\s"'<>]+$/.test(logo)) throw new Error("El logo tiene que ser una dirección https://");
  const whatsapp = String(m.whatsapp || "").replace(/\D/g, "");
  if (whatsapp && (whatsapp.length < 8 || whatsapp.length > 15)) throw new Error("El WhatsApp tiene que tener entre 8 y 15 números (con código de país, ej. 5491112345678)");
  const marca = { nombre: String(m.nombre || "").trim().slice(0, 40), logo: logo.slice(0, 500), colorPrincipal: colorValido(c1), colorAcento: colorValido(c2),
    whatsapp: whatsapp, instagram: String(m.instagram || "").replace(/[^A-Za-z0-9._]/g, "").slice(0, 30), aviso: String(m.aviso || "").replace(/\s+/g, " ").trim().slice(0, 200),
    rubro: ["indumentaria", "calzado", "ambos"].indexOf(m.rubro) >= 0 ? m.rubro : "", curvas: curvasValidas(m.curvas),
    plazoCambioDias: Math.max(0, Math.min(365, Math.round(Number(m.plazoCambioDias)) || 0)), diasReserva: Math.max(1, Math.min(60, Math.round(Number(m.diasReserva)) || 3)) };
  baulGuardar("marca_" + (slug || "dueno"), JSON.stringify(marca));
  return leerMarca(slug);
}

/** Guarda el logo en tu Drive (carpeta "Vestuario - logos"), compartido solo para ver. */
function subirLogo(slug, a, nombreCarpeta, prefijo) {
  const tipos = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
  if (!tipos[a.tipo]) throw new Error("El logo tiene que ser PNG, JPG o WEBP");
  const base64 = String(a.base64 || "").replace(/^data:[^,]+,/, "");
  if (!base64 || base64.length > 1400000) throw new Error("La imagen es muy pesada (máximo 1 MB)");
  const blob = Utilities.newBlob(Utilities.base64Decode(base64), a.tipo, (prefijo || "logo") + "-" + (slug || "dueno") + "-" + Date.now() + "." + tipos[a.tipo]);
  const it = DriveApp.getFoldersByName(nombreCarpeta || "Vestuario - logos");
  const madre = it.hasNext() ? it.next() : DriveApp.createFolder(nombreCarpeta || "Vestuario - logos");
  // Una subcarpeta por negocio: más fácil de ordenar y de borrar si el negocio se da de baja
  const sub = madre.getFoldersByName(slug || "dueno");
  const carpetaLogos = sub.hasNext() ? sub.next() : madre.createFolder(slug || "dueno");
  const archivo = carpetaLogos.createFile(blob);
  archivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return "https://lh3.googleusercontent.com/d/" + archivo.getId();
}

/* ===================== Negocios ===================== */

function hojaNegocios() {
  const libro = SpreadsheetApp.getActiveSpreadsheet();
  let hoja = libro.getSheetByName(HOJA_NEGOCIOS);
  if (!hoja) {
    hoja = libro.insertSheet(HOJA_NEGOCIOS);
    hoja.getRange(1, 1, 1, COLUMNAS_NEGOCIOS.length).setValues([COLUMNAS_NEGOCIOS]).setFontWeight("bold");
    hoja.setFrozenRows(1);
  }
  return hoja;
}

function leerNegocios() {
  const hoja = hojaNegocios();
  if (hoja.getLastRow() < 2) return [];
  return hoja.getRange(2, 1, hoja.getLastRow() - 1, COLUMNAS_NEGOCIOS.length).getValues().map((f, i) => {
    const n = { fila: i + 2 };
    COLUMNAS_NEGOCIOS.forEach((c, j) => { n[c] = f[j] instanceof Date ? Utilities.formatDate(f[j], Session.getScriptTimeZone(), "yyyy-MM-dd") : String(f[j]); });
    return n;
  }).filter(n => n.slug);
}

/** Con caché de 1 minuto: un cambio en la hoja Negocios tarda hasta 1 minuto en aplicarse. */
function buscarNegocio(slug) {
  const cache = CacheService.getScriptCache();
  const guardado = cache.get("neg_" + slug);
  if (guardado) return JSON.parse(guardado);
  const n = leerNegocios().filter(x => x.slug === slug)[0] || null;
  if (n) cache.put("neg_" + slug, JSON.stringify(n), 60);
  return n;
}

function negocioActivo(n) {
  if (String(n.estado).toUpperCase() === "SUSPENDIDO") return false;
  if (!n.vence) return true;
  const limite = new Date(n.vence + "T23:59:59");
  limite.setDate(limite.getDate() + DIAS_DE_GRACIA);
  return new Date() <= limite;
}

function crearNegocio(d) {
  const nombre = String(d.negocio || "").trim().slice(0, 60);
  if (nombre.length < 2) throw new Error("Falta el nombre del negocio");
  const slug = normalizarSlug(d.slug || nombre);
  if (slug.length < 3) throw new Error("Código de negocio inválido");
  const candado = LockService.getScriptLock();
  candado.waitLock(20000);
  try {
    if (leerNegocios().some(n => n.slug === slug)) throw new Error("Ya existe el negocio " + slug);
    const ss = SpreadsheetApp.create("Vestuario · " + nombre + " (" + slug + ")");
    LIBRO = ss; NEGOCIO_MEMO = "nuevo_" + Date.now();
    Object.keys(ESQUEMA).forEach(obtenerHoja);
    ss.getSheets().forEach(h => { if (!Object.keys(ESQUEMA).some(k => ESQUEMA[k].hoja === h.getName()) && ss.getSheets().length > 1) ss.deleteSheet(h); });
    try { DriveApp.getFileById(ss.getId()).moveTo(carpeta()); } catch (e) { console.warn("No se pudo mover: " + e.message); }
    const clave = Utilities.getUuid().replace(/-/g, "").slice(0, 10);
    const hoja = hojaNegocios();
    hoja.appendRow([slug, nombre, ss.getId(), "ACTIVO", "", hashGuardar(clave), "",
      [d.nombre, d.email, d.telefono].filter(String).join(" · ").slice(0, 150), new Date()]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(d.vence || "")) hoja.getRange(hoja.getLastRow(), 5).setNumberFormat("@").setValue(d.vence);
    return { slug: slug, clave: clave };
  } finally { candado.releaseLock(); }
}

function cambiarEstadoNegocio(slug, estado, vence) {
  const n = leerNegocios().filter(x => x.slug === normalizarSlug(slug))[0];
  if (!n) throw new Error("No existe el negocio " + slug);
  const hoja = hojaNegocios();
  hoja.getRange(n.fila, 4).setValue(estado);
  if (vence && /^\d{4}-\d{2}-\d{2}$/.test(vence)) hoja.getRange(n.fila, 5).setNumberFormat("@").setValue(vence);
  CacheService.getScriptCache().remove("neg_" + n.slug);
}

function cambiarClave(n, claveNueva) {
  if (!claveNueva || String(claveNueva).length < 8) throw new Error("La clave nueva tiene que tener al menos 8 caracteres");
  const guardado = hashGuardar(String(claveNueva));
  hojaNegocios().getRange(n.fila, 6, 1, 2).setValues([[guardado, ""]]);
  CacheService.getScriptCache().remove("neg_" + n.slug);
  PASE_NUEVO = crearPase(n.slug, guardado);   // este equipo sigue adentro; los demás vuelven a pedir la clave
  return { ok: true };
}

/** Verifica la clave de un negocio. Si estaba guardada en el formato viejo, la pasa al nuevo. Devuelve el negocio o null. */
function verificarClaveNegocio(n, clave) {
  if (!clave) return null;
  if (esHashNuevo(n.clave_hash)) return claveCoincide(clave, n.clave_hash) ? n : null;
  if (!igualSeguro(hashClave(clave, n.sal), n.clave_hash)) return null;
  const guardado = hashGuardar(String(clave));
  hojaNegocios().getRange(n.fila, 6, 1, 2).setValues([[guardado, ""]]);
  CacheService.getScriptCache().remove("neg_" + n.slug);
  return Object.assign({}, n, { clave_hash: guardado, sal: "" });
}

function carpeta() {
  const it = DriveApp.getFoldersByName(CARPETA_NEGOCIOS);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_NEGOCIOS);
}

/* ===================== Seguridad ===================== */

function normalizarSlug(t) {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}

function hashClave(clave, sal) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + "|" + clave, Utilities.Charset.UTF_8)
    .map(b => ("0" + (b & 255).toString(16)).slice(-2)).join("");
}

function igualSeguro(a, b) {
  a = String(a); b = String(b);
  let d = a.length === b.length ? 0 : 1;
  for (let i = 0; i < a.length && i < b.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}


/* ===================== Datos (igual que antes, sobre LIBRO) ===================== */

/** Devuelve la hoja de una colección, creándola o completando columnas si hace falta. */
const HOJAS_MEMO = {};
function obtenerHoja(coleccion) {
  const libro = LIBRO || SpreadsheetApp.getActiveSpreadsheet();
  const memo = (LIBRO ? "n" : "a") + "|" + coleccion + "|" + (NEGOCIO_MEMO || "");
  if (HOJAS_MEMO[memo]) return HOJAS_MEMO[memo];
  const r = obtenerHojaVerificada_(coleccion, libro);
  HOJAS_MEMO[memo] = r;
  return r;
}
let NEGOCIO_MEMO = "";
function obtenerHojaVerificada_(coleccion, libro) {
  const def = ESQUEMA[coleccion];
  let hoja = libro.getSheetByName(def.hoja);
  if (!hoja) hoja = libro.insertSheet(def.hoja);
  if (hoja.getLastRow() === 0) {
    hoja.getRange(1, 1, 1, def.campos.length).setValues([def.campos.map(c => c[2])]).setFontWeight("bold");
    hoja.setFrozenRows(1);
  }
  const encabezados = hoja.getRange(1, 1, 1, Math.max(hoja.getLastColumn(), 1)).getValues()[0].map(String);
  def.campos.forEach(c => {
    if (encabezados.indexOf(c[2]) === -1) {
      hoja.getRange(1, encabezados.length + 1).setValue(c[2]).setFontWeight("bold");
      encabezados.push(c[2]);
    }
  });
  return { hoja, def, columnas: def.campos.map(c => encabezados.indexOf(c[2])), ancho: encabezados.length };
}

function leerTodo() {
  const datos = {};
  Object.keys(ESQUEMA).forEach(c => { datos[c] = leerColeccion(c); });
  return datos;
}

/** Camino rápido: si los encabezados se revisaron hace poco, 2 llamadas (buscar la hoja y traer todo). */
function leerColeccionRapida_(coleccion) {
  const def = ESQUEMA[coleccion], marca = marcaEsquema_(coleccion);
  if (!CacheService.getScriptCache().get(marca)) return null;
  const libro = LIBRO || SpreadsheetApp.getActiveSpreadsheet();
  const hoja = libro.getSheetByName(def.hoja);
  if (!hoja) return null;
  const todo = hoja.getDataRange().getValues();
  const enc = (todo[0] || []).map(String), columnas = def.campos.map(c => enc.indexOf(c[2]));
  if (columnas.some(i => i < 0)) return null;   // alguien tocó los encabezados: camino completo
  return todo.slice(1).filter(f => String(f[columnas[0]]).trim() !== "").map(f => {
    const objeto = {};
    def.campos.forEach((c, i) => { objeto[c[0]] = valorLeido(f[columnas[i]], c[1]); });
    return objeto;
  });
}
function marcaEsquema_(coleccion) { return "esq_" + cacheHash_((NEGOCIO_MEMO || "_") + "|" + coleccion + "|" + JSON.stringify(ESQUEMA[coleccion].campos)); }

function leerColeccion(coleccion) {
  const rapida = leerColeccionRapida_(coleccion);
  if (rapida) return rapida;
  const { hoja, def, columnas } = obtenerHoja(coleccion);
  CacheService.getScriptCache().put(marcaEsquema_(coleccion), "1", 21600);
  const todo = hoja.getDataRange().getValues();   // una sola llamada: encabezado + datos
  if (todo.length < 2) return [];
  const filas = todo.slice(1);
  return filas
    .filter(f => String(f[columnas[0]]).trim() !== "")
    .map(f => {
      const objeto = {};
      def.campos.forEach((c, i) => { objeto[c[0]] = valorLeido(f[columnas[i]], c[1]); });
      return objeto;
    });
}

function valorLeido(v, tipo) {
  if (tipo === "numero") return Number(v) || 0;
  if (tipo === "logico") return v === true || String(v).toUpperCase() === "TRUE";
  if (tipo === "json") {
    if (v === "" || v === null) return null;
    try { return JSON.parse(v); } catch (e) { return null; }
  }
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM-dd");
  return v === null ? "" : String(v);
}

function valorEscrito(v, tipo) {
  if (tipo === "numero") return Number(v) || 0;
  if (tipo === "logico") return v === true;
  if (tipo === "json") return v === null || v === undefined ? "" : JSON.stringify(v);
  const texto = v === null || v === undefined ? "" : String(v);
  return /^[=+\-@]/.test(texto) ? "'" + texto : texto; // que nunca se lea como fórmula
}

/** ops: [{col, tipo: "guardar", obj}] o [{col, tipo: "borrar", id}] */
/** Lo que la página ya controla, también lo controla el servidor: nada de cantidades ni importes negativos. */
function validarRegistro(col, o) {
  const noNeg = (v, que) => { if (v !== undefined && v !== null && v !== "" && !(Number(v) >= 0)) throw new Error(que + " no puede ser negativo"); };
  if (col === "productos") {
    noNeg(o.costo, "El costo"); noNeg(o.precio, "El precio");
    Object.keys(o.talles || {}).forEach(t => noNeg(o.talles[t], "El stock del talle " + t));
    if (o.imagen && !/^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+$/.test(String(o.imagen))) throw new Error("La imagen no es válida");
  }
  if (col === "ventas") {
    noNeg(o.total, "El total"); noNeg(o.descuento, "El descuento"); noNeg(o.envio, "El envío");
    (Array.isArray(o.items) ? o.items : []).forEach(i => {
      if (!(Number(i.cant) > 0)) throw new Error("La cantidad de cada camiseta tiene que ser mayor a 0");
      noNeg(i.precio, "El precio");
    });
  }
  if (col === "gastos") noNeg(o.monto, "El monto del gasto");
  if (col === "clientes") noNeg(o.saldoFavor, "El saldo a favor");
  if (col === "ventas") noNeg(o.sena, "La seña");
  if (col === "movimientos" && !(Number(o.cantidad) > 0)) throw new Error("La cantidad del ingreso tiene que ser mayor a 0");
}

function aplicarCambios(ops) {
  if (!Array.isArray(ops) || ops.length > 500) throw new Error("Demasiados cambios juntos");
  const porColeccion = {};
  ops.forEach(op => {
    if (!ESQUEMA[op.col]) throw new Error("Colección desconocida: " + op.col);
    (porColeccion[op.col] = porColeccion[op.col] || []).push(op);
  });
  ops.forEach(op => { if (op.tipo === "guardar") validarRegistro(op.col, op.obj || {}); });
  Object.keys(porColeccion).forEach(coleccion => {
    const { hoja, def, columnas, ancho } = obtenerHoja(coleccion);
    const cantidad = hoja.getLastRow() - 1;
    const ids = cantidad > 0 ? hoja.getRange(2, columnas[0] + 1, cantidad, 1).getValues().map(f => String(f[0])) : [];
    const filaDe = {};
    ids.forEach((id, i) => { if (id) filaDe[id] = i + 2; });
    const filasABorrar = [];
    porColeccion[coleccion].forEach(op => {
      if (op.tipo === "guardar") {
        const objeto = op.obj || {};
        const id = String(objeto.id || "");
        if (!id) return;
        let fila = filaDe[id];
        if (!fila) { fila = hoja.getLastRow() + 1; filaDe[id] = fila; }
        const rango = hoja.getRange(fila, 1, 1, ancho);
        const valores = rango.getValues()[0];          // conserva columnas que agregues vos
        const formatos = rango.getNumberFormats()[0];
        def.campos.forEach((c, i) => {
          valores[columnas[i]] = valorEscrito(objeto[c[0]], c[1]);
          formatos[columnas[i]] = (c[1] === "numero" || c[1] === "logico") ? "General" : "@";
        });
        rango.setNumberFormats([formatos]);
        rango.setValues([valores]);
      } else if (op.tipo === "borrar") {
        const fila = filaDe[String(op.id)];
        if (fila) { filasABorrar.push(fila); delete filaDe[String(op.id)]; }
      }
    });
    filasABorrar.sort((a, b) => b - a).forEach(f => hoja.deleteRow(f));
  });
}

/* ===================== Perfil empleado =====================
 * El dueño crea empleados (nombre + clave) en «Mi cuenta». Entran con el mismo link y su clave.
 * Pueden: vender, cambios, reservas, clientes, ver el stock y facturar una venta.
 * No ven costos, ganancias, gastos ni el resumen; no crean ni borran productos, no cambian precios,
 * no tocan la marca, ARCA, Tiendanube ni la clave. Todo esto se controla acá (no solo en la pantalla).
 */
let USUARIO_VES = { rol: "dueno", id: "", nombre: "Dueño" };
const ACCIONES_EMPLEADO_VES = ["leer", "escribir", "facturarVenta", "driveEstado"];
const COLECCIONES_EMPLEADO = ["productos", "ventas", "clientes", "movimientos"];
function empleadosVes_(slug) {
  try { return (JSON.parse(baulLeer("EMP_" + (slug || "_dueno")) || "[]") || []).filter(e => e && e.id && e.hash); } catch (e) { return []; }
}
function guardarEmpleadosVes_(slug, lista) {
  if (!Array.isArray(lista) || lista.length > 30) throw new Error("Lista de empleados inválida");
  const actuales = empleadosVes_(slug);
  const nuevos = lista.map((t, i) => {
    const nombre = String(t.nombre || "").replace(/[<>]/g, "").trim().slice(0, 40);
    if (!nombre) throw new Error("Falta el nombre del empleado " + (i + 1));
    const previo = actuales.find(x => t.id && x.id === String(t.id));
    if (!t.clave && previo) return { id: previo.id, nombre: nombre, hash: previo.hash };
    if (!t.clave || String(t.clave).length < 8) throw new Error("La clave de " + nombre + " tiene que tener al menos 8 caracteres");
    return { id: (previo && previo.id) || Utilities.getUuid().slice(0, 8), nombre: nombre, hash: hashGuardar(String(t.clave)), _plano: String(t.clave) };
  });
  nuevos.forEach((t, i) => { if (t._plano) nuevos.forEach((o, j) => { if (i !== j && (o._plano ? o._plano === t._plano : claveCoincide(t._plano, o.hash))) throw new Error("Dos empleados no pueden tener la misma clave"); }); });
  baulGuardar("EMP_" + (slug || "_dueno"), JSON.stringify(nuevos.map(t => ({ id: t.id, nombre: t.nombre, hash: t.hash }))));
}
/** Intenta entrar como empleado con su clave o su pase. Deja USUARIO_VES y el pase nuevo. */
function entrarComoEmpleado_(slug, credencial, conPase) {
  const lista = empleadosVes_(slug);
  if (!lista.length) return false;
  let e = null;
  if (conPase) { const d = datosPase(credencial); e = d && d.u ? lista.find(x => x.id === d.u) : null; if (e && !paseValido(credencial, slug, e.hash, e.id)) e = null; }
  else { e = lista.find(x => claveCoincide(String(credencial), x.hash)) || null; if (e) PASE_NUEVO = crearPase(slug, e.hash, e.id); }
  if (!e) return false;
  USUARIO_VES = { rol: "empleado", id: e.id, nombre: e.nombre };
  return true;
}
function conUsuario_(r) { r.rol = USUARIO_VES.rol; r.usuario = USUARIO_VES.nombre; return r; }
/** Lo que ve el empleado: sin costos (en productos ni en ventas) y sin gastos. */
function datosParaRol_(d) {
  if (USUARIO_VES.rol !== "empleado") return d;
  const o = Object.assign({}, d);
  o.productos = (d.productos || []).map(p => { const x = Object.assign({}, p); delete x.costo; return x; });
  o.ventas = (d.ventas || []).map(v => Object.assign({}, v, { items: (v.items || []).map(it => { const x = Object.assign({}, it); delete x.costo; return x; }) }));
  o.gastos = [];
  return o;
}
/** Cambios que manda un empleado: se conservan costos y precios, y no se crean ni borran productos. */
function opsDeEmpleado_(ops) {
  const prods = {}; leerColeccion("productos").forEach(p => { prods[String(p.id)] = p; });
  const ventas = {}; if (ops.some(op => op.col === "ventas")) leerColeccion("ventas").forEach(v => { ventas[String(v.id)] = v; });
  return ops.map(op => {
    if (COLECCIONES_EMPLEADO.indexOf(op.col) === -1) throw new Error("Tu usuario de empleado no puede cambiar eso.");
    if (op.tipo !== "guardar") throw new Error("Solo el dueño puede borrar.");
    const obj = Object.assign({}, op.obj || {});
    if (op.col === "productos") {
      const prev = prods[String(obj.id)];
      if (!prev) throw new Error("Solo el dueño puede cargar productos nuevos.");
      obj.costo = prev.costo; obj.precio = prev.precio;
    }
    if (op.col === "ventas") {
      const prev = ventas[String(obj.id)];
      const previos = prev && Array.isArray(prev.items) ? prev.items : [];
      obj.items = (Array.isArray(obj.items) ? obj.items : []).map(it => {
        const x = Object.assign({}, it);
        const igual = previos.find(p => p.productoId === x.productoId && p.talle === x.talle);
        x.costo = igual ? Number(igual.costo) || 0 : prods[String(x.productoId)] ? Number(prods[String(x.productoId)].costo) || 0 : 0;
        return x;
      });
    }
    return { col: op.col, tipo: "guardar", obj: obj };
  });
}

/* ===================== Puente con el Panel de suscripciones ===================== */

function puenteHub(p) {
  const op = verificarPuente(p);
  const d = op.datos || {};
  if (op.operacion === "crear") {
    const r = crearNegocio(d);
    return { ok: true, acceso: URL_PAGINA + r.slug, clave: r.clave, codigoApp: r.slug };
  }
  if (op.operacion === "suspender") { cambiarEstadoNegocio(d.slug, "SUSPENDIDO"); return { ok: true }; }
  if (op.operacion === "activar") { cambiarEstadoNegocio(d.slug, "ACTIVO", d.vence); return { ok: true }; }
  throw new Error("Operación desconocida");
}

function verificarPuente(p) {
  const secreto = PropertiesService.getScriptProperties().getProperty("SECRETO_PUENTE");
  if (!secreto || secreto.length < 40) throw new Error("Puente sin configurar");
  const cuerpo = String(p.cuerpo || ""), firma = String(p.firma || "");
  const esperada = Utilities.computeHmacSha256Signature(cuerpo, secreto).map(b => ("0" + (b & 255).toString(16)).slice(-2)).join("");
  if (!igualSeguro(esperada, firma)) throw new Error("Firma inválida");
  const op = JSON.parse(cuerpo);
  if (Math.abs(Date.now() - Number(op.ts)) > 5 * 60 * 1000) throw new Error("Pedido vencido");
  const cache = CacheService.getScriptCache();
  if (cache.get("hub_" + firma)) throw new Error("Pedido repetido");
  cache.put("hub_" + firma, "1", 600);
  return op;
}

/* ═════════════════ FOTOS EN EL GOOGLE DRIVE DEL CLIENTE ═════════════════
 * El cliente autoriza UNA vez (ventana de Google, permiso drive.file: solo los archivos que crea la app).
 * Acá se guarda su permiso permanente (refresh token) en las Propiedades del script, nunca en la página,
 * y cada foto se sube desde el servidor a la carpeta "Tu App de Negocio – fotos" de SU Drive.
 * Requiere en Propiedades del script: GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET (cliente OAuth web).
 */
const DRV_CARPETA = 'Tu App de Negocio – fotos';
function drvConf(slug) { try { return JSON.parse(baulLeer('DRV_' + slug) || 'null'); } catch (e) { return null; } }
function drvGuardar(slug, c) { baulGuardar('DRV_' + slug, c ? JSON.stringify(c) : null); }
function drvCredenciales() {
  const p = PropertiesService.getScriptProperties();
  return { id: p.getProperty('GOOGLE_CLIENT_ID') || '', secreto: p.getProperty('GOOGLE_CLIENT_SECRET') || '' };
}
function drvEstado(slug) {
  const k = drvCredenciales(), c = drvConf(slug);
  return { disponible: !!(k.id && k.secreto), conectado: !!(c && c.rt), cuenta: c && c.cuenta || '' };
}
function drvConectar(slug, codigo) {
  const k = drvCredenciales();
  if (!k.id || !k.secreto) throw new Error('Falta configurar el acceso a Google Drive del sistema.');
  if (!/^[\w\/.\-]{10,600}$/.test(String(codigo || ''))) throw new Error('Código de Google inválido.');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true, payload: {
    code: String(codigo), client_id: k.id, client_secret: k.secreto, redirect_uri: 'postmessage', grant_type: 'authorization_code' } });
  const j = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() !== 200 || !j.access_token) throw new Error('Google no aceptó el permiso (' + (j.error_description || j.error || r.getResponseCode()) + ').');
  if (String(j.scope || '').indexOf('drive.file') < 0) throw new Error('Hace falta marcar el permiso de Google Drive en la ventana de Google.');
  const previo = drvConf(slug) || {};
  const rt = j.refresh_token || previo.rt;
  if (!rt) throw new Error('Google no dio el permiso permanente. Quitá el acceso de "Tu App de Negocio" en myaccount.google.com/permissions y volvé a conectar.');
  let cuenta = '';
  try { cuenta = JSON.parse(UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: 'Bearer ' + j.access_token }, muteHttpExceptions: true }).getContentText()).user.emailAddress || ''; } catch (e) {}
  drvGuardar(slug, { rt: rt, carpeta: previo.carpeta || '', cuenta: cuenta });
  CacheService.getScriptCache().put('drvtok_' + slug, j.access_token, Math.max(60, (Number(j.expires_in) || 3600) - 300));
  return drvEstado(slug);
}
function drvToken(slug) {
  const cache = CacheService.getScriptCache(), g = cache.get('drvtok_' + slug);
  if (g) return g;
  const c = drvConf(slug), k = drvCredenciales();
  if (!c || !c.rt) throw new Error('DRIVE_SIN_CONECTAR');
  const r = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', { method: 'post', muteHttpExceptions: true, payload: {
    refresh_token: c.rt, client_id: k.id, client_secret: k.secreto, grant_type: 'refresh_token' } });
  const j = JSON.parse(r.getContentText() || '{}');
  if (!j.access_token) {
    if (j.error === 'invalid_grant') { drvGuardar(slug, null); throw new Error('DRIVE_SIN_CONECTAR'); }   // quitó el permiso
    throw new Error('Google Drive no respondió. Probá de nuevo.');
  }
  cache.put('drvtok_' + slug, j.access_token, Math.max(60, (Number(j.expires_in) || 3600) - 300));
  return j.access_token;
}
function drvPedir(slug, metodo, url, opciones) {
  const r = UrlFetchApp.fetch(url, Object.assign({ method: metodo, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + drvToken(slug) } }, opciones || {}));
  const j = JSON.parse(r.getContentText() || '{}');
  if (r.getResponseCode() >= 400) throw new Error('Google Drive: ' + ((j.error && j.error.message) || r.getResponseCode()));
  return j;
}
function drvCarpeta(slug) {
  const c = drvConf(slug);
  if (c.carpeta) {
    try { const f = drvPedir(slug, 'get', 'https://www.googleapis.com/drive/v3/files/' + c.carpeta + '?fields=id,trashed'); if (!f.trashed) return c.carpeta; } catch (e) { /* se crea otra */ }
  }
  const nueva = drvPedir(slug, 'post', 'https://www.googleapis.com/drive/v3/files?fields=id', { contentType: 'application/json', payload: JSON.stringify({ name: DRV_CARPETA, mimeType: 'application/vnd.google-apps.folder' }) });
  c.carpeta = nueva.id; drvGuardar(slug, c);
  return nueva.id;
}
/** archivo: { tipo, base64 } → URL pública https://lh3.googleusercontent.com/d/<id> en el Drive del cliente */
function drvSubir(slug, archivo, prefijo) {
  const tipos = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  if (!tipos[archivo.tipo]) throw new Error('La imagen tiene que ser JPG, PNG o WEBP');
  const datos = String(archivo.base64 || '').replace(/^data:[^,]+,/, '');
  if (!datos || datos.length > 1500000) throw new Error('La imagen es muy pesada (máximo 1 MB)');
  const bytes = Utilities.base64Decode(datos);
  const meta = { name: (prefijo || 'foto') + '-' + Date.now() + '.' + tipos[archivo.tipo], parents: [drvCarpeta(slug)] };
  const limite = 'tadn' + Utilities.getUuid().replace(/-/g, '');
  const cuerpo = Utilities.newBlob('--' + limite + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + limite + '\r\nContent-Type: ' + archivo.tipo + '\r\n\r\n').getBytes()
    .concat(bytes).concat(Utilities.newBlob('\r\n--' + limite + '--').getBytes());
  const f = drvPedir(slug, 'post', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { contentType: 'multipart/related; boundary=' + limite, payload: cuerpo });
  drvPedir(slug, 'post', 'https://www.googleapis.com/drive/v3/files/' + f.id + '/permissions', { contentType: 'application/json', payload: JSON.stringify({ role: 'reader', type: 'anyone' }) });
  return 'https://lh3.googleusercontent.com/d/' + f.id;
}

/* ═════════════════ CLAVES Y SESIONES (común a todas las apps) ═════════════════
 * Claves: se guardan como "v2$sal$hash", con el hash repetido ITER_CLAVE veces (estirado),
 * así una planilla filtrada no permite descubrirlas rápido. Las del formato viejo se convierten
 * solas la primera vez que la persona entra.
 * Sesiones: al entrar con la clave, el servidor devuelve un pase firmado que vence en SESION_DIAS
 * días. La página guarda solo el pase (nunca la clave). Cambiar la clave invalida los pases viejos.
 */
const ITER_CLAVE = 400, SESION_DIAS = 30;
function aHex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function estirarClave_(clave, sal) {
  const k = Utilities.newBlob(String(clave)).getBytes();
  let h = Utilities.computeHmacSha256Signature(Utilities.newBlob(String(sal)).getBytes(), k);
  for (let i = 1; i < ITER_CLAVE; i++) h = Utilities.computeHmacSha256Signature(h, k);
  return aHex_(h);
}
function hashGuardar(clave) { const sal = Utilities.getUuid().replace(/-/g, ''); return 'v2$' + sal + '$' + estirarClave_(clave, sal); }
function esHashNuevo(guardado) { return /^v2\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(String(guardado || '')); }
function claveCoincide(clave, guardado) {
  if (!esHashNuevo(guardado)) return false;
  const p = String(guardado).split('$');
  return comparaSegura_(estirarClave_(clave, p[1]), p[2]);
}
function comparaSegura_(a, b) {
  a = String(a); b = String(b);
  let d = a.length === b.length ? 0 : 1;
  for (let i = 0; i < a.length && i < b.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function secretoSesion_() {
  const p = PropertiesService.getScriptProperties();
  let s = p.getProperty('SESION_SECRETO');
  if (!s) { s = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); p.setProperty('SESION_SECRETO', s); }
  return s;
}
function huellaClave_(guardado) { return String(guardado || '').slice(-12); }
/** Pase de sesión firmado: { s: negocio, h: huella de la clave, v: vencimiento }. */
function crearPase(negocio, guardado, usuario) {
  const d = { s: String(negocio || ''), h: huellaClave_(guardado), v: Date.now() + SESION_DIAS * 864e5 };
  if (usuario) d.u = String(usuario);   // pase de un empleado: lleva su id y la huella de su propia clave
  const cuerpo = Utilities.base64EncodeWebSafe(JSON.stringify(d)).replace(/=+$/, '');
  return cuerpo + '.' + aHex_(Utilities.computeHmacSha256Signature(cuerpo, secretoSesion_()));
}
function esPase(t) { return /^[A-Za-z0-9_-]{20,400}\.[a-f0-9]{64}$/.test(String(t || '')); }
/** Devuelve true si el pase es válido para ese negocio y esa clave guardada. */
function paseValido(t, negocio, guardado, usuario) {
  const o = datosPase(t);
  return !!o && o.s === String(negocio || '') && o.h === huellaClave_(guardado) && Number(o.v) > Date.now() && String(o.u || '') === String(usuario || '');
}
/** Contenido de un pase con firma válida (o null). */
function datosPase(t) {
  if (!esPase(t)) return null;
  const partes = String(t).split('.');
  if (!comparaSegura_(aHex_(Utilities.computeHmacSha256Signature(partes[0], secretoSesion_())), partes[1])) return null;
  try { return JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(partes[0] + '==='.slice((partes[0].length + 3) % 4))).getDataAsString()); } catch (e) { return null; }
}
/** Intentos de clave: 5 errores desde un mismo equipo → 15 min; 40 en total por negocio → 1 hora.
 *  Los equipos que ya entraron siguen funcionando con su pase aunque haya un bloqueo. */
function controlIntentos(negocio, equipo, fallo) {
  const cache = CacheService.getScriptCache();
  const kEq = 'ie_' + negocio + '|' + String(equipo || '-').slice(0, 40), kTot = 'it_' + negocio;
  const nEq = Number(cache.get(kEq) || 0), nTot = Number(cache.get(kTot) || 0);
  if (!fallo) {
    if (nEq >= 5) throw new Error('Demasiados intentos con clave incorrecta. Probá de nuevo en 15 minutos.');
    if (nTot >= 40) throw new Error('Hubo muchos intentos con clave incorrecta en tu cuenta. Probá de nuevo en una hora o escribinos.');
    return;
  }
  cache.put(kEq, String(nEq + 1), 900);
  cache.put(kTot, String(nTot + 1), 3600);
}
/** Mensaje de error para mostrar: los errores internos de Google no se muestran tal cual. */
function mensajeParaUsuario(err) {
  const m = String((err && err.message) || err || '');
  const interno = (err && /^(TypeError|ReferenceError|SyntaxError|RangeError)$/.test(err.name)) ||
    /Exception|Service|is not defined|is not a function|Cannot read|undefined|null|quota|timed out|tiempo de espera/i.test(m);
  if (interno) { console.error(err && err.stack || m); return 'Ocurrió un error en el servidor. Probá de nuevo en un momento.'; }
  return m;
}

/* ═════════════════ BAÚL: datos de cada negocio (Drive, Tiendanube, ARCA, marca) ═════════════════
 * Antes iban en las Propiedades del script, que tienen un límite de ~500 KB por proyecto (con cientos
 * de negocios se llenaban). Ahora van en una hoja oculta de la planilla maestra. Lo que todavía esté en
 * Propiedades se pasa solo a la hoja la primera vez que se lee.
 */
const HOJA_BAUL = 'Baúl (no tocar)';
function hojaBaul_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let h = ss.getSheetByName(HOJA_BAUL);
  if (!h) {
    h = ss.insertSheet(HOJA_BAUL);
    h.getRange(1, 1, 1, 2).setValues([['clave', 'valor']]);
    try { h.getRange('A:B').setNumberFormat('@'); h.hideSheet(); } catch (e) {}
  }
  return h;
}
function filaBaul_(h, k) {
  const n = h.getLastRow();
  if (n < 2) return 0;
  const claves = h.getRange(2, 1, n - 1, 1).getValues();
  for (let i = 0; i < claves.length; i++) if (String(claves[i][0]) === k) return i + 2;
  return 0;
}
function baulLeer(k) {
  const cache = CacheService.getScriptCache(), enCache = cache.get('baul_' + k);
  if (enCache !== null) return enCache === '-' ? null : enCache.slice(1);
  const h = hojaBaul_(), fila = filaBaul_(h, k);
  let v = fila ? String(h.getRange(fila, 2).getValues()[0][0]) : null;
  if (v === null) {
    const p = PropertiesService.getScriptProperties(), viejo = p.getProperty(k);
    if (viejo !== null) { baulGuardar(k, viejo); p.deleteProperty(k); v = viejo; }
  }
  try { cache.put('baul_' + k, v === null ? '-' : '=' + v, 300); } catch (e) {}
  return v;
}
/** Para el ticket de acceso de ARCA (12 h): se guarda en el Baúl, no en las Propiedades del script. */
function almacenBaul_() { return { getProperty: function (k) { return baulLeer(k); }, setProperty: function (k, v) { baulGuardar(k, v); } }; }
function baulGuardar(k, v) {
  const h = hojaBaul_(), fila = filaBaul_(h, k);
  if (v === null || v === undefined) { if (fila) h.deleteRow(fila); }
  else if (fila) h.getRange(fila, 2).setValue(String(v));
  else h.appendRow([k, String(v)]);
  CacheService.getScriptCache().remove('baul_' + k);
}

/* ═════════════ RAPIDEZ: cache de lecturas entre pedidos ═════════════
 * Las respuestas de lectura se guardan unos minutos por negocio. Cualquier cambio hecho desde la app
 * renueva la "versión" del negocio y descarta todo lo guardado. Si alguien edita la planilla a mano,
 * el cambio se ve como mucho en CACHE_LECT_SEG segundos. Valores grandes se parten en pedazos. */
const CACHE_LECT_SEG = 300;
function cacheHash_(t) {
  let a = 0x811c9dc5, b = 0x01000193; t = String(t);
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c, 2246822519) >>> 0; }
  return a.toString(36) + b.toString(36) + t.length.toString(36);
}
function cacheVersion_(ambito) {
  const c = CacheService.getScriptCache(); let v = c.get('ver_' + ambito);
  if (!v) { v = Date.now().toString(36); c.put('ver_' + ambito, v, 21600); }
  return v;
}
function cacheInvalidar_(ambito) {
  try { CacheService.getScriptCache().put('ver_' + ambito, Date.now().toString(36) + Math.random().toString(36).slice(2, 6), 21600); } catch (e) {}
}
function cacheClave_(ambito, partes) { return 'lect_' + cacheHash_(ambito) + '_' + cacheVersion_(ambito) + '_' + cacheHash_(JSON.stringify(partes)); }
function cacheLeer_(clave) {
  try {
    const c = CacheService.getScriptCache(), m = c.get(clave);
    if (m === null || m === undefined) return null;
    if (m.indexOf('partes:') !== 0) return JSON.parse(m);
    let s = '';
    for (let i = 0, n = Number(m.slice(7)); i < n; i++) { const p = c.get(clave + '#' + i); if (p === null || p === undefined) return null; s += p; }
    return JSON.parse(s);
  } catch (e) { return null; }
}
function cacheGuardar_(clave, valor, seg) {
  try {
    const s = JSON.stringify(valor), c = CacheService.getScriptCache(), T = 90000;
    if (s.length <= T) { c.put(clave, s, seg); return; }
    if (s.length > 20 * T) return;   // demasiado grande: no se guarda
    let n = 0;
    for (let i = 0; i < s.length; i += T) c.put(clave + '#' + (n++), s.slice(i, i + T), seg);
    c.put(clave, 'partes:' + n, seg);
  } catch (e) {}
}
