# Soporte de pared giratorio para Kindle Fire HD 7" (2012)

Soporte imprimible en 3D para usar una **Kindle Fire HD de 7 pulgadas de 2012** (primera Fire HD de 7", Fire OS 2 / Android 4.0) como panel fijo en la pared, siempre conectada al cargador.

- Una **placa** que se atornilla a la pared.
- Una **cuna** donde la tablet entra **a presión** (pestañas flexibles, sin tornillos en la tablet).
- La cuna **gira** sobre la placa entre **horizontal y vertical**, con **detenciones firmes cada 90°** y un **tope** que no deja pasar de ±90° (así el cable no se enrolla).
- El cable de carga pasa por el **centro hueco del eje**, de modo que girar no lo tensa.
- La pantalla queda a unos 35 mm de la pared.
- Tres piezas, todas caben en una cama de 220 × 220 mm y se imprimen **sin soportes**.

| Horizontal | Vertical |
|---|---|
| ![horizontal](imagenes/ensamblado_horizontal.png) | ![vertical](imagenes/ensamblado_vertical.png) |

| Despiece | Placa de pared | Cuna por detrás |
|---|---|---|
| ![despiece](imagenes/despiece.png) | ![placa](imagenes/placa_frente.png) | ![cuna](imagenes/cuna_trasera.png) |

---

## 1. Medidas de la tablet

| Dato | Valor usado | Estado | Fuente |
|---|---|---|---|
| Alto × ancho × grosor | 193 × 137 × 10,3 mm | **Confirmado** (coinciden varias fuentes) | Engadget, GSMArena, Laptop Mag (7,6 × 5,4 × 0,4 in) |
| Peso | 395 g | Confirmado | GSMArena, Notebookcheck |
| Pantalla | 7", 1280 × 800 (área activa ≈ 151 × 94 mm) | Confirmado (área activa calculada) | GSMArena, iFixit |
| Marco alrededor de la pantalla | ≈ 21 mm por lado | Calculado | (193 − 151)/2 y (137 − 94)/2 |
| Radio de las esquinas | 10 mm (modelo de vista previa) | **Estimado** | No publicado. La cuna se comprobó con radios de 8, 10 y 14 mm |
| Parte trasera | Curva / biselada hacia los bordes, acabado mate suave al tacto, banda metálica cruzada | Confirmado | Engadget, Laptop Mag |
| Puertos micro-USB y micro-HDMI | **Borde inferior** (en horizontal) | Confirmado el borde; **posición exacta a lo largo del borde estimada** (centro) | Engadget, Laptop Mag, iFixit |
| Jack 3,5 mm, volumen y encendido | **Lado derecho** (en horizontal): jack arriba, luego volumen y encendido | Confirmado el lado; **posición exacta estimada** | Engadget, Laptop Mag |
| Micrófono | Borde superior | Confirmado el borde; posición estimada | Engadget |
| Lado izquierdo | Sin botones ni puertos | Confirmado | Engadget |
| Parlantes (estéreo) | **En la parte de atrás**, uno en cada extremo de la banda metálica | Confirmado | Engadget, Laptop Mag |
| Cámara frontal | Centro del marco superior (en horizontal) | Confirmado | Laptop Mag |

Fuentes:

- Engadget, *Amazon Kindle Fire HD review (7-inch)*, 2012: https://www.engadget.com/2012-09-11-amazon-kindle-fire-hd-review-7-inch.html
- Laptop Mag, *Amazon Kindle Fire HD (7 inch) Review*: https://www.laptopmag.com/reviews/tablets/amazon-kindle-fire-hd-7
- iFixit, *Kindle Fire HD Teardown*: https://www.ifixit.com/Teardown/Kindle+Fire+HD+Teardown/10457 y página del dispositivo: https://www.ifixit.com/Device/Kindle_Fire_HD
- GSMArena, *Amazon Kindle Fire HD*: https://www.gsmarena.com/amazon_kindle_fire_hd-4994.php
- Notebookcheck, *Review Amazon Kindle Fire HD 7 Tablet*: https://www.notebookcheck.net/Review-Amazon-Kindle-Fire-HD-7-Tablet.83578.0.html

> **Antes de imprimir, mide tu tablet con una regla o calibrador** (largo, ancho y grosor en el centro). Si difiere más de 0,5 mm, cambia `TAB_L`, `TAB_W` o `TAB_T` al inicio del script y vuelve a generar los STL.

## 2. Cómo funciona el diseño

**Cuna**
- Hueco de 194 × 138 mm: la tablet más **0,5 mm de holgura por lado**. La pestaña queda a 0,2 mm de la cara frontal.
- La tablet descansa sobre **4 apoyos de 12 mm**. Detrás queda una cámara de aire que sirve para **ventilar** (la batería es vieja) y para **pasar el cable**.
- **4 pestañas** cerca de las esquinas, sobre los lados largos. Entran 2,2 mm sobre el marco, lejos de la pantalla (el marco mide unos 21 mm). Las dos del lado inferior son fijas. Las dos del lado superior van en **dedos flexibles** separados por ranuras: la tablet entra a presión y sale tirando de la lengüeta del dedo.
- Los lados cortos y el centro de los lados largos tienen **ventanas grandes**. Quedan libres los botones y el jack (lado derecho), el micrófono y la cámara (arriba), los puertos (abajo) y la salida de aire. En el lado de los puertos la ventana baja hasta el fondo para que pase el conector.
- **Ranuras de ventilación** en el fondo, debajo de los dos parlantes traseros y en franjas arriba y abajo.

**Giro y detenciones**
- La placa tiene un **eje hueco** de Ø30 mm con un agujero de Ø18 mm por donde pasa el conector micro-USB. La cuna entra en el eje y la traba un **clip en horquilla** que encaja en una ranura del eje.
- **Detenciones cada 90°**: la placa tiene 4 topes semiesféricos de 1,4 mm de alto a 30 mm del centro. La cuna tiene 4 **lengüetas flexibles** con un agujero cada una. En cada posición, los cuatro topes caen a la vez en los cuatro agujeros con una pequeña precarga (≈0,3 mm), lo que da un "clic" firme y sin juego. Entre posiciones, las lengüetas se doblan ≈1 mm.
- **Tope de giro**: un pivote en la placa corre por una ranura en arco de la cuna. El recorrido va de **−90° a +90°**: vertical hacia un lado, horizontal y vertical hacia el otro. No puede dar la vuelta completa, así que el cable no se enrolla. La detención de 90° queda unos 4,5° antes del tope duro.
- La cuna no puede salirse sola. Para sacarla hay que quitar el clip a mano.

**Placa de pared**
- 130 × 130 × 8 mm. Queda escondida detrás de la cuna en las dos orientaciones.
- **4 agujeros avellanados** para tornillos de cabeza plana **#8 o de 4 mm** (cabeza de hasta 9 mm) con tacos. Las cabezas quedan a ras para que la cuna gire encima. Con 2 tornillos en diagonal basta para pared de concreto o ladrillo. En drywall usa los 4 con tacos de expansión o mariposa.
- **Marcas de nivel**: el borde superior es recto (apoya ahí un nivel de burbuja) y hay muescas en V en el centro de los 4 bordes, una línea horizontal grabada y una flecha ▲ que indica arriba.
- **Canal para el cable** en la cara que va contra la pared, desde el centro hasta el borde inferior. El cable baja pegado a la pared.

**Cable**
- Ruta: puerto micro-USB → por la ventana inferior hacia la cámara de aire detrás de la tablet → agujero central del eje → canal trasero de la placa → baja por la pared hasta el enchufe.
- Lo ideal es un cable micro-USB **con conector en ángulo de 90° (hacia arriba o abajo)**, que se meta enseguida detrás de la tablet. Un cable recto también funciona, aunque sobresale unos 2–3 cm por la ventana inferior.
- Deja **unos 10 cm de cable sobrante** detrás de la tablet para que el giro de ±90° no lo tense.

## 3. Qué imprimir

| Pieza | Archivo | Tamaño (mm) | Cantidad | Orientación en la cama |
|---|---|---|---|---|
| Placa de pared | `stl/placa_pared.stl` | 130 × 130 × 19,5 | 1 | Cara de la pared sobre la cama (el eje hacia arriba), tal como viene |
| Cuna | `stl/cuna.stl` | 199,2 × 145,2 × 28,5 | 1 | Fondo sobre la cama (pestañas hacia arriba), tal como viene. Cabe en 220 × 220 |
| Clip del eje | `stl/clip_eje.stl` | 42 × 44,8 × 2,4 | 1 (imprime 2: es chico y se pierde fácil) | Plano |

Configuración recomendada:

- **Material:** **PETG** es lo mejor: aguanta mejor el calor y la flexión repetida de pestañas y lengüetas. PLA también sirve, pero no pongas el soporte al sol directo ni cerca de una fuente de calor, porque el PLA se ablanda desde unos 55 °C.
- **Capa:** 0,2 mm. **Paredes / perímetros:** 3 (o 4 en la cuna). **Capas superiores e inferiores:** 4–5.
- **Relleno:** 20–25 % (giroide o cúbico) en la placa y 25–30 % en la cuna.
- **Soportes:** ninguno. Las pestañas sobresalen 2,2 mm en voladizo corto, el canal trasero de la placa es un puente de 9 mm y los avellanados se imprimen hacia arriba.
- **Adherencia:** borde (brim) de 5 mm en la cuna si tu cama tiende a despegar piezas largas.

Estimación (impresora de cama móvil tipo Ender 3 a velocidad estándar; en una impresora rápida tipo Bambu/Prusa MK4, entre un tercio y la mitad del tiempo):

| Pieza | Volumen sólido | Filamento aprox. | Tiempo aprox. |
|---|---|---|---|
| Placa | 133 cm³ | 70–90 g | 4–6 h |
| Cuna | 123 cm³ | 90–115 g | 6–8 h |
| Clip | 1,6 cm³ | 2 g | 10 min |

Son cálculos aproximados: tu laminador dará la cifra real.

**Impresión de prueba (recomendado):** antes de imprimir la cuna completa (unas 7 h), corta en el laminador una esquina de la cuna con su pestaña, de unos 40 mm, y comprueba que la tablet entra y queda firme.

## 4. Armado e instalación

1. **Marca la pared:** apoya la placa con la flecha ▲ hacia arriba, nivélala sobre su borde superior y marca los agujeros. El centro de la placa es el centro de la tablet.
2. **Pasa el cable antes de atornillar:** mete la punta micro-USB por el canal trasero de la placa, desde el borde inferior hasta el centro, y sácala por el agujero del eje.
3. **Atornilla la placa** con tacos. Revisa que las cabezas de los tornillos queden a ras o un poco hundidas.
4. **Coloca la cuna** sobre el eje en posición horizontal: el pivote de la placa entra en la ranura en arco y los topes en los agujeros de las lengüetas. El cable pasa por el centro.
5. **Pon el clip** en la ranura del eje, por delante del buje de la cuna. Se empuja de lado hasta que hace clic y se saca tirando de su lengüeta.
6. **Conecta el cable** a la tablet y acomoda el sobrante en la cámara de aire detrás de la tablet.
7. **Mete la tablet:** primero el **borde de los puertos** debajo de las dos pestañas fijas (abajo) y luego empuja el borde de arriba hasta que los dedos flexibles hagan clic.
8. **Para sacarla:** tira hacia afuera de la lengüeta de uno de los dedos de arriba y levanta ese borde.

## 5. Cómo girarla

Toma la cuna por los bordes y gírala con firmeza. Notarás que "salta" de una detención a la siguiente. Posiciones:

- **0°**: horizontal, puertos abajo.
- **+90°** (antihorario): vertical, puertos a la derecha y cámara a la izquierda.
- **−90°** (horario): vertical, puertos a la izquierda y cámara a la derecha.

No fuerces más allá: el tope está ahí para proteger el cable. Fire OS 2 rota la pantalla sola si la rotación automática está activada.

## 6. Ajustes en el script

Todas las medidas están en variables al inicio de `soporte_kindle_fire_hd7.py`. Para regenerar todo (STL e imágenes):

```bash
# macOS
/Applications/Blender.app/Contents/MacOS/Blender --background --python soporte_kindle_fire_hd7.py
# Linux / Windows (con blender en el PATH)
blender --background --python soporte_kindle_fire_hd7.py
```

Se probó con Blender 5.2. Usa el modificador booleano con el solver `EXACT` y el exportador `wm.stl_export` (Blender 4.2 o posterior). Al terminar, el script verifica que cada malla sea cerrada (manifold) y que la tablet, la cuna, el eje y el clip no choquen, y escribe el resultado en la consola (`[CHECK]` e `[INTERF]`).

Ajustes típicos:

| Problema | Variable |
|---|---|
| La tablet queda floja de lado a lado | baja `TOL` (p. ej. 0,3) |
| La tablet no entra | sube `TOL` (p. ej. 0,7) |
| Queda floja de adelante a atrás (la espalda curva no apoya bien) | baja `LIP_GAP` a 0, o pega fieltro o goma fina en los apoyos |
| Las pestañas cuestan mucho al meterla | baja `LIP_OVER` (p. ej. 1,8) |
| La detención es muy dura o muy suave | `BUMP_H` (1,2 más suave, 1,6 más dura) o `TONGUE_T` |
| La cuna gira muy apretada en el eje | sube `HUB_CLEAR` (p. ej. 0,35) |
| Tu cable tiene el conector más grueso | sube `BORE_R` (el agujero del eje) |

## 7. Riesgos y cosas por comprobar

- **Posición de los puertos, del jack y de los botones:** está confirmado en qué borde están, pero no su posición exacta. La cuna deja libre todo el centro de cada lado (80 mm en el borde de los puertos y 106 mm en los lados cortos), así que solo habría problema si algo estuviera a menos de unos 16 mm de una esquina. **Compruébalo con tu tablet** antes de imprimir.
- **Grosor real:** 10,3 mm es el máximo. Como la espalda es curva, si los apoyos caen en una zona más delgada la tablet puede quedar con algo de juego. Se arregla con fieltro adhesivo de 0,5–1 mm en los apoyos.
- **Radio de las esquinas:** no está publicado. La cuna usa 8 mm, que es seguro para cualquier radio mayor (se comprobó hasta 14 mm). Si las esquinas reales son más rectas que 8 mm, baja `POCKET_R`.
- **Batería vieja:** si notas la tablet caliente o la batería hinchada (la pantalla se levanta), desconéctala y no la dejes cargando en la pared. El soporte deja aire por detrás, pero no reemplaza una batería en mal estado.
- **PLA y calor:** en una pared al sol, el PLA puede deformarse. Usa PETG.
- **Tornillos y pared:** elige tacos según el tipo de pared. El conjunto pesa unos 0,6 kg con la tablet.

## Licencia

Igual que el resto del repositorio: [MIT](../LICENSE). Úsalo, cámbialo e imprímelo libremente.
