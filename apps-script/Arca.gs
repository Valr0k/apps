/**
 * FACTURA ELECTRÓNICA ARCA (ex AFIP) — WSAA + WSFEv1, gratis y sin intermediarios.
 * ------------------------------------------------------------------------------
 * Archivo común: se agrega igual en los proyectos de Kioscos e Indumentaria.
 *
 * Cada negocio (cliente) tiene su propio certificado de ARCA:
 *   1. En la app genera la clave y el pedido de certificado (.csr) desde el navegador.
 *   2. Lo sube en ARCA › Administración de certificados digitales y baja el .crt.
 *   3. Autoriza el servicio "Facturación electrónica" (wsfe) para ese certificado.
 *   4. Pega el .crt en la app. Desde ahí la app emite facturas C (monotributo) o B (resp. inscripto).
 *
 * conf = { cuit, cert (PEM), clave (PEM PKCS#8), puntoVenta, tipo: 'C'|'B', produccion: bool,
 *          razonSocial, condicionIva, inicioActividades, domicilio }
 * store = objeto con getProperty/setProperty para guardar el ticket de acceso (dura 12 h).
 */

const ARCA = {
  WSAA: { prueba: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms', produccion: 'https://wsaa.afip.gov.ar/ws/services/LoginCms' },
  WSFE: { prueba: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx', produccion: 'https://servicios1.afip.gov.ar/wsfev1/service.asmx' },
  TIPOS: { A: 1, B: 6, C: 11, NC_A: 3, NC_B: 8, NC_C: 13 },
  OID: { data: '1.2.840.113549.1.7.1', signedData: '1.2.840.113549.1.7.2', sha256: '2.16.840.1.101.3.4.2.1', rsa: '1.2.840.113549.1.1.1',
    contentType: '1.2.840.113549.1.9.3', messageDigest: '1.2.840.113549.1.9.4', signingTime: '1.2.840.113549.1.9.5' }
};

/* ───────────── ASN.1 DER mínimo (bytes sin signo 0..255) ───────────── */
function asnLargo_(n) {
  if (n < 128) return [n];
  const b = []; while (n > 0) { b.unshift(n & 255); n = Math.floor(n / 256); }
  return [128 | b.length].concat(b);
}
function asn_(tag, contenido) { return [tag].concat(asnLargo_(contenido.length), contenido); }
function asnSeq_() { return asn_(0x30, [].concat.apply([], arguments)); }
function asnSet_(items) { return asn_(0x31, [].concat.apply([], items)); }
function asnCtx_(n, contenido) { return asn_(0xA0 + n, contenido); }
function asnInt_(n) { return asn_(0x02, [n]); }
function asnOctetos_(b) { return asn_(0x04, b); }
function asnNull_() { return [0x05, 0x00]; }
function asnOid_(oid) {
  const p = oid.split('.').map(Number), out = [40 * p[0] + p[1]];
  p.slice(2).forEach(v => { const b = [v & 127]; v = Math.floor(v / 128); while (v > 0) { b.unshift(128 | (v & 127)); v = Math.floor(v / 128); } out.push.apply(out, b); });
  return asn_(0x06, out);
}
function asnUtcTime_(d) {
  const s = Utilities.formatDate(d, 'UTC', 'yyMMddHHmmss') + 'Z';
  return asn_(0x17, s.split('').map(c => c.charCodeAt(0)));
}
/** Lee un elemento DER: { tag, inicio (del contenido), fin, total (incluye cabecera) } */
function asnLeer_(b, i) {
  const tag = b[i]; let largo = b[i + 1], j = i + 2;
  if (largo & 128) { const n = largo & 127; largo = 0; for (let k = 0; k < n; k++) largo = largo * 256 + b[j + k]; j += n; }
  return { tag: tag, cab: i, inicio: j, fin: j + largo };
}
function asnHijos_(b, el) {
  const out = []; let i = el.inicio;
  while (i < el.fin) { const h = asnLeer_(b, i); out.push(h); i = h.fin; }
  return out;
}

/* ───────────── utilidades de bytes ───────────── */
function sinSigno_(b) { return b.map(x => x < 0 ? x + 256 : x); }
function conSigno_(b) { return b.map(x => x > 127 ? x - 256 : x); }
function pemABytes_(pem) {
  const cuerpo = String(pem || '').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  if (!cuerpo) throw new Error('Falta el certificado o la clave');
  return sinSigno_(Utilities.base64Decode(cuerpo));
}
function bytesAPem_(b, titulo) {
  const b64 = Utilities.base64Encode(conSigno_(b)).replace(/(.{64})/g, '$1\n');
  return '-----BEGIN ' + titulo + '-----\n' + b64.trim() + '\n-----END ' + titulo + '-----\n';
}
/** Clave en PKCS#1 ("BEGIN RSA PRIVATE KEY", la que hace openssl viejo) → PKCS#8, que es lo que usa Apps Script */
function clavePkcs8_(pem) {
  if (/BEGIN PRIVATE KEY/.test(pem)) return pem;
  if (!/BEGIN RSA PRIVATE KEY/.test(pem)) throw new Error('La clave privada no tiene un formato válido');
  const pkcs1 = pemABytes_(pem);
  return bytesAPem_(asnSeq_(asnInt_(0), asnSeq_(asnOid_(ARCA.OID.rsa), asnNull_()), asnOctetos_(pkcs1)), 'PRIVATE KEY');
}

/** Datos del certificado que necesita la firma: emisor (DER tal cual), número de serie, vencimiento y CUIT */
function leerCertificado_(pem) {
  const b = pemABytes_(pem);
  const cert = asnLeer_(b, 0), partes = asnHijos_(b, cert), tbs = asnHijos_(b, partes[0]);
  let k = 0; if (tbs[0].tag === 0xA0) k = 1;          // [0] version
  const serie = b.slice(tbs[k].cab, tbs[k].fin), emisor = b.slice(tbs[k + 2].cab, tbs[k + 2].fin);
  const validez = asnHijos_(b, tbs[k + 3]).map(t => String.fromCharCode.apply(null, b.slice(t.inicio, t.fin)));
  const sujeto = String.fromCharCode.apply(null, b.slice(tbs[k + 4].inicio, tbs[k + 4].fin));
  const cuit = (sujeto.match(/CUIT\s?(\d{11})/) || [])[1] || '';
  const fecha = t => { const s = t.length === 13 ? (Number(t.slice(0, 2)) < 50 ? '20' : '19') + t : t; return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8); };
  // Módulo RSA de la clave pública (para controlar que el certificado sea de esta clave)
  const spki = tbs[k + 5], bits = asnHijos_(b, spki)[1];
  const rsa = asnLeer_(b, bits.inicio + 1), modulo = asnHijos_(b, rsa)[0];
  const n = b.slice(modulo.inicio, modulo.fin); while (n[0] === 0) n.shift();
  return { der: b, serie: serie, emisor: emisor, desde: fecha(validez[0]), hasta: fecha(validez[1]), cuit: cuit, modulo: n.join(',') };
}

/**
 * Firma RSA PKCS#1 v1.5 con SHA-256 hecha en JavaScript (BigInt).
 * Utilities.computeRsaSignature no firma bien bytes arbitrarios (solo texto), y la firma CMS es binaria.
 */
function moduloClave_(pkcs8Pem) {
  const b = pemABytes_(clavePkcs8_(pkcs8Pem)), info = asnHijos_(b, asnLeer_(b, 0));
  const n = asnHijos_(b, asnLeer_(b, info[2].inicio))[1], m = b.slice(n.inicio, n.fin); while (m[0] === 0) m.shift();
  return m.join(',');
}
function rsaFirmarSha256_(bytes, pkcs8Pem) {
  const b = pemABytes_(pkcs8Pem);
  const info = asnHijos_(b, asnLeer_(b, 0));                  // PrivateKeyInfo
  const rsa = asnLeer_(b, info[2].inicio);                    // RSAPrivateKey dentro del OCTET STRING
  const c = asnHijos_(b, rsa).map(el => b.slice(el.inicio, el.fin));
  const big = a => BigInt('0x' + (a.map(x => ('0' + x.toString(16)).slice(-2)).join('') || '0'));
  const n = big(c[1]), p = big(c[4]), q = big(c[5]), dp = big(c[6]), dq = big(c[7]), qinv = big(c[8]);
  const k = Math.ceil(n.toString(16).length / 2);
  const hash = sinSigno_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, conSigno_(bytes)));
  const T = [0x30, 0x31, 0x30, 0x0d, 0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01, 0x05, 0x00, 0x04, 0x20].concat(hash);
  const em = [0x00, 0x01]; for (let i = 0; i < k - T.length - 3; i++) em.push(0xff); em.push(0x00); em.push.apply(em, T);
  const m = big(em);
  const CERO = BigInt(0), UNO = BigInt(1);   // sin literales 1n: el editor de Apps Script no los acepta
  const potencia = (base, exp, mod) => { let r = UNO; base %= mod; while (exp > CERO) { if ((exp & UNO) === UNO) r = r * base % mod; base = base * base % mod; exp >>= UNO; } return r; };
  const m1 = potencia(m, dp, p), m2 = potencia(m, dq, q);
  let h = (qinv * ((m1 - m2) % p + p)) % p;
  const s = m2 + h * q;
  let hex = s.toString(16); while (hex.length < k * 2) hex = '0' + hex;
  const out = []; for (let i = 0; i < hex.length; i += 2) out.push(parseInt(hex.substr(i, 2), 16));
  return out;
}

