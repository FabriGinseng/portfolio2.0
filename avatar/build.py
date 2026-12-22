# Modella Fabrizio e Cody come superfici implicite (SDF) e li esporta in public/avatar.glb.
# Uso: blender --background --factory-startup --python avatar/build.py
# Gli empty (fab_head, fab_leg_L, cody_tail...) sono i perni che src/companion fa ruotare.
# Assi: x a destra di chi guarda, z in alto, il personaggio guarda verso -y.
import os
import bpy, bmesh
import numpy as np
import openvdb as vdb

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'avatar.glb')

# ---------- forme ----------
def ell(c, r):
    c, r = np.array(c), np.array(r)
    def f(p):
        q = p - c
        k0 = np.linalg.norm(q / r, axis=-1)
        k1 = np.linalg.norm(q / r**2, axis=-1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
    return f

def cone(a, b, ra, rb=None, flat=None):
    """Capsula da a a b con raggio che va da ra a rb; flat schiaccia un asse (es. (1, 2, 1))."""
    rb = ra if rb is None else rb
    s = np.array(flat or (1, 1, 1), float)
    a, b = np.array(a) * s, np.array(b) * s
    ab = b - a
    def f(p):
        q = p * s
        h = np.clip(((q - a) @ ab) / (ab @ ab), 0, 1)
        return (np.linalg.norm(q - a - h[..., None] * ab, axis=-1) - (ra + (rb - ra) * h)) / s.max()
    return f

def smin(k, *fs):
    def f(p):
        d = fs[0](p)
        for g in fs[1:]:
            e = g(p)
            h = np.maximum(k - np.abs(d - e), 0) / k
            d = np.minimum(d, e) - h * h * k / 4
        return d
    return f

def smax(k, a, b):
    return lambda p: -smin(k, lambda q: -a(q), lambda q: -b(q))(p)

def grow(f, t):
    return lambda p: f(p) - t

def box(c, half, turn=0.0, lean=0.0, r=.012):
    """Scatola smussata: turn gira attorno a z, lean la inclina attorno a x."""
    c, half = np.array(c), np.array(half) - r
    ct, st, cl, sl = np.cos(turn), np.sin(turn), np.cos(lean), np.sin(lean)
    def f(p):
        q = p - c
        y, z = cl * q[..., 1] + sl * q[..., 2], -sl * q[..., 1] + cl * q[..., 2]
        x, y = ct * q[..., 0] + st * y, -st * q[..., 0] + ct * y
        d = np.abs(np.stack([x, y, z], -1)) - half
        return np.linalg.norm(np.maximum(d, 0), axis=-1) + np.minimum(d.max(-1), 0) - r
    return f

def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def surf(f, x, z):
    """y della superficie frontale in (x, z)."""
    ys = np.linspace(-1.5, 0.5, 4001)
    d = f(np.stack([np.full_like(ys, x), ys, np.full_like(ys, z)], -1))
    return ys[np.argmax(d < 0)]

# ---------- mesh ----------
mats = {}
def mat(name, hexcol, rough=0.85):
    if name not in mats:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        rgb = [int(hexcol[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        lin = [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb]
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        b.inputs['Base Color'].default_value = (*lin, 1)
        b.inputs['Roughness'].default_value = rough
        mats[name] = m
    return mats[name]

def empty(name, loc, parent=None):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    o.location = np.array(loc) - (np.array(parent['world']) if parent else 0)
    o['world'] = [float(v) for v in loc]
    o.parent = parent
    return o

def mesh(name, f, lo, hi, m, parent, vox=.012, keep=.05):
    lo, hi = np.array(lo, float), np.array(hi, float)
    n = np.ceil((hi - lo) / vox).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * vox for i in range(3)]
    p = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    g = vdb.FloatGrid(background=1.0)
    g.copyFromArray(f(p).astype(np.float32))
    pts, quads = g.convertToQuads(isovalue=0.0)
    assert len(pts), name + ' vuoto'
    pts = pts * vox + lo - np.array(parent['world'])
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts.tolist(), [], quads.tolist())
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = parent
    s = o.modifiers.new('smooth', 'SMOOTH'); s.iterations = 3
    d = o.modifiers.new('dec', 'DECIMATE'); d.ratio = keep
    return o

bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- palette ----------
SKIN = mat('skin', '#e8b592'); LIP = mat('lip', '#f7ece4'); HAIR = mat('hair', '#2b1d17'); BEARD = mat('beard', '#5a3f30')
TEE = mat('tee', '#2a2c35'); JEANS = mat('jeans', '#4a6a9c'); SHOE = mat('shoe', '#f4f1e8')
EYE = mat('eye', '#1c1412', .3); GLINT = mat('glint', '#ffffff', .4); RING = mat('ring', '#0d0d10', .3)
TAN = mat('tan', '#c87f3e'); CREAM = mat('cream', '#f6ead8'); NOSE = mat('nose', '#2a2322', .35); BROWN = mat('iris', '#5b3319', .3); INNER = mat('inner', '#a9632d')

# ========== FABRIZIO ==========
fab = empty('fab', (0, 0, 0))
fh = empty('fab_head', (0, .02, 1.22), fab)

skull = smin(.16, ell((0, 0, 1.82), (.475, .46, .50)), ell((0, -.04, 1.49), (.36, .365, .33)))
face = smin(.05, skull, cone((0, -.46, 1.74), (0, -.515, 1.655), .035, .062))
ears = lambda s: smin(.03, ell((s * .48, .03, 1.71), (.065, .085, .125)))
mesh('fab_face', smin(.03, face, ears(1), ears(-1)), (-.7, -.7, 1.1), (.7, .6, 2.45), SKIN, fh)

# capelli: guscio sul cranio + ciocche del ciuffo pettinate in su e di lato
def hair_low(p):
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    lb = 2.06 - .30 * step(-.34, -.16, y) - .22 * step(.06, .16, y)
    return (lb - z) * .7
shell = smax(.03, grow(skull, .045), hair_low)
locks = []
for x0, dx, z1, r0 in [(-.30, -.07, 2.29, .10), (-.17, -.10, 2.39, .115), (.00, -.12, 2.43, .125), (.16, -.10, 2.39, .115), (.30, -.04, 2.28, .095)]:
    a, b, c = (x0, -.36, 2.13), (x0 + dx, -.36, z1 - .05), (x0 + dx * 2.2, -.02, z1 - .02)
    locks += [cone(a, b, r0 * .9, r0 * .82), cone(b, c, r0 * .82, r0 * .55)]
mesh('fab_hair', shell, (-.7, -.7, 1.4), (.7, .7, 2.5), HAIR, fh)
# il ciuffo sta a parte: sotto un cappello si nasconde
mesh('fab_quiff', smin(.05, ell((-.02, -.02, 2.17), (.40, .38, .20)), *locks), (-.7, -.7, 1.8), (.7, .7, 2.7), HAIR, fh)

# barba corta: segue la mascella, sale alle basette, baffi sotto il naso
def beard_top(p):
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    ub = 1.572 - .045 * step(.09, .22, x) + .33 * step(.27, .46, x)
    return np.maximum((z - ub) * .7, (y - .02) * .7)
beard = smax(.02, grow(skull, .012), beard_top)
mouth_y = surf(skull, 0, 1.49)
mp = [(x, surf(skull, x, 1.462 + 3.2 * x * x) - .010, 1.462 + 3.2 * x * x) for x in np.linspace(-.115, .115, 7)]
lips = smin(.006, *[cone(a, b, .017) for a, b in zip(mp, mp[1:])])
mesh('fab_beard', beard, (-.7, -.7, 1.05), (.7, .3, 2.0), BEARD, fh, vox=.01)
mesh('fab_mouth', lips, (-.17, -.6, 1.40), (.17, -.2, 1.58), LIP, fh, vox=.006)

for s in (-1, 1):
    ex, ez = s * .185, 1.775
    ey = surf(skull, ex, ez)
    e = empty(f'fab_eye_{"L" if s > 0 else "R"}', (ex, ey, ez), fh)
    mesh(f'fab_pupil{s}', ell((ex, ey + .008, ez), (.047, .03, .066)), (ex - .1, ey - .08, ez - .1), (ex + .1, ey + .08, ez + .1), EYE, e, vox=.005)
    mesh(f'fab_glint{s}', ell((ex + .016, ey - .021, ez + .026), (.014, .010, .017)), (ex - .06, ey - .06, ez - .06), (ex + .07, ey + .05, ez + .08), GLINT, e, vox=.003, keep=.3)
    a, b, c = (s * .105, 1.912), (s * .20, 1.932), (s * .29, 1.898)
    q = [(x, surf(skull, x, z) - .004, z) for x, z in (a, b, c)]
    brow = smin(.02, cone(q[0], q[1], .024, .025), cone(q[1], q[2], .025, .014))
    mesh(f'fab_brow{s}', brow, (min(a[0], c[0]) - .06, -.65, 1.8), (max(a[0], c[0]) + .06, -.2, 2.05), HAIR, fh, vox=.007)
# orecchino all'orecchio sinistro, come nella foto
def ring(c, axis, R, r):
    c, axis = np.array(c), np.array(axis) / np.linalg.norm(axis)
    def f(p):
        q = p - c; h = q @ axis
        return np.hypot(np.linalg.norm(q - h[..., None] * axis, axis=-1) - R, h) - r
    return f
mesh('fab_earring', ring((.505, -.03, 1.578), (.75, -.66, 0), .040, .0115), (.43, -.11, 1.50), (.58, .05, 1.65), RING, fh, vox=.004, keep=.4)

torso = smin(.14, ell((0, .02, .84), (.27, .19, .34)), cone((-.17, .02, 1.06), (.17, .02, 1.06), .115))
mesh('fab_neck', cone((0, .03, 1.05), (0, .02, 1.32), .13), (-.2, -.2, .9), (.2, .25, 1.5), SKIN, fab)
mesh('fab_tee', smax(.03, torso, lambda p: .60 - p[..., 2]), (-.5, -.4, .5), (.5, .4, 1.3), TEE, fab)
hips = ell((0, .02, .60), (.255, .185, .15))
mesh('fab_hips', hips, (-.5, -.4, .3), (.5, .4, .85), JEANS, fab)
for s in (-1, 1):
    leg = empty(f'fab_leg_{"L" if s > 0 else "R"}', (s * .125, .02, .56), fab)
    mesh(f'fab_jeans{s}', cone((s * .125, .02, .56), (s * .145, .02, .15), .128, .105), (s * .13 - .2, -.3, 0), (s * .13 + .2, .3, .75), JEANS, leg)
    shoe = smax(.02, smin(.05, ell((s * .15, -.075, .075), (.115, .185, .09)), ell((s * .15, .05, .08), (.10, .10, .10))), lambda p: .004 - p[..., 2])
    mesh(f'fab_shoe{s}', shoe, (s * .15 - .2, -.4, -.05), (s * .15 + .2, .3, .25), SHOE, leg)
    n = 'L' if s > 0 else 'R'
    arm = empty(f'fab_arm_{n}', (s * .25, .02, 1.07), fab)
    mesh(f'fab_sleeve{s}', cone((s * .25, .02, 1.06), (s * .37, .0, .86), .10, .115), (s * .3 - .3, -.3, .6), (s * .3 + .3, .3, 1.3), TEE, arm)
    hand = smin(.03, cone((s * .37, 0, .86), (s * .43, -.05, .66), .07, .058), ell((s * .445, -.065, .58), (.075, .07, .09)), cone((s * .43, -.10, .60), (s * .40, -.145, .56), .03, .026))
    mesh(f'fab_hand{s}', hand, (s * .42 - .25, -.3, .4), (s * .42 + .25, .25, 1.0), SKIN, arm)

# ---------- esploratore: cappello, pagaia, canoa ----------
KHAKI = mat('khaki', '#d9b872'); BAND = mat('band', '#7a4a2a'); HULL = mat('hull', '#e5483a'); WOOD = mat('wood', '#f0c98a')
hat = empty('explorer_hat', (0, .02, 2.16), fh)
crown = smax(.04, ell((0, .02, 2.17), (.505, .49, .42)), lambda p: 2.14 - p[..., 2])
def brim(p):  # tesa piegata: ai lati sale, davanti scende
    q = p.copy(); q[..., 2] = p[..., 2] - .16 * p[..., 0] ** 2 + .07 * p[..., 1] ** 2
    return ell((0, .0, 2.15), (.76, .74, .045))(q)
mesh('explorer_crown', smin(.05, crown, brim), (-.9, -.9, 1.95), (.9, .9, 2.7), KHAKI, hat, vox=.014, keep=.03)
mesh('explorer_band', smax(.01, grow(crown, .012), lambda p: np.abs(p[..., 2] - 2.225) - .04), (-.6, -.6, 2.1), (.6, .6, 2.35), BAND, hat, vox=.012, keep=.03)

paddle = empty('paddle', (0, -.47, .88), fab)
mesh('paddle_shaft', cone((-.62, -.47, .88), (.62, -.47, .88), .024), (-.7, -.55, .8), (.7, -.4, .96), WOOD, paddle, vox=.008)
for s in (-1, 1):
    mesh(f'paddle_blade{s}', ell((s * .74, -.47, .88), (.19, .028, .095)), (s * .74 - .25, -.55, .75), (s * .74 + .25, -.4, 1.0), HULL, paddle, vox=.009)

canoe = empty('canoe', (0, 0, 0))
def hull(p):
    x, t, z = p[..., 0], p[..., 1] / 1.38, p[..., 2]
    top = .34 + .24 * np.abs(t) ** 3
    w = .46 * np.sqrt(np.clip(1 - np.abs(t) ** 2.4, 1e-4, 1))
    def bowl(w, h):
        w = np.maximum(w, .02)
        return (np.hypot(x / w, (top - z) / h) - 1) * np.minimum(w, h)
    return np.maximum(np.maximum(bowl(w, top), -bowl(w - .06, top - .06)), z - top)
mesh('canoe_hull', hull, (-.6, -1.5, -.05), (.6, 1.5, .7), HULL, canoe, vox=.014, keep=.03)
for y in (-.02, .72):
    mesh(f'canoe_seat{y}', smax(.01, ell((0, y, .24), (.40, .09, .03)), lambda p: np.abs(p[..., 0]) - .36), (-.5, y - .15, .15), (.5, y + .15, .33), WOOD, canoe, vox=.012)

# ---------- bibliotecario: maglione, occhiali, libro ----------
WOOL = mat('wool', '#f3e4c3'); FRAME = mat('frame', '#15151b', .4); COVER = mat('cover', '#0f9d58'); PAPER = mat('paper', '#fffaf0')
mesh('librarian_sweater', smax(.03, grow(torso, .02), lambda p: .55 - p[..., 2]), (-.5, -.4, .45), (.5, .4, 1.35), WOOL, fab)
for s in (-1, 1):
    arm = bpy.data.objects[f'fab_arm_{"L" if s > 0 else "R"}']
    mesh(f'librarian_sleeve{s}', smin(.03, cone((s * .25, .02, 1.06), (s * .37, .0, .86), .112, .10), cone((s * .37, 0, .86), (s * .43, -.05, .67), .10, .082)), (s * .3 - .35, -.3, .5), (s * .3 + .35, .3, 1.3), WOOL, arm)
glasses = empty('librarian_glasses', (0, -.45, 1.775), fh)
rims = []
for s in (-1, 1):
    ey = surf(skull, s * .185, 1.775) - .035
    rims.append(ring((s * .185, ey, 1.775), (-s * .28, 1, 0), .112, .016))
    q = [(s * x, surf(skull, s * x, 1.79) - .012, 1.79) for x in (.29, .35, .41, .455)]
    rims += [cone(a, b, .013) for a, b in zip(q, q[1:])]
ny = surf(face, 0, 1.79) - .008
rims.append(cone((-.08, ny, 1.79), (.08, ny, 1.79), .014))
mesh('librarian_frame', lambda p: np.min([f(p) for f in rims], axis=0), (-.55, -.65, 1.62), (.55, .1, 1.94), FRAME, glasses, vox=.009, keep=.15)
book = empty('librarian_book', (0, -.50, .84), fab)
halves = lambda y, half: lambda p: np.minimum(box((-.165, y, .84), half, .32, -.35)(p), box((.165, y, .84), half, -.32, -.35)(p))
mesh('librarian_cover', halves(-.50, (.18, .016, .16)), (-.45, -.75, .6), (.45, -.25, 1.1), COVER, book, vox=.011, keep=.05)
mesh('librarian_pages', halves(-.472, (.165, .02, .145)), (-.45, -.75, .6), (.45, -.25, 1.1), PAPER, book, vox=.011, keep=.05)

# ---------- accademico: toga, stola, tocco, pergamena ----------
GOWN = mat('gown', '#23212e'); AMBER = mat('amber', '#ffc400'); INK = mat('ink', '#23212e')
robe = smin(.10, grow(torso, .03), cone((0, .02, .92), (0, .03, .36), .235, .34))
robe = smax(.02, robe, lambda p: .26 - p[..., 2])
mesh('academic_gown', robe, (-.6, -.5, .15), (.6, .5, 1.35), GOWN, fab)
strips = lambda p: np.maximum(np.maximum(np.abs(np.abs(p[..., 0]) - .13) - .05, .42 - p[..., 2]), p[..., 1] - .02)
mesh('academic_stole', smax(.008, grow(robe, .014), strips), (-.3, -.5, .35), (.3, .15, 1.35), AMBER, fab)
for s in (-1, 1):
    arm = bpy.data.objects[f'fab_arm_{"L" if s > 0 else "R"}']
    mesh(f'academic_sleeve{s}', smin(.03, cone((s * .25, .02, 1.06), (s * .37, .0, .86), .115, .115), cone((s * .37, 0, .86), (s * .42, -.04, .72), .115, .135)), (s * .3 - .4, -.35, .5), (s * .3 + .4, .35, 1.3), GOWN, arm)
def mortarboard(name, parent, c, r, half, shift=(0, 0, 0), k=1.0):
    """Tocco: calotta, tavoletta di spigolo e nappa. c e' il centro della calotta."""
    c = np.array(c) + shift; x, y, z = c; top = z + r[2] * .92
    cap = np.minimum
    f = lambda p: cap(smax(.02 * k, ell(c, r), lambda q: z - .10 * k - q[..., 2])(p), box((x, y, top), (half, half, .022 * k), np.pi / 4, 0, .008)(p))
    m = half * 1.6
    mesh(f'{name}_cap', f, c - (m, m, .2 * k), (x + m, y + m, top + .1), GOWN, parent, vox=.014 * k, keep=.06)
    a, b = (x, y, top + .03 * k), (x + half * .75, y - half * .62, top + .03 * k)
    e = (b[0] + .015, b[1] - .015, top - .24 * k)
    t = lambda p: np.min([cone(a, b, .016 * k)(p), cone(b, e, .016 * k)(p), cone(e, (e[0], e[1], e[2] - .08 * k), .022 * k, .036 * k)(p)], axis=0)
    mesh(f'{name}_tassel', t, (x - .1, y - m, top - .45 * k), (x + m, y + .1, top + .1), AMBER, parent, vox=.011 * k, keep=.08)
hat2 = empty('academic_hat', (0, .02, 2.16), fh)
mortarboard('academic', hat2, (0, .02, 2.17), (.50, .485, .36), .48)
scroll = empty('academic_scroll', (0, -.52, .86), fab)
sheet = box((0, -.52, .86), (.36, .012, .23), r=.006)
rolls = [cone((s * .37, -.52, .62), (s * .37, -.52, 1.10), .035) for s in (-1, 1)]
mesh('academic_sheet', lambda p: np.min([sheet(p), rolls[0](p), rolls[1](p)], axis=0), (-.45, -.6, .55), (.45, -.45, 1.17), PAPER, scroll, vox=.011, keep=.06)
def lettering(name, body, c, size, m, parent):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body, cu.size, cu.extrude, cu.offset, cu.resolution_u = body, size, .008, .012, 3
    cu.align_x, cu.align_y = 'CENTER', 'CENTER'
    o = bpy.data.objects.new(name + '_tmp', cu); bpy.context.scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    off = np.array(c) - np.array(parent['world'])
    for v in me.vertices:
        x, y, z = v.co; v.co = (x + off[0], -z + off[1], y + off[2])
    me.materials.clear(); me.materials.append(m)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.parent = parent
lettering('academic_grade', '108', (0, -.545, .86), .36, INK, scroll)

# ========== CODY ==========
CX = -1.02
cody = empty('cody', (CX, 0, 0))
def C(f):  # sposta una forma nel posto di Cody
    off = np.array((CX, 0, 0)); return lambda p: f(p - off)
def cm(name, f, lo, hi, m, parent, **k):
    return mesh(name, C(f), np.array(lo) + (CX, 0, 0), np.array(hi) + (CX, 0, 0), m, parent, **k)

body = smin(.12, ell((0, .22, .46), (.185, .32, .175)), ell((0, -.06, .50), (.195, .19, .215)), cone((0, -.08, .58), (0, -.16, .76), .15, .14))
cm('cody_body', body, (-.4, -.45, .1), (.4, .8, 1.0), TAN, cody)
for s in (-1, 1):
    for q, y, dy, w in (('F', -.10, -.02, .082), ('B', .38, .05, .102)):
        leg = empty(f'cody_leg_{q}{"L" if s > 0 else "R"}', (CX + s * .115, y, .42), cody)
        limb = smin(.05, cone((s * .115, y, .42), (s * .12, y + dy, .07), w, .058), ell((s * .12, y + dy - .03, .05), (.07, .095, .055)))
        cm(f'cody_limb_{q}{s}', smax(.01, limb, lambda p: .003 - p[..., 2]), (s * .12 - .2, y - .25, -.03), (s * .12 + .2, y + .3, .6), TAN, leg)
chest = smax(.02, grow(body, .008), ell((0, -.30, .52), (.13, .22, .24)))
cm('cody_chest', chest, (-.3, -.5, .2), (.3, .1, .85), CREAM, cody, vox=.01)

tail = empty('cody_tail', (CX, .50, .52), cody)
cm('cody_tailm', smin(.03, cone((0, .46, .50), (0, .66, .66), .05, .046), cone((0, .66, .66), (0, .70, .88), .046, .026)), (-.12, .3, .35), (.12, .85, 1.0), TAN, tail)

ch = empty('cody_head', (CX, -.12, .74), cody)
hz = 1.02
dskull = smin(.14, ell((0, -.16, hz), (.335, .30, .30)), ell((0, -.28, hz - .13), (.235, .22, .18)))
muz = smin(.06, ell((0, -.46, hz - .155), (.165, .15, .125)), ell((0, -.42, hz - .21), (.13, .13, .09)))
dhead = smin(.07, dskull, muz)
cm('cody_face', dhead, (-.5, -.75, .55), (.5, .3, 1.45), TAN, ch)
# muso chiaro, striscia tra gli occhi, macchia sulla fronte
snout = lambda p: np.minimum(ell((0, -.56, hz - .19), (.20, .20, .15))(p), cone((0, -.50, hz - .08), (0, -.42, hz + .05), .062, .022, (1, .4, 1))(p))
cm('cody_snout', smax(.015, grow(dhead, .007), snout), (-.3, -.75, .65), (.3, -.2, 1.25), CREAM, ch, vox=.008)
star = cone((0, -.44, hz + .15), (0, -.38, hz + .235), .024, .012, (1, .4, 1))
cm('cody_star', smax(.008, grow(dhead, .007), star), (-.12, -.6, hz), (.12, -.1, hz + .35), CREAM, ch, vox=.006)
ny = surf(dhead, 0, hz - .095)
cm('cody_nose', smin(.03, ell((0, ny - .005, hz - .085), (.078, .05, .048)), ell((0, ny - .005, hz - .12), (.035, .04, .04))), (-.15, ny - .15, hz - .25), (.15, ny + .12, hz + .02), NOSE, ch, vox=.006)
for s in (-1, 1):
    q = [(s * x, surf(dhead, s * x, hz + z) - .008, hz + z) for x, z in ((0, -.15), (.004, -.195), (.045, -.215), (.09, -.195))]
    cm(f'cody_mouth{s}', smin(.004, *[cone(a, b, .009) for a, b in zip(q, q[1:])]), (-.13, -.72, hz - .29), (.13, -.35, hz - .10), NOSE, ch, vox=.004)
    ex, ez = s * .155, hz + .035
    ey = surf(dhead, ex, ez)
    e = empty(f'cody_eye_{"L" if s > 0 else "R"}', (CX + ex, ey, ez), ch)
    near = ((ex - .1, ey - .08, ez - .1), (ex + .1, ey + .08, ez + .1))
    cm(f'cody_iris{s}', ell((ex, ey + .008, ez), (.056, .030, .060)), *near, BROWN, e, vox=.005)
    cm(f'cody_pupil{s}', ell((ex, ey - .008, ez), (.040, .022, .044)), *near, EYE, e, vox=.005)
    cm(f'cody_glint{s}', ell((ex + .016, ey - .028, ez + .020), (.013, .009, .014)), *near, GLINT, e, vox=.003, keep=.3)
    # orecchio: esce di lato e si piega in giu
    n = 'L' if s > 0 else 'R'
    er = empty(f'cody_ear_{n}', (CX + s * .24, -.08, hz + .20), ch)
    fl = (1, 1.9, 1)
    ear = smin(.05, cone((s * .23, -.10, hz + .17), (s * .335, -.12, hz + .19), .10, .10, fl), cone((s * .335, -.12, hz + .19), (s * .435, -.20, hz - .02), .10, .030, fl))
    cm(f'cody_earm{s}', ear, (s * .35 - .32, -.35, hz - .1), (s * .35 + .32, .15, hz + .45), INNER, er, vox=.01)

chat = empty('academic_codyhat', (CX, -.14, hz + .24), ch)
mortarboard('academic_cody', chat, (0, -.15, hz + .19), (.20, .19, .17), .23, (CX, 0, 0), .55)

# Coordinate arrotondate a 1/1024: invisibile a schermo, ma il file si comprime molto di piu.
bpy.context.view_layer.update()
graph = bpy.context.evaluated_depsgraph_get()
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(graph))
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_set('co', np.round(co * 1024) / 1024)
    o.modifiers.clear(); o.data = me

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True, export_normals=False)
tris = sum(len(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.loop_triangles) or len(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('FATTO', os.path.getsize(OUT) // 1024, 'KB,', tris, 'facce')
