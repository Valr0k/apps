// Kit de publicidad: textos listos para copiar y piezas para descargar
const KIT = {
  kioscos: {
    nombre: 'Gestión de Kioscos',
    piezas: ['publicidad/kioscos-post.png', 'publicidad/kioscos-historia.png'],
    google: {
      titulos: ['Sistema para kioscos', 'Cierres de caja sin errores', 'Probá gratis 14 días', 'Control de stock automático',
        'Ventas, caja y proveedores', 'Efectivo y Mercado Pago', 'Sin instalar nada'],
      descripciones: ['Registrá ventas por ticket, controlá el stock y cerrá la caja sin papel ni calculadora.',
        'Cada empleado con su clave y su rol. Sabé quién vendió, cuánto y cuándo. Probalo gratis.',
        'Deudas con proveedores, gastos y gráficos del mes en un lugar. Desde la PC o el celular.'],
      palabras: ['sistema para kiosco', 'programa para kiosco', 'control de caja kiosco', 'software kiosco', 'app para kiosco']
    },
    meta: [
      '¿Todavía cerrás la caja con papel y calculadora? 🧾\n\nCon Gestión de Kioscos registrás cada venta, el stock se actualiza solo y el cierre de caja separa efectivo, Mercado Pago y cigarrillos.\n\n✅ Cada empleado con su clave\n✅ Deudas con proveedores al día\n✅ Funciona en la PC y en el celular\n\nProbalo gratis 14 días 👇',
      'Tu kiosco, bajo control desde el celular 📱\nVentas, stock, caja y proveedores en una sola app. Sin instalar nada.\n\nPrueba gratis de 14 días, sin tarjeta.'
    ]
  },
  camisetas: {
    nombre: 'Gestión de Indumentaria Deportiva',
    piezas: ['publicidad/camisetas-post.png', 'publicidad/camisetas-historia.png'],
    google: {
      titulos: ['Sistema para venta de ropa', 'Stock de camisetas por talle', 'Probá gratis 14 días', 'Ventas, clientes y gastos',
        'Control de encargos', 'Margen y caja del mes', 'Desde la PC o el celular'],
      descripciones: ['Stock por modelo y talle, ventas con nombre y número y encargos que no descuentan stock.',
        'Resumen del mes con facturación, margen, resultado y caja. Probalo gratis 14 días.',
        'Clientes, gastos y alertas de stock bajo en una app sincronizada en todos tus equipos.'],
      palabras: ['sistema para tienda de ropa', 'stock por talle', 'programa venta camisetas', 'control de stock ropa', 'app para emprendedores de ropa']
    },
    meta: [
      '¿Vendés camisetas y llevás todo en un cuaderno o en el chat? ⚽\n\nCon Gestión de Indumentaria Deportiva tenés el stock por talle, las ventas con nombre y número, los encargos y la caja del mes en una sola app.\n\n✅ Alertas de stock bajo\n✅ Margen real de cada venta\n✅ PC y celular sincronizados\n\nProbalo gratis 14 días 👇',
      'Dejá de perder ventas por no saber qué talle te queda 👕\nStock, ventas y encargos ordenados desde el celular.\n\nPrueba gratis de 14 días.'
    ]
  },
  telefonos: {
    nombre: 'Stock y Catálogo de Tecnología',
    piezas: ['publicidad/telefonos-post.png', 'publicidad/telefonos-historia.png'],
    google: {
      titulos: ['Catálogo para vender celulares', 'Cargá el stock con IA', 'Probá gratis 14 días', 'Tu catálogo con tu marca',
        'Consultas directo a WhatsApp', 'Precios con tu ganancia', 'Nuevos y usados ordenados'],
      descripciones: ['Pegá el listado de tu proveedor: la IA lo lee, lo verifica y arma tu catálogo al instante.',
        'Catálogo con tu logo y colores para compartir por link. Te consultan por WhatsApp.',
        'Ganancia por categoría, batería de los usados y stock al día. Probalo gratis 14 días.'],
      palabras: ['catálogo de celulares', 'sistema venta de celulares', 'catálogo online whatsapp', 'stock de celulares', 'app para vender iphone']
    },
    meta: [
      '¿Seguís mandando el listado de precios por foto? 📱\n\nCon Stock y Catálogo pegás el listado de tu proveedor, la IA lo lee y tus clientes ven un catálogo con tu marca, con la batería de los usados y el botón de WhatsApp.\n\n✅ Tu ganancia aplicada sola\n✅ Nuevos, usados y accesorios por categoría\n✅ Un link para compartir en tus redes\n\nProbalo gratis 14 días 👇',
      'Tu catálogo de tecnología, actualizado en 1 minuto ⚡\nPegás el listado, confirmás y listo: tus clientes ya ven los precios nuevos.\n\nPrueba gratis de 14 días.'
    ]
  }
};
const CANALES = [
  { id: 'instagram', nombre: 'Instagram', medio: 'social' }, { id: 'facebook', nombre: 'Facebook', medio: 'social' },
  { id: 'google', nombre: 'Google Ads', medio: 'cpc' }, { id: 'mail', nombre: 'Mail', medio: 'email' },
  { id: 'whatsapp', nombre: 'WhatsApp', medio: 'mensaje' }
];