/** Firma CMS (PKCS#7 SignedData con el contenido adentro) del ticket de pedido de acceso, con SHA-256 */
function firmarCms_(textoTra, certPem, clavePem) {
  const c = leerCertificado_(certPem);
  const contenido = Utilities.newBlob(textoTra).getBytes().map(x => x < 0 ? x + 256 : x);
  const digest = sinSigno_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, conSigno_(contenido)));
  const algSha = asnSeq_(asnOid_(ARCA.OID.sha256), asnNull_());
  const atributos = [
    asnSeq_(asnOid_(ARCA.OID.contentType), asnSet_([asnOid_(ARCA.OID.data)])),
    asnSeq_(asnOid_(ARCA.OID.signingTime), asnSet_([asnUtcTime_(new Date())])),
    asnSeq_(asnOid_(ARCA.OID.messageDigest), asnSet_([asnOctetos_(digest)]))
  ];
  const setAtributos = asnSet_(atributos);                         // se firma como SET (0x31)…
  const firma = rsaFirmarSha256_(setAtributos, clavePkcs8_(clavePem));
  const signerInfo = asnSeq_(asnInt_(1), asnSeq_(c.emisor, c.serie), algSha,
    [0xA0].concat(setAtributos.slice(1)),   // …y va como [0] IMPLICIT
    asnSeq_(asnOid_(ARCA.OID.rsa), asnNull_()), asnOctetos_(firma));
  const signedData = asnSeq_(asnInt_(1), asnSet_([algSha]),
    asnSeq_(asnOid_(ARCA.OID.data), asnCtx_(0, asnOctetos_(contenido))),
    asnCtx_(0, c.der), asnSet_([signerInfo]));
  return Utilities.base64Encode(conSigno_(asnSeq_(asnOid_(ARCA.OID.signedData), asnCtx_(0, signedData))));
}

