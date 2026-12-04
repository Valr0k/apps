# Panel de suscripciones + landings — Puesta en marcha

## Qué hay en este paquete

| Archivo | Dónde va | Para qué |
|---|---|---|
| `Panel.gs` | Apps Script (planilla nueva) | Backend: clientes, registros, mails, seguridad |
| `index.html` | GitHub, repo `apps` | Portada con las 3 apps |
| `kioscos.html`, `camisetas.html`, `telefonos.html` | GitHub, repo `apps` | Landings de venta con prueba gratis |
| `admin.html` | GitHub, repo `apps` | Tu panel de administrador |
| `config.js`, `kit.js` | GitHub, repo `apps` | Configuración y textos de publicidad |
| carpetas `img/` y `publicidad/` | GitHub, repo `apps` | Capturas y piezas para anuncios |

## 1. Backend (Google Apps Script)

1. Creá un Google Sheet nuevo llamado **Panel de suscripciones**.
2. **Extensiones → Apps Script**. Borrá lo que haya y pegá `Panel.gs`. Guardá.
3. Arriba, elegí la función **instalar** y tocá **Ejecutar**. Aceptá los permisos (planilla, mail y activadores).
   - Crea las hojas *Clientes* y *Eventos*, la clave inicial y el activador que manda los mails cada hora.
4. **Implementar → Nueva implementación → App web**:
   - *Ejecutar como:* **Yo**
   - *Quién tiene acceso:* **Cualquier usuario** (las landings tienen que poder registrar gente sin cuenta de Google; el panel igual pide tu clave).
5. Copiá la URL que termina en **/exec**.

## 2. Sitio (GitHub Pages)

1. Creá un repositorio llamado **apps** en tu cuenta.
2. Subí todos los archivos y las carpetas `img` y `publicidad`, sin cambiarles el nombre.
3. Abrí `config.js` en GitHub (lápiz ✏️) y pegá la URL del paso 1.5 en `URL_HUB`.
4. **Settings → Pages →** rama `main` → Save.
5. Queda en:
   - Portada: `https://valr0k.github.io/apps/`
   - Landings: `.../apps/kioscos.html`, `.../apps/camisetas.html`, `.../apps/telefonos.html`
   - Tu panel: `.../apps/admin.html`

## 3. Primer ingreso al panel

1. Entrá a `admin.html` con la clave **cambiar-esta-clave**.
2. Te aparece un aviso rojo: andá a **Configuración → Cambiar clave**. Mínimo 12 caracteres, con letras y números.
3. Hacé un registro de prueba desde una landing con tu mail y fijate que te llegue la bienvenida.

## 4. Publicidad

En el panel, pestaña **Publicidad**:
- **Link con seguimiento:** elegí app, canal y campaña, y copiá el link. Usá uno distinto por anuncio o posteo: en *Resumen → De dónde vienen* ves cuántos registros y cuántos clientes pagos trajo cada canal.
- **Piezas:** post (1080×1080) e historia (1080×1920) de cada app, para descargar.
- **Textos:** para Instagram/Facebook, títulos y descripciones de Google Ads (ya respetan los límites de caracteres) y palabras clave.
- **Mails:** salen solos desde tu Gmail (bienvenida, día 2, faltan 3 días y fin de prueba), con link para darse de baja. Gmail gratis permite unos 100 por día.

**Opcional — medir anuncios:** en `config.js` cargá `GA4_ID` (Google Analytics) y/o `META_PIXEL_ID` (píxel de Meta). Si los dejás vacíos no se carga nada y la página queda más rápida.

## 5. Gestión diaria

- **Clientes:** tocá un cliente para activarlo (cuando paga), suspenderlo, sumarle días, darlo de baja, escribirle por WhatsApp o mail y anotar pagos.
- Las pruebas vencidas pasan solas a **SUSPENDIDO**. Las suscripciones pagas, 3 días después de vencer.
- Por ahora el acceso a cada app lo creás vos y pegás el link en *Acceso*. Eso se automatiza en la etapa 2.

## Seguridad incluida

- Clave de administrador guardada con hash y sal; 5 intentos mal = 15 minutos de bloqueo.
- Sesión del panel solo mientras la pestaña esté abierta y que vence a las 6 h sin uso.
- Registros con anti-spam (campo trampa, tiempo mínimo, límite por mail y por minuto).
- Todo lo que entra se limpia y no se puede inyectar fórmulas en la planilla.
- El panel no se indexa en Google (`noindex`).

## Si cambiás `Panel.gs` más adelante

**Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión.** Así la URL no cambia. No crees una implementación nueva, y archivá las viejas.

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
