"""
Animacion paso a paso del soporte de pared para Kindle Fire HD 7" (2012):
como se arma y como funciona.

Usa la geometria real de soporte_kindle_fire_hd7.py (mismas medidas y piezas).

Video completo (H.264, imagenes/armado.mp4):
    /Applications/Blender.app/Contents/MacOS/Blender --background --python animacion_armado.py
Solo algunos fotogramas de control en PNG (rapido):
    ... --python animacion_armado.py -- --fotos /ruta/a/carpeta
"""

import bpy
import math
import os
import runpy
import sys
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
S = runpy.run_path(os.path.join(HERE, "soporte_kindle_fire_hd7.py"), run_name="animacion")

FPS = 30
RES = (1280, 720)
OUT = os.path.join(HERE, "imagenes", "armado.mp4")

# colores
C_WALL = (0.82, 0.80, 0.76, 1)
C_PLATE = (0.96, 0.95, 0.92, 1)
C_CRADLE = (0.22, 0.23, 0.25, 1)
C_CLIP = (0.85, 0.12, 0.12, 1)
C_TAB = (0.05, 0.05, 0.06, 1)
C_SCREEN = (0.10, 0.20, 0.32, 1)
C_SCREW = (0.70, 0.70, 0.72, 1)
C_CABLE = (0.95, 0.95, 0.95, 1)
C_TEXT = (0.06, 0.08, 0.12, 1)
C_BAR = (1.0, 1.0, 1.0, 1)
C_CLICK = (0.85, 0.12, 0.12, 1)

g = S  # atajos
CRADLE_Z, PAD_TOP, TAB_L, TAB_W = g["CRADLE_Z"], g["PAD_TOP"], g["TAB_L"], g["TAB_W"]
T = g["TAB_T_APOYO"]
FLOOR, FINGER_T, FINGER_X, FINGER_TOP = g["FLOOR"], g["FINGER_T"], g["FINGER_X"], g["FINGER_TOP"]
P_W, PLATE_T, CBORE_H, SCREW_RP = g["P_W"], g["PLATE_T"], g["CBORE_H"], g["SCREW_RP"]
POST_TOP, BOSS_TOP_G = g["POST_TOP"], g["BOSS_TOP_G"]


def colorize(ob, rgba):
    ob.color = rgba


def key(ob, frame, **props):
    for k, v in props.items():
        setattr(ob, k, v)
        ob.keyframe_insert(k, frame=frame)


def visible(ob, frames_on, frames_off=()):
    """frames_on/off: listas de fotogramas donde aparece / desaparece."""
    ob.hide_render = True
    ob.keyframe_insert("hide_render", frame=0)
    for f in frames_on:
        ob.hide_render = False
        ob.keyframe_insert("hide_render", frame=f)
    for f in frames_off:
        ob.hide_render = True
        ob.keyframe_insert("hide_render", frame=f)


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.parent = parent
    e.location = loc
    return e


def cable(name, pts, radius=1.7):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 3
    cu.use_fill_caps = True
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (c[0], c[1], c[2], 1)
    sp.order_u = 3
    sp.use_endpoint_u = True
    sp.resolution_u = 24
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def text(name, body, size, loc, parent, rgba=C_TEXT):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.size = size
    cu.space_line = 1.1
    ob = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent = parent
    ob.location = loc
    colorize(ob, rgba)
    return ob


def look(cam, loc, target):
    f = (Vector(target) - Vector(loc)).normalized()
    r = f.cross(Vector((0, 1, 0))).normalized()
    u = r.cross(f)
    # sube la camara un poco para que el objeto quede debajo de la barra de titulos
    dist = (Vector(target) - Vector(loc)).length
    cam.location = Vector(loc) + u * (0.12 * dist * 20.25 / 40.0)
    cam.rotation_euler = Matrix((r, u, -f)).transposed().to_euler()


ZOOM = 1.45   # >1 aleja la camara de todas las tomas


def cam_key(cam, frame, loc, target):
    loc = Vector(target) + (Vector(loc) - Vector(target)) * ZOOM
    look(cam, loc, target)
    cam.keyframe_insert("location", frame=frame)
    cam.keyframe_insert("rotation_euler", frame=frame)


