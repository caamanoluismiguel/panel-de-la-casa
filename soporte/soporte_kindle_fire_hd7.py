"""
Soporte de pared giratorio para Kindle Fire HD 7" (2012, 1.a generacion HD).

Uso (desde la carpeta del archivo o con ruta absoluta):
    blender --background --python soporte_kindle_fire_hd7.py
    # macOS:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python soporte_kindle_fire_hd7.py

Genera en ./stl/ las piezas en milimetros (1 unidad = 1 mm), en ./stl/pruebas/
las piezas de prueba (recortes de las piezas finales) y en ./imagenes/ las vistas
previas. Todas las medidas estan en las variables de abajo.

Piezas:
  1. placa_pared.stl          -> se atornilla a la pared; eje hueco, 4 topes de detencion, pivote de tope.
  2. cuna.stl                 -> donde entra la tablet a presion; gira sobre el eje.
  3. clip_eje_2.4/2.5/2.6.stl -> horquilla que traba la cuna en el eje (3 espesores: usa la que entre justa).

Sistema de coordenadas: la pared es el plano XY (z = 0), la tablet mira hacia +Z.
Cada STL se exporta ya en su orientacion de impresion (cara grande sobre la cama).

Al final el script verifica mallas cerradas, choques en el armado y un barrido de giro
de 0 a 90 grados cada 5 grados. Si algo falla, lo dice en voz alta y sale con codigo 1.
"""

import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector, Matrix

# ---------------------------------------------------------------------------
# PARAMETROS (mm)
# ---------------------------------------------------------------------------
# Tablet (ver README: fuentes y que es confirmado / estimado)
TAB_L = 193.0          # largo (confirmado)
TAB_W = 137.0          # ancho (confirmado)
TAB_T = 10.3           # grosor maximo (confirmado)
TAB_T_APOYO = 10.3     # grosor REAL de la tablet sobre los apoyos (la espalda es curva). Mide y ajusta.
TAB_R = 10.0           # radio de esquina (ESTIMADO, solo para el modelo de vista previa)

# Ajuste
TOL_L = 0.65           # holgura por lado en el largo
TOL_W = 0.5            # holgura por lado en el ancho
LIP_GAP = 0.35         # holgura entre cara frontal de la tablet y la pestana

# Cuna
WALL = 2.6             # espesor de pared
FLOOR = 4.0            # espesor del fondo
POCKET_R = 8.0         # radio interior de esquina del hueco (debe ser <= radio real de la tablet)
PAD_H = 14.0           # altura de los apoyos: camara de aire detras de la tablet (cable + ventilacion)
PAD_S = 12.0           # lado de cada apoyo
PAD_XY = (62.0, 48.0)  # posicion de los 4 apoyos (+/-x, +/-y)
LIP_OVER = 2.2         # cuanto entra la pestana sobre el marco frontal (el marco mide ~21 mm)
LIP_T = 2.0            # espesor de la pestana fija
LIP_X = (68.0, 86.0)   # tramo de |x| donde hay pestanas (cerca de las esquinas)
RAMP_DEG = 50.0        # rampa de entrada de los dedos flexibles, grados sobre la horizontal
FINGER_T = 1.8         # espesor de los dedos flexibles (deformacion <= 1 % tambien en PLA)
RIM_H = 3.0            # altura del borde bajo en las ventanas (sobre el fondo)
WIN_LONG = 50.0        # ventana centrada en lados largos: |x| < WIN_LONG
WIN_SHORT = 53.0       # ventana centrada en lados cortos: |y| < WIN_SHORT (botones, jack, parlantes)
WIN_CABLE = 40.0       # en el lado de los puertos la ventana baja hasta el fondo: |x| < WIN_CABLE
WIN_R = 2.0            # redondeo de las esquinas de las ventanas
FINGER_NOTCH = 10.0    # muesca para el dedo en el borde superior: |x| < FINGER_NOTCH baja hasta el fondo
SLIT = 1.5             # ranura que libera los dedos flexibles del lado superior
SLIT_HOLE_R = 1.0      # agujero redondo al final de cada ranura (Ø2)
FILLET_R = 2.0         # filete en el rincon dedo-fondo
BOSS_R = 22.0          # buje de la cuna (frente)
BOSS_H = 3.0
HUB_CLEAR = 0.35       # holgura radial cuna-eje
HUB_CHAMFER = 0.6      # chaflan en la boca trasera del agujero del buje
HOOKS = ((-16.0, -38.0), (-16.0, -55.0))   # ganchos para el cable en el piso de la cuna

# Placa de pared
PLATE = 130.0          # lado de la placa (queda oculta detras de la cuna en ambas orientaciones)
PLATE_R = 15.0
PLATE_T = 8.0
GAP = 0.3              # separacion entre placa y cuna
POST_R = 15.0          # radio exterior del eje
BORE_R = 9.0           # radio del hueco del eje (18 mm: pasa el conector micro-USB)
BORE_CHAMFER = 1.0     # chaflan en la boca delantera del hueco del eje
GROOVE_R = 13.5        # radio en el fondo de la ranura del clip
CLIP_T = 2.4           # espesor nominal del clip (la ranura se calcula con este)
CLIP_VARIANTS = (2.4, 2.5, 2.6)
CABLE_W = 9.0          # canal en cruz para el cable en la cara trasera de la placa
CABLE_D = 5.0
SCREW_POS = 30.0       # tornillos en (+/-30, +/-30)
SCREW_HOLE_W = 4.8     # ranura para tornillo #8 / 4 mm
SCREW_ARC_DEG = 3.0    # la ranura deja girar la placa +/-3 grados para nivelar
CBORE_D = 10.5         # caja cilindrica para la cabeza
CBORE_H = 3.5