/* ───────────── WSAA: ticket de acceso (token + sign, dura 12 h) ───────────── */
function arcaAcceso_(conf, store) {
  const ambiente = conf.produccion ? 'produccion' : 'prueba', clave = 'arca_ta_' + ambiente + '_' + conf.cuit;
  try {
    const g = JSON.parse(store.getProperty(clave) || 'null');
    if (g && g.vence > Date.now() + 10 * 60 * 1000) return g;
  } catch (e) {}
  const ahora = new Date(), zona = 'America/Argentina/Buenos_Aires';
  const f = d => Utilities.formatDate(d, zona, "yyyy-MM-dd'T'HH:mm:ssXXX");
  const tra = '<?xml version="1.0" encoding="UTF-8"?><loginTicketRequest version="1.0"><header><uniqueId>' + Math.floor(ahora.getTime() / 1000) +
    '</uniqueId><generationTime>' + f(new Date(ahora.getTime() - 600000)) + '</generationTime><expirationTime>' + f(new Date(ahora.getTime() + 600000)) +
    '</expirationTime></header><service>wsfe</service></loginTicketRequest>';
  const cms = firmarCms_(tra, conf.cert, conf.clave);
  const soap = '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:wsaa="http://wsaa.view.sua.dvadac.desein.afip.gov"><soapenv:Header/><soapenv:Body><wsaa:loginCms><wsaa:in0>' +
    cms + '</wsaa:in0></wsaa:loginCms></soapenv:Body></soapenv:Envelope>';
  const r = UrlFetchApp.fetch(ARCA.WSAA[ambiente], { method: 'post', contentType: 'text/xml; charset=utf-8', headers: { SOAPAction: '' }, payload: soap, muteHttpExceptions: true });
  const txt = r.getContentText();
  if (r.getResponseCode() !== 200) {
    const falla = (txt.match(/<faultstring>([\s\S]*?)<\/faultstring>/) || [])[1] || txt.slice(0, 200);
    if (/alreadyAuthenticated|ya posee un TA valido/i.test(falla)) throw new Error('ARCA ya entregó un acceso hace menos de 12 horas y no quedó guardado. Esperá unos minutos y probá de nuevo.');
    if (/notAuthorized|no autorizado|Computador no autorizado/i.test(falla)) throw new Error('El certificado no tiene autorizado el servicio de Facturación electrónica (wsfe). Hacé la relación en ARCA › Administrador de relaciones.');
    throw new Error('ARCA rechazó el acceso: ' + falla);
  }
  const ret = txt.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const ta = { token: (ret.match(/<token>([\s\S]*?)<\/token>/) || [])[1], sign: (ret.match(/<sign>([\s\S]*?)<\/sign>/) || [])[1],
    vence: new Date((ret.match(/<expirationTime>([\s\S]*?)<\/expirationTime>/) || [])[1]).getTime() };
  if (!ta.token || !ta.sign) throw new Error('ARCA no devolvió el acceso');
  store.setProperty(clave, JSON.stringify(ta));
  return ta;
}