def build_scene():
    S["reset"]()
    scn = bpy.context.scene
    plate = S["build_plate"]()
    cradle = S["build_cradle"]()
    clip = S["build_clip"](2.4)

    # separar los dedos flexibles de la cuna para poder animarlos
    hy = P_W / 2
    fingers = []
    for sx in (-1, 1):
        x0, x1 = sorted((sx * FINGER_X[0], sx * FINGER_X[1]))
        mk = lambda n: S["box"](n, x0, x1, hy - 3.0, hy + FINGER_T + 3.0, FLOOR + 0.01, FINGER_TOP + 1)
        f = S["dup"](cradle, f"dedo_{sx}")
        S["boolean"](f, mk("fb"), 'INTERSECT')
        S["boolean"](cradle, mk("fc"), 'DIFFERENCE')
        fingers.append(f)

    wall = S["poly_prism"]("pared", S["rrect"](5000, 4000, 1), -3, -0.01)
    tab = S["poly_prism"]("tablet", S["rrect"](TAB_L, TAB_W, 10.0), 0, T)
    scr = S["poly_prism"]("pantalla", S["rrect"](151.0, 94.5, 0.5), T + 0.4, T + 0.8)
    camdot = S["cyl"]("camara", 2.0, T + 0.4, T + 0.9, 0, TAB_W / 2 - 10.5, 24)
    port = S["box"]("puerto", -4, 4, -TAB_W / 2 - 0.3, -TAB_W / 2 + 0.5, 3.5, 6.5)

    screws = []
    for deg in (45, 135, 225, 315):
        a = math.radians(deg)
        x, y = SCREW_RP * math.cos(a), SCREW_RP * math.sin(a)
        sc = S["cyl"]("tornillo", 4.0, 0, 2.8, 0, 0, 32)
        S["union"](sc, [S["cyl"]("vastago", 2.0, -30, 0.1, 0, 0, 16)])
        S["boolean"](sc, S["box"]("ranura2", -2.6, 2.6, -0.4, 0.4, 2.0, 3.0), 'DIFFERENCE')
        sc["xy"] = (x, y)
        screws.append(sc)

    for ob, c in ((wall, C_WALL), (plate, C_PLATE), (cradle, C_CRADLE), (clip, C_CLIP), (tab, C_TAB),
                  (scr, C_SCREEN), (camdot, C_SCREEN), (port, C_SCREW)):
        colorize(ob, c)
    for f in fingers:
        colorize(f, C_CRADLE)
    for s in screws:
        colorize(s, C_SCREW)
    return scn, plate, cradle, clip, fingers, wall, (tab, scr, camdot, port), screws