# Detenciones (retenes) cada 90 grados
DET_R = 30.0           # radio donde estan los topes/agujeros
BUMP_H = 1.2           # altura del tope esferico sobre la placa
BUMP_BASE_R = 3.0
DET_HOLE_R = 2.0       # agujero en la lengueta flexible de la cuna
TONGUE = (26.0, 48.0)  # lengueta radial: desde r=26 (punta libre) hasta r=48 (raiz)
TONGUE_HW = 5.0        # media anchura
TONGUE_T = 2.6         # espesor de la lengueta
TONGUE_SLOT = 1.8
TONGUE_CHAMFER = 1.1   # chaflan 45 grados en los cantos traseros largos de la lengueta
RELIEF = (26.0, 34.0)  # anillo de alivio en la cara trasera de la cuna (por donde corren los topes)
RELIEF_D = 1.7

# Tope de giro (evita que el cable se enrolle): +/- 90 grados desde horizontal
STOP_R = 56.0          # radio del pivote y de la ranura en arco
PEG_R = 3.0
PEG_H = 3.0
ARC_W = 2 * (PEG_R + 0.5)
ARC_EXTRA_DEG = 3.0    # recorrido extra en cada extremo (el tope frena ~6 grados despues de la detencion)

# Materiales (modulo de flexion aproximado, MPa) para el calculo de los dedos
E_MAT = {"PETG (Bambu PETG HF)": 1900.0, "PLA (Bambu PLA Basic)": 2750.0}

SEG = 96               # segmentos para circulos
SOLVER = 'MANIFOLD'    # solver booleano (Blender >= 4.5); en versiones viejas usa 'EXACT'
RENDER_W, RENDER_H = 1000, 750

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_STL = os.path.join(HERE, "stl")
OUT_TEST = os.path.join(OUT_STL, "pruebas")
OUT_IMG = os.path.join(HERE, "imagenes")

# Derivados
P_L = TAB_L + 2 * TOL_L
P_W = TAB_W + 2 * TOL_W
O_L = P_L + 2 * WALL
O_W = P_W + 2 * WALL
PAD_TOP = FLOOR + PAD_H                        # cara trasera de la tablet (local cuna)
LIP_Z0 = PAD_TOP + TAB_T_APOYO + LIP_GAP       # cara inferior de la pestana
WALL_TOP = LIP_Z0 + LIP_T
FINGER_TOP = LIP_Z0 + 0.5 + LIP_OVER * math.tan(math.radians(RAMP_DEG))
FINGER_X = (LIP_X[0] - 0.3, LIP_X[1] + 0.3)    # el dedo va entre las dos ranuras
CRADLE_Z = PLATE_T + GAP                       # cuna en coordenadas globales
BOSS_TOP_G = CRADLE_Z + FLOOR + BOSS_H         # cara superior del buje (global)
GROOVE_Z = (BOSS_TOP_G - 0.15, BOSS_TOP_G + CLIP_T + 0.25)
POST_TOP = GROOVE_Z[1] + 1.6                   # reborde de 1,6 mm sobre el clip
SCREW_RP = SCREW_POS * math.sqrt(2)            # radio polar de los tornillos

FAILS = []


# ---------------------------------------------------------------------------
# UTILIDADES DE MALLA
# ---------------------------------------------------------------------------
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _new_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def _prism(name, pts, a0, a1, mk):
    """Prisma: poligono 2D extruido entre a0 y a1; mk(p, a) da la coordenada 3D."""
    bm = bmesh.new()
    n = len(pts)
    bot = [bm.verts.new(mk(p, a0)) for p in pts]
    top = [bm.verts.new(mk(p, a1)) for p in pts]
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _new_obj(name, bm)


def poly_prism(name, pts, z0, z1):
    """Perfil en (x, y), extruido en Z."""
    return _prism(name, pts, z0, z1, lambda p, a: (p[0], p[1], a))


def prism_x(name, pts_yz, x0, x1):
    """Perfil en (y, z), extruido en X."""
    return _prism(name, pts_yz, x0, x1, lambda p, a: (a, p[0], p[1]))


def prism_y(name, pts_xz, y0, y1):
    """Perfil en (x, z), extruido en Y."""
    return _prism(name, pts_xz, y0, y1, lambda p, a: (p[0], a, p[1]))


def rotz(ob, deg):
    ob.data.transform(Matrix.Rotation(math.radians(deg), 4, 'Z'))
    return ob


def rrect(w, h, r, cx=0.0, cy=0.0, seg=12):
    pts = []
    corners = [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
               (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]
    for (x, y, a0) in corners:
        for k in range(seg + 1):
            a = math.radians(a0 + 90.0 * k / seg)
            pts.append((cx + x + r * math.cos(a), cy + y + r * math.sin(a)))
    return pts


def circle(r, cx=0.0, cy=0.0, seg=SEG):
    return [(cx + r * math.cos(2 * math.pi * k / seg), cy + r * math.sin(2 * math.pi * k / seg))
            for k in range(seg)]


def window_profile(u0, u1, v0, v1, r=WIN_R, seg=8):
    """Rectangulo (u, v) con las dos esquinas de abajo (v0) redondeadas."""
    pts = [(u0, v1)]
    for k in range(seg + 1):
        a = math.radians(180 + 90 * k / seg)
        pts.append((u0 + r + r * math.cos(a), v0 + r + r * math.sin(a)))
    for k in range(seg + 1):
        a = math.radians(270 + 90 * k / seg)
        pts.append((u1 - r + r * math.cos(a), v0 + r + r * math.sin(a)))
    pts.append((u1, v1))
    return pts


def box(name, x0, x1, y0, y1, z0, z1):
    return poly_prism(name, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1)


def cyl(name, r, z0, z1, cx=0.0, cy=0.0, seg=SEG):
    return poly_prism(name, circle(r, cx, cy, seg), z0, z1)


def cone(name, r0, r1, z0, z1, cx=0.0, cy=0.0, seg=SEG):
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r0, radius2=r1, depth=z1 - z0,
                                    location=(cx, cy, (z0 + z1) / 2))
    ob = bpy.context.active_object
    ob.name = name
    return ob


