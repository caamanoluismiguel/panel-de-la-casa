# Panel de la casa

Convierte una tablet vieja (probado en una **Kindle Fire HD 7" de 2012**, Android 4.0) en un panel de pared para la familia: hora, tareas del día, mensajes y fotos que llegan por correo, versículo de la semana, cuenta regresiva, clima y algunos números. Pensado para dos o más personas que comparten la casa.

![Panel en horizontal](docs/panel-horizontal.png)

| Foto grande | Vertical | Noche | Reloj de noche |
|---|---|---|---|
| ![](docs/foto-grande.png) | ![](docs/panel-vertical.png) | ![](docs/noche.png) | ![](docs/reloj-noche.png) |

## Qué hace

- **Tareas del día** para cada persona o para todos: se agregan tocando la pantalla o mandando un correo, se marcan con un toque y las terminadas se van solas al día siguiente. Borrar se puede deshacer. Si se va el internet no se pierden: la tarea queda con la nota "Por guardar" (aunque la tablet se reinicie) y se guarda sola cuando vuelve, sin repetirse.
- **Mensajes y fotos por correo**: lo que se manda a una dirección del panel (por ejemplo `tucorreo+panel@gmail.com`) aparece en la tablet, con un tono suave. Las fotos rotan en un carrusel y se pueden ver en grande.
- **Galería de dibujos de los niños**: se mandan por correo, quedan guardados para siempre en Drive (una carpeta por niño), el panel muestra cada dibujo nuevo en grande con su ficha de museo ("¡Nueva obra de Ana!") y en diciembre arma un libro del año con todos. Los niños no tienen que tocar la tablet.
- **Versículo de la semana**: 53 citas centradas en Cristo; el texto de tu traducción favorita lo pegas en una hoja de Google.
- **Cuenta regresiva** a fechas que importan ("5 días para Nochebuena").
- **Clima**, dólar en pesos colombianos (TRM) y una acción de bolsa (opcionales).
- **Cielo de esta noche** sobre la casa: fase de la Luna, planetas a simple vista, lluvias de estrellas, eclipses de Luna, encuentros de la Luna con planetas y los pasos de la Estación Espacial; los relojes vibran unos 15 minutos antes de que pase la Estación si no está nublado. Ver [Cielo de esta noche](#cielo-de-esta-noche).
- **Quién está en el Wi‑Fi** y **quién está en casa** (según los celulares conectados en los últimos 10 minutos). Lo revisa la propia tablet.
- **Wi‑Fi para invitados**: un código QR en la lista del Wi‑Fi; el invitado lo escanea y queda conectado.
- **Temporizadores** con nombre (Arroz, Horno, Lavadora, Descanso) de 1 a 30 minutos, hasta tres a la vez; suenan fuerte hasta que alguien toque la pantalla.
- **Aspiradora Xiaomi** (opcional): limpiar, bordes, punto, pausa, a la base, encontrarla y potencia, con su batería. La tablet le habla directo por el Wi‑Fi (protocolo miIO), sin nube. Hay 5 segundos para arrepentirse antes de que arranque. Una orden sale una sola vez: si la aspiradora no contesta, el panel lo dice y no la repite.
- **Avisos desde el reloj**: una app para Galaxy Watch (Wear OS) en [`reloj/`](reloj/) manda un aviso dictado o una frase rápida; en el panel suena y aparece con el nombre de quien lo mandó. También recibe los mensajes de la familia, permite responderlos y muestra las tareas. Busca mensajes cada 10 minutos, o más tarde si el reloj está quieto.
- **Mensajes de la familia**: los niños les escriben a los papás desde el panel, los papás responden desde el reloj o el panel, y cada mensaje dice si salió, si el reloj lo recibió y si ya lo respondieron. Hay 5 segundos para deshacerlo. Sin internet se guarda y se repite solo, sin duplicarse.
- **Cinco páginas** en el menú (Inicio, Tareas, Mensajes, Fotos y Casa), en horizontal o vertical (gira con la tablet). El inicio puede ser de tareas o de foto grande, y cada orientación guarda el suyo.
- **Color según la hora**: azul en la mañana, naranja en la tarde, violeta al atardecer y rojo sobre negro de 9 p. m. a 6 a. m. A los 10 minutos sin uso queda la foto, o la hora y lo de hoy en letra grande; de noche, solo la hora en rojo tenue con el brillo al mínimo.
- **Sensor de luz**: si la tablet se lo da a la app, con él sabe si apagaron la luz (pasa al reloj de noche) y ajusta el brillo a la luz del cuarto. Solo le cree después de que haya visto luz una vez, y le deja de creer si de día dice "oscuro" y la cámara ve luz un minuto seguido. Mientras tanto, o si la tablet no lo da, la luz se mide con la cámara, como antes.
- **Cámara como sensor** (sin guardar ni enviar imágenes): si alguien pasa, sale del protector; pasar la mano cambia de foto. Con sensor de luz, la cámara se apaga de noche; de día sigue prendida para comprobar el sensor.
- **Modo fiesta**: cuando una fecha de la cuenta regresiva llega a su día, el panel hace fiesta en pantalla completa: confeti, un sonido corto y las fotos del año. En Fin de año (31/12) hay cuenta de 10 segundos antes de medianoche y "¡Feliz 2027!"; las demás fechas (por ejemplo `Cumpleaños de Ana`) se celebran en la mañana, desde las 7, en cuanto hay luz, con "¡Feliz cumpleaños, Ana!". El sonido dura como mucho 30 s y nunca se repite, y si ningún celular de la familia está en el Wi‑Fi no suena (solo la animación). A los relojes les llega un toque. Las fotos del año pasan unos 3 minutos y el panel vuelve solo a lo normal; un toque o el botón atrás la cierran antes. Si suena un temporizador, sale encima de la fiesta y un toque lo calla. La fiesta no se le atraviesa a quien esté escribiendo o tenga una hoja abierta: empieza cuando termine (la cuenta de Fin de año sí sale siempre, a su hora).
- **Fotos guardadas**: las fotos que salen del carrusel (más de 40) ya no van a la papelera: se mueven a la carpeta de Drive `Panel de la casa (fotos guardadas)`.
- **Cuida la batería**: si pasa de 45 °C o Android la reporta dañada, aparece un aviso rojo en el panel y llega un toque a los relojes (máximo uno cada 6 horas).
- **No se queda pegada**: solo redibuja cuando los datos cambian, abre las fotos ya reducidas a la medida de la pantalla (1280 × 800), se recarga sola si la pantalla deja de responder, se rehace entera a las 3:30 a. m. y vuelve a abrirse si la app se cae.
- **Teclado tranquilo**: en Android 4.0 cada dato que llega a la pantalla cierra el teclado. Mientras escribes, la app guarda lo que llega y lo entrega cuando terminas (o un minuto después de la última tecla).
- **Se actualiza sin computador**: cuando hay una versión nueva aparece un aviso; en **Casa → Ajustes** se descarga y se instala.

## Cómo funciona

```mermaid
graph LR
  C[Correo a tucorreo+panel@gmail.com] --> G[Script de Google<br/>Apps Script en tu cuenta]
  T[Tablet: app Panel] -- consulta cada minuto --> G
  G --> D[Drive: fotos]
  G --> H[Hoja: versículos]
  G --> X[Clima Open-Meteo, TRM, bolsa]
  T -. opcional .-> A[Ayudante en un computador<br/>server.py: instalar]
```

- **No necesita un servidor propio.** Todo vive en un script de Google Apps Script en tu cuenta, gratis: lee el correo cada 5 minutos, guarda tareas y mensajes, y la tablet lo consulta con una clave secreta.
- **La app** es un WebView a pantalla completa con la interfaz en `android/assets/panel.html` (HTML, CSS y JavaScript ES5, porque el navegador de Android 4.0 es viejo). Se construye sin Gradle.
- **El ayudante** (`server.py`) es opcional: sirve la app para instalarla. La tablet nunca le manda su clave: solo habla con Google, cifrado. Si el computador está apagado, el panel sigue funcionando.

## Lo que necesitas

- Una tablet Android 4.0 o más nueva (API 15+), siempre conectada al cargador.
- Una cuenta de Google (Gmail) para el script.
- Para construir la app: un computador con **Android SDK** (build-tools y una plataforma), **JDK 17 o más nuevo** y `bash`. Probado en macOS.
- Opcional: un computador de la casa que quede prendido para el ayudante (Mac o Linux con Python 3.9+).

## Paso a paso

### 1. El script de Google

1. Entra a [script.google.com](https://script.google.com) con la cuenta que recibirá los correos y crea un proyecto ("Panel de la casa").
2. Pega el contenido de [`google/Codigo.gs`](google/Codigo.gs). Luego **Archivo +** (junto a "Archivos") → **Secuencia de comandos**, llámalo `Cielo` y pega [`google/Cielo.gs`](google/Cielo.gs).
3. En **Configuración del proyecto**: pon la zona horaria de tu casa y agrega estas **propiedades del script**:

| Propiedad | Ejemplo | Para qué |
|---|---|---|
| `ALIAS` | `tucorreo+panel@gmail.com` | dirección del panel (Gmail entrega todo lo que lleva `+algo` a tu buzón) |
| `PERMITIDOS` | `tucorreo@gmail.com,otra@gmail.com` | quiénes pueden escribirle al panel |
| `PERSONAS` | `Ana,Leo` | nombres para las tareas |
| `LAT`, `LON` | `4.61`, `-74.08` | dónde mirar el clima (opcional, por defecto Bogotá) |
| `ACCION` | `AAPL` | acción de bolsa a mostrar; sin esta propiedad no se muestra ninguna (opcional) |
| `TRM` | `no` | para ocultar el dólar en pesos colombianos (opcional) |
| `HOJA_VERSOS` | id de la hoja | ver el paso 2 (opcional) |
| `ALTURA_M` | `2600` | altura de la casa en metros, para la Estación Espacial (opcional, por defecto Bogotá) |
| `NINOS` | `Sara,Tomás` | los niños: galería de dibujos, tareas y mensajes (opcional; ver [Galería de dibujos](#galería-de-dibujos) y [Mensajes de la casa](#mensajes-de-la-casa)). Un nombre que también esté en `PERSONAS` cuenta como papá |
| `APODOS` | `Anita=Ana,Sara Lucía=Sara` | otros nombres de las mismas personas, para los correos (opcional). Para cambiarle el nombre a alguien: pon `viejo=nuevo` y ejecuta `aplicarApodos` desde el editor; tareas, dibujos, mensajes y relojes siguen. Cambia también `Celular de …` en `config.json` y reconstruye la app |

   `LAZARO_HUELLA` no se escribe a mano: la crea la función `crearClaveLazaro` si quieres que un asistente de voz lea, agregue y deshaga tareas (opcional). Su clave se ve una sola vez y no abre nada más. Manda por POST `{"k": clave, "a": "tareas"}`, `"tarea_nueva"` (con `id`, `texto` y, si es para otro día, `desde`) o `"tarea_deshacer"` (con `id`).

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
cp config.example.json config.json   # nombres fáciles para los equipos del Wi-Fi y la IP de la tablet
python3 server.py                     # http://<ip-del-computador>:8080/instalar
```

Conviene darle al computador una IP fija en el router (reserva DHCP) y ponerla en `URL_AYUDANTE` antes de construir la app.

Dale también una IP fija a la tablet y ponla en `ips_permitidas` de `config.json`. La app lleva adentro la clave del script, la del Wi‑Fi y la de la aspiradora, así que el ayudante solo debe entregarla (y responder a todo lo demás) a la tablet. Si no puedes dejarle IP fija, pon en `macs_permitidas` su identificador físico (MAC, en la tablet: Configuración → Dispositivo → Acerca de, o en la lista del Wi‑Fi del panel): el ayudante la reconoce aunque el router le cambie la IP. Es tan fácil de falsificar como la IP, así que sirve igual dentro de la casa. Sin ninguna de las dos listas responde a cualquier equipo de la red, como antes, y lo avisa al arrancar.

### El reloj (opcional)

`reloj/construir.sh luis` crea `data/reloj-luis.apk` con la clave de esa persona (`CLAVE_RELOJ_LUIS` en `despliegue.env`; la muestra `configurar`). Para instalarla en un Galaxy Watch: en el reloj, **Ajustes → Opciones de desarrollador → Depuración inalámbrica → Vincular dispositivo nuevo**; luego en el computador `adb pair IP:PUERTO CÓDIGO`, `adb connect IP:PUERTO` y `adb install data/reloj-luis.apk`.

### 5. Instalar en la tablet

1. En la tablet: **Configuración → Dispositivo → Permitir la instalación de aplicaciones de fuentes desconocidas** (en Fire OS se llama así; en otros Android está en Seguridad).
2. Abre el navegador en `http://<ip-del-computador>:8080/instalar`, descarga e instala.
3. Abre **Panel**. Arranca solo cuando se prende la tablet.

Sin el ayudante, copia `data/panel.apk` a la tablet como prefieras (cable USB, Drive, correo) e instálala.

### 6. Actualizar la app

`./android/construir.sh` deja en `data/` los dos archivos de la versión: `panel.apk` y `version.json` (número, nombre, tamaño y huella SHA‑256). Súbelos a la carpeta de Drive `Panel de la casa (app)` y la tablet los encuentra en menos de una hora, o de una vez con **Casa → Ajustes → Buscar actualización**.

1. **Actualizar ahora** baja la app por pedazos a través del script. Si se corta el internet, la próxima vez sigue donde iba.
2. La tablet revisa el tamaño, la huella, que sea esta misma app, que tenga la misma firma y que el número sea mayor. Si algo no coincide, la borra y no la instala.
3. **Instalar** abre el instalador de Android; hay que tocar **Instalar** en esa pantalla. Si lo cancelas, la descarga se queda lista para otra vez.
4. "Panel actualizado" solo aparece cuando la tablet arranca de verdad en la versión nueva.

Si el script no ofrece ninguna versión, la tablet la busca en el ayudante, como antes. Y si nada funciona, queda la página `/instalar` del paso 5.

## Uso diario

| Para | Haz esto |
|---|---|
| Agregar una tarea | toca **Agregar**, escoge para quién y si es para hoy, mañana o después; o manda un correo con asunto `Tarea Ana: comprar pan` (o `Tarea: …` para todos; cada línea del cuerpo es otra tarea) |
| Dejar un mensaje | manda un correo al alias; el asunto es el título. Las firmas automáticas ("Enviado desde mi iPhone", "Obtener Outlook para…") no salen en el panel; una firma con tu nombre y tu cargo sí, a menos que vaya después de una línea con `--` |
| Mandar fotos | correo con las fotos adjuntas; el asunto es el pie de foto |
| Guardar un dibujo de los niños | correo con asunto `dibujo Ana: El perro volador` y la foto del dibujo adjunta |
| Agregar una cuenta regresiva | correo con asunto `cuenta: 24/12 Nochebuena` (cada año) o `cuenta: 20/06/2027 Viaje` (una vez) |
| Agregar varias fechas de una vez | correo con asunto `Cumpleaños` (o `Cuentas`) y una fecha por línea, día/mes: `10/03 Cumpleaños de Ana`. Caben unas 80; si alguna no cabe o no existe (como `12/25`), el panel te lo dice en un mensaje y las que ya estaban se quedan |
| Marcar, borrar o pasar a hoy | botón **Ya la hice** (o toca la tarea): queda tachada el resto del día, con quien la marcó desde su reloj, y **Deshacer** la devuelve; en **Tareas**, la **×** la borra (se puede deshacer) y **Para hoy** adelanta las de otro día |
| Agregar una tarea sugerida | en **Tareas**, abajo: **Agregar**; la **×** la esconde por hoy |
| Escribirle a alguien | **Mensajes → Escribir**: para quién, quién escribe y una frase o tu texto |
| Ver fotos en grande | toca la foto, o entra a **Fotos** (Familia y Dibujos); **Anterior** y **Siguiente** pasan de foto |
| Cambiar de vista | botón **Foto grande / Ver tareas** sobre la foto, o en **Ajustes**; también al girar la tablet |
| Ver quién está y qué hay en el Wi‑Fi | **Casa → Quién está** |
| Ver la versión, la batería, la luz y la cámara | **Casa → Ajustes** |
| Darle el Wi‑Fi a un invitado | **Casa → Wi‑Fi invitados** muestra el código |
| Poner un temporizador | **Casa → Temporizador**: el nombre y los minutos; **Apagar** cuando suene |
| Manejar la aspiradora | **Casa → Aspiradora** |
| Mandar un aviso desde el reloj | abre **Panel** en el reloj: **Dictar**, **Escribir** o una frase rápida |
| Responder desde el reloj | toca **Responder** en la notificación y escoge una frase, dicta o escribe. Dice **Enviado** solo cuando Google lo confirma |
| Un mensaje que no salió | abre **Panel** en el reloj: queda en **Sin enviar** con **Reintentar** |
| Salir de cualquier cosa | el botón **atrás** de la tablet siempre cierra lo que esté abierto |

## Lázaro, el asistente (opcional)

Otro celular con la app Lázaro oye y contesta; el panel muestra «Te oigo», «Pensando» y la respuesta sobre cualquier página. El panel solo escucha: no le puede dar órdenes. Lo que sale del modelo local lleva el aviso «Puede equivocarse». Va cifrado por el Wi-Fi de la casa (puerto 8766) y se reconoce por la huella de su certificado. `construir.sh` lee `huella` y `clave` de `~/.config/lazaro/enlace`; si no están, la app se construye igual, sin asistente.

## Cielo de esta noche

Lo calcula el script de Google con las coordenadas `LAT` y `LON` (por defecto Bogotá), sin depender del computador ni de servicios de astronomía. La tablet recibe unas frases ya escritas (unos 600 bytes) y las muestra:

- **Reloj de noche**: una línea tenue bajo la fecha, por ejemplo "Gibosa creciente 93 % · Saturno al suroeste (alto) · Estación hoy 6:21 p. m.".
- **De día**: en **Casa → Cielo de hoy**, el próximo evento, la fase de la Luna dibujada y los planetas.

| Qué | Cómo se calcula | Precisión |
|---|---|---|
| Fase y % iluminado de la Luna, próxima luna llena | Meeus, *Astronomical Algorithms*, cap. 49 | la llena del 24 dic 2026 sale a las 01:28 UT (8:28 p. m. del 23 en Bogotá), igual que la publicada |
| Sol: salida y puesta; planetas Mercurio a Saturno: dirección (norte, noreste…) y altura (bajo, media, alto) al anochecer o en ese momento de la noche, y de madrugada | Paul Schlyter, *How to compute planetary positions* | minutos de arco; salida y puesta del Sol al minuto (21 dic 2026 en Bogotá: 5:58 a. m. y 5:50 p. m.) |
| Lluvias de estrellas (Cuadrántidas, Líridas, Eta y Delta Acuáridas, Perseidas, Oriónidas, Táuridas del norte, Leónidas, Gemínidas) | tabla fija de la IMO; la tasa se corrige por la altura del radiante en la casa; dice si la Luna estorba (más de 50 % iluminada) | el máximo cambia ±1 día cada año; la tasa es para cielo oscuro, en la ciudad se ven muchas menos |
| Eclipses de Luna en los próximos 12 meses y si se ven desde la casa | Meeus, cap. 54 | ±2 min; los penumbrales que apenas rozan la sombra (magnitud ~0,01) se pueden escapar |
| La Luna a menos de 3° de un planeta, o dos planetas a menos de 2°, en los próximos 14 días | Schlyter, al anochecer (1 h después de la puesta) | décimas de grado |
| Pasos visibles de la Estación Espacial en 48 h: hora, dirección de entrada y salida, altura máxima y duración | elementos del TLE de [Celestrak](https://celestrak.org) (se pide cada 12 h y se guarda el último bueno), órbita de dos cuerpos con el arrastre del TLE y la deriva por el achatamiento de la Tierra (J2); se ve si sube más de 10°, la casa está a oscuras (Sol bajo −6°) y a la Estación le da el Sol | no es SGP4: debería acertar la hora a 1–2 minutos con un TLE de 1–2 días (todavía sin comparar con un predictor completo, como Heavens-Above); con TLE de más de 5 días no se muestran pasos |
| Nubes de cada hora | [Open-Meteo](https://open-meteo.com), cada hora | pronóstico |

**Toques a los relojes** (los manda la revisión del correo, cada 5 minutos, con remitente "Cielo"):
- La Estación: entre 10 y 25 minutos antes de que aparezca, si las nubes de esa hora son menos de 70 %. Entre las 10 p. m. y las 5 a. m. no vibran (el paso sí sale en el panel).
- Luna llena, lluvia de estrellas, eclipse de Luna o encuentro de esta noche: un toque hacia las 6 p. m., si las nubes de 7 a 11 p. m. son menos de 70 %. La noche de un eclipse no se anuncia aparte la luna llena.
- Cada aviso una sola vez y como mucho 3 al día (primero eclipse, lluvia de estrellas y luna llena).

No incluye **eclipses de Sol** (dependen mucho del lugar y piden otro cálculo), ni cometas, ni la Estación con SGP4 completo. Para revisar desde el editor de Apps Script: ejecuta `probarCielo` y mira el registro.

### Tareas que se aprenden

El panel recuerda qué tareas se agregan y qué día. Si una tarea se agregó el mismo día de la semana en al menos 3 de las últimas 5 semanas, ese día aparece en gris al final de la lista, por ejemplo **¿Sacar la basura? (casi todos los martes)**. Un toque la agrega para la persona a la que más se le asigna; la **×** la esconde hasta el día siguiente.

- Se muestran como mucho 2 por día, de 5 a.m. a 9 p.m., y nunca si la tarea ya está en la lista (pendiente o hecha hoy) o ya se agregó hoy.
- Aprende de las tareas agregadas en la tablet, desde el reloj o por correo. Necesita unas 3 semanas de uso para empezar a sugerir.
- Qué se guarda: en la propiedad del script `TAREAS_HIST`, el texto de cada tarea, para quién era y la fecha; solo de las últimas 8 semanas (máximo 150, menos de 8,5 KB). Las sugerencias escondidas hoy van en `TAREAS_NO`. Todo queda en tu cuenta de Google; no se usa ninguna inteligencia artificial de afuera.
- Para que olvide todo y aprenda de cero: en Apps Script, **Configuración del proyecto → Propiedades del script**, borra `TAREAS_HIST` (y `TAREAS_NO` si quieres).

### Tareas sin confirmar

La tablet le pone un id a cada tarea nueva. El script recuerda los últimos 300 en la propiedad `TAREAS_IDS`: si la respuesta se pierde y la tablet vuelve a mandar la tarea, no se repite, y si alguien ya la borró no vuelve. En la lista caben 40 tareas; si no hay campo, la fila lo dice y un toque vuelve a intentar.

### Tareas para otro día y para los niños

El script acepta en `tarea_nueva` un `para` con el nombre de un niño de `NINOS` y un `desde`: una fecha `AAAA-MM-DD` o `despues` (sin fecha). `tarea_fecha` (`id`, `desde`) cambia el día; sin `desde`, vuelve a hoy. Cuando llega su fecha, la tarea pasa a ser de hoy sola. Una fecha que no existe no se guarda: la tarea queda para hoy. Las de otro día no cuentan para las sugeridas, y el reloj con la app anterior no las recibe.

## Mensajes de la casa

El script guarda los mensajes cortos (hasta 80 letras) entre los papás (`PERSONAS`, con reloj) y los niños (`NINOS`, que leen en el panel) en la propiedad `CHARLA`.

- Un papá le escribe al otro; un niño, a uno o a los dos papás. Solo se responde un mensaje recibido: los papás cuantas veces quieran; un niño una vez, y otra a los 30 minutos.
- Si nadie ha respondido, un niño espera 30 minutos para escribirle otra vez al mismo papá, y un papá 10 (o "enviar de todos modos"). La regla la aplica el script, no solo la pantalla.
- Un reloj solo escribe como su dueño y solo recibe lo que esa persona mandó o recibió. La tablet los ve todos.
- Quedan los últimos 40 o los que quepan en la propiedad, hasta 7 días. Un mensaje que falta entregar a un reloj no se bota para meter otro en sus primeras 48 horas; si no hay campo, el nuevo se rechaza. Después de 48 horas ya no llega al reloj, pero sigue en el panel.
- En el panel cada mensaje tiene una × y hay un botón «Limpiar leídos», los dos con Deshacer. Lo leído, respondido o recibido por los relojes se va solo al día siguiente; lo que nadie ha leído o falta entregar se queda. Los que llegaron por correo se borran del script (el correo original sigue en Gmail). Los de la familia solo se quitan de la tablet: el script los guarda sus 7 días para entregarlos y para la espera de los niños.
- El reloj nuevo confirma cada mensaje y cada aviso (cielo, batería, fiesta) después de mostrarlo. El anterior no sabe confirmar: lo que pide se da por entregado, como siempre.
- Si un reloj pasa días apagado, le esperan los últimos 15 avisos y, aparte, los últimos 5 de la batería, que ningún otro aviso saca.

## Galería de dibujos

Para que los dibujos de los niños no se pierdan, sin que ellos tengan que tocar la tablet.

**Activarla.** Agrega la propiedad del script `NINOS` con los nombres separados por coma (`Ana,Leo`; un nombre puede tener dos palabras, como `Ana María`). Sin esa propiedad todo sigue como antes.

**Mandar un dibujo.** Tómale una foto y mándala al alias del panel (desde un correo de `PERMITIDOS`) con el asunto:

- `dibujo Ana: El perro volador` o `dibujo Ana El perro volador` (también `Dibujo de Ana …`). Sin título queda "Sin título".
- El nombre se reconoce sin importar mayúsculas ni tildes (`ana maria` es `Ana María`). Si no es un nombre de `NINOS`, el correo se trata como fotos normales.
- Varias fotos en el mismo correo son varios dibujos con el mismo título.
- Opcional: si la primera línea del cuerpo dice la técnica (`crayola`, `acuarela y marcador`, `témpera`…), va en la ficha; si no, dice "Dibujo sobre papel".

**Dónde quedan.** En tu Drive, `Panel de la casa (dibujos)/Ana/2026-12-21 El perro volador.jpg`; la descripción del archivo guarda niño, título, fecha y técnica. **El panel nunca borra ni mueve esos archivos** (las fotos normales sí rotan: se guardan las últimas 40). La propiedad `DIBUJOS` es solo un índice de los últimos ~60 para la tablet; las carpetas son el archivo completo. También puedes poner a mano en la carpeta de un niño fotos de dibujos viejos (con nombre `AAAA-MM-DD Título.jpg`): entran al libro del año y a la acción `dibujos`, pero no al carrusel.

**En el panel.**
- Cuando llega un dibujo, la tablet lo muestra en grande unos 2 minutos: "¡Nueva obra de Ana!" y su ficha (Ana · diciembre de 2026 · *El perro volador* · Dibujo sobre papel). Se va sola; un toque o el botón atrás la cierran antes. Se muestra una sola vez por dibujo, nunca con el reloj de noche ni con un temporizador sonando: si llegó de noche, aparece en la mañana (hasta 48 horas después de llegar).
- En el carrusel de fotos y en el marco, más o menos una de cada cinco es un dibujo al azar, con su ficha en el pie.

**El libro del año.** Desde el 1 de diciembre, el script arma en la carpeta de cada niño una presentación de Google "Dibujos de Ana 2026": portada y un dibujo por página, centrado, con título y fecha (máximo 100; si hay más, se escogen repartidos en el año). Una vez al día revisa cada libro y, si cambió el número de dibujos, rehace la misma presentación. Del 1 al 7 de enero hace lo mismo con el libro del año que acaba de pasar, para que entren los dibujos de fin de diciembre. Lo que cambies a mano en la presentación se pierde cuando se rehace. Para imprimirlo: ábrelo y **Archivo → Descargar → PDF**. Para rehacerlo de una vez, ejecuta `armarLibrosDibujos` desde el editor.

> **Permiso nuevo.** El libro usa Presentaciones de Google. Después de pegar esta versión de `Codigo.gs`, ejecuta `armarLibrosDibujos` una vez desde el editor y acepta el permiso nuevo; mientras no lo aceptes, Google puede detener la revisión automática del correo. Luego publica una versión nueva de la aplicación web.

**Para otras pantallas (acción `dibujos`).** `?k=CLAVE&a=dibujos&nino=Ana&anio=2026` devuelve los dibujos de ese niño hechos ese año, del más viejo al más nuevo, máximo 40 (si hay más, repartidos en el año). Cada `id` se puede pedir con la acción `foto`, como las fotos del carrusel:

```json
{"fotos": [{"id": "1AbC…", "titulo": "El perro volador", "fecha": "2026-03-05"}]}
```

En la consulta `datos`, la tablet recibe además:

```json
"dibujos": {
  "nuevo": {"id": "1AbC…", "nino": "Ana", "titulo": "El perro volador", "fecha": "2026-12-21", "tecnica": "Dibujo sobre papel"},
  "lista": [{"id": "1AbC…", "nino": "Ana", "titulo": "El perro volador", "fecha": "2026-12-21"}]
}
```

`nuevo` es el último dibujo si llegó en las últimas 48 horas (si no, `null`); `lista`, los últimos 20.

## Actualizar la app desde Drive

Sirve para que la tablet reciba una versión nueva sin el computador prendido.

1. En Apps Script ejecuta `revisarApp`: la primera vez crea en tu Drive la carpeta `Panel de la casa (app)`. Déjala en **Restringido**: `panel.apk` lleva adentro las claves de la casa.
2. Sube ahí `panel.apk` y `version.json`, los dos de la misma construcción. `version.json` debe traer `{"codigo": 7, "nombre": "…", "tam": bytes, "sha256": "…"}`; sin `tam` y `sha256` no se ofrece ninguna versión.
3. Ejecuta `revisarApp` otra vez: dice si el archivo es de verdad el de `version.json`, o qué falta, y si quedó compartido.

La tablet pide el archivo por trozos (`version` y `app_parte`, solo con su clave) y revisa el sha256 antes de instalar. Si hay varios archivos con el mismo nombre vale el último. El script recuerda la versión 5 minutos. Una carpeta con ese nombre que te haya compartido otra persona no se usa. No pide permisos nuevos: usa los de Drive y servicios externos que ya tiene.

## Bloqueo para niños

Para que nadie se salga del panel y se ponga a navegar. En la tablet, **Casa → Ajustes → Bloqueo para niños → Crear PIN**. Desde ahí, si alguien toca el botón de inicio, baja la barra de avisos o abre otra app, una cortina tapa la pantalla y el panel vuelve en unos segundos. Android 4.0 no deja apagar el botón de inicio, por eso la cortina: mientras está, no se puede tocar nada.

- **Salir:** en la misma página, con el PIN. Da 15 minutos; el bloqueo vuelve antes si abren el panel.
- **Actualizar la app** no pide PIN: el bloqueo deja abrir solo el instalador de Android.
- **PIN olvidado:** en Apps Script ejecuta `quitarPinPanel`. La tablet lo borra en menos de un minuto (de noche, hasta 3) y pide crear otro. Necesita internet.
- Cinco PIN malos seguidos hacen esperar 5 minutos. La tablet guarda solo la huella del PIN, nunca el PIN, y no lo manda a Google.
- No reemplaza el control parental de la tablet: conviene bloquear también el navegador ahí.

## Privacidad y seguridad

- Solo los remitentes de `PERMITIDOS` pueden escribirle al panel, y el script revisa que el correo pase SPF/DKIM/DMARC (para que nadie se haga pasar por ellos).
- La tablet y cada persona usan claves largas al azar; el script las compara en tiempo constante. Las claves viven en `google/despliegue.env`, que **no** se sube al repositorio.
- La cámara solo mide brillo y movimiento en la tablet: no guarda, no muestra y no envía imágenes, y se apaga cuando la app no está en pantalla.
- La lista del Wi‑Fi muestra nombres de equipos; no la expongas fuera de tu red.
- El QR de invitados muestra la clave del Wi‑Fi en la pantalla: mejor usar la red de invitados del router, que no deja ver los equipos de la casa. Su nombre va en `WIFI_INVITADOS` y su clave en `WIFI_CLAVE` de `despliegue.env`, fuera del repositorio; el token de la aspiradora, igual.
- `panel.apk` lleva esas claves adentro: el ayudante solo se la entrega a las IP de `ips_permitidas`. Si la clave de la tablet se filtra, en Apps Script ejecuta `cambiarClaveTablet`, pon la nueva en `CLAVE` de `despliegue.env`, reconstruye e instala la app.
- La acción `foto` solo entrega imágenes de la lista de fotos, del índice de dibujos o de las carpetas de los niños; nunca otro archivo de tu Drive.
- Los correos sin resultado DMARC solo se aceptan si vienen firmados (DKIM) por el mismo dominio del remitente.
- Google tiene un cupo diario de lecturas de propiedades (50.000 en una cuenta normal de Gmail): el script lee todas de una vez por consulta, y con el reloj de noche la tablet consulta cada 3 minutos en vez de cada 30 segundos.

## Respaldo y vuelta atrás

**Antes de publicar una versión nueva**, guarda en una carpeta fuera del repositorio:

- El contenido de `Codigo.gs` y `Cielo.gs` que está en el editor de Apps Script, y el número de la versión publicada (**Implementar → Gestionar implementaciones**).
- `data/panel.apk` y `data/version.json`.
- `android/panel.keystore` y `android/.clave-keystore`. Sin esos dos archivos no se puede volver a actualizar la app sin desinstalarla.

La app se construye solo en la carpeta original del proyecto: otra copia crea su propia llave y la tablet rechaza la actualización.

**Para devolver el script:** pega los dos archivos guardados en el editor y guarda (la revisión del correo usa ese código); luego, en **Gestionar implementaciones → Editar**, escoge la versión anterior. Las tareas, los mensajes y las fotos se quedan. Si ya tenías más de 20 fechas, la versión anterior corta la lista cuando agregues otra. La versión anterior no conoce los mensajes de la casa ni las tareas para otro día: los mensajes quedan guardados sin mostrarse y esas tareas se ven como si fueran de hoy.

**Para devolver la app:** no instales el `panel.apk` viejo encima, porque Android puede rechazar una versión con número menor. Anota antes de publicar qué commit tiene instalado la tablet (`git rev-parse --short HEAD`). Vuelve a ese commit (`git checkout` y su número; `main` ya tiene la versión nueva) en la carpeta original y corre `./android/construir.sh`: sale con número nuevo y la misma llave. La app nueva y el script anterior, o al revés, funcionan juntos.

## Pruebas

```bash
node --test pruebas/*.test.js    # Node 22 o más nuevo, sin instalar nada
```

Corren el script de Google y la lógica de la pantalla en el computador, con Gmail, Drive y Presentaciones de mentiras, un reloj que se puede mover y dos consultas que se atraviesan; no tocan tu cuenta ni la tablet. `SCRIPT_VIEJO=carpeta APP_VIEJA=panel.html node --test pruebas/guardar.test.js` prueba la mezcla con una versión anterior. Si hay un JDK, también prueban la cola que cuida el teclado. Lo que no prueban: cómo se ve la pantalla, y el teclado y los sonidos en la tablet de verdad.

**Mirar la pantalla en el computador.** `node pruebas/capturas.js carpeta` saca una imagen de cada pantalla con datos inventados, en las dos orientaciones, de día y de noche, y avisa si un botón mide menos de 52 px o algo se sale. Necesita [Playwright](https://playwright.dev) (`PLAYWRIGHT=ruta` si está en otra carpeta). `pruebas/pagina.test.js` revisa que la página solo use la sintaxis y el CSS que Android 4.0 conoce. Nada de eso reemplaza mirarla en la tablet. `SCRIPT_NUEVO=carpeta` prueba los mensajes contra otra copia del script.

## Soporte de pared

En [`soporte/`](soporte/) está un soporte imprimible en 3D que se atornilla a la pared, sujeta la tablet a presión y gira entre horizontal y vertical.

## Limitaciones conocidas

- Android 4.0 solo habla TLS 1.0; la app trae **Conscrypt** para hablar TLS 1.2 con Google. Si en tu tablet no carga, el panel no puede consultar a Google y lo dice en la pantalla.
- Una batería de más de 10 años siempre al 100 % se puede hinchar: revisa de vez en cuando que la tablet no se abombe ni se caliente, y déjala con aire detrás.
- El dólar (TRM) es la tasa oficial de Colombia.

## Licencias

- Código: [MIT](LICENSE).
- Fuentes Instrument Sans e Instrument Serif: SIL Open Font License ([`android/assets/fuentes/`](android/assets/fuentes/)).
- Lista de fabricantes por prefijo de dirección física: registro público MA-L de la IEEE ([standards-oui.ieee.org](https://standards-oui.ieee.org/oui/oui.csv)), con los nombres acortados, en [`android/assets/fabricantes.txt`](android/assets/fabricantes.txt).
- Conscrypt (se descarga al construir): Apache 2.0.
- Clima y nubes: [Open-Meteo](https://open-meteo.com) (CC BY 4.0). TRM: [datos.gov.co](https://www.datos.gov.co).
- Órbita de la Estación Espacial: [CelesTrak](https://celestrak.org) (datos públicos de NORAD).
