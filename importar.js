/* Importar datos desde Excel (.xlsx/.xls), LibreOffice (.ods) o CSV.
 * Uso:
 *   Importador.abrir({
 *     titulo: 'Importar productos',
 *     campos: [{ clave: 'nombre', nombre: 'Producto', requerido: true, alias: ['descripcion', 'articulo'] }, ...],
 *     modos: [{ valor: 'sumar', texto: '...' }, ...],          // opcional
 *     plantilla: 'productos.csv',                               // opcional: nombre del archivo de ejemplo
 *     alConfirmar: async (filas, modo) => ({ creados, actualizados, omitidos, errores })
 *   });
 * Lee el archivo en el navegador (no se sube a ningún lado), reconoce solas las columnas por su título
 * y deja corregir a mano qué columna va en cada dato.
 */
(function () {
  const XLSX_URL = '/vendor/xlsx-0.20.3.full.min.js';
  let estilos = false;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  function cargarXlsx() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = XLSX_URL; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar el lector de Excel. Revisá la conexión.')); document.head.appendChild(s); });
  }
  function ponerEstilos() {
    if (estilos) return; estilos = true;
    const st = document.createElement('style');
    st.textContent = `.imp-fondo{position:fixed;inset:0;background:rgba(10,8,30,.6);z-index:9998;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px}
.imp-caja{background:#fff;color:#1e1b4b;border-radius:16px;max-width:760px;width:100%;padding:20px;font:15px/1.45 system-ui;box-shadow:0 20px 60px rgba(0,0,0,.3)}
.imp-caja h3{margin:0 0 6px;font-size:20px}.imp-caja p{margin:6px 0}.imp-mut{color:#6b7280;font-size:13px}
.imp-zona{border:2px dashed #c4b5fd;border-radius:12px;padding:22px;text-align:center;cursor:pointer;margin:12px 0;background:#faf5ff}
.imp-zona.sobre{background:#ede9fe}
.imp-map{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;margin:12px 0}
.imp-map label{display:flex;flex-direction:column;gap:3px;font-weight:600;font-size:13px}
.imp-map select,.imp-caja select{padding:7px;border:1px solid #d1d5db;border-radius:8px;font:inherit}
.imp-tabla{overflow:auto;max-height:220px;border:1px solid #e5e7eb;border-radius:10px;margin:10px 0}
.imp-tabla table{border-collapse:collapse;width:100%;font-size:13px}.imp-tabla th,.imp-tabla td{padding:5px 8px;border-bottom:1px solid #f1f1f1;text-align:left;white-space:nowrap}
.imp-tabla th{background:#f5f3ff;position:sticky;top:0}
.imp-acc{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px}
.imp-acc button{font:700 15px system-ui;padding:10px 18px;border-radius:10px;cursor:pointer;border:1px solid #7c3aed}
.imp-ok{background:#7c3aed;color:#fff}.imp-no{background:#fff;color:#7c3aed}
.imp-res{background:#ecfdf5;border:1px solid #6ee7b7;border-radius:10px;padding:12px;margin-top:10px}
.imp-err{background:#fef2f2;border:1px solid #fca5a5;border-radius:10px;padding:12px;margin-top:10px;color:#991b1b}
@media (prefers-color-scheme:dark){.imp-caja{background:#1c1936;color:#f5f3ff}.imp-zona{background:#241f40}.imp-tabla th{background:#2c2748}.imp-no{background:transparent}}`;
    document.head.appendChild(st);
  }
  // Busca la fila de títulos: la primera con al menos 2 celdas de texto que coinciden con algún campo
  function filaTitulos(matriz, campos) {
    let mejor = 0, puntos = -1;
    for (let i = 0; i < Math.min(matriz.length, 15); i++) {
      const p = (matriz[i] || []).filter(c => campos.some(f => coincide(c, f))).length;
      if (p > puntos) { puntos = p; mejor = i; }
    }
    return mejor;
  }
  function coincide(titulo, campo) {
    const t = norm(titulo); if (!t) return false;
    return [campo.clave, campo.nombre].concat(campo.alias || []).some(a => { const n = norm(a); return t === n || t.split(' ').includes(n) || (n.length > 4 && t.includes(n)); });
  }
  function abrir(op) {
    ponerEstilos();
    const fondo = document.createElement('div'); fondo.className = 'imp-fondo';
    fondo.innerHTML = `<div class="imp-caja" role="dialog" aria-modal="true"><h3>${esc(op.titulo || 'Importar')}</h3>
      <p class="imp-mut">Subí el Excel o CSV que usabas antes. Se lee en tu equipo; reconocemos las columnas solas y podés corregirlas.</p>
      <div class="imp-zona" tabindex="0"><b>Tocá para elegir el archivo</b><br><span class="imp-mut">o arrastralo acá · .xlsx, .xls, .ods o .csv</span></div>
      <input type="file" accept=".xlsx,.xls,.ods,.csv,.txt" hidden>
      <div class="imp-paso2" hidden></div>
      <div class="imp-acc"><button type="button" class="imp-no">Cerrar</button></div></div>`;
    document.body.appendChild(fondo);
    const zona = fondo.querySelector('.imp-zona'), input = fondo.querySelector('input'), paso2 = fondo.querySelector('.imp-paso2');
    const cerrar = () => fondo.remove();
    fondo.querySelector('.imp-no').onclick = cerrar;
    fondo.addEventListener('click', e => { if (e.target === fondo) cerrar(); });
    zona.onclick = () => input.click();
    zona.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') input.click(); };
    zona.ondragover = e => { e.preventDefault(); zona.classList.add('sobre'); };
    zona.ondragleave = () => zona.classList.remove('sobre');
    zona.ondrop = e => { e.preventDefault(); zona.classList.remove('sobre'); if (e.dataTransfer.files[0]) leer(e.dataTransfer.files[0]); };
    input.onchange = () => input.files[0] && leer(input.files[0]);

    async function leer(archivo) {
      zona.innerHTML = 'Leyendo ' + esc(archivo.name) + '…';
      try {
        await cargarXlsx();
        const buf = await archivo.arrayBuffer();
        // En un CSV los números quedan como texto ("25.000" = veinticinco mil): cada app los lee con formato argentino
        const esTexto = /\.(csv|txt)$/i.test(archivo.name);
        const libro = window.XLSX.read(buf, { type: 'array', cellDates: true, raw: esTexto, codepage: 65001 });
        const hojas = libro.SheetNames;
        mostrar(libro, hojas[0], archivo.name);
      } catch (e) { zona.innerHTML = '<span style="color:#b91c1c">No se pudo leer el archivo: ' + esc(e.message) + '</span><br><span class="imp-mut">Probá guardarlo como .xlsx o .csv</span>'; }
    }
    function mostrar(libro, nombreHoja, archivo) {
      const matriz = window.XLSX.utils.sheet_to_json(libro.Sheets[nombreHoja], { header: 1, raw: true, defval: '', blankrows: false });
      const iT = filaTitulos(matriz, op.campos), titulos = (matriz[iT] || []).map(String), datos = matriz.slice(iT + 1).filter(f => f.some(c => String(c).trim() !== ''));
      const auto = {};
      op.campos.forEach(f => { const i = titulos.findIndex(t => coincide(t, f) && !Object.values(auto).includes(titulos.indexOf(t))); if (i >= 0) auto[f.clave] = i; });
      zona.innerHTML = '<b>' + esc(archivo) + '</b> · ' + datos.length + ' filas · <span class="imp-mut">tocá para elegir otro</span>';
      paso2.hidden = false;
      paso2.innerHTML = `${libro.SheetNames.length > 1 ? `<p><label>Hoja <select class="imp-hoja">${libro.SheetNames.map(h => `<option ${h === nombreHoja ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label></p>` : ''}
        <p><b>¿Qué columna es cada dato?</b></p>
        <div class="imp-map">${op.campos.map(f => `<label>${esc(f.nombre)}${f.requerido ? ' *' : ''}<select data-campo="${esc(f.clave)}"><option value="">— No tengo —</option>${titulos.map((t, i) => `<option value="${i}" ${auto[f.clave] === i ? 'selected' : ''}>${esc(t || 'Columna ' + (i + 1))}</option>`).join('')}</select></label>`).join('')}</div>
        ${op.modos ? `<p><label><b>Si el producto ya existe</b> <select class="imp-modo">${op.modos.map(m => `<option value="${esc(m.valor)}">${esc(m.texto)}</option>`).join('')}</select></label></p>` : ''}
        <p class="imp-mut">Vista previa (primeras 5 filas):</p><div class="imp-tabla"></div>
        <div class="imp-acc"><button type="button" class="imp-ok">Importar ${datos.length} filas</button></div><div class="imp-salida"></div>`;
      const sel = paso2.querySelector('.imp-hoja'); if (sel) sel.onchange = () => mostrar(libro, sel.value, archivo);
      const mapa = () => { const m = {}; paso2.querySelectorAll('[data-campo]').forEach(s => { if (s.value !== '') m[s.dataset.campo] = Number(s.value); }); return m; };
      const filas = () => { const m = mapa(); return datos.map(f => { const o = {}; Object.keys(m).forEach(k => { let v = f[m[k]]; if (v instanceof Date) v = v.toISOString().slice(0, 10); o[k] = v; }); return o; }); };
      const vista = () => {
        const fs = filas().slice(0, 5);
        paso2.querySelector('.imp-tabla').innerHTML = `<table><thead><tr>${op.campos.map(f => `<th>${esc(f.nombre)}</th>`).join('')}</tr></thead><tbody>${fs.map(f => `<tr>${op.campos.map(c => `<td>${esc(f[c.clave])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      };
      paso2.querySelectorAll('[data-campo]').forEach(s => s.onchange = vista); vista();
      const boton = paso2.querySelector('.imp-ok'), salida = paso2.querySelector('.imp-salida');
      boton.onclick = async () => {
        const m = mapa(), faltan = op.campos.filter(f => f.requerido && m[f.clave] === undefined);
        if (faltan.length) { salida.innerHTML = `<div class="imp-err">Elegí la columna de: ${faltan.map(f => esc(f.nombre)).join(', ')}</div>`; return; }
        boton.disabled = true; boton.textContent = 'Importando…';
        try {
          const todas = filas(), modo = paso2.querySelector('.imp-modo') ? paso2.querySelector('.imp-modo').value : '';
          const res = { creados: 0, actualizados: 0, omitidos: 0, errores: [] };
          for (let i = 0; i < todas.length; i += 500) {      // de a 500 para no pasar el límite del servidor
            boton.textContent = `Importando… ${Math.min(i + 500, todas.length)}/${todas.length}`;
            const r = await op.alConfirmar(todas.slice(i, i + 500), modo) || {};
            ['creados', 'actualizados', 'omitidos'].forEach(k => { res[k] += r[k] || 0; }); (r.errores || []).forEach(e => res.errores.push(e));
          }
          salida.innerHTML = `<div class="imp-res"><b>Listo.</b> ${res.creados} nuevos · ${res.actualizados} actualizados${res.omitidos ? ' · ' + res.omitidos + ' omitidos' : ''}
            ${res.errores.length ? '<br><span class="imp-mut">' + res.errores.slice(0, 8).map(esc).join('<br>') + '</span>' : ''}</div>`;
          boton.textContent = 'Importado ✓';
        } catch (e) { salida.innerHTML = `<div class="imp-err">${esc(e.message)}</div>`; boton.disabled = false; boton.textContent = 'Reintentar'; }
      };
    }
  }
  window.Importador = { abrir: abrir };
})();
