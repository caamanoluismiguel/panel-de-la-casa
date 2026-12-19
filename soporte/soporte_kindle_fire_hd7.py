"""
Soporte de pared giratorio para Kindle Fire HD 7" (2012, 1.a generacion HD).

Uso (desde la carpeta del archivo o con ruta absoluta):
    blender --background --python soporte_kindle_fire_hd7.py
    # macOS:
    /Applications/Blender.app/Contents/MacOS/Blender --background --python soporte_kindle_fire_hd7.py

Genera en ./stl/ las piezas en milimetros (1 unidad = 1 mm) y en ./imagenes/
las vistas previas. Todas las medidas estan en las variables de abajo.

Piezas:
  1. placa_pared.stl  -> se atornilla a la pared; eje hueco, 4 topes de detencion, pivote de tope.
  2. cuna.stl         -> donde entra la tablet a presion; gira sobre el eje.
  3. clip_eje.stl     -> horquilla que traba la cuna en el eje (se quita para desarmar).

Sistema de coordenadas: la pared es el plano XY (z = 0), la tablet mira hacia +Z.
Cada STL se exporta ya en su orientacion de impresion (cara grande sobre la cama).
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

# ---------------------------------------------------------------------------
# PARAMETROS (mm)
# ---------------------------------------------------------------------------
# Tablet (ver README: fuentes y que es confirmado / estimado)
TAB_L = 193.0          # largo (confirmado)
TAB_W = 137.0          # ancho (confirmado)
TAB_T = 10.3           # grosor maximo (confirmado)
TAB_R = 10.0           # radio de esquina (ESTIMADO, solo para el modelo de vista previa)

# Ajuste
TOL = 0.5              # holgura por lado entre tablet y cuna
LIP_GAP = 0.2          # holgura entre cara frontal de la tablet y la pestana

# Cuna
WALL = 2.6             # espesor de pared
FLOOR = 4.0            # espesor del fondo
POCKET_R = 8.0         # radio interior de esquina del hueco (debe ser <= radio real de la tablet)
PAD_H = 12.0           # altura de los apoyos: camara de aire detras de la tablet (cable + ventilacion)
PAD_S = 12.0           # lado de cada apoyo
PAD_XY = (62.0, 48.0)  # posicion de los 4 apoyos (+/-x, +/-y)
LIP_OVER = 2.2         # cuanto entra la pestana sobre el marco frontal (el marco mide ~21 mm)
LIP_T = 2.0            # espesor de la pestana
LIP_X = (62.3, 89.5)   # tramo de |x| donde hay pestanas (cerca de las esquinas)
RIM_H = 3.0            # altura del borde bajo en las ventanas (sobre el fondo)
WIN_LONG = 50.0        # ventana centrada en lados largos: |x| < WIN_LONG
WIN_SHORT = 53.0       # ventana centrada en lados cortos: |y| < WIN_SHORT (botones, jack, parlantes)
WIN_CABLE = 40.0       # en el lado de los puertos la ventana baja hasta el fondo: |x| < WIN_CABLE
SLIT = 1.0             # ranura que libera los dedos flexibles del lado superior
BOSS_R = 22.0          # buje de la cuna (frente)
BOSS_H = 3.0
HUB_CLEAR = 0.25       # holgura radial cuna-eje

# Placa de pared
PLATE = 130.0          # lado de la placa (queda oculta detras de la cuna en ambas orientaciones)
PLATE_R = 15.0
PLATE_T = 8.0
GAP = 0.3              # separacion entre placa y cuna
POST_R = 15.0          # radio exterior del eje
BORE_R = 9.0           # radio del hueco del eje (18 mm: pasa el conector micro-USB)
GROOVE_R = 13.5        # radio en el fondo de la ranura del clip
CLIP_T = 2.4
CABLE_W = 9.0          # canal para el cable en la cara trasera de la placa
CABLE_D = 5.0
SCREW_POS = 37.0       # tornillos en (+/-37, +/-37)
SCREW_HOLE_R = 2.4     # agujero 4.8 mm para tornillo #8 / 4 mm
CSK_R = 4.8            # avellanado (cabeza plana hasta ~9 mm)

# Detenciones (retenes) cada 90 grados
DET_R = 30.0           # radio donde estan los topes/agujeros
BUMP_H = 1.4           # altura del tope esferico sobre la placa
BUMP_BASE_R = 3.0
DET_HOLE_R = 2.25      # agujero en la lengueta flexible de la cuna
TONGUE = (26.0, 48.0)  # lengueta radial: desde r=26 (punta libre) hasta r=48 (raiz)
TONGUE_HW = 4.0        # media anchura
TONGUE_T = 2.6         # espesor de la lengueta
TONGUE_SLOT = 1.2

# Tope de giro (evita que el cable se enrolle): +/- 90 grados desde horizontal
STOP_R = 56.0          # radio del pivote y de la ranura en arco
PEG_R = 2.5
PEG_H = 3.0
ARC_W = 6.0
ARC_EXTRA_DEG = 4.5    # recorrido extra en cada extremo

SEG = 96               # segmentos para circulos

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_STL = os.path.join(HERE, "stl")
OUT_IMG = os.path.join(HERE, "imagenes")

# Derivados
P_L = TAB_L + 2 * TOL            # 194
P_W = TAB_W + 2 * TOL            # 138
O_L = P_L + 2 * WALL
O_W = P_W + 2 * WALL
PAD_TOP = FLOOR + PAD_H                        # cara trasera de la tablet (local cuna)
LIP_Z0 = PAD_TOP + TAB_T + LIP_GAP             # cara inferior de la pestana
WALL_TOP = LIP_Z0 + LIP_T
CRADLE_Z = PLATE_T + GAP                       # cuna en coordenadas globales
BOSS_TOP_G = CRADLE_Z + FLOOR + BOSS_H         # cara superior del buje (global)
GROOVE_Z = (BOSS_TOP_G - 0.15, BOSS_TOP_G + CLIP_T + 0.25)
POST_TOP = GROOVE_Z[1] + 1.6   # reborde de 1,6 mm sobre el clip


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


def poly_prism(name, pts, z0, z1):
    """Prisma recto a partir de un poligono 2D (lista de (x,y)) entre z0 y z1."""
    bm = bmesh.new()
    n = len(pts)
    bot = [bm.verts.new((p[0], p[1], z0)) for p in pts]
    top = [bm.verts.new((p[0], p[1], z1)) for p in pts]
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _new_obj(name, bm)


def prism_x(name, pts_yz, x0, x1):
    """Prisma extruido a lo largo de X con perfil en (y, z)."""
    bm = bmesh.new()
    n = len(pts_yz)
    a = [bm.verts.new((x0, p[0], p[1])) for p in pts_yz]
    b = [bm.verts.new((x1, p[0], p[1])) for p in pts_yz]
    bm.faces.new(list(reversed(a)))
    bm.faces.new(b)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return _new_obj(name, bm)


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


def box(name, x0, x1, y0, y1, z0, z1):
    return poly_prism(name, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1)


def cyl(name, r, z0, z1, cx=0.0, cy=0.0, seg=SEG):
    return poly_prism(name, circle(r, cx, cy, seg), z0, z1)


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
    mod.solver = 'EXACT'
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def union(target, tools):
    for t in tools:
        boolean(target, t, 'UNION')


def cut(target, tools):
    for t in tools:
        boolean(target, t, 'DIFFERENCE')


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
    # hueco del eje
    cuts.append(cyl("bore", BORE_R, -1, POST_TOP + 1))
    # ranura del clip
    ring = poly_prism("groove_o", circle(POST_R + 1), GROOVE_Z[0], GROOVE_Z[1])
    inner = poly_prism("groove_i", circle(GROOVE_R), GROOVE_Z[0] - 1, GROOVE_Z[1] + 1)
    boolean(ring, inner, 'DIFFERENCE')
    cuts.append(ring)
    # chaflan de entrada en la punta del eje
    bpy.ops.mesh.primitive_cone_add(vertices=SEG, radius1=POST_R - 0.6, radius2=POST_R + 2.0, depth=2.6,
                                    location=(0, 0, POST_TOP - 0.6 + 1.3))
    cone = bpy.context.active_object
    tip = poly_prism("tipring", circle(POST_R + 3), POST_TOP - 0.6, POST_TOP + 2)
    boolean(tip, cone, 'DIFFERENCE')
    cuts.append(tip)
    # canal del cable en la cara trasera (hacia la pared), desde el centro hasta el borde inferior
    cuts.append(box("cable", -CABLE_W / 2, CABLE_W / 2, -PLATE / 2 - 1, 0, -1, CABLE_D))
    # tornillos avellanados
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * SCREW_POS, sy * SCREW_POS
            cuts.append(cyl("sh", SCREW_HOLE_R, -1, PLATE_T + 1, x, y, 48))
            depth = CSK_R - SCREW_HOLE_R + 0.4
            bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=SCREW_HOLE_R, radius2=CSK_R + 0.4,
                                            depth=depth, location=(x, y, PLATE_T + 0.4 - depth / 2))
            cuts.append(bpy.context.active_object)
    # marcas de nivel/centro: muescas en V en los 4 bordes
    h = PLATE / 2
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
def build_cradle():
    cr = poly_prism("cuna", rrect(O_L, O_W, POCKET_R + WALL), 0, WALL_TOP)
    pocket = poly_prism("pocket", rrect(P_L, P_W, POCKET_R), FLOOR, WALL_TOP + 1)
    boolean(cr, pocket, 'DIFFERENCE')

    hx, hy = P_L / 2, P_W / 2
    adds = []
    # buje
    adds.append(cyl("boss", BOSS_R, FLOOR - 0.5, FLOOR + BOSS_H))
    # apoyos
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = sx * PAD_XY[0], sy * PAD_XY[1]
            adds.append(box("pad", cx - PAD_S / 2, cx + PAD_S / 2, cy - PAD_S / 2, cy + PAD_S / 2,
                            FLOOR - 0.5, PAD_TOP))
    # pestanas (perfil con rampa de entrada, cara inferior plana)
    for sy in (-1, 1):
        for sx in (-1, 1):
            x0, x1 = sorted((sx * LIP_X[0], sx * LIP_X[1]))
            yin = sy * hy
            prof = [(yin + sy * 0.6, LIP_Z0), (yin - sy * LIP_OVER, LIP_Z0),
                    (yin - sy * LIP_OVER, LIP_Z0 + 0.6), (yin + sy * 0.6, WALL_TOP)]
            adds.append(prism_x("lip", prof, x0, x1))
    # lengueta para tirar de los dedos flexibles (lado superior, +y)
    yo = O_W / 2
    for sx in (-1, 1):
        x0, x1 = sorted((sx * 70, sx * 82))
        prof = [(yo - 0.6, WALL_TOP - 5.5), (yo + 2.0, WALL_TOP - 2.5), (yo + 2.0, WALL_TOP), (yo - 0.6, WALL_TOP)]
        adds.append(prism_x("tab", prof, x0, x1))
    union(cr, adds)

    cuts = []
    # agujero del eje
    cuts.append(cyl("hub", POST_R + HUB_CLEAR, -1, WALL_TOP + 1))
    # ventanas en lados largos (borde bajo de RIM_H) y en lados cortos
    rim = FLOOR + RIM_H
    for sy in (-1, 1):
        y0, y1 = (hy - 0.5, O_W) if sy > 0 else (-O_W, -hy + 0.5)
        cuts.append(box("wl", -WIN_LONG, WIN_LONG, y0, y1, rim, WALL_TOP + 1))
    for sx in (-1, 1):
        x0, x1 = (hx - 0.5, O_L) if sx > 0 else (-O_L, -hx + 0.5)
        cuts.append(box("ws", x0, x1, -WIN_SHORT, WIN_SHORT, rim, WALL_TOP + 1))
    # paso del conector/cable: lado inferior (puertos) baja hasta el fondo
    cuts.append(box("wc", -WIN_CABLE, WIN_CABLE, -O_W, -hy + 0.5, FLOOR, WALL_TOP + 1))
    # ranuras que liberan los dedos flexibles del lado superior (+y)
    for sx in (-1, 1):
        for xs in (LIP_X[0] - 1.3, LIP_X[1] + 0.5):
            x0, x1 = sorted((sx * xs, sx * (xs + SLIT)))
            cuts.append(box("slit", x0, x1, hy - 1.5, O_W, FLOOR, WALL_TOP + 1))
    # lenguetas flexibles de detencion (4) con agujero
    for k in range(4):
        deg = 90 * k
        r0, r1 = TONGUE
        u_out = [(r0 - TONGUE_SLOT, -TONGUE_HW - TONGUE_SLOT), (r1, -TONGUE_HW - TONGUE_SLOT),
                 (r1, TONGUE_HW + TONGUE_SLOT), (r0 - TONGUE_SLOT, TONGUE_HW + TONGUE_SLOT)]
        slot = poly_prism("uslot", rot_pts(u_out, deg), -1, FLOOR + 1)
        tongue = poly_prism("tng", rot_pts([(r0, -TONGUE_HW), (r1 + 1, -TONGUE_HW), (r1 + 1, TONGUE_HW), (r0, TONGUE_HW)], deg), -2, FLOOR + 2)
        boolean(slot, tongue, 'DIFFERENCE')
        cuts.append(slot)
        # adelgazar la lengueta por delante
        cuts.append(poly_prism("thin", rot_pts([(r0 - 0.5, -TONGUE_HW - 0.5), (r1, -TONGUE_HW - 0.5),
                                                (r1, TONGUE_HW + 0.5), (r0 - 0.5, TONGUE_HW + 0.5)], deg),
                               TONGUE_T, FLOOR + 1))
        a = math.radians(deg)
        cuts.append(cyl("dh", DET_HOLE_R, -1, FLOOR + 1, DET_R * math.cos(a), DET_R * math.sin(a), 32))
    # ranura en arco para el tope de giro (+/-90 grados)
    half = math.degrees(math.asin((PEG_R + 0.3) / STOP_R)) + ARC_EXTRA_DEG
    cuts.append(poly_prism("arc", arc_slot(STOP_R, ARC_W, -half, 180 + half), -1, FLOOR + 1))
    # ventilacion / salida de los parlantes (traseros, en los extremos)
    for sx in (-1, 1):
        for xc in (71.0, 77.5, 84.0):
            x0, x1 = sorted((sx * (xc - 1.75), sx * (xc + 1.75)))
            cuts.append(box("vent", x0, x1, -42, 42, -1, FLOOR + 1))
    # ventilacion central (franjas arriba y abajo del eje, fuera de la zona de giro)
    for sy in (-1, 1):
        for xc in (-30, -18, -6, 6, 18, 30):
            y0, y1 = sorted((sy * 61.5, sy * 66.0))
            cuts.append(box("vent2", xc - 4, xc + 4, y0, y1, -1, FLOOR + 1))
    cut(cr, cuts)
    return cr


# ---------------------------------------------------------------------------
# PIEZA 3: CLIP DEL EJE
# ---------------------------------------------------------------------------
def build_clip():
    clip = poly_prism("clip_eje", circle(BOSS_R - 1.0), 0, CLIP_T)
    union(clip, [box("tab", -6, 6, BOSS_R - 3, BOSS_R + 6, 0, CLIP_T)])
    cuts = [cyl("ci", GROOVE_R + 0.1, -1, CLIP_T + 1),
            box("open", -(GROOVE_R - 0.9), GROOVE_R - 0.9, -BOSS_R - 2, 0, -1, CLIP_T + 1),
            cyl("tabhole", 2.0, -1, CLIP_T + 1, 0, BOSS_R + 2.5, 32)]
    cut(clip, cuts)
    return clip


# ---------------------------------------------------------------------------
# VERIFICACION
# ---------------------------------------------------------------------------
def weld(ob, dist=1e-3):
    """Une vertices duplicados que dejan los booleanos (costuras de ancho cero)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=dist)
    bm.to_mesh(ob.data)
    bm.free()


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
    print(f"[CHECK] {ob.name}: dims={dims[0]:.1f} x {dims[1]:.1f} x {dims[2]:.1f} mm, "
          f"vol={vol / 1000:.1f} cm3, aristas no-manifold={nonman}, borde={boundary}, "
          f"tris={len(ob.data.polygons)}")
    return nonman == 0 and boundary == 0 and vol > 0


