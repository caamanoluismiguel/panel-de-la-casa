# Soporte de pared giratorio para Kindle Fire HD 7" (2012)

Soporte imprimible en 3D para usar una **Kindle Fire HD de 7 pulgadas de 2012** (primera Fire HD de 7", Fire OS 2 / Android 4.0) como panel fijo en la pared, siempre conectada al cargador.

- Una **placa** que se atornilla a la pared.
- Una **cuna** donde la tablet entra **a presión** (pestañas flexibles, sin tornillos en la tablet).
- La cuna **gira** sobre la placa entre **horizontal y vertical**, con **detenciones firmes cada 90°** y un **tope** que no deja pasar de ±90° (así el cable no se enrolla).
- El cable de carga pasa por el **centro hueco del eje**, de modo que girar no lo tensa.
- La pantalla queda a unos 37 mm de la pared.
- Tres piezas, todas se imprimen **sin soportes**. Pensado para una **Bambu Lab A1** (cama de 256 × 256 mm).

| Horizontal | Vertical |
|---|---|
| ![horizontal](imagenes/ensamblado_horizontal.png) | ![vertical](imagenes/ensamblado_vertical.png) |

| Despiece | Placa de pared | Cuna por detrás |
|---|---|---|
| ![despiece](imagenes/despiece.png) | ![placa](imagenes/placa_frente.png) | ![cuna](imagenes/cuna_trasera.png) |

**Video paso a paso (54 s):** [imagenes/armado.mp4](imagenes/armado.mp4) muestra cómo se arma y cómo gira. Se regenera con `animacion_armado.py`.

### Para qué sirve cada pieza

| Pieza | Color en las imágenes | Para qué sirve |
|---|---|---|
| **Placa de pared** | naranja | Va atornillada a la pared. Tiene el **eje** (el cilindro del centro), los 4 topes del "clic" y el pivote que limita el giro. |
| **Cuna** | azul | Sostiene la tablet y gira sobre el eje. |
| **Clip del eje** | rojo (la "herradura") | Es el **seguro** que impide que la cuna se salga del eje. Se mete de lado en la ranura de la punta del eje, por delante de la cuna. Sin el clip, la cuna se podría sacar tirando hacia afuera. Solo se quita para desarmar. |

---

## 1. Medidas de la tablet

| Dato | Valor usado | Estado | Fuente |
|---|---|---|---|
| Alto × ancho × grosor | 193 × 137 × 10,3 mm | **Confirmado** (coinciden varias fuentes) | Engadget, GSMArena, Laptop Mag (7,6 × 5,4 × 0,4 in) |
| Grosor sobre los apoyos | 10,3 mm (`TAB_T_APOYO`) | Medido con regla en una unidad real: ≈ 10 mm. Se deja 10,3 por seguridad | — |
| Peso | 395 g | Confirmado | GSMArena, Notebookcheck |
| Pantalla | 7", 1280 × 800 (área activa ≈ 151 × 94 mm) | Confirmado (área activa calculada) | GSMArena, iFixit |
| Marco alrededor de la pantalla | ≈ 21 mm por lado | Calculado | (193 − 151)/2 y (137 − 94)/2 |
| Radio de las esquinas | 10 mm (modelo de vista previa) | **Estimado**. En una unidad real las esquinas son más redondas que 8 mm | No publicado. La cuna se comprobó con radios de 8, 10 y 14 mm |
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

> **Antes de imprimir la cuna, haz las piezas de prueba (sección 4).** Son la forma segura de saber que tu tablet cabe. Si algo no encaja, cambia la variable indicada al inicio del script y vuelve a generar los STL.

## 2. Cómo funciona el diseño

**Cuna**
- Hueco de 194,3 × 138 mm: la tablet más **0,65 mm de holgura por lado en el largo** y **0,5 mm en el ancho**. La pestaña queda a 0,35 mm de la cara frontal.
- La tablet descansa sobre **4 apoyos de 14 mm**. Detrás queda una cámara de aire que sirve para **ventilar** (la batería es vieja) y para **pasar el cable**. Entre la punta del eje y la espalda de la tablet quedan 6,75 mm para el cable.
- **4 pestañas** cerca de las esquinas, sobre los lados largos. Entran 2,2 mm sobre el marco, lejos de la pantalla (el marco mide unos 21 mm).
  - Las **dos de abajo son fijas**.
  - Las **dos de arriba van en dedos flexibles** de 1,8 mm de espesor, separados por ranuras de 1,5 mm que terminan en agujeros redondos de Ø2 mm. La unión con el fondo tiene un filete de radio 2 mm para que no se partan por la capa.
  - Esos dedos tienen una **rampa de entrada a 50°**: al empujar la tablet se abren 1,7 mm y cierran con un clic.
  - Al abrirse, el material se deforma **0,82 %** en la raíz, por debajo del 1 % que aguanta tanto el PETG como el PLA. Para abrir cada dedo hace falta una fuerza de unos 6,6 N en PETG (≈ 0,7 kg) o 9,6 N en PLA.
  - Cada dedo tiene una **lengüeta** por fuera para tirar de él.
- Los lados cortos y el centro de los lados largos tienen **ventanas grandes** con esquinas redondeadas (radio 2 mm). Quedan libres:
  - los botones y el jack (lado derecho);
  - el micrófono y la cámara (arriba);
  - los puertos (abajo);
  - la salida de aire.
- En el lado de los puertos la ventana baja hasta el fondo para que pase el conector. En el lado de arriba hay una **muesca para el dedo** que también baja hasta el fondo: sirve para meter el dedo detrás de la tablet al sacarla.
- Hay **2 ganchos** en el piso de la cuna para llevar el cable desde el puerto hasta el eje.
- **Ranuras de ventilación** en el fondo, debajo de los dos parlantes traseros y en franjas arriba y abajo.

**Giro y detenciones**
- La placa tiene un **eje hueco** de Ø30 mm con un agujero de Ø18 mm por donde pasa el conector micro-USB. La boca del agujero tiene un chaflán de 1 mm para no lastimar el cable. La cuna entra en el eje con 0,35 mm de holgura, y el agujero de la cuna tiene un chaflán de 0,6 mm para que entre fácil. La traba el **clip rojo**.
- **Detenciones cada 90°**:
  - La placa tiene 4 topes semiesféricos de 1,2 mm de alto a 30 mm del centro.
  - La cuna tiene, por detrás, un **anillo rebajado de 1,7 mm** por donde corren los topes sin tocar nada.
  - Sobre ese anillo cruzan 4 **lengüetas flexibles** con un agujero de Ø4 mm y cantos achaflanados a 45°.
  - Al llegar a cada posición, los topes suben por el chaflán, doblan la lengüeta y caen en el agujero: es el "clic", firme y sin juego.
- **Tope de giro**: un pivote de Ø6 mm en la placa corre por una ranura en arco de la cuna. El recorrido va de **−90° a +90°**: vertical hacia un lado, horizontal y vertical hacia el otro. No puede dar la vuelta completa, así que el cable no se enrolla. El tope duro frena unos 6° después de la detención de 90°.
- La cuna no puede salirse sola. Para sacarla hay que quitar el clip a mano.

**Placa de pared**
- 130 × 130 × 8 mm. Queda escondida detrás de la cuna en las dos orientaciones.
- **4 ranuras en arco** para tornillos #8 o de 4 mm, con **caja cilíndrica de Ø10,5 × 3,5 mm** para la cabeza. Las cabezas quedan hundidas y la cuna gira por encima.
  - Las ranuras dejan girar la placa **±3°** después de presentar los tornillos, para nivelarla.
  - Ninguna cabeza queda debajo de la ranura del tope: las cajas llegan hasta 47,7 mm del centro y la ranura empieza en 52,5 mm.
- **Marcas de nivel**: el borde superior es recto (apoya ahí un nivel de burbuja) y hay muescas en V en el centro de los 4 bordes, una línea horizontal grabada y una flecha ▲ que indica arriba.
- **Canal para el cable en cruz** en la cara que va contra la pared. El cable puede salir hacia abajo, arriba, la izquierda o la derecha, según dónde esté el enchufe.

**Cable**
- Ruta: puerto micro-USB → ventana inferior → ganchos del piso → agujero central del eje → canal trasero de la placa → baja por la pared hasta el enchufe.
- Usa un cable **delgado (3,5 mm o menos)**. Lo mejor es un **adaptador micro-USB magnético en L**: la tablet se suelta sin forzar el puerto y el conector en L se mete enseguida detrás de la tablet. Un cable recto también funciona, aunque sobresale unos 2–3 cm por la ventana inferior.
- No hace falta dejar mucho cable sobrante: el giro es de ±90° y el cable pasa justo por el centro del eje.

## 3. Qué imprimir y cómo (Bambu Lab A1)

| Pieza | Archivo | Tamaño (mm) | Material | Orientación en la cama |
|---|---|---|---|---|
| Placa de pared | `stl/placa_pared.stl` | 130 × 130 × 19,6 | PLA Basic o PETG HF | Cara de la pared sobre la cama (eje hacia arriba), tal como viene |
| Cuna | `stl/cuna.stl` | 199,5 × 144,4 × 31,8 | **PETG HF** | Fondo sobre la cama (pestañas hacia arriba), tal como viene |
| Clip del eje | `stl/clip_eje_2.4.stl`, `_2.5`, `_2.6` | 42 × 44,8 × 2,4–2,6 | **PETG HF** | Plano. Imprime los tres; las muescas de la lengüeta (1, 2 o 3) indican el espesor |

**Tamaño de cama:**
- La cuna, de unos 200 × 145 mm, **cabe en la A1** (256 × 256 mm) incluso con un brim de 5 mm.
- También cabe en la P1S, P1P, X1C y H2D.
- **No cabe en la A1 mini** (180 × 180 mm) ni en camas de 180 × 180.

**Material:**
- La cuna y el clip van en **PETG**: se doblan muchas veces y aguantan mejor el calor.
- El PLA se ablanda desde unos 55 °C y con flexión constante se deforma con el tiempo ("creep"), así que **no lo uses para la cuna**.
- La placa no se dobla, así que puede ir en PLA o PETG.
- Las piezas de prueba van en el mismo material que la pieza final que prueban.

**Perfiles en Bambu Studio:** impresora "Bambu Lab A1 0.4 nozzle", proceso "0.20mm Standard @BBL A1", **placa de cama texturizada PEI**. Con PETG no hace falta pegamento en la placa texturizada. Si alguna vez usas la placa lisa, ponle pegamento en barra para que el PETG no la arranque.

| Ajuste | Cuna (PETG HF) | Clip (PETG HF) | Placa (PLA Basic o PETG HF) |
|---|---|---|---|
| Perfil de filamento | Bambu PETG HF | Bambu PETG HF | Bambu PLA Basic / Bambu PETG HF |
| Boquilla | 240–250 °C (el perfil usa ~245) | 240–250 °C | PLA 220 °C / PETG 240–250 °C |
| Cama | 75–80 °C | 75–80 °C | PLA 55–65 °C / PETG 75–80 °C |
| Ventilador de pieza | 20–40 % | 20–40 % | PLA según perfil / PETG 20–40 % |
| Perímetros (paredes) | **4** | – | **4** |
| Capas superiores / inferiores | **6 / 6** | – | 5 / 5 |
| Relleno | **35 % giroide** | **100 %** | **25 % giroide** |
| Compensación de pata de elefante | 0,15–0,2 mm | 0,15–0,2 mm | 0,15–0,2 mm |
| Soportes | **No** | No | No |
| Brim | **4–5 mm** | No | No |

Nada necesita soportes:
- las pestañas sobresalen 2,2 mm en voladizo corto;
- el canal trasero de la placa es un puente de 9 mm;
- las cajas de los tornillos se imprimen hacia arriba;
- los ganchos del cable tienen el voladizo en chaflán.

**Estimación en la A1** (es aproximada; Bambu Studio dará la cifra exacta):

| Pieza | Volumen sólido | Filamento aprox. | Tiempo aprox. |
|---|---|---|---|
| Cuna (PETG HF) | 122 cm³ | 115–135 g | 3,5–5 h |
| Placa (PLA o PETG) | 124 cm³ | 75–90 g | 2,5–3,5 h |
| Clip × 3 (PETG HF) | 1,7 cm³ c/u | 2 g c/u | 20 min los tres |

## 4. Piezas de prueba (hazlas en este orden)

Están en `stl/pruebas/`. Salvo los anillos y la pared de ranuras (que son calibres), son **recortes exactos de las piezas finales**: si la prueba encaja, la pieza final también. Imprímelas en el **mismo material** que la pieza final que prueban.

| # | Archivo | Qué prueba | Material | Tamaño (mm) | Aprox. |
|---|---|---|---|---|---|
| T0 | `T0_eje.stl` | Trozo del eje real (con su ranura del clip) sobre una base de 2 mm | igual que la placa | 40 × 40 × 13,6 | 8 g, 25 min |
| T0 | `T0_anillos.stl` | 3 anillos con agujeros de 30,5 / 30,6 / 30,7 mm (1, 2 y 3 muescas). El de 30,7 es el de la cuna | PETG HF | 130 × 40 × 7 | 12 g, 35 min |
| T0 | `T0_ranuras.stl` | Pared de 2,6 mm con ranuras de 1,0 / 1,5 / 2,0 mm (1, 2 y 3 muescas) terminadas en agujero de Ø2 | PETG HF | 60 × 10 × 22 | 5 g, 15 min |
| T1a | `T1a_marco.stl` | Marco plano de 2 mm con el **contorno exacto del hueco**. Las muescas marcan dónde empiezan ventanas y pestañas | PETG HF | 199,5 × 143,2 × 2 | 4 g, 20 min |
| T1b | `T1b_dedo.stl` | Franja de la cuna (x = 60–92 mm) con una pestaña fija y un dedo flexible reales; el fondo va recortado | PETG HF | 40 × 144 × 32 | 20 g, 1 h |
| T2 | `T2_placa.stl` + `T2_cuna.stl` | Eje con los 4 topes y un trozo de cuna con 2 lengüetas y el buje; se arma con un clip | placa: igual que la placa; cuna: PETG HF | 76 × 76 × 14,6 y 104 × 46 × 7 | 21 g, 1 h |

Criterios de aprobado:

1. **T0**
   - El anillo de **30,7 mm** entra en el eje y gira sin juego lateral notable. Si solo entra el de 30,7 con esfuerzo, sube `HUB_CLEAR` a 0,45. Si el de 30,5 entra suelto, puedes bajarlo a 0,25.
   - Uno de los tres clips entra en la ranura con un clic y no se cae solo.
   - La ranura de **1,5 mm** sale abierta de arriba abajo, sin hilos que la crucen. Si se cierra, sube `SLIT` a 2,0.
2. **T1a**
   - Pon el marco sobre la mesa y mete la tablet dentro: debe entrar sin forzar y moverse menos de 1 mm hacia cada lado.
   - Revisa que los puertos y botones queden frente a las ventanas: entre las muescas, no encima de la pared.
   - Si queda justa, sube `TOL_L` o `TOL_W` en 0,15. Si baila, bájalos.
3. **T1b**
   - Mete el borde de la tablet: primero bajo la pestaña fija, luego empuja contra el dedo. Debe entrar con un clic firme y, al tirar, no salir sin abrir el dedo.
   - Repite 20 veces: el dedo no debe quedar abierto ni mostrar grietas blancas en la raíz.
   - Si queda floja de adelante a atrás, baja `LIP_GAP` (0,2) o pega fieltro de 0,5 mm en los apoyos.
4. **T2**
   - Arma con el clip que pasó T0. Gira con la mano: debe correr suave, sin trabarse, y dar **un clic claro cada 90°**.
   - Si el clic es muy blando, sube `BUMP_H` a 1,3. Si cuesta demasiado, bájalo a 1,1.

## 5. Instalación en la pared

**Altura:** el centro de la placa a **1,45–1,50 m** del piso, que es la altura de los ojos para la mayoría.

**No taladres justo encima del enchufe ni en vertical de él:** por ahí suelen bajar los cables eléctricos dentro de la pared. Ponte unos 15–20 cm a un lado, o usa un detector de cables.

**Tornillos y tacos según la pared** (usa 4 tornillos):

| Pared | Broca | Taco | Tornillo |
|---|---|---|---|
| Concreto / ladrillo macizo | 6 mm | chazo plástico de 1/4" | #8 × 1½" de cabeza plana o redonda (cabeza de hasta 10 mm) |
| Bloque o ladrillo hueco | 6 mm | **chazo largo** (que pase la cara del bloque) o taco para hueco | #8 × 1½"–2" |
| Drywall / panel de yeso | según el taco | **mariposa** o taco de expansión metálico para drywall | el que traiga el taco (4 mm) |

## 6. Armado

1. **Marca la pared:** apoya la placa con la flecha ▲ hacia arriba, ponle un nivel en el borde superior y marca el centro de las 4 ranuras.
2. **Pasa el cable antes de atornillar:** elige por qué brazo del canal en cruz sale (hacia el enchufe), mete la punta micro-USB por ese canal hasta el centro y sácala por el agujero del eje.
3. **Atornilla la placa** sin apretar del todo. Nivela girándola un poco (las ranuras dejan ±3°) y aprieta. Las cabezas deben quedar dentro de las cajas.
4. **Coloca la cuna** sobre el eje en posición horizontal: el pivote de la placa entra en la ranura en arco y la cuna hace clic. El cable pasa por el centro.
5. **Pon el clip rojo** en la ranura del eje, por delante del buje de la cuna. Se empuja de lado hasta que hace clic y se saca tirando de su lengüeta.
6. **Pasa el cable** por los 2 ganchos del piso de la cuna hasta la ventana de abajo y conéctalo a la tablet.
7. **Mete la tablet:** primero el **borde de los puertos** debajo de las dos pestañas fijas (abajo) y luego empuja el borde de arriba hasta que los dedos flexibles hagan clic.
8. **Para sacarla:** tira hacia afuera de la lengüeta de uno de los dedos de arriba, mete el dedo por la muesca superior y levanta ese borde.

## 7. Cómo girarla

Toma la cuna por los bordes y gírala con firmeza. Notarás que "salta" de una detención a la siguiente. Posiciones:

- **0°**: horizontal, puertos abajo.
- **+90°** (antihorario): vertical, puertos a la derecha y cámara a la izquierda.
- **−90°** (horario): vertical, puertos a la izquierda y cámara a la derecha.

No fuerces más allá: el tope está ahí para proteger el cable. Fire OS 2 rota la pantalla sola si la rotación automática está activada.

## 8. Cuidado de la batería (la tablet es de 2012)

- **Cargador de 5 V y 2 A**, de buena marca. No uses cargadores rápidos de más voltaje.
- Si puedes, pon un **enchufe programable** que dé corriente solo algunas horas al día, para que la batería no pase todo el tiempo al 100 %.
- **Una vez al mes**, saca la tablet y ponla **boca abajo sobre una mesa plana**. Si se balancea, o la pantalla se ve levantada en un borde, la batería se está hinchando: desconéctala y no la vuelvas a poner en la pared.
- Si la notas muy caliente al tacto, desconéctala.

## 9. Ajustes en el script

Todas las medidas están en variables al inicio de `soporte_kindle_fire_hd7.py`. Para regenerar todo (STL, pruebas e imágenes):

```bash
# macOS
/Applications/Blender.app/Contents/MacOS/Blender --background --python soporte_kindle_fire_hd7.py
# Linux / Windows (con blender en el PATH)
blender --background --python soporte_kindle_fire_hd7.py
```

Se probó con Blender 5.2. Usa el solver booleano `MANIFOLD` (Blender 4.5 o posterior); en versiones anteriores cambia `SOLVER = 'EXACT'`.

Al terminar, el script comprueba y escribe en la consola:
- que cada malla sea cerrada (`[CHECK]`);
- un **barrido de giro de 0° a 90° cada 5°**, en el que la placa no puede tocar la parte rígida de la cuna (`[GIRO]`);
- que el tope frene pasados los 90°;
- que la tablet entre y quede retenida (`[TABLET]`);
- que los tornillos no queden bajo la ranura del tope (`[TORNILLOS]`);
- la deformación de los dedos (`[DEDOS]`).

Si algo falla, lo marca con `!!! FALLO` y termina con error.

| Problema | Variable |
|---|---|
| La tablet queda floja de lado a lado | baja `TOL_L` / `TOL_W` (p. ej. −0,15) |
| La tablet no entra | sube `TOL_L` / `TOL_W` (p. ej. +0,15) |
| Queda floja de adelante a atrás | baja `LIP_GAP` (0,2) o `TAB_T_APOYO` a lo que midas, o pega fieltro en los apoyos |
| Los dedos cuestan mucho | baja `LIP_OVER` (p. ej. 1,9) o `FINGER_T` (1,6) |
| La detención es muy dura o muy suave | `BUMP_H` (1,1 más suave, 1,3 más dura) |
| La cuna gira apretada en el eje | sube `HUB_CLEAR` (p. ej. 0,45) |
| Tu cable tiene el conector más grueso | sube `BORE_R` (el agujero del eje) |

## 10. Riesgos y cosas por comprobar

- **Posición de los puertos, del jack y de los botones:** está confirmado en qué borde están, pero no su posición exacta. La cuna deja libre el centro de cada lado (80 mm en el borde de los puertos y 106 mm en los lados cortos). El marco de prueba T1a sirve para verlo con la tablet real antes de imprimir la cuna.
- **Grosor real:** 10,3 mm es el máximo y en una unidad real se midió ≈ 10 mm con regla. Como la espalda es curva, la tablet puede quedar con algo de juego. Se arregla con fieltro adhesivo de 0,5 mm en los apoyos.
- **Radio de las esquinas:** no está publicado. La cuna usa 8 mm, que sirve para cualquier radio mayor (se comprobó hasta 14 mm).
- **Batería vieja:** ver la sección 8.
- **PLA en la cuna:** no lo recomiendo. Los dedos aguantarían la deformación (0,82 %), pero el PLA se deforma con el calor y con el tiempo bajo carga.

## Licencia

Igual que el resto del repositorio: [MIT](../LICENSE). Úsalo, cámbialo e imprímelo libremente.
