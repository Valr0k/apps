// Animaciones de las landings: las secciones aparecen al bajar (respeta "reducir movimiento")
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const css = document.createElement('style');
  css.textContent = '.anim{opacity:0;transform:translateY(26px);transition:opacity .6s ease,transform .6s cubic-bezier(.2,.7,.2,1)}.anim.visto{opacity:1;transform:none}' +
    '.anim-hijos.visto>*{animation:animEntrar .5s cubic-bezier(.2,.7,.2,1) both}.anim-hijos.visto>*:nth-child(2){animation-delay:.08s}.anim-hijos.visto>*:nth-child(3){animation-delay:.16s}' +
    '.anim-hijos.visto>*:nth-child(4){animation-delay:.24s}.anim-hijos.visto>*:nth-child(5){animation-delay:.32s}.anim-hijos.visto>*:nth-child(6){animation-delay:.4s}' +
    '@keyframes animEntrar{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}';
  document.head.appendChild(css);
  const secciones = Array.from(document.querySelectorAll('section')).slice(1);
  secciones.forEach(s => {
    const w = s.querySelector('.w') || s; w.classList.add('anim');
    s.querySelectorAll('.func, .dolor, .galeria, table tbody').forEach(g => g.classList.add('anim-hijos', 'anim'));
  });
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visto'); io.unobserve(e.target); } }), { threshold: .1 });
  document.querySelectorAll('.anim').forEach(el => io.observe(el));
})();