def interference(a, b, label, allowed=1.0):
    """Volumen de la interseccion de a y b en su posicion de armado (debe ser ~0)."""
    ca = a.copy(); ca.data = a.data.copy(); bpy.context.scene.collection.objects.link(ca)
    cb = b.copy(); cb.data = b.data.copy(); bpy.context.scene.collection.objects.link(cb)
    boolean(ca, cb, 'INTERSECT')
    bm = bmesh.new(); bm.from_mesh(ca.data)
    vol = abs(bm.calc_volume()) if len(bm.faces) else 0.0
    bm.free()
    bpy.data.objects.remove(ca, do_unlink=True)
    print(f"[INTERF] {label}: {vol:.3f} mm3 {'OK' if vol < allowed else 'CHOCA'}")
    return vol < allowed


def assembly_checks(plate, cradle, clip):
    ok = True
    for rot in (0, 90, -90, 45):
        cradle.location = (0, 0, CRADLE_Z); cradle.rotation_euler = (0, 0, math.radians(rot))
        clip.location = (0, 0, BOSS_TOP_G); clip.rotation_euler = (0, 0, math.radians(rot))
        bpy.context.view_layer.update()
        # En las detenciones los 4 topes esfericos entran ~0,3 mm en el borde de los agujeros de las
        # lenguetas (precarga prevista, ~1,4 mm3 por tope). Cualquier otro choque (eje, pivote) sumaria mas.
        if rot != 45:
            ok &= interference(plate, cradle, f"placa vs cuna a {rot} grados (solo precarga de los topes)", allowed=8.0)
        ok &= interference(plate, clip, f"placa (eje) vs clip a {rot} grados")
    cradle.rotation_euler = (0, 0, 0); clip.rotation_euler = (0, 0, 0)
    for r_t in (TAB_R, POCKET_R, 14.0):
        t = poly_prism("tab_chk", rrect(TAB_L, TAB_W, r_t), 0, TAB_T)
        t.location = (0, 0, CRADLE_Z + PAD_TOP + 0.01)
        bpy.context.view_layer.update()
        ok &= interference(cradle, t, f"tablet (radio esquina {r_t} mm) vs cuna")
        bpy.data.objects.remove(t, do_unlink=True)
    cradle.location = (0, 0, 0); clip.location = (0, 0, 0)
    return ok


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
    t = poly_prism("tablet", rrect(TAB_L, TAB_W, TAB_R), 0, TAB_T)
    scr = poly_prism("pantalla", rrect(151.0, 94.5, 0.5), TAB_T + 0.05, TAB_T + 0.3)
    cam = cyl("camara", 2.0, TAB_T + 0.05, TAB_T + 0.3, 0, TAB_W / 2 - 10.5, 24)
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
    sh.show_shadows = True
    sh.show_cavity = True
    sh.cavity_type = 'BOTH'
    sh.show_object_outline = True
    scn.render.resolution_x = 1600
    scn.render.resolution_y = 1200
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
        m = Matrix((r, u, -f)).transposed()
        camo.rotation_euler = m.to_euler()

    def pose(rot, explode=0.0):
        place(plate, 0, 0, m_plate)
        place(cradle, CRADLE_Z + explode, rot, m_cr)
        place(clip, BOSS_TOP_G + explode * 1.6, rot, m_clip)
        z_t = CRADLE_Z + PAD_TOP + explode * 2.4
        place(tab, z_t, rot, m_tab)
        place(scr, z_t, rot, m_scr)
        place(cam, z_t, rot, m_scr)

    pose(0)
    aim((260, -170, 520), target=(0, 0, 15))
    scn.render.filepath = os.path.join(OUT_IMG, "ensamblado_horizontal.png")
    bpy.ops.render.render(write_still=True)

    pose(90)
    aim((260, -170, 520), target=(0, 0, 15))
    scn.render.filepath = os.path.join(OUT_IMG, "ensamblado_vertical.png")
    bpy.ops.render.render(write_still=True)

    # explosionado sin tablet, visto de lado para entender el armado
    pose(0, explode=55)
    for o in (tab, scr, cam):
        o.hide_render = True
    aim((300, -380, 330), target=(0, 0, 60))
    scn.render.filepath = os.path.join(OUT_IMG, "despiece.png")
    bpy.ops.render.render(write_still=True)

    # placa sola, de frente
    for o in (cradle, clip):
        o.hide_render = True
    aim((0, -60, 330), target=(0, 0, 0))
    scn.render.filepath = os.path.join(OUT_IMG, "placa_frente.png")
    bpy.ops.render.render(write_still=True)

    # cuna sola, vista trasera (lenguetas de detencion y ranura del tope)
    cradle.hide_render = False
    plate.hide_render = True
    wall.hide_render = True
    place(cradle, 0, 0, m_cr)
    aim((-90, -60, -380), target=(0, 0, 0))
    scn.render.filepath = os.path.join(OUT_IMG, "cuna_trasera.png")
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------------------
def main():
    reset()
    os.makedirs(OUT_STL, exist_ok=True)
    os.makedirs(OUT_IMG, exist_ok=True)
    plate = build_plate()
    cradle = build_cradle()
    clip = build_clip()
    ok = True
    for ob, fn in ((plate, "placa_pared.stl"), (cradle, "cuna.stl"), (clip, "clip_eje.stl")):
        ok &= check(ob)
        export_stl(ob, os.path.join(OUT_STL, fn))
    print("[CHECK] todas las piezas cerradas:", ok)
    print("[INTERF] sin choques:", assembly_checks(plate, cradle, clip))
    print(f"[INFO] cara frontal tablet a {CRADLE_Z + PAD_TOP + TAB_T:.1f} mm de la pared; "
          f"pestana a {CRADLE_Z + LIP_Z0:.1f} mm; cuna exterior {O_L:.1f} x {O_W:.1f} mm")
    render_views(plate, cradle, clip)


if __name__ == "__main__":
    main()
