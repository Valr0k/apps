
---

## Fase 2 · Alta automática en cada app

Cuando alguien se registra en una landing, el Panel le pide a la app que le cree la cuenta (pedido firmado con HMAC, válido 5 minutos y de un solo uso). La app devuelve el link y una clave inicial, que viaja **solo** en el mail de bienvenida (no queda guardada en la planilla del panel).

Pasos (una vez por app):

1. **Teléfonos** (multi-negocio): pegá `apps-script/puentes/Puente_telefonos.gs` como archivo nuevo. En `Code.gs` → `doPost`, debajo de `const accion = ...` agregá:
   `if (accion === 'hub') return responderJson(puenteHub(pedido));`
2. **Kioscos** (con `MODO_MULTI = true`): pegá `apps-script/puentes/Puente_kioscos.gs`. En `Codigo.gs` → `procesarPedido`, primera línea del `try`:
   `if (pedido.accion === 'hub') return puenteHub(pedido);`
3. **Camisetas**: reemplazá `Codigo.gs` por `apps-script/camisetas/Codigo.gs` (ya trae el puente y es multi-negocio). Tu negocio sigue igual (página sin `?n=`). Ejecutá `instalar` y revisá `URL_PAGINA` (link de tu página de Vestuario). En la página, agregá `negocio` al pedido leyendo `?n=` de la URL (igual que en Negocios-Tecnologicos/config.js).
4. En cada app: **Propiedades del script** → `SECRETO_PUENTE` = el mismo valor que en el Panel (Panel → Configuración del proyecto → Propiedades).
5. En el Panel: Propiedades → `URL_APP_kioscos`, `URL_APP_camisetas`, `URL_APP_telefonos` = la URL `/exec` de cada app.
6. Cada app y el Panel: **Implementar → Gestionar implementaciones → ✏️ → Nueva versión**.
7. Probá: registrate en una landing con tu mail. En el panel el cliente tiene que pasar de `PENDIENTE` a un link, y te llega el mail con la clave.

Pruebas automáticas (simuladas): `node pruebas/t1.js ../apps-script/Panel.gs` · `node pruebas/camisetas_multi.js apps-script/camisetas/Codigo.gs`