def main():
    scn, plate, cradle, clip, fingers, wall, tab_parts, screws = build_scene()
    tab, scr, camdot, port = tab_parts

    # ---------------- jerarquia ----------------
    pivot = empty("giro")                                   # gira la cuna con todo lo que lleva
    cradle.parent = pivot
    clip.parent = pivot
    hy = P_W / 2
    fpiv = []
    for f, sx in zip(fingers, (-1, 1)):
        e = empty(f"bisagra_dedo_{sx}", (0, hy + FINGER_T / 2, FLOOR), cradle)
        f.parent = e
        f.location = (0, -(hy + FINGER_T / 2), -FLOOR)
        fpiv.append(e)
    hinge = empty("bisagra_tablet", (0, -TAB_W / 2, CRADLE_Z + PAD_TOP), pivot)
    for o in (tab, scr, camdot, port):
        o.parent = hinge
        o.location = (0, TAB_W / 2, 0)

    # ---------------- cables ----------------
    zc = 2.5
    cab_a = cable("cable_pared", [(0, -420, zc), (0, -200, zc), (0, -70, zc), (0, -20, zc), (0, -4, zc + 2),
                                  (0, 0, 9), (0, 0, POST_TOP - 2)])
    zf = CRADLE_Z + FLOOR + 1.9
    zp = CRADLE_Z + PAD_TOP + 5.0
    cab_b = cable("cable_tablet", [(0, 0, POST_TOP - 2), (0, 0, POST_TOP + 2.5), (-7, -18, zf + 3),
                                   (-12, -36, zf), (-12, -56, zf), (-8, -70, zf + 4), (-2, -78, zp),
                                   (0, -TAB_W / 2 - 1, zp)])
    cab_b.parent = pivot
    for c in (cab_a, cab_b):
        colorize(c, C_CABLE)

    # ---------------- camara y textos ----------------
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 40
    cam_data.clip_start = 1
    cam_data.clip_end = 5000
    cam = bpy.data.objects.new("cam", cam_data)
    scn.collection.objects.link(cam)
    scn.camera = cam
    # en el plano de la camara a 100 unidades se ven 90 x 50,6 (sensor 36 mm, lente 40 mm, 16:9)
    D = 100.0
    W, H = 36.0 / 40.0 * D, 36.0 / 40.0 * D * 9 / 16
    bar = S["box"]("barra", -W / 2 - 1, W / 2 + 1, H / 2 - 12.5, H / 2 + 1, -0.01, 0.0)
    bar.parent = cam
    bar.location = (0, 0, -D - 0.2)
    colorize(bar, C_BAR)

    # ---------------- linea de tiempo (fotogramas) ----------------
    STEPS = [  # (inicio, titulo, subtitulo)
        (0, "1. Atornilla la placa a la pared",
         "La flecha de la placa va hacia arriba.\nApoya un nivel en su borde de arriba."),
        (165, "2. Pasa el cable",
         "Va por el canal de atrás de la placa\ny sale por el centro del eje."),
        (285, "3. Pon la cuna en el eje",
         "Entra en horizontal y hace clic."),
        (405, "4. Pon el clip rojo: es el seguro",
         "Se mete de lado en la ranura del eje.\nSin el clip, la cuna se podría salir."),
        (585, "5. Conecta el cable y mete la tablet",
         "Primero el borde del cargador bajo las pestañas\nde abajo; luego empuja el borde de arriba."),
        (885, "6. Gira entre horizontal y vertical",
         "Hace clic cada 90°."),
        (1125, "6. Gira entre horizontal y vertical",
         "Un tope no deja pasar de 90°:\nasí el cable no se enreda."),
        (1335, "7. Para sacar la tablet",
         "Tira de la lengüeta de arriba\ny levanta la tablet."),
        (1545, "Listo", "Panel de pared para Kindle Fire HD 7\"."),
    ]
    END = 1620
    for i, (f0, title, sub) in enumerate(STEPS):
        f1 = STEPS[i + 1][0] if i + 1 < len(STEPS) else END + 1
        t1 = text(f"titulo{i}", title, 3.6, (-W / 2 + 2.5, H / 2 - 5.0, -D), cam)
        t2 = text(f"sub{i}", sub, 2.4, (-W / 2 + 2.5, H / 2 - 8.6, -D), cam, (0.25, 0.27, 0.32, 1))
        for t in (t1, t2):
            visible(t, [f0], [f1])

    def click_popup(frame, label="¡clic!"):
        t = text(f"clic{frame}", label, 4.0, (W / 2 - 36, -H / 2 + 4, -D), cam, C_CLICK)
        visible(t, [frame], [frame + 20])

    # ---- paso 1: placa y tornillos
    key(plate, 0, location=(0, 0, 140))
    key(plate, 60, location=(0, 0, 0))
    for i, sc in enumerate(screws):
        x, y = sc["xy"]
        f0 = 70 + i * 12
        visible(sc, [f0 - 1])
        key(sc, f0, location=(x, y, 60), rotation_euler=(0, 0, 0))
        key(sc, f0 + 40, location=(x, y, PLATE_T - CBORE_H), rotation_euler=(0, 0, math.radians(720)))
    cam_key(cam, 0, (120, -160, 330), (0, 0, 0))
    cam_key(cam, 150, (110, -150, 300), (0, 0, 0))

    # ---- paso 2: cable
    cab_a.data.bevel_factor_end = 0.0
    cab_a.data.keyframe_insert("bevel_factor_end", frame=170)
    cab_a.data.bevel_factor_end = 1.0
    cab_a.data.keyframe_insert("bevel_factor_end", frame=260)
    cam_key(cam, 270, (190, -250, 250), (0, -40, 10))

    # ---- paso 3: cuna
    visible(cradle, [289])
    for f in fingers:
        visible(f, [289])
    key(cradle, 290, location=(0, 0, 160))
    key(cradle, 360, location=(0, 0, CRADLE_Z))
    click_popup(362)
    cam_key(cam, 300, (140, -150, 400), (0, 0, 15))
    cam_key(cam, 400, (140, -150, 400), (0, 0, 15))

    # ---- paso 4: clip
    visible(clip, [409])
    key(clip, 410, location=(0, -90, BOSS_TOP_G))
    key(clip, 480, location=(0, 0, BOSS_TOP_G))
    click_popup(482)
    key(clip, 500, scale=(1, 1, 1))
    key(clip, 512, scale=(1.25, 1.25, 1.25))
    key(clip, 524, scale=(1, 1, 1))
    key(clip, 536, scale=(1.25, 1.25, 1.25))
    key(clip, 548, scale=(1, 1, 1))
    cam_key(cam, 430, (60, -75, 175), (0, 0, 15))
    cam_key(cam, 560, (60, -75, 175), (0, 0, 15))

    # ---- paso 5: cable a la tablet + tablet
    cab_b.data.bevel_factor_end = 0.0
    visible(cab_b, [589])
    cab_b.data.keyframe_insert("bevel_factor_end", frame=590)
    cab_b.data.bevel_factor_end = 1.0
    cab_b.data.keyframe_insert("bevel_factor_end", frame=650)
    cam_key(cam, 600, (110, -130, 470), (0, -5, 20))
    hinge_home = (0, -TAB_W / 2, CRADLE_Z + PAD_TOP)
    for o in (tab, scr, camdot, port):
        visible(o, [659])
    key(hinge, 660, location=(0, -TAB_W / 2 - 25, CRADLE_Z + PAD_TOP + 90),
        rotation_euler=(math.radians(40), 0, 0))
    key(hinge, 730, location=hinge_home, rotation_euler=(math.radians(32), 0, 0))
    key(hinge, 810, location=hinge_home, rotation_euler=(0, 0, 0))
    for e in fpiv:
        key(e, 790, rotation_euler=(0, 0, 0))
        key(e, 804, rotation_euler=(math.radians(-5), 0, 0))
        key(e, 812, rotation_euler=(0, 0, 0))
    click_popup(812)
    cam_key(cam, 860, (110, -130, 470), (0, -5, 20))

    # ---- paso 6: giro
    cam_key(cam, 890, (60, -80, 660), (0, 0, 20))
    key(pivot, 900, rotation_euler=(0, 0, 0))
    key(pivot, 960, rotation_euler=(0, 0, math.radians(90)))
    click_popup(960, "¡clic! (vertical)")
    key(pivot, 1020, rotation_euler=(0, 0, math.radians(90)))
    key(pivot, 1080, rotation_euler=(0, 0, 0))
    click_popup(1080, "¡clic! (horizontal)")
    key(pivot, 1140, rotation_euler=(0, 0, 0))
    key(pivot, 1190, rotation_euler=(0, 0, math.radians(90)))
    key(pivot, 1215, rotation_euler=(0, 0, math.radians(96)))
    click_popup(1215, "tope")
    key(pivot, 1222, rotation_euler=(0, 0, math.radians(94)))
    key(pivot, 1230, rotation_euler=(0, 0, math.radians(96)))
    key(pivot, 1250, rotation_euler=(0, 0, math.radians(90)))
    key(pivot, 1290, rotation_euler=(0, 0, math.radians(90)))
    key(pivot, 1330, rotation_euler=(0, 0, 0))
    cam_key(cam, 1330, (60, -80, 660), (0, 0, 20))

    # ---- paso 7: sacar la tablet
    cam_key(cam, 1360, (110, -130, 470), (0, -5, 20))
    for e in fpiv:
        key(e, 1370, rotation_euler=(0, 0, 0))
        key(e, 1390, rotation_euler=(math.radians(-6), 0, 0))
        key(e, 1440, rotation_euler=(math.radians(-6), 0, 0))
        key(e, 1460, rotation_euler=(0, 0, 0))
    key(hinge, 1395, location=hinge_home, rotation_euler=(0, 0, 0))
    key(hinge, 1450, location=hinge_home, rotation_euler=(math.radians(32), 0, 0))
    key(hinge, 1520, location=(0, -TAB_W / 2 - 25, CRADLE_Z + PAD_TOP + 110),
        rotation_euler=(math.radians(40), 0, 0))
    cab_b.data.bevel_factor_end = 1.0
    cab_b.data.keyframe_insert("bevel_factor_end", frame=1440)
    cab_b.data.bevel_factor_end = 0.9
    cab_b.data.keyframe_insert("bevel_factor_end", frame=1470)

    # ---- final
    key(hinge, 1545, location=hinge_home, rotation_euler=(0, 0, 0))
    cam_key(cam, 1545, (110, -130, 470), (0, -5, 20))
    cam_key(cam, END, (150, -110, 500), (0, -5, 20))

    # ---------------- render ----------------
    scn.frame_start, scn.frame_end = 0, END
    scn.render.fps = FPS
    scn.render.engine = 'BLENDER_WORKBENCH'
    sh = scn.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'OBJECT'
    sh.show_cavity = True
    sh.cavity_type = 'BOTH'
    sh.show_object_outline = True
    sh.show_shadows = False
    scn.display.render_aa = '8'
    scn.view_settings.view_transform = 'Standard'   # colores fieles (sin el tono lavado de AgX)
    scn.render.resolution_x, scn.render.resolution_y = RES
    scn.render.resolution_percentage = 100

    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--fotos" in argv:
        out = argv[argv.index("--fotos") + 1]
        os.makedirs(out, exist_ok=True)
        scn.render.image_settings.file_format = 'PNG'
        for f in (40, 130, 230, 340, 470, 520, 640, 720, 805, 960, 1080, 1215, 1430, 1600):
            scn.frame_set(f)
            scn.render.filepath = os.path.join(out, f"f{f:04d}.png")
            bpy.ops.render.render(write_still=True)
        return

    ims = scn.render.image_settings
    if hasattr(ims, "media_type"):
        ims.media_type = 'VIDEO'
    ims.file_format = 'FFMPEG'
    scn.render.ffmpeg.format = 'MPEG4'
    scn.render.ffmpeg.codec = 'H264'
    scn.render.ffmpeg.constant_rate_factor = 'HIGH'
    scn.render.ffmpeg.ffmpeg_preset = 'GOOD'
    scn.render.use_file_extension = False
    scn.render.filepath = OUT
    bpy.ops.render.render(animation=True)
    print("[VIDEO]", OUT)


main()
