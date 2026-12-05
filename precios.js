// Muestra los precios de config.js en los elementos marcados con data-precio="app",
// con el equivalente aproximado en pesos (dólar oficial del día, de dolarapi.com; si no responde, DOLAR_REFERENCIA).
(function () {
  if (typeof PRECIOS_PUBLICOS !== 'object') return;
  const us = n => 'US$ ' + (Math.round(n * 100) / 100).toLocaleString('es-AR');
  let dolar = typeof DOLAR_REFERENCIA === 'number' ? DOLAR_REFERENCIA : 0;
  const ars = n => dolar ? '≈ $' + (Math.round(n * dolar / 500) * 500).toLocaleString('es-AR') : '';
  const conPesos = n => us(n) + (dolar ? ' <small class="ars">(' + ars(n) + ')</small>' : '');
  function pintar() {
    document.querySelectorAll('[data-precio]').forEach(el => {
      const p = PRECIOS_PUBLICOS[el.dataset.precio]; if (!p) return;
      const modo = el.dataset.modo || 'linea';
      if (modo === 'desde') el.innerHTML = 'Desde ' + conPesos(p.mensual) + ' por mes';
      else if (modo === 'fila') {
        const ah = (meses, total) => { const a = p.mensual * meses - total; return a > 0 ? '<small>Ahorrás ' + us(a) + '</small>' : ''; };
        el.innerHTML = (el.dataset.nombre ? '<th scope="row">' + el.dataset.nombre + '</th>' : '') + '<td>' + us(p.mensual) + '<small>por mes' + (dolar ? ' · ' + ars(p.mensual) : '') + '</small></td><td>' + us(p.trimestral) + '<small>cada 3 meses</small>' + ah(3, p.trimestral) +
          '</td><td>' + us(p.anual) + '<small>por año</small>' + (Math.abs(p.anual - p.mensual * 10) < 0.01 ? '<small>2 meses gratis</small>' : ah(12, p.anual)) + '</td>';
      } else el.innerHTML = 'Después de la prueba: ' + conPesos(p.mensual) + ' por mes, ' + us(p.trimestral) + ' cada 3 meses o ' + us(p.anual) + ' por año.';
      el.hidden = false;
    });
  }
  pintar();
  try {
    const ctrl = new AbortController(); setTimeout(() => ctrl.abort(), 4000);
    fetch('https://dolarapi.com/v1/dolares/oficial', { signal: ctrl.signal }).then(r => r.json()).then(d => {
      const v = Number(d && d.venta); if (v > 100 && v < 100000) { dolar = v; pintar(); }
    }).catch(() => {});
  } catch (e) {}
})();

// Clics que nos interesa medir (ver la demo, abrir WhatsApp): data-evento="nombre"
document.addEventListener('click', e => {
  const a = e.target.closest('[data-evento]');
  if (a && window.gtag) gtag('event', a.dataset.evento, { pagina: location.pathname });
});