/* ───────────── WSFEv1 ───────────── */
function wsfe_(conf, store, metodo, cuerpo) {
  const ta = arcaAcceso_(conf, store);
  const auth = '<ar:Auth><ar:Token>' + ta.token + '</ar:Token><ar:Sign>' + ta.sign + '</ar:Sign><ar:Cuit>' + conf.cuit + '</ar:Cuit></ar:Auth>';
  const soap = '<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="http://ar.gov.afip.dif.FEV1/"><soapenv:Header/><soapenv:Body><ar:' +
    metodo + '>' + auth + (cuerpo || '') + '</ar:' + metodo + '></soapenv:Body></soapenv:Envelope>';
  const r = UrlFetchApp.fetch(ARCA.WSFE[conf.produccion ? 'produccion' : 'prueba'], { method: 'post', contentType: 'text/xml; charset=utf-8',
    headers: { SOAPAction: 'http://ar.gov.afip.dif.FEV1/' + metodo }, payload: soap, muteHttpExceptions: true });
  const txt = r.getContentText();
  if (r.getResponseCode() !== 200) throw new Error('ARCA (' + metodo + '): ' + ((txt.match(/<faultstring>([\s\S]*?)<\/faultstring>/) || [])[1] || r.getResponseCode()));
  const errores = [], re = /<Err>\s*<Code>(\d+)<\/Code>\s*<Msg>([\s\S]*?)<\/Msg>\s*<\/Err>/g; let m;
  while ((m = re.exec(txt))) errores.push(m[1] + ': ' + m[2]);
  return { xml: txt, errores: errores };
}
function xmlValor_(xml, tag) { const m = xml.match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>')); return m ? m[1] : ''; }

/** Prueba la conexión: servidores arriba, acceso con el certificado y último comprobante del punto de venta */
function arcaProbar(conf, store) {
  const tipo = ARCA.TIPOS[conf.tipo || 'C'];
  const r = wsfe_(conf, store, 'FECompUltimoAutorizado', '<ar:PtoVta>' + Number(conf.puntoVenta) + '</ar:PtoVta><ar:CbteTipo>' + tipo + '</ar:CbteTipo>');
  if (r.errores.length) throw new Error(r.errores.join(' · '));
  return { ok: true, ultimo: Number(xmlValor_(r.xml, 'CbteNro')) || 0, ambiente: conf.produccion ? 'Producción' : 'Homologación (pruebas)' };
}

/**
 * Emite una factura a consumidor final (o con documento) y devuelve el CAE.
 * venta = { total, fecha 'yyyy-MM-dd', docTipo (99 consumidor final, 96 DNI, 80 CUIT), docNro, condicionReceptor (5 = consumidor final) }
 */
function arcaFacturar(conf, store, venta) {
  const tipoLetra = conf.tipo === 'B' ? 'B' : 'C', pv = Number(conf.puntoVenta);
  const asoc = venta.asociado || null;   // nota de crédito: { tipo, puntoVenta, numero, fecha } de la factura que anula
  const tipo = asoc ? ARCA.TIPOS['NC_' + tipoLetra] : ARCA.TIPOS[tipoLetra];
  if (!(pv > 0)) throw new Error('Falta el punto de venta');
  const total = Math.round(Number(venta.total) * 100) / 100;
  if (!(total > 0)) throw new Error('El total tiene que ser mayor a 0');
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const u = wsfe_(conf, store, 'FECompUltimoAutorizado', '<ar:PtoVta>' + pv + '</ar:PtoVta><ar:CbteTipo>' + tipo + '</ar:CbteTipo>');
    if (u.errores.length) throw new Error(u.errores.join(' · '));
    const numero = (Number(xmlValor_(u.xml, 'CbteNro')) || 0) + 1;
    const fecha = String(venta.fecha || Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd')).replace(/-/g, '');
    const docTipo = Number(venta.docTipo) || 99, docNro = docTipo === 99 ? 0 : String(venta.docNro || '').replace(/\D/g, '');
    let neto = total, iva = 0, ivaXml = '';
    if (tipoLetra === 'B') {   // precios con IVA incluido (21 %)
      neto = Math.round(total / 1.21 * 100) / 100; iva = Math.round((total - neto) * 100) / 100;
      ivaXml = '<ar:Iva><ar:AlicIva><ar:Id>5</ar:Id><ar:BaseImp>' + neto.toFixed(2) + '</ar:BaseImp><ar:Importe>' + iva.toFixed(2) + '</ar:Importe></ar:AlicIva></ar:Iva>';
    }
    const det = '<ar:FeCAEReq><ar:FeCabReq><ar:CantReg>1</ar:CantReg><ar:PtoVta>' + pv + '</ar:PtoVta><ar:CbteTipo>' + tipo + '</ar:CbteTipo></ar:FeCabReq><ar:FeDetReq><ar:FECAEDetRequest>' +
      '<ar:Concepto>1</ar:Concepto><ar:DocTipo>' + docTipo + '</ar:DocTipo><ar:DocNro>' + docNro + '</ar:DocNro><ar:CbteDesde>' + numero + '</ar:CbteDesde><ar:CbteHasta>' + numero +
      '</ar:CbteHasta><ar:CbteFch>' + fecha + '</ar:CbteFch><ar:ImpTotal>' + total.toFixed(2) + '</ar:ImpTotal><ar:ImpTotConc>0</ar:ImpTotConc><ar:ImpNeto>' + neto.toFixed(2) +
      '</ar:ImpNeto><ar:ImpOpEx>0</ar:ImpOpEx><ar:ImpTrib>0</ar:ImpTrib><ar:ImpIVA>' + iva.toFixed(2) + '</ar:ImpIVA><ar:MonId>PES</ar:MonId><ar:MonCotiz>1</ar:MonCotiz>' +
      '<ar:CondicionIVAReceptorId>' + (Number(venta.condicionReceptor) || 5) + '</ar:CondicionIVAReceptorId>' +
      (asoc ? '<ar:CbtesAsoc><ar:CbteAsoc><ar:Tipo>' + Number(asoc.tipo) + '</ar:Tipo><ar:PtoVta>' + Number(asoc.puntoVenta) + '</ar:PtoVta><ar:Nro>' + Number(asoc.numero) +
        '</ar:Nro><ar:Cuit>' + conf.cuit + '</ar:Cuit><ar:CbteFch>' + String(asoc.fecha).replace(/-/g, '') + '</ar:CbteFch></ar:CbteAsoc></ar:CbtesAsoc>' : '') + ivaXml +
      '</ar:FECAEDetRequest></ar:FeDetReq></ar:FeCAEReq>';
    const r = wsfe_(conf, store, 'FECAESolicitar', det);
    const resultado = xmlValor_(r.xml, 'Resultado'), cae = xmlValor_(r.xml, 'CAE');
    const obs = []; const re = /<Obs>\s*<Code>(\d+)<\/Code>\s*<Msg>([\s\S]*?)<\/Msg>\s*<\/Obs>/g; let m;
    while ((m = re.exec(r.xml))) obs.push(m[1] + ': ' + m[2]);
    if (resultado !== 'A' || !cae) throw new Error('ARCA rechazó la factura: ' + (r.errores.concat(obs).join(' · ') || resultado));
    const venceCae = xmlValor_(r.xml, 'CAEFchVto');
    const qr = { ver: 1, fecha: fecha.slice(0, 4) + '-' + fecha.slice(4, 6) + '-' + fecha.slice(6), cuit: Number(conf.cuit), ptoVta: pv, tipoCmp: tipo, nroCmp: numero,
      importe: total, moneda: 'PES', ctz: 1, tipoDocRec: docTipo, nroDocRec: Number(docNro) || 0, tipoCodAut: 'E', codAut: Number(cae) };
    return { letra: asoc ? 'NC ' + tipoLetra : tipoLetra, tipo: tipo, puntoVenta: pv, numero: numero, cae: cae, venceCae: venceCae.slice(0, 4) + '-' + venceCae.slice(4, 6) + '-' + venceCae.slice(6),
      fecha: qr.fecha, total: total, neto: neto, iva: iva, docTipo: docTipo, docNro: String(docNro), observaciones: obs,
      qr: 'https://www.arca.gob.ar/fe/qr/?p=' + Utilities.base64Encode(JSON.stringify(qr)) };
  } finally { lock.releaseLock(); }
}

/** Valida lo que manda el navegador al configurar ARCA (no se confía en el certificado sin leerlo) */
function arcaValidarConf(d, anterior) {
  anterior = anterior || {};
  const conf = {
    cuit: String(d.cuit || anterior.cuit || '').replace(/\D/g, ''), razonSocial: String(d.razonSocial || anterior.razonSocial || '').trim().slice(0, 80),
    domicilio: String(d.domicilio || anterior.domicilio || '').trim().slice(0, 120), condicionIva: d.tipo === 'B' ? 'Responsable inscripto' : 'Monotributo',
    inicioActividades: String(d.inicioActividades || anterior.inicioActividades || '').slice(0, 10),
    tipo: d.tipo === 'B' ? 'B' : 'C', puntoVenta: Math.max(1, Math.round(Number(d.puntoVenta || anterior.puntoVenta) || 1)),
    produccion: d.produccion === undefined ? !!anterior.produccion : !!d.produccion,
    clave: d.clave || anterior.clave || '', cert: d.cert || anterior.cert || '', automatica: d.automatica === undefined ? !!anterior.automatica : !!d.automatica
  };
  if (!/^\d{11}$/.test(conf.cuit)) throw new Error('El CUIT tiene que tener 11 números');
  if (conf.cert) {
    const c = leerCertificado_(conf.cert);
    if (c.cuit && c.cuit !== conf.cuit) throw new Error('El certificado es del CUIT ' + c.cuit + ', no del ' + conf.cuit);
    conf.certVence = c.hasta;
    if (conf.clave && c.modulo !== moduloClave_(conf.clave)) throw new Error('Ese certificado no corresponde al último pedido que generaste. Bajá de ARCA el certificado del pedido nuevo.');
  }
  return conf;
}
/** Lo que puede ver el navegador (nunca la clave privada) */
function arcaConfPublica(conf) {
  if (!conf || !conf.cuit) return { configurada: false };
  return { configurada: !!(conf.cert && conf.clave), tieneClave: !!conf.clave, tieneCert: !!conf.cert, cuit: conf.cuit, razonSocial: conf.razonSocial, domicilio: conf.domicilio,
    tipo: conf.tipo, puntoVenta: conf.puntoVenta, produccion: conf.produccion, certVence: conf.certVence || '', inicioActividades: conf.inicioActividades, automatica: !!conf.automatica };
}
