/* Exportar productos al formato de carga masiva de Tiendanube (CSV, UTF-8).
 * Uso: Tiendanube.descargar(productos, "nombre-archivo")
 *   productos: [{ nombre, categoria, marca, descripcion, variantes: [{ props: [["Talle","M"], ...], precio, stock, sku, codigo, costo }] }]
 * Cada variante es una fila; todas las filas de un producto comparten el "Identificador de URL".
 */
(function () {
  const COLUMNAS = ["Identificador de URL", "Nombre", "Categorías", "Nombre de propiedad 1", "Valor de propiedad 1",
    "Nombre de propiedad 2", "Valor de propiedad 2", "Nombre de propiedad 3", "Valor de propiedad 3", "Precio", "Precio promocional",
    "Peso (kg)", "Alto (cm)", "Ancho (cm)", "Profundidad (cm)", "Stock", "SKU", "Código de barras", "Mostrar en tienda",
    "Envío sin cargo", "Descripción", "Tags", "Título para SEO", "Descripción para SEO", "Marca", "Producto Físico",
    "MPN (Número de pieza del fabricante)", "Sexo", "Rango de edad", "Costo"];

  function slug(t) {
    return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/ñ/g, "n").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120) || "producto";
  }
  function celda(v) {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;           // que Excel no lo tome como fórmula
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function numero(n) { const x = Number(n); return isFinite(x) && x > 0 ? String(Math.round(x * 100) / 100) : ""; }

  function filas(productos) {
    const usados = {};
    const salida = [COLUMNAS];
    productos.forEach(p => {
      let id = slug(p.nombre); usados[id] = (usados[id] || 0) + 1; if (usados[id] > 1) id += "-" + usados[id];
      // Todas las filas de un producto tienen que tener las mismas propiedades, y sin repetidas
      const nombres = [];
      (p.variantes || []).forEach(v => (v.props || []).forEach(par => { if (!nombres.includes(par[0])) nombres.push(par[0]); }));
      const unicas = {};
      (p.variantes && p.variantes.length ? p.variantes : [{}]).forEach(v => {
        const props = nombres.slice(0, 3).map(n => { const par = (v.props || []).find(x => x[0] === n); return [n, par ? par[1] : "Único"]; });
        const k = props.map(x => x[1]).join("|").toLowerCase();
        if (unicas[k]) unicas[k].stock = (Number(unicas[k].stock) || 0) + (Number(v.stock) || 0);
        else unicas[k] = Object.assign({}, v, { props: props });
      });
      Object.values(unicas).forEach((v, i) => {
        const props = v.props;
        const f = {
          "Identificador de URL": id, "Nombre": i === 0 ? p.nombre : "", "Categorías": i === 0 ? (p.categoria || "") : "",
          "Precio": numero(v.precio), "Stock": Math.max(0, Math.floor(Number(v.stock) || 0)), "SKU": v.sku || "", "Código de barras": (i === 0 || v.codigo !== p.variantes[0].codigo) ? (v.codigo || "") : "",
          "Mostrar en tienda": i === 0 ? "SI" : "", "Envío sin cargo": i === 0 ? "NO" : "", "Descripción": i === 0 ? (p.descripcion || "") : "",
          "Marca": i === 0 ? (p.marca || "") : "", "Producto Físico": i === 0 ? "SI" : "", "Costo": numero(v.costo)
        };
        props.forEach((par, k) => { f["Nombre de propiedad " + (k + 1)] = par[0]; f["Valor de propiedad " + (k + 1)] = par[1]; });
        salida.push(COLUMNAS.map(c => f[c] === undefined ? "" : f[c]));
      });
    });
    return salida;
  }

  function descargar(productos, nombre) {
    const texto = "﻿" + filas(productos).map(f => f.map(celda).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
    a.download = (nombre || "productos") + "-tiendanube.csv";
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return productos.length;
  }

  window.Tiendanube = { descargar, filas, slug };
})();