def arc_slot(r, w, a0, a1, seg=72, endseg=12):
    """Ranura en arco con extremos redondos (angulos en grados)."""
    pts = []
    ro, ri = r + w / 2, r - w / 2
    for k in range(seg + 1):
        a = math.radians(a0 + (a1 - a0) * k / seg)
        pts.append((ro * math.cos(a), ro * math.sin(a)))
    c1 = (r * math.cos(math.radians(a1)), r * math.sin(math.radians(a1)))
    for k in range(1, endseg):
        t = math.radians(a1) + math.pi * k / endseg
        pts.append((c1[0] + w / 2 * math.cos(t), c1[1] + w / 2 * math.sin(t)))
    for k in range(seg + 1):
        a = math.radians(a1 - (a1 - a0) * k / seg)
        pts.append((ri * math.cos(a), ri * math.sin(a)))
    c0 = (r * math.cos(math.radians(a0)), r * math.sin(math.radians(a0)))
    for k in range(1, endseg):
        t = math.radians(a0) + math.pi + math.pi * k / endseg
        pts.append((c0[0] + w / 2 * math.cos(t), c0[1] + w / 2 * math.sin(t)))
    return pts


def rot_pts(pts, deg):
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return [(x * c - y * s, x * s + y * c) for (x, y) in pts]


def boolean(target, tool, op):
    mod = target.modifiers.new(name="b", type='BOOLEAN')
    mod.operation = op
    mod.object = tool
    mod.solver = SOLVER
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def union(target, tools):
    for t in tools:
        boolean(target, t, 'UNION')


def cut(target, tools):
    for t in tools:
        boolean(target, t, 'DIFFERENCE')


def dup(ob, name):
    c = ob.copy()
    c.data = ob.data.copy()
    c.name = name
    bpy.context.scene.collection.objects.link(c)
    return c


