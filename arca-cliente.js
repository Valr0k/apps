/* Factura electrónica ARCA — parte del navegador (compartida por Kioscos e Indumentaria).
 *  - ArcaCliente.generarPedido({ cuit, razonSocial }) → { clavePem, csrPem }: crea la clave privada y el
 *    pedido de certificado (.csr) con la criptografía del navegador. La clave nunca se muestra.
 *  - ArcaCliente.imprimir(factura, negocio): abre el comprobante listo para imprimir o guardar en PDF, con el QR de ARCA.
 */
(function () {
  const QR_LIB = '/vendor/qrcode-generator-1.4.4.js';
  const largo = n => { if (n < 128) return [n]; const b = []; while (n > 0) { b.unshift(n & 255); n = Math.floor(n / 256); } return [128 | b.length].concat(b); };
  const tlv = (t, c) => [t].concat(largo(c.length), c);
  const seq = (...p) => tlv(0x30, [].concat(...p));
  const set = (...p) => tlv(0x31, [].concat(...p));
  const oid = s => { const p = s.split('.').map(Number), o = [40 * p[0] + p[1]]; p.slice(2).forEach(v => { const b = [v & 127]; v = Math.floor(v / 128); while (v > 0) { b.unshift(128 | (v & 127)); v = Math.floor(v / 128); } o.push(...b); }); return tlv(0x06, o); };
  const utf8 = s => tlv(0x0c, Array.from(new TextEncoder().encode(s)));
  const printable = s => tlv(0x13, Array.from(s).map(c => c.charCodeAt(0)));
  const pem = (bytes, titulo) => '-----BEGIN ' + titulo + '-----\n' + btoa(String.fromCharCode(...bytes)).replace(/(.{64})/g, '$1\n').trim() + '\n-----END ' + titulo + '-----\n';
  const limpiar = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 .,&-]/g, '').trim().slice(0, 60) || 'Negocio';

  async function generarPedido(d) {
    const cuit = String(d.cuit || '').replace(/\D/g, '');
    if (!/^\d{11}$/.test(cuit)) throw new Error('El CUIT tiene que tener 11 números');
    if (!window.crypto || !crypto.subtle) throw new Error('Este navegador no permite generar el certificado. Probá con Chrome actualizado.');
    const par = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const spki = Array.from(new Uint8Array(await crypto.subtle.exportKey('spki', par.publicKey)));
    const pkcs8 = Array.from(new Uint8Array(await crypto.subtle.exportKey('pkcs8', par.privateKey)));
    const sujeto = seq(
      set(seq(oid('2.5.4.6'), printable('AR'))),
      set(seq(oid('2.5.4.10'), utf8(limpiar(d.razonSocial)))),
      set(seq(oid('2.5.4.3'), utf8('tuappdenegocio' + cuit.slice(-4)))),
      set(seq(oid('2.5.4.5'), printable('CUIT ' + cuit))));
    const info = seq(tlv(0x02, [0]), sujeto, spki, [0xA0, 0x00]);
    const firma = Array.from(new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', par.privateKey, new Uint8Array(info))));
    const csr = seq(info, seq(oid('1.2.840.113549.1.1.11'), [0x05, 0x00]), tlv(0x03, [0].concat(firma)));
    return { clavePem: pem(pkcs8, 'PRIVATE KEY'), csrPem: pem(csr, 'CERTIFICATE REQUEST'), alias: 'tuappdenegocio' + cuit.slice(-4) };
  }

  function descargar(nombre, texto) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: 'application/pkcs10' }));
    a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function cargarQr() {
    if (window.qrcode) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = QR_LIB; s.onload = ok; s.onerror = mal; document.head.appendChild(s); });
  }

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const plata = n => '$ ' + Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fecha = f => f ? String(f).slice(8, 10) + '/' + String(f).slice(5, 7) + '/' + String(f).slice(0, 4) : '';
  const DOCS = { 80: 'CUIT', 86: 'CUIL', 96: 'DNI', 99: 'Consumidor final' };

  /** factura: lo que devuelve arcaFacturar + items [{producto, cantidad, precio}]; emisor: { razonSocial, cuit, domicilio, condicionIva, inicioActividades, nombre } */
  async function imprimir(factura, emisor) {
    const v = window.open('', '_blank', 'width=420,height=720');
    if (!v) throw new Error('El navegador bloqueó la ventana: permití las ventanas emergentes para imprimir la factura.');
    let qrSvg = '';
    try { await cargarQr(); const q = qrcode(0, 'M'); q.addData(factura.qr); q.make(); qrSvg = q.createSvgTag({ cellSize: 3, margin: 0 }); } catch (e) {}
    const pv = String(factura.puntoVenta).padStart(5, '0'), nro = String(factura.numero).padStart(8, '0');
    const esNC = /^NC/.test(factura.letra), letra = String(factura.letra).replace(/^NC\s*/, ''), nombreCbte = esNC ? 'NOTA DE CRÉDITO' : 'FACTURA';
    const items = (factura.items || []).map(i => `<tr><td>${esc(i.cantidad)} × ${esc(i.producto)}</td><td class="r">${plata(i.cantidad * i.precio)}</td></tr>`).join('');
    v.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${nombreCbte} ${letra} ${pv}-${nro}</title>
<style>body{font:13px/1.4 system-ui,Arial;margin:0;padding:16px;color:#000;max-width:340px}h1{font-size:16px;margin:0}.letra{float:right;border:2px solid #000;font:800 26px system-ui;padding:2px 10px;margin-left:8px}
.m{color:#333;font-size:12px}hr{border:0;border-top:1px dashed #000;margin:10px 0}table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}.r{text-align:right;white-space:nowrap}
.tot{font:800 18px system-ui}.qr{display:flex;gap:10px;align-items:center;margin-top:10px}.qr svg{width:110px;height:110px}.no{margin-top:16px}@media print{.no{display:none}body{padding:0}}</style></head><body>
<div class="letra">${esc(letra)}</div><h1>${esc(emisor.razonSocial || emisor.nombre)}</h1>
<div class="m">${esc(emisor.nombre && emisor.nombre !== emisor.razonSocial ? emisor.nombre + ' · ' : '')}CUIT ${esc(emisor.cuit)}<br>${esc(emisor.domicilio || '')}<br>${esc(emisor.condicionIva || '')}${emisor.inicioActividades ? ' · Inicio de actividades ' + esc(fecha(emisor.inicioActividades)) : ''}</div>
<hr><b>${nombreCbte} ${esc(letra)}</b> · Cód. ${String(factura.tipo).padStart(3, '0')}<br>N° ${pv}-${nro} · Fecha ${esc(fecha(factura.fecha))}<br>
<span class="m">Cliente: ${esc(DOCS[factura.docTipo] || 'Doc.')}${factura.docTipo !== 99 ? ' ' + esc(factura.docNro) : ''}${factura.nombreCliente ? ' · ' + esc(factura.nombreCliente) : ''}</span>
<hr><table>${items || `<tr><td>Venta</td><td class="r">${plata(factura.total)}</td></tr>`}</table><hr>
${letra === 'B' ? `<table><tr><td>Subtotal sin IVA</td><td class="r">${plata(factura.neto)}</td></tr><tr><td>IVA 21%</td><td class="r">${plata(factura.iva)}</td></tr></table>` : ''}
<table><tr><td class="tot">TOTAL</td><td class="r tot">${plata(factura.total)}</td></tr></table>
${letra === 'B' ? '<p class="m">Régimen de Transparencia Fiscal al Consumidor (Ley 27.743): IVA contenido ' + plata(factura.iva) + '</p>' : ''}
${factura.leyenda ? '<p class="m"><b>' + esc(factura.leyenda) + '</b></p>' : ''}
<div class="qr">${qrSvg}<div class="m"><b>CAE</b> ${esc(factura.cae)}<br>Vence ${esc(fecha(factura.venceCae))}<br>Comprobante autorizado por ARCA</div></div>
<div class="no"><button onclick="print()" style="font:700 15px system-ui;padding:10px 16px">Imprimir o guardar PDF</button></div>
</body></html>`);
    v.document.close();
  }

  window.ArcaCliente = { generarPedido, descargar, imprimir };
})();
