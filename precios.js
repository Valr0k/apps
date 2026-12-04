// Muestra los precios de config.js en los elementos marcados con data-precio="app"
(function () {
  if (typeof PRECIOS_PUBLICOS !== 'object') return;
  const us = n => 'US$ ' + (Math.round(n * 100) / 100).toLocaleString('es-AR');
  document.querySelectorAll('[data-precio]').forEach(el => {
    const p = PRECIOS_PUBLICOS[el.dataset.precio]; if (!p) return;
    const modo = el.dataset.modo || 'linea';
    if (modo === 'desde') el.textContent = 'Desde ' + us(p.mensual) + ' por mes';
    else if (modo === 'fila') {
      const ah = (meses, total) => { const a = p.mensual * meses - total; return a > 0 ? '<small>Ahorrás ' + us(a) + '</small>' : ''; };
      el.innerHTML = (el.dataset.nombre ? '<th scope="row">' + el.dataset.nombre + '</th>' : '') + '<td>' + us(p.mensual) + '<small>por mes</small></td><td>' + us(p.trimestral) + '<small>cada 3 meses</small>' + ah(3, p.trimestral) +
        '</td><td>' + us(p.anual) + '<small>por año</small>' + (Math.abs(p.anual - p.mensual * 10) < 0.01 ? '<small>2 meses gratis</small>' : ah(12, p.anual)) + '</td>';
    } else el.textContent = 'Después de la prueba: ' + us(p.mensual) + ' por mes, ' + us(p.trimestral) + ' cada 3 meses o ' + us(p.anual) + ' por año.';
    el.hidden = false;
  });
})();