def weld(ob, dist=1e-3):
    """Une vertices duplicados que dejan los booleanos (costuras de ancho cero)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=dist)
    bm.to_mesh(ob.data)
    bm.free()


def to_bed(ob):
    """Apoya la pieza en z=0 (aplica la transformacion a la malla)."""
    ob.data.transform(ob.matrix_world)
    ob.matrix_world = Matrix.Identity(4)
    zmin = min(v.co.z for v in ob.data.vertices)
    ob.data.transform(Matrix.Translation((0, 0, -zmin)))


# ---------------------------------------------------------------------------
# PIEZA 1: PLACA DE PARED
# ---------------------------------------------------------------------------
def build_plate():
    plate = poly_prism("placa_pared", rrect(PLATE, PLATE, PLATE_R), 0, PLATE_T)
    adds = [poly_prism("post", circle(POST_R), PLATE_T - 0.5, POST_TOP)]
    # topes esfericos de detencion a 0/90/180/270
    R = (BUMP_BASE_R ** 2 + BUMP_H ** 2) / (2 * BUMP_H)
    for k in range(4):
        a = math.radians(90 * k)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=R, segments=48, ring_count=24,
                                             location=(DET_R * math.cos(a), DET_R * math.sin(a),
                                                       PLATE_T + BUMP_H - R))
        adds.append(bpy.context.active_object)
    # pivote de tope arriba
    adds.append(cyl("peg", PEG_R, PLATE_T - 0.5, PLATE_T + PEG_H, 0, STOP_R, 48))
    union(plate, adds)

    cuts = []
    # hueco del eje + chaflan en la boca delantera (por donde entra el cable)
    cuts.append(cyl("bore", BORE_R, -1, POST_TOP + 1))
    # cono a 45 grados que pasa por (BORE_R, POST_TOP - BORE_CHAMFER); empieza dentro del hueco
    cuts.append(cone("bore_ch", BORE_R - 0.5, BORE_R + BORE_CHAMFER + 1.0,
                     POST_TOP - BORE_CHAMFER - 0.5, POST_TOP + 1.0))
    # ranura del clip
    ring = poly_prism("groove_o", circle(POST_R + 1), GROOVE_Z[0], GROOVE_Z[1])
    boolean(ring, poly_prism("groove_i", circle(GROOVE_R), GROOVE_Z[0] - 1, GROOVE_Z[1] + 1), 'DIFFERENCE')
    cuts.append(ring)
    # chaflan de entrada en la punta del eje (por fuera)
    tip = poly_prism("tipring", circle(POST_R + 3), POST_TOP - 0.6, POST_TOP + 2)
    boolean(tip, cone("tipcone", POST_R - 0.6, POST_R + 2.0, POST_TOP - 0.6, POST_TOP + 2.0), 'DIFFERENCE')
    cuts.append(tip)
    # canal del cable en cruz en la cara trasera (sale arriba, abajo, izquierda o derecha)
    h = PLATE / 2
    w, e = CABLE_W / 2, h + 1
    cross = [(w, w), (w, e), (-w, e), (-w, w), (-e, w), (-e, -w), (-w, -w), (-w, -e), (w, -e), (w, -w),
             (e, -w), (e, w)]
    cuts.append(poly_prism("cable", cross, -1, CABLE_D))
    # tornillos: ranuras en arco +/-3 grados con caja cilindrica para la cabeza
    for deg in (45, 135, 225, 315):
        a0, a1 = deg - SCREW_ARC_DEG, deg + SCREW_ARC_DEG
        cuts.append(poly_prism("sh", arc_slot(SCREW_RP, SCREW_HOLE_W, a0, a1, 16, 12), -1, PLATE_T + 1))
        cuts.append(poly_prism("cb", arc_slot(SCREW_RP, CBORE_D, a0, a1, 16, 16),
                               PLATE_T - CBORE_H, PLATE_T + 1))
    # marcas de nivel/centro: muescas en V en los 4 bordes
    for deg in (0, 90, 180, 270):
        tri = [(h + 0.5, -2.5), (h + 0.5, 2.5), (h - 3.0, 0)]
        cuts.append(poly_prism("v", rot_pts(tri, deg), -1, PLATE_T + 1))
    # linea horizontal grabada (nivel) y flecha "arriba"
    for sx in (-1, 1):
        cuts.append(box("lvl", sx * 36, sx * 58, -0.4, 0.4, PLATE_T - 0.6, PLATE_T + 1))
    cuts.append(poly_prism("arrow", [(-5, 40), (5, 40), (0, 48)], PLATE_T - 0.8, PLATE_T + 1))
    cut(plate, cuts)
    return plate


# ---------------------------------------------------------------------------
# PIEZA 2: CUNA
# ---------------------------------------------------------------------------
def tongue_footprint(deg, extra=0.0, r_end=None):
    r0, r1 = TONGUE
    r1 = r_end if r_end is not None else r1
    return rot_pts([(r0 - extra, -TONGUE_HW - extra), (r1, -TONGUE_HW - extra),
                    (r1, TONGUE_HW + extra), (r0 - extra, TONGUE_HW + extra)], deg)


def build_cradle():
    cr = poly_prism("cuna", rrect(O_L, O_W, POCKET_R + WALL), 0, WALL_TOP)
    boolean(cr, poly_prism("pocket", rrect(P_L, P_W, POCKET_R), FLOOR, FINGER_TOP + 1), 'DIFFERENCE')

    hx, hy = P_L / 2, P_W / 2
    top = FINGER_TOP + 1
    adds = []
    # buje
    adds.append(cyl("boss", BOSS_R, FLOOR - 0.5, FLOOR + BOSS_H))
    # apoyos
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * PAD_XY[0], sy * PAD_XY[1]
            adds.append(box("pad", cx - PAD_S / 2, cx + PAD_S / 2, cy - PAD_S / 2, cy + PAD_S / 2,
                            FLOOR - 0.5, PAD_TOP))
    for sx in (-1, 1):
        x0, x1 = sorted((sx * LIP_X[0], sx * LIP_X[1]))
        fx0, fx1 = sorted((sx * FINGER_X[0], sx * FINGER_X[1]))
        # pestana fija abajo (-y): cara inferior plana, rampa suave
        yin = -hy
        prof = [(yin - 0.6, LIP_Z0), (yin + LIP_OVER, LIP_Z0),
                (yin + LIP_OVER, LIP_Z0 + 0.6), (yin - 0.6, WALL_TOP)]
        adds.append(prism_x("lip_fija", prof, x0, x1))
        # dedo flexible arriba (+y): pestana con rampa de entrada a RAMP_DEG; sube hasta FINGER_TOP
        yin = hy
        prof = [(yin + FINGER_T, LIP_Z0), (yin - LIP_OVER, LIP_Z0), (yin - LIP_OVER, LIP_Z0 + 0.5),
                (yin, FINGER_TOP), (yin + FINGER_T, FINGER_TOP)]
        adds.append(prism_x("lip_flex", prof, x0, x1))
        # filete R en el rincon interior dedo-fondo
        cyz = (yin - FILLET_R, FLOOR + FILLET_R)
        fil = [(yin + 0.3, FLOOR - 0.3), (yin - FILLET_R, FLOOR - 0.3)]
        for k in range(9):
            a = math.radians(270 + 90 * k / 8)
            fil.append((cyz[0] + FILLET_R * math.cos(a), cyz[1] + FILLET_R * math.sin(a)))
        fil.append((yin + 0.3, FLOOR + FILLET_R))
        adds.append(prism_x("fillet", fil, fx0, fx1))
        # lengueta exterior para tirar del dedo
        tx0, tx1 = sorted((sx * 72, sx * 82))
        yo = hy + FINGER_T
        prof = [(yo - 0.6, FINGER_TOP - 6.0), (yo + 2.0, FINGER_TOP - 3.0), (yo + 2.0, FINGER_TOP),
                (yo - 0.6, FINGER_TOP)]
        adds.append(prism_x("tab", prof, tx0, tx1))
    # ganchos para el cable (L con voladizo en chaflan, abiertos hacia +x)
    for (gx, gy) in HOOKS:
        prof = [(gx - 1.5, FLOOR - 0.5), (gx + 1.5, FLOOR - 0.5), (gx + 1.5, FLOOR + 3.0),
                (gx + 6.5, FLOOR + 5.0), (gx + 6.5, FLOOR + 7.0), (gx - 1.5, FLOOR + 7.0)]
        adds.append(prism_y("gancho", prof, gy - 3.0, gy + 3.0))
    union(cr, adds)

    cuts = []
    # adelgazar los dedos flexibles por fuera hasta FINGER_T
    for sx in (-1, 1):
        fx0, fx1 = sorted((sx * FINGER_X[0], sx * FINGER_X[1]))
        cuts.append(box("fthin", fx0, fx1, hy + FINGER_T, O_W, FLOOR, FINGER_TOP - 6.0))
    # agujero del eje + chaflan en la boca trasera
    cuts.append(cyl("hub", POST_R + HUB_CLEAR, -1, top))
    cuts.append(cone("hub_ch", POST_R + HUB_CLEAR + HUB_CHAMFER + 1.0, POST_R + HUB_CLEAR - 0.5,
                     -1.0, HUB_CHAMFER + 0.5))
    # ventanas con esquinas redondeadas
    rim = FLOOR + RIM_H
    for sy in (-1, 1):
        y0, y1 = (hy - 2.5, O_W) if sy > 0 else (-O_W, -hy + 2.5)
        cuts.append(prism_y("wl", window_profile(-WIN_LONG, WIN_LONG, rim, top), y0, y1))
    for sx in (-1, 1):
        x0, x1 = (hx - 2.5, O_L) if sx > 0 else (-O_L, -hx + 2.5)
        cuts.append(prism_x("ws", window_profile(-WIN_SHORT, WIN_SHORT, rim, top), x0, x1))
    # paso del conector/cable: lado inferior (puertos) baja hasta el fondo
    cuts.append(prism_y("wc", window_profile(-WIN_CABLE, WIN_CABLE, FLOOR, top), -O_W, -hy + 2.5))
    # muesca para el dedo detras del borde superior (para sacar la tablet)
    cuts.append(prism_y("notch", window_profile(-FINGER_NOTCH, FINGER_NOTCH, FLOOR, top, r=1.5),
                        hy - 2.5, O_W))
    # ranuras de los dedos flexibles, terminadas en agujero redondo
    for sx in (-1, 1):
        for xs in (FINGER_X[0] - SLIT, FINGER_X[1]):
            x0, x1 = sorted((sx * xs, sx * (xs + SLIT)))
            cuts.append(box("slit", x0, x1, hy - FILLET_R - 0.6, O_W, FLOOR, top))
            cuts.append(prism_y("slit_hole", circle(SLIT_HOLE_R, (x0 + x1) / 2, FLOOR, 24),
                                hy - FILLET_R - 0.6, O_W))
    # lenguetas flexibles de detencion (4) con agujero
    r0, r1 = TONGUE
    for k in range(4):
        deg = 90 * k
        slot = poly_prism("uslot", tongue_footprint(deg, TONGUE_SLOT), -1, FLOOR + 1)
        boolean(slot, poly_prism("tng", rot_pts([(r0, -TONGUE_HW), (r1 + 2, -TONGUE_HW),
                                                 (r1 + 2, TONGUE_HW), (r0, TONGUE_HW)], deg), -2, FLOOR + 2),
                'DIFFERENCE')
        cuts.append(slot)
        # redondeo en la raiz de las ranuras laterales
        for sv in (-1, 1):
            cx, cy = rot_pts([(r1, sv * (TONGUE_HW + TONGUE_SLOT / 2))], deg)[0]
            cuts.append(cyl("root", TONGUE_SLOT / 2 + 0.3, -1, FLOOR + 1, cx, cy, 24))
        # adelgazar la lengueta por delante
        cuts.append(poly_prism("thin", tongue_footprint(deg, 0.5), TONGUE_T, FLOOR + 1))
        # chaflan 45 grados en los dos cantos traseros largos (rampa para el tope)
        c = TONGUE_CHAMFER
        for sv in (-1, 1):
            tri = [(sv * (TONGUE_HW - c - 0.5), -0.5), (sv * (TONGUE_HW + 0.5), -0.5),
                   (sv * (TONGUE_HW + 0.5), c + 0.5)]
            ch = _prism("tch", tri, r0 - 0.5, RELIEF[1] + 2.0, lambda p, a: (a, p[0], p[1]))
            cuts.append(rotz(ch, deg))
        a = math.radians(deg)
        cuts.append(cyl("dh", DET_HOLE_R, -1, FLOOR + 1, DET_R * math.cos(a), DET_R * math.sin(a), 32))
    # anillo de alivio en la cara trasera (sin tocar las lenguetas)
    relief = poly_prism("relief", circle(RELIEF[1]), -1, RELIEF_D)
    boolean(relief, poly_prism("relief_i", circle(RELIEF[0]), -2, RELIEF_D + 1), 'DIFFERENCE')
    for k in range(4):
        keep = rot_pts([(RELIEF[0] - 1, -TONGUE_HW), (RELIEF[1] + 3, -TONGUE_HW),
                        (RELIEF[1] + 3, TONGUE_HW), (RELIEF[0] - 1, TONGUE_HW)], 90 * k)
        boolean(relief, poly_prism("keep", keep, -2, RELIEF_D + 1), 'DIFFERENCE')
    cuts.append(relief)
    # ranura en arco para el tope de giro (+/-90 grados)
    half = math.degrees(math.asin((PEG_R + 0.3) / STOP_R)) + ARC_EXTRA_DEG
    cuts.append(poly_prism("arc", arc_slot(STOP_R, ARC_W, -half, 180 + half), -1, FLOOR + 1))
    # ventilacion / salida de los parlantes (traseros, en los extremos)
    for sx in (-1, 1):
        for xc in (71.0, 77.5, 84.0):
            cuts.append(poly_prism("vent", rrect(3.5, 84, 1.7, sx * xc, 0, 6), -1, FLOOR + 1))
    # ventilacion central (franjas arriba y abajo del eje, fuera de la zona de giro)
    for sy in (-1, 1):
        for xc in (-30, -18, -6, 6, 18, 30):
            cuts.append(poly_prism("vent2", rrect(8, 4.5, 1.5, xc, sy * 63.75, 6), -1, FLOOR + 1))
    cut(cr, cuts)
    return cr


def rigid_cradle(cradle):
    """Copia de la cuna SIN las lenguetas: lo que no puede doblarse."""
    rc = dup(cradle, "cuna_rigida")
    for k in range(4):
        boolean(rc, poly_prism("tf", tongue_footprint(90 * k, 0.05, TONGUE[1] + 0.5), -3, FLOOR + 3),
                'DIFFERENCE')
    return rc


# ---------------------------------------------------------------------------
# PIEZA 3: CLIP DEL EJE
# ---------------------------------------------------------------------------
def build_clip(t):
    clip = poly_prism(f"clip_eje_{t:.1f}", circle(BOSS_R - 1.0), 0, t)
    union(clip, [box("tab", -6, 6, BOSS_R - 3, BOSS_R + 6, 0, t)])
    cuts = [cyl("ci", GROOVE_R + 0.1, -1, t + 1),
            box("open", -(GROOVE_R - 0.9), GROOVE_R - 0.9, -BOSS_R - 2, 0, -1, t + 1),
            cyl("tabhole", 2.0, -1, t + 1, 0, BOSS_R + 2.5, 32)]
    # marca de espesor: 1, 2 o 3 muescas en la lengueta (2,4 / 2,5 / 2,6 mm)
    n = CLIP_VARIANTS.index(t) + 1
    for i in range(n):
        x = (i - (n - 1) / 2) * 3.0
        cuts.append(box("mark", x - 0.6, x + 0.6, BOSS_R + 5.0, BOSS_R + 7, -1, t + 1))
    cut(clip, cuts)
    return clip


# ---------------------------------------------------------------------------
# PIEZAS DE PRUEBA (recortes de las piezas finales)
# ---------------------------------------------------------------------------
def intersect_copy(src, tool, name):
    c = dup(src, name)
    boolean(c, tool, 'INTERSECT')
    return c


def build_tests(plate, cradle):
    tests = []
    # T0a: trozo de eje (desde la cara de la placa hasta la punta, con ranura) sobre base de 2 mm
    t0 = intersect_copy(plate, cyl("t", POST_R + 0.5, PLATE_T, POST_TOP + 5), "T0_eje")
    base = cyl("base", 20.0, PLATE_T - 2.0, PLATE_T + 0.01)
    boolean(base, cyl("b", BORE_R, PLATE_T - 3, PLATE_T + 1), 'DIFFERENCE')
    union(t0, [base])
    to_bed(t0)
    tests.append((t0, "T0_eje.stl"))
    # T0b: 3 anillos calibre del buje (huecos 30,5 / 30,6 / 30,7), con 1-2-3 muescas
    rings = None
    for i, d in enumerate((30.5, 30.6, 30.7)):
        cx = (i - 1) * 45.0
        rg = cyl(f"ring{i}", 20.0, 0, 7.0, cx, 0)
        cut(rg, [cyl("h", d / 2, -1, 8, cx, 0),
                 cone("ch", d / 2 + HUB_CHAMFER + 1.0, d / 2 - 0.5, -1.0, HUB_CHAMFER + 0.5, cx, 0)])
        for j in range(i + 1):
            x = cx + (j - i / 2) * 3.0
            boolean(rg, box("m", x - 0.6, x + 0.6, 18.8, 21, 5.5, 8), 'DIFFERENCE')
        if rings is None:
            rings = rg
            rings.name = "T0_anillos"
        else:
            union(rings, [rg])
    tests.append((rings, "T0_anillos.stl"))
    # T0c: pared de 2,6 mm con ranuras 1,0 / 1,5 / 2,0 terminadas en agujero de 2 mm
    sl = box("T0_ranuras", -30, 30, -5, 5, 0, 2.0)
    union(sl, [box("w", -30, 30, -WALL / 2, WALL / 2, 1.5, 22.0)])
    for i, (x, w) in enumerate(((-15, 1.0), (0, 1.5), (15, 2.0))):
        cut(sl, [box("s", x - w / 2, x + w / 2, -3, 3, 4.0, 23),
                 prism_y("sh", circle(SLIT_HOLE_R, x, 4.0, 24), -3, 3)])
        for j in range(i + 1):           # 1, 2, 3 muescas arriba a la derecha de cada ranura
            xm = x + 3.5 + j * 2.0
            boolean(sl, box("m", xm - 0.5, xm + 0.5, -3, 3, 20.5, 23), 'DIFFERENCE')
    tests.append((sl, "T0_ranuras.stl"))

    # T1a: marco plano con el contorno exacto del hueco, 2 mm de alto, muescas donde empiezan las ventanas
    fr = poly_prism("T1a_marco", rrect(O_L, O_W, POCKET_R + WALL), 0, 2.0)
    boolean(fr, poly_prism("p", rrect(P_L, P_W, POCKET_R), -1, 3), 'DIFFERENCE')
    marks = []
    for sx in (-1, 1):
        for xm in (WIN_LONG, WIN_CABLE, LIP_X[0], LIP_X[1]):
            marks.append(box("m", sx * xm - 0.5, sx * xm + 0.5, -O_W, O_W, 1.0, 3))
    for sy in (-1, 1):
        marks.append(box("m", -O_L, O_L, sy * WIN_SHORT - 0.5, sy * WIN_SHORT + 0.5, 1.0, 3))
    cut(fr, marks)
    tests.append((fr, "T1a_marco.stl"))

    # T1b: franja con una pestana fija y un dedo flexible (x = 60..92), fondo reducido
    t1b = intersect_copy(cradle, box("k", 60.0, 112.0, -O_W, O_W, -1, FINGER_TOP + 5), "T1b_dedo")
    inner_y = P_W / 2 - 15.0
    hole = box("h", 55.0, 120.0, -inner_y, inner_y, -1, FINGER_TOP + 5)
    for bx in ((61.0, 66.0), (86.0, 91.0)):
        boolean(hole, box("bar", bx[0], bx[1], -inner_y - 1, inner_y + 1, -2, FINGER_TOP + 6), 'DIFFERENCE')
    boolean(t1b, hole, 'DIFFERENCE')
    to_bed(t1b)
    tests.append((t1b, "T1b_dedo.stl"))

    # T2a: placa recortada (z >= 5) en cruz de 10 mm y r <= 38, con eje y 4 topes
    region = cyl("reg", 17.0, 5.0, POST_TOP + 5)
    union(region, [box("ax", -38, 38, -5, 5, 5.0, POST_TOP + 5), box("ay", -5, 5, -38, 38, 5.0, POST_TOP + 5)])
    boolean(region, poly_prism("lim", circle(38.0), 4.0, POST_TOP + 6), 'INTERSECT')
    t2a = intersect_copy(plate, region, "T2_placa")
    to_bed(t2a)
    tests.append((t2a, "T2_placa.stl"))
    # T2b: cuna recortada a r <= 52 en dos brazos opuestos de 16 mm (2 lenguetas) mas el buje
    reg2 = cyl("reg2", BOSS_R + 1.0, -1, FLOOR + BOSS_H + 1)
    union(reg2, [box("arm", -52, 52, -8, 8, -1, FLOOR + BOSS_H + 1)])
    boolean(reg2, poly_prism("lim2", circle(52.0), -2, FLOOR + BOSS_H + 2), 'INTERSECT')
    t2b = intersect_copy(cradle, reg2, "T2_cuna")
    to_bed(t2b)
    tests.append((t2b, "T2_cuna.stl"))
    return tests


# ---------------------------------------------------------------------------
# VERIFICACION
# ---------------------------------------------------------------------------
def fail(msg):
    FAILS.append(msg)
    print("\n" + "!" * 78 + f"\n!!! FALLO: {msg}\n" + "!" * 78 + "\n")


def check(ob):
    weld(ob)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    nonman = sum(1 for e in bm.edges if not e.is_manifold)
    boundary = sum(1 for e in bm.edges if e.is_boundary)
    vol = bm.calc_volume(signed=True)
    bm.free()
    xs = [v.co.x for v in ob.data.vertices]
    ys = [v.co.y for v in ob.data.vertices]
    zs = [v.co.z for v in ob.data.vertices]
    dims = (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
    good = nonman == 0 and boundary == 0 and vol > 0
    print(f"[CHECK] {ob.name}: dims={dims[0]:.1f} x {dims[1]:.1f} x {dims[2]:.1f} mm, "
          f"vol={vol / 1000:.2f} cm3, aristas no-manifold={nonman}, borde={boundary}, "
          f"caras={len(ob.data.polygons)} -> {'OK' if good else 'MALLA ABIERTA'}")
    if not good:
        fail(f"{ob.name} no es una malla cerrada")


def inter_vol(a, b):
    ca = dup(a, "ia")
    boolean(ca, dup(b, "ib"), 'INTERSECT')
    bm = bmesh.new()
    bm.from_mesh(ca.data)
    vol = abs(bm.calc_volume()) if len(bm.faces) else 0.0
    bm.free()
    bpy.data.objects.remove(ca, do_unlink=True)
    return vol


def pose_parts(parts, rot):
    for ob, z in parts:
        ob.location = (0, 0, z)
        ob.rotation_euler = (0, 0, math.radians(rot))
    bpy.context.view_layer.update()


def finger_report():
    """Deformacion y fuerza de los dedos flexibles (viga en voladizo)."""
    delta = LIP_OVER - TOL_W                       # cuanto debe abrirse el dedo para que pase la tablet
    L = LIP_Z0 - (FLOOR + FILLET_R / 2)            # largo efectivo desde la raiz (con filete)
    b = FINGER_X[1] - FINGER_X[0]
    t = FINGER_T
    eps = 3 * t * delta / (2 * L ** 2)
    print(f"[DEDOS] apertura {delta:.2f} mm, largo efectivo {L:.1f} mm, ancho {b:.1f} mm, espesor {t:.1f} mm"
          f" -> deformacion en la raiz {eps * 100:.2f} %")
    for name, E in E_MAT.items():
        F = 3 * E * (b * t ** 3 / 12) * delta / L ** 3
        print(f"[DEDOS] {name}: fuerza para abrir cada dedo ~{F:.1f} N (~{F / 9.81 * 1000:.0f} gf)")
    if eps > 0.0101:
        fail(f"los dedos se deforman {eps * 100:.2f} % (> 1 %)")


def assembly_checks(plate, cradle, clip):
    rigid = rigid_cradle(cradle)
    parts = [(cradle, CRADLE_Z), (rigid, CRADLE_Z), (clip, BOSS_TOP_G)]
    print("[GIRO] barrido 0..90 grados cada 5 (placa contra la parte RIGIDA de la cuna: debe ser 0)")
    for rot in range(0, 95, 5):
        pose_parts(parts, rot)
        v_rig = inter_vol(plate, rigid)
        v_clip = inter_vol(plate, clip)
        v_tng = inter_vol(plate, cradle) - v_rig
        ok = v_rig < 0.01 and v_clip < 0.01
        print(f"[GIRO] {rot:3d} grados: rigida={v_rig:7.3f} mm3  clip={v_clip:6.3f} mm3  "
              f"lenguetas={v_tng:6.3f} mm3  {'OK' if ok else 'SE TRABA'}")
        if not ok:
            fail(f"la cuna choca con la placa a {rot} grados (rigida {v_rig:.3f} mm3, clip {v_clip:.3f} mm3)")
        if rot in (0, 90) and not (0.5 < v_tng < 10.0):
            fail(f"a {rot} grados la precarga de los topes no es la prevista ({v_tng:.3f} mm3)")
    pose_parts(parts, -90)
    v = inter_vol(plate, rigid)
    print(f"[GIRO] -90 grados: rigida={v:.3f} mm3 {'OK' if v < 0.01 else 'SE TRABA'}")
    if v >= 0.01:
        fail("la cuna choca a -90 grados")
    over = 90 + ARC_EXTRA_DEG + 4
    pose_parts(parts, over)
    v = inter_vol(plate, rigid)
    print(f"[GIRO] {over:.1f} grados (pasado el tope): rigida={v:.3f} mm3 "
          f"{'OK, el tope frena' if v > 0.1 else 'EL TOPE NO FRENA'}")
    if v <= 0.1:
        fail("el tope de giro no frena pasados los 90 grados")
    bpy.data.objects.remove(rigid, do_unlink=True)
    pose_parts([(cradle, CRADLE_Z), (clip, BOSS_TOP_G)], 0)

    for r_t in (TAB_R, POCKET_R, 14.0):
        t = poly_prism("tab_chk", rrect(TAB_L, TAB_W, r_t), 0, TAB_T_APOYO)
        t.location = (0, 0, CRADLE_Z + PAD_TOP + 0.01)
        bpy.context.view_layer.update()
        v = inter_vol(cradle, t)
        print(f"[TABLET] radio de esquina {r_t} mm: {v:.3f} mm3 {'OK' if v < 0.01 else 'CHOCA'}")
        if v >= 0.01:
            fail(f"la tablet choca con la cuna (radio {r_t})")
        bpy.data.objects.remove(t, do_unlink=True)
    t = poly_prism("tab_up", rrect(TAB_L, TAB_W, 14.0), 0, TAB_T_APOYO)
    t.location = (0, 0, CRADLE_Z + PAD_TOP + LIP_GAP + 0.5)
    bpy.context.view_layer.update()
    v = inter_vol(cradle, t)
    print(f"[TABLET] retencion (tablet levantada 0,5 mm toca las pestanas): {v:.2f} mm3 "
          f"{'OK' if v > 1 else 'NO RETIENE'}")
    if v <= 1:
        fail("las pestanas no retienen la tablet")
    bpy.data.objects.remove(t, do_unlink=True)

    rmax = SCREW_RP + CBORE_D / 2
    ok = rmax < STOP_R - ARC_W / 2 - 1
    print(f"[TORNILLOS] radio exterior de las cajas {rmax:.1f} mm; la ranura del tope empieza en "
          f"{STOP_R - ARC_W / 2:.1f} mm -> {'OK' if ok else 'MAL'}")
    if not ok:
        fail("una cabeza de tornillo queda bajo la ranura del tope")
    print(f"[CABLE] espacio entre punta del eje y espalda de la tablet: {(CRADLE_Z + PAD_TOP) - POST_TOP:.2f} mm")
    finger_report()
    pose_parts([(cradle, 0), (clip, 0)], 0)


def export_stl(ob, path):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.wm.stl_export(filepath=path, export_selected_objects=True, ascii_format=False,
                          apply_modifiers=True, global_scale=1.0)


# ---------------------------------------------------------------------------
# VISTA PREVIA
# ---------------------------------------------------------------------------
def make_tablet():
    t = poly_prism("tablet", rrect(TAB_L, TAB_W, TAB_R), 0, TAB_T_APOYO)
    scr = poly_prism("pantalla", rrect(151.0, 94.5, 0.5), TAB_T_APOYO + 0.4, TAB_T_APOYO + 0.8)
    cam = cyl("camara", 2.0, TAB_T_APOYO + 0.4, TAB_T_APOYO + 0.9, 0, TAB_W / 2 - 10.5, 24)
    return t, scr, cam


def material(name, rgba):
    m = bpy.data.materials.new(name)
    m.diffuse_color = rgba
    return m


def place(ob, z, rot_deg, mat):
    ob.location = (0, 0, z)
    ob.rotation_euler = (0, 0, math.radians(rot_deg))
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    ob.color = mat.diffuse_color


def render_views(plate, cradle, clip):
    scn = bpy.context.scene
    scn.render.engine = 'BLENDER_WORKBENCH'
    sh = scn.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'OBJECT'
    sh.show_shadows = False   # las sombras de Workbench dejan manchas en la pantalla
    sh.show_cavity = True
    sh.cavity_type = 'BOTH'
    sh.show_object_outline = True
    scn.render.resolution_x = RENDER_W
    scn.render.resolution_y = RENDER_H
    scn.render.film_transparent = False
    scn.world = bpy.data.worlds.new("w") if scn.world is None else scn.world
    scn.render.image_settings.file_format = 'PNG'

    m_plate = material("placa", (0.95, 0.55, 0.15, 1))
    m_cr = material("cuna", (0.25, 0.55, 0.85, 1))
    m_clip = material("clip", (0.9, 0.2, 0.25, 1))
    m_tab = material("tablet", (0.12, 0.12, 0.13, 1))
    m_scr = material("pantalla", (0.05, 0.12, 0.22, 1))
    m_wall = material("pared", (0.92, 0.92, 0.9, 1))

    wall = poly_prism("pared", rrect(700, 600, 1), -3, 0)
    place(wall, 0, 0, m_wall)
    tab, scr, cam = make_tablet()

    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = 50
    camo = bpy.data.objects.new("cam", cam_data)
    scn.collection.objects.link(camo)
    scn.camera = camo

    def aim(loc, target=(0, 0, 20)):
        # camara con "arriba" = +Y del mundo (la pared queda vertical en la imagen)
        camo.location = loc
        f = (Vector(target) - Vector(loc)).normalized()
        r = f.cross(Vector((0, 1, 0))).normalized()
        u = r.cross(f)
        camo.rotation_euler = Matrix((r, u, -f)).transposed().to_euler()

    def pose(rot, explode=0.0):
        place(plate, 0, 0, m_plate)
        place(cradle, CRADLE_Z + explode, rot, m_cr)
        place(clip, BOSS_TOP_G + explode * 1.6, rot, m_clip)
        z_t = CRADLE_Z + PAD_TOP + explode * 2.4
        for o, m in ((tab, m_tab), (scr, m_scr), (cam, m_scr)):
            place(o, z_t, rot, m)

    def shot(fn):
        scn.render.filepath = os.path.join(OUT_IMG, fn)
        bpy.ops.render.render(write_still=True)

    pose(0)
    aim((260, -170, 520), target=(0, 0, 15))
    shot("ensamblado_horizontal.png")
    pose(90)
    aim((260, -170, 520), target=(0, 0, 15))
    shot("ensamblado_vertical.png")
    pose(0, explode=55)
    for o in (tab, scr, cam):
        o.hide_render = True
    aim((300, -380, 330), target=(0, 0, 60))
    shot("despiece.png")
    for o in (cradle, clip):
        o.hide_render = True
    aim((0, -60, 330), target=(0, 0, 0))
    shot("placa_frente.png")
    cradle.hide_render = False
    plate.hide_render = True
    wall.hide_render = True
    place(cradle, 0, 0, m_cr)
    aim((-90, -60, -380), target=(0, 0, 0))
    shot("cuna_trasera.png")


# ---------------------------------------------------------------------------
def main():
    reset()
    for d in (OUT_STL, OUT_TEST, OUT_IMG):
        os.makedirs(d, exist_ok=True)
    plate = build_plate()
    cradle = build_cradle()
    clips = [build_clip(t) for t in CLIP_VARIANTS]
    clip = clips[-1]           # el clip mas grueso es el caso mas exigente para el chequeo
    for ob, fn in [(plate, "placa_pared.stl"), (cradle, "cuna.stl")] + \
                  [(c, f"clip_eje_{t:.1f}.stl") for c, t in zip(clips, CLIP_VARIANTS)]:
        check(ob)
        export_stl(ob, os.path.join(OUT_STL, fn))
    print(f"[INFO] cara frontal tablet a {CRADLE_Z + PAD_TOP + TAB_T_APOYO:.1f} mm de la pared; "
          f"pestana a {CRADLE_Z + LIP_Z0:.1f} mm; cuna exterior {O_L:.1f} x {O_W:.1f} mm; "
          f"hueco {P_L:.2f} x {P_W:.2f} mm")
    assembly_checks(plate, cradle, clip)

    for ob, fn in build_tests(plate, cradle):
        check(ob)
        export_stl(ob, os.path.join(OUT_TEST, fn))
        ob.hide_render = True

    for c in clips:
        if c is not clip:
            c.hide_render = True
    render_views(plate, cradle, clip)

    if FAILS:
        print("\n" + "#" * 78)
        print(f"### {len(FAILS)} VERIFICACION(ES) FALLARON:")
        for f in FAILS:
            print("###  - " + f)
        print("#" * 78)
        sys.exit(1)
    print("\n[OK] todas las verificaciones pasaron")


if __name__ == "__main__":
    main()
