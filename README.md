# Panel de la casa

Convierte una tablet vieja (probado en una **Kindle Fire HD 7" de 2012**, Android 4.0) en un panel de pared para la familia: hora, tareas del día, mensajes y fotos que llegan por correo, versículo de la semana, cuenta regresiva, clima y algunos números. Pensado para dos o más personas que comparten la casa.

![Panel en horizontal](docs/panel-horizontal.png)

| Foto grande | Vertical | Noche | Reloj de noche |
|---|---|---|---|
| ![](docs/foto-grande.png) | ![](docs/panel-vertical.png) | ![](docs/noche.png) | ![](docs/reloj-noche.png) |

## Qué hace

- **Tareas del día** para cada persona o para todos: se agregan tocando la pantalla o mandando un correo, se marcan con un toque y las terminadas se van solas al día siguiente. Borrar se puede deshacer.
- **Mensajes y fotos por correo**: lo que se manda a una dirección del panel (por ejemplo `tucorreo+panel@gmail.com`) aparece en la tablet, con un tono suave. Las fotos rotan en un carrusel y se pueden ver en grande.
- **Versículo de la semana**: 53 citas centradas en Cristo; el texto de tu traducción favorita lo pegas en una hoja de Google.
- **Cuenta regresiva** a fechas que importan ("5 días para Nochebuena").
- **Clima**, dólar en pesos colombianos (TRM) y una acción de bolsa (opcionales).
- **Quién está en el Wi‑Fi** de la casa (necesita el ayudante en un computador, ver abajo).
- **Cuatro vistas**: horizontal o vertical (gira con la tablet) y "panel" o "foto grande".
- **Noche**: tema oscuro de 9 p. m. a 6 a. m. y, sin uso, solo la hora en rojo tenue con el brillo al mínimo.
- **Cámara como sensor** (sin guardar ni enviar imágenes): si se apaga la luz pasa al reloj de noche; si alguien pasa, sale del protector; pasar la mano cambia de foto.
- **Se actualiza sola**: cuando hay una versión nueva aparece un aviso con un botón "Actualizar".

## Cómo funciona

```mermaid
graph LR
  C[Correo a tucorreo+panel@gmail.com] --> G[Script de Google<br/>Apps Script en tu cuenta]
  T[Tablet: app Panel] -- consulta cada minuto --> G
  G --> D[Drive: fotos]
  G --> H[Hoja: versículos]
  G --> X[Clima Open-Meteo, TRM, bolsa]
  T -. opcional .-> A[Ayudante en un computador<br/>server.py: instalar, Wi-Fi, respaldo]
```

- **No necesita un servidor propio.** Todo vive en un script de Google Apps Script en tu cuenta, gratis: lee el correo cada 5 minutos, guarda tareas y mensajes, y la tablet lo consulta con una clave secreta.
- **La app** es un WebView a pantalla completa con la interfaz en `android/assets/panel.html` (HTML, CSS y JavaScript ES5, porque el navegador de Android 4.0 es viejo). Se construye sin Gradle.
- **El ayudante** (`server.py`) es opcional: sirve la app para instalarla, muestra qué hay en el Wi‑Fi y hace de respaldo si la tablet no logra conectarse a Google. Si el computador está apagado, el panel sigue funcionando.

## Lo que necesitas

- Una tablet Android 4.0 o más nueva (API 15+), siempre conectada al cargador.
- Una cuenta de Google (Gmail) para el script.
- Para construir la app: un computador con **Android SDK** (build-tools y una plataforma), **JDK 17 o más nuevo** y `bash`. Probado en macOS.
- Opcional: un computador de la casa que quede prendido para el ayudante (Mac o Linux con Python 3.9+).

## Paso a paso

### 1. El script de Google

1. Entra a [script.google.com](https://script.google.com) con la cuenta que recibirá los correos y crea un proyecto ("Panel de la casa").
2. Pega el contenido de [`google/Codigo.gs`](google/Codigo.gs).
3. En **Configuración del proyecto**: pon la zona horaria de tu casa y agrega estas **propiedades del script**:

| Propiedad | Ejemplo | Para qué |
|---|---|---|
| `ALIAS` | `tucorreo+panel@gmail.com` | dirección del panel (Gmail entrega todo lo que lleva `+algo` a tu buzón) |
| `PERMITIDOS` | `tucorreo@gmail.com,otra@gmail.com` | quiénes pueden escribirle al panel |
| `PERSONAS` | `Ana,Leo` | nombres para las tareas |
| `LAT`, `LON` | `4.61`, `-74.08` | dónde mirar el clima (opcional, por defecto Bogotá) |
| `ACCION` | `AAPL` | acción de bolsa a mostrar; vacío para ocultarla (opcional) |
| `TRM` | `no` | para ocultar el dólar en pesos colombianos (opcional) |
| `HOJA_VERSOS` | id de la hoja | ver el paso 2 (opcional) |

4. Elige la función `configurar` y toca **Ejecutar**. Autoriza el acceso (Gmail, Drive y servicios externos). En el registro aparecen la **clave de la tablet** y una clave por persona: guárdalas.
   - Si tienes varias cuentas de Google abiertas y la ventana de permisos falla, hazlo en una ventana de incógnito con solo esa cuenta.
5. **Implementar → Nueva implementación → Aplicación web**, ejecutar como "Yo", acceso "Cualquier usuario". Copia la URL que termina en `/exec`. (La clave protege los datos; sin ella el script responde `{"error":"clave"}`.)

Cada vez que cambies el código, la revisión del correo usa el código guardado, pero la app web necesita **Gestionar implementaciones → Editar → Versión nueva**.

### 2. Los versículos (opcional)

Sube [`docs/versiculos.csv`](docs/versiculos.csv) a Google Drive y ábrelo como Hoja de cálculo. Tiene las 53 semanas con cita y tema; pega en la columna E el texto en la traducción que uses (muchas traducciones tienen derechos de autor: para uso en casa está bien citarlas, pero no las publiques). Copia el id de la hoja (lo que va entre `/d/` y `/edit` en la URL) en la propiedad `HOJA_VERSOS`. Sin texto, el panel muestra la cita y su tema.

### 3. Construir la app

```bash
cp google/despliegue.env.example google/despliegue.env   # llénalo: URL_SCRIPT, CLAVE y URL_AYUDANTE
./android/construir.sh            # deja la app en data/panel.apk y su versión en data/version.json
./android/construir.sh --prueba   # solo comprueba que compila, sin tus datos
```

La primera vez crea una llave de firma (`android/panel.keystore`). **Guárdala**: las actualizaciones tienen que firmarse con la misma llave.

### 4. El ayudante (opcional pero cómodo)

```bash
cp config.example.json config.json   # nombres fáciles para los equipos del Wi-Fi
python3 server.py                     # http://<ip-del-computador>:8080/instalar
```

Conviene darle al computador una IP fija en el router (reserva DHCP) y ponerla en `URL_AYUDANTE` antes de construir la app.

### 5. Instalar en la tablet

1. En la tablet: **Configuración → Dispositivo → Permitir la instalación de aplicaciones de fuentes desconocidas** (en Fire OS se llama así; en otros Android está en Seguridad).
2. Abre el navegador en `http://<ip-del-computador>:8080/instalar`, descarga e instala.
3. Abre **Panel**. Arranca solo cuando se prende la tablet.

Sin el ayudante, copia `data/panel.apk` a la tablet como prefieras (cable USB, Drive, correo) e instálala.

## Uso diario

| Para | Haz esto |
|---|---|
| Agregar una tarea | toca **+ Agregar tarea**, o manda un correo con asunto `Tarea Ana: comprar pan` (o `Tarea: …` para todos; cada línea del cuerpo es otra tarea) |
| Dejar un mensaje | manda un correo al alias; el asunto es el título |
| Mandar fotos | correo con las fotos adjuntas; el asunto es el pie de foto |
| Agregar una cuenta regresiva | correo con asunto `cuenta: 24/12 Nochebuena` (cada año) o `cuenta: 20/06/2027 Viaje` (una vez) |
| Marcar o desmarcar | toca la tarea |
| Ver fotos en grande | toca la foto; los lados pasan de foto, **Cerrar** vuelve |
| Cambiar de vista | botón **Ampliar foto / Ver panel** en la esquina de la foto, o gira la tablet |
| Ver el Wi‑Fi, la versión, la batería y la cámara | toca la línea del Wi‑Fi |
| Salir de cualquier cosa | el botón **atrás** de la tablet siempre cierra lo que esté abierto |

## Privacidad y seguridad

- Solo los remitentes de `PERMITIDOS` pueden escribirle al panel, y el script revisa que el correo pase SPF/DKIM/DMARC (para que nadie se haga pasar por ellos).
- La tablet y cada persona usan claves largas al azar; el script las compara en tiempo constante. Las claves viven en `google/despliegue.env`, que **no** se sube al repositorio.
- La cámara solo mide brillo y movimiento en la tablet: no guarda, no muestra y no envía imágenes, y se apaga cuando la app no está en pantalla.
- La lista del Wi‑Fi muestra nombres de equipos; no la expongas fuera de tu red.

## Soporte de pared

En [`soporte/`](soporte/) está un soporte imprimible en 3D que se atornilla a la pared, sujeta la tablet a presión y gira entre horizontal y vertical.

## Limitaciones conocidas

- Android 4.0 solo habla TLS 1.0; la app trae **Conscrypt** para hablar TLS 1.2 con Google. Si en tu tablet no carga, la app usa el ayudante como respaldo (`/api`).
- Una batería de más de 10 años siempre al 100 % se puede hinchar: revisa de vez en cuando que la tablet no se abombe ni se caliente, y déjala con aire detrás.
- El dólar (TRM) es la tasa oficial de Colombia.

## Licencias

- Código: [MIT](LICENSE).
- Fuentes Instrument Sans e Instrument Serif: SIL Open Font License ([`android/assets/fuentes/`](android/assets/fuentes/)).
- Conscrypt (se descarga al construir): Apache 2.0.
- Clima: [Open-Meteo](https://open-meteo.com) (CC BY 4.0). TRM: [datos.gov.co](https://www.datos.gov.co).
