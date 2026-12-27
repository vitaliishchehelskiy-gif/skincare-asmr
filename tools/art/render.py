import sys, os, json, time, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, mh, head as H, hair as HR
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view

PXCM = 23.0; EYE_Y = 372  # texture px per cm, eye line
FW, FH, FX, FY = 960, 1040, 180, 80  # rendered frame; the 600 px wide play field starts at x = FX
def camera(w=FW, h=FH, scale=1.0, shift=(0, 0)):
    sc = bpy.context.scene; cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); sc.collection.objects.link(o); sc.camera = o
    dist = 150; zc = (EYE_Y + FY - h / 2) / PXCM
    o.location = (0, -dist, zc + 0.0); o.rotation_euler = (math.pi / 2, 0, 0)
    cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 24; cam.lens = 24 * (dist - 2) / (h / PXCM); cam.clip_end = 1000
    sc.render.resolution_x = int(w * scale); sc.render.resolution_y = int(h * scale); return o

def light(name, loc, target, size, power, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = size; l.energy = power; l.color = color
    o = bpy.data.objects.new(name, l); o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
    o.visible_camera = False; return o

def studio():
    light('key', (-38, -75, 48), (0, 0, 0), (60, 50), 62000, (1, .965, .93))
    light('fill', (62, -70, 6), (0, 0, 0), (70, 80), 20000, (.95, .97, 1))
    light('low', (0, -60, -46), (0, 0, -4), (70, 26), 9000, (1, .95, .93))
    light('rimL', (-52, 48, 34), (0, 6, 2), (26, 60), 10000, (1, .97, .95)); light('rimR', (52, 48, 34), (0, 6, 2), (26, 60), 10000, (.97, .98, 1))
    light('hairt', (0, 26, 62), (0, 6, 4), (50, 26), 5000)
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = (.80, .77, .82, 1); bg.inputs[1].default_value = .42
    out = w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(bg.outputs[0], out.inputs[0])

def settings(samples=64, exposure=0):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; c = sc.cycles; c.device = 'CPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .03
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces = 10; c.diffuse_bounces = 3; c.glossy_bounces = 4; c.transmission_bounces = 8; c.transparent_max_bounces = 16; c.sample_clamp_indirect = 4
    sc.cycles_curves.shape = 'RIBBONS'; sc.cycles_curves.subdivisions = 2
    sc.render.film_transparent = True; c.filter_width = 1.7; sc.view_settings.view_transform = os.environ.get('VT', 'Khronos PBR Neutral'); sc.view_settings.look = os.environ.get('LOOK', 'None'); sc.view_settings.exposure = exposure
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('THREADS', 4)); sc.render.use_persistent_data = True

def lashgrid(P, grp):
    """(columns, 5 rows) vertex ids of a lash strip, rebuilt from its topology"""
    V, VT, F = mh.base(); fs = [(f, t) for g, f, t in F if g == grp]; uv = {i: VT[k] for f, t in fs for i, k in zip(f, t)}
    pos = {}; f0 = fs[0][0]; 
    a, b, c, d = f0; pos = {a: (0, 0), b: (0, 1), c: (1, 1), d: (1, 0)}; cells = {(.5, .5)}; todo = [f for f, _ in fs[1:]]
    while todo:
        rest = []
        for f in todo:
            k = [i for i in range(4) if f[i] in pos and f[(i + 1) % 4] in pos]; done = False
            for i in k:
                p, q = np.array(pos[f[i]]), np.array(pos[f[(i + 1) % 4]]); e = q - p
                opts = [np.array(nr) for nr in ((-e[1], e[0]), (e[1], -e[0])) if tuple((p + q) / 2 + np.array(nr) / 2) not in cells]
                if len(opts) == 1:
                    nr = opts[0]; pos.setdefault(f[(i + 2) % 4], tuple(q + nr)); pos.setdefault(f[(i + 3) % 4], tuple(p + nr)); cells.add(tuple((p + q) / 2 + nr / 2)); done = True; break
            if not done: rest.append(f)
        if len(rest) == len(todo): break
        todo = rest
    xy = np.array(list(pos.values())); ids = list(pos); mn = xy.min(0); sh = xy.max(0) - mn + 1; G = -np.ones(sh, int)
    for i, p in zip(ids, xy - mn): G[tuple(p)] = i
    if G.shape[1] != 5: G = G.T
    v = lambda i: uv[i][1]; up = grp.endswith('2')
    if (np.mean([v(i) for i in G[:, 0]]) > np.mean([v(i) for i in G[:, 4]])) == up: G = G[:, ::-1]
    if uv[G[0, 2]][0] > uv[G[-1, 2]][0]: G = G[::-1]
    return G

def interp_rows(X, u): # X (cols, 3), u in 0..1 -> smooth
    n = len(X); x = np.linspace(0, 1, n); return np.stack([np.interp(u, x, X[:, k]) for k in range(3)], 1)

def lashes(R, P, c, mat, closed=False):
    C, W = [], []
    for s in 'lr':
        for u, cnt, ln, rad in (('2', c.get('lashN', 150), c.get('lash', 1.0), .0075), ('1', 85, .62, .0052)):
            G = lashgrid(P, 'helper-%s-eyelashes-%s' % (s, u)); X = P[G] # cols,5,3
            t = np.sort(np.clip((np.arange(cnt) + R.random(cnt)) / cnt, .03, .985)); 
            if s == 'l' : edge = t
            else: edge = t
            rows = [interp_rows(X[:, k], t) for k in range(5)]
            root = rows[1] * .55 + rows[0] * .45; tip = rows[4]; mid = rows[2]
            L = ln * (.75 + .4 * R.random(cnt)) * (.62 + .5 * np.sin(np.pi * np.clip(t * .9 + .12, 0, 1)) )
            d = tip - root; dl = np.linalg.norm(d, axis=1, keepdims=True); d = d / dl * np.clip(dl, .35, .95)
            j = R.normal(size=(cnt, 3)) * .07; cl = np.round(t * cnt / 5) * 5 / cnt # small clumps of lashes
            tipc = interp_rows(X[:, 4], cl); d = d * .75 + (tipc - root) * .25 + j
            sag = -1 if u == '2' and not closed else (1 if u == '1' else .6)
            p1 = root + d * .5 + np.array([0, -.10, .20 * sag]) * L[:, None]; p2 = root + d * L[:, None] + np.array([0, 0, (.10 if u == '2' and not closed else 0)]) * L[:, None]
            tt = np.linspace(0, 1, 9)
            for a in range(cnt):
                C.append(H.bezier(root[a], p1[a], p2[a], 9)); W.append(rad * (1 - .85 * tt ** 1.4))
    return H.strands('lashes', C, W, mat)

def brows(R, bvh, c, mat):
    b = dict(x0=1.35, x1=6.0, z0=1.75, peak=2.55, tail=1.9, at=.66, w=.50, n=330, len=.85); b.update(c.get('brow', {})); b['z0'] = max(b['z0'], b['peak'] - .52); b['tail'] = max(b['tail'], b['peak'] - .55)
    C, W = [], []
    X = np.array([0, b['at'] * .5, b['at'], 1.0]); Z = np.array([b['z0'], b['z0'] + (b['peak'] - b['z0']) * .62, b['peak'], b['tail']])
    from numpy.polynomial import polynomial as pl
    cz = np.polyfit(X, Z, 3)
    for s in (-1, 1):
        for _ in range(b['n']):
            u = R.random() ** .95; v = R.random() - .5; th = b['w'] * (np.interp(u, [0, .1, .5, 1], [.85, 1, .85, .20]))
            if u < .1 and R.random() > .35 + u * 6.5: continue
            x = b['x0'] + (b['x1'] - b['x0']) * u; z = np.polyval(cz, u) + v * th
            sl = np.polyval(np.polyder(cz), u) / (b['x1'] - b['x0'])
            ang = np.interp(u, [0, .15, .4, 1], [.95, .62, .32, -.02]) + math.atan(sl) - v * .55 + R.normal() * .13
            L = b['len'] * np.interp(u, [0, .2, .8, 1], [.62, .9, .85, .6]) * (.75 + .5 * R.random()); pts = []
            for t in np.linspace(0, 1, 7):
                a = ang - .55 * t * (1 if u > .1 else .6); px = x + math.cos(a) * L * t; pz = z + math.sin(a) * L * t
                h = bvh.ray_cast(Vector((s * px, -30, pz)), Vector((0, 1, 0)))
                if h[0] is None: break
                pts.append(np.array(h[0]) + np.array(h[1]) * (.015 + .07 * math.sin(math.pi * min(1, t * .9))))
            if len(pts) == 7: C.append(np.array(pts)); W.append(b.get('r', .0085) * (1 - .8 * np.linspace(0, 1, 7) ** 1.5))
    return H.strands('brows', C, W, mat)

_REF = {}
def shared(P):
    """all heads get the same shoulders, so that clothes fit everyone"""
    if 'b' not in _REF:
        from cast import F
        b = mh.to_cm(mh.shape(dict(caucasian=1, asian=.4, african=.4), F(neckw=-.4), {}))[0][:13380]
        for s in (-1, 1): # lower the arms: the base mesh stands with the arms spread
            j = np.array([s * 15.2, 9.5, -21.5]); a = s * .62 * HR.smooth(13.0, 20.5, s * b[:, 0] + .25 * (b[:, 2] + 21)) * (b[:, 2] < -13); d = b - j; ca, sa = np.cos(a), np.sin(a); r = np.stack([d[:, 0] * ca + d[:, 2] * sa, d[:, 1], -d[:, 0] * sa + d[:, 2] * ca], 1) + j; b = np.where((s * b[:, 0:1]) > 5, r, b)
        _REF['b'] = b
    Q = P.copy(); b = _REF['b']; w = HR.smooth(-11.8, -16.2, (P[:13380, 2] + b[:, 2]) / 2)[:, None]; w = np.where(P[:13380, 2:3] > -9.5, 0, w); Q[:13380] = P[:13380] * (1 - w) + b * w; return Q

def face_hair(R, P, c, bvh, units):
    lm = H.dark_strands('lash', '#1c1210'); lashes(R, P, c, lm, closed=units.get('eyeBlink*', 0) > .5)
    bm = H.hair_material('brow', c.get('browCol', c['hair']), .4); brows(R, bvh, c, bm)

def holdout():
    m, n, out = H.material('hold'); h = n('ShaderNodeHoldout'); n.nt.links.new(h.outputs[0], out.inputs[0]); return m

def build(c, units=None, hair='loose', band=None, top=None, only=None, do=None, acc=None):
    H.reset(); R = np.random.default_rng(c.get('seed', 1)); units = units or {}
    ref = c.get('_ref'); V0 = mh.shape(c['macro'], c.get('feats', {}), c.get('rest', {})); P0, ref = mh.to_cm(V0); P0 = shared(P0)
    P, _ = mh.to_cm(mh.shape(c['macro'], c.get('feats', {}), {**c.get('rest', {}), **units}), ref); P = shared(P)
    idx, fs, uv = H.body_mesh(P0); B = P[idx]; B0 = P0[idx]; ax = np.abs(B0[:, 0]); S = B0.copy(); S[:, 0] = ax
    at = {
        'flush': np.clip(H.blob(S, (4.9, -2.0, -3.2), (2.3, 5, 1.7)) + .75 * H.blob(S, (0, -5.6, -4.0), (1.0, 2, 1.0)) + .35 * H.blob(S, (0, -4, -10.6), (1.5, 3, 1.2)) + .7 * (ax > 7.4) * H.blob(S, (9, 6, -1), (2, 5, 4)) + .22 * H.blob(S, (0, -2, 5), (4, 5, 2)), 0, 1),
        'under': np.clip(H.blob(S, (3.3, -1.5, -1.25), (1.6, 2, .55)) + .6 * H.blob(S, (3.4, -1.6, .85), (1.9, 2, .45)), 0, 1),
        'freck': np.clip(H.blob(S, (3.6, -3, -2.8), (3.4, 5, 1.9)) + .9 * H.blob(S, (0, -5, -2.6), (2.4, 4, 2.2)) + .18, 0, 1),
        'oily': np.clip(H.blob(S, (0, -4, 4.5), (2.6, 5, 2)) + H.blob(S, (0, -5, -3), (.8, 3, 3)) + .5 * H.blob(S, (0, -4, -10.4), (1.1, 3, .8)), 0, 1),
        'scalp': HR.smooth(-.1, 1.0, B0[:, 2] - HR.hairline(B0)) * (1 - ((ax > 7.2) & (B0[:, 1] > 3.4) & (B0[:, 1] < 9.5) & (B0[:, 2] < 2.6))) if hair else ax * 0,
        'inner': H.blob(S, (1.72, -1.5, -.42), (.30, .6, .22)),
    }
    full = [list(f) for f in fs]
    if top:
        import props as PR
        ks = {tuple(f) for f in PR.hide_under(B0, full, top)}; uk = []; p = 0
        for f in fs:
            if tuple(f) in ks: uk += uv[p:p + len(f)]
            p += len(f)
        fs = [f for f in fs if tuple(f) in ks]; uv = uk
    skin = H.mesh_object('skin', B, fs, holdout() if only else H.skin_material(c), uvs=uv, subdiv=2, attrs=at); fs = full
    tris = np.array([[f[0], f[a], f[a + 1]] for f in fs for a in range(1, len(f) - 1)])
    dg = bpy.context.evaluated_depsgraph_get(); ev = skin.evaluated_get(dg); me = ev.to_mesh(); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    me.calc_loop_triangles(); tr = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', tr); tr = tr.reshape(-1, 3); ev.to_mesh_clear()
    bvh = BVHTree.FromPolygons([Vector(v) for v in co], tr.tolist()); tmpv = (co, tr)
    for s, a in (('l', 14598), ('r', 14670)):
        e = P0[a:a + 72]; ce = (e.min(0) + e.max(0)) / 2; ra = (e.max(0) - e.min(0)).max() / 2
        gz = c.get('gaze', (0, -90, 2)); H.eye(ce, ra * .985, c['eyes'], s, (np.sign(ce[0]) * .55 * abs(ce[0]) * 0 + gz[0] + ce[0] * .35, gz[1], gz[2]))
    if not only: face_hair(R, P, c, bvh, units)
    if hair:
        hm = H.hair_material('hair', c['hair'], c.get('hrough', .25), c.get('coat', .0)); st = c.get('style', 'long'); hr = np.random.default_rng(c.get('seed', 1) + 7)
        if hair == 'loose':
            L = {'long': 40, 'wavy': 38, 'bob': 24, 'curly': 30, 'coily': 8.5}[st] * c.get('hairL', 1)
            K, r = HR.loose(hr, bvh, B0, tris, st, c.get('hairN', 38000), c.get('part', 0), L, c.get('vol', 1))
            if st == 'bob': K, r = HR.cut(K, r, -10.4 + .30 * hr.normal(size=len(K)), c.get('hw', 1.6))
        else: K, r = HR.tied(hr, bvh, B0, tris)
        if only != 'do': H.strands('hair', K, r if isinstance(r, list) else r * c.get('hw', 1.6), hm)
        if do:
            import props2 as P2
            P2.hairdo(do, np.random.default_rng(c.get('seed', 1) + 3), hm, bvh, K, c)
    if acc:
        import props2 as P2
        P2.acc(acc, np.random.default_rng(9), bvh)
    if band or top:
        import props as PR
        fl = [list(f) for f in fs]
        if band: PR.headband(band, np.random.default_rng(c.get('seed', 1) + 11), bvh, c.get('dens', 1.0))
        if top == 'wrap': PR.towelwrap(np.random.default_rng(5), B0, fl)
        elif top: PR.top(top, c.get('topCol', '#ffb3c7'), np.random.default_rng(5), B0, fl)
    return dict(P=P, P0=P0, B0=B0, fs=fs, ref=ref, bvh=bvh)

from cast import CAST as CH
if __name__ == '__main__':
    a = sys.argv[1:]; name = a[0]; out = a[1]; o = json.loads(a[2]) if len(a) > 2 else {}
    c = dict(CH[name]); c.update(o.get('c', {})); t = time.time()
    build(c, o.get('units'), o.get('hair', 'loose'), o.get('band'), o.get('top'), o.get('only'), o.get('do'), o.get('acc')); studio(); camera(scale=o.get('scale', .8)); settings(o.get('spp', 48), o.get('exp', 0)); print('build', time.time() - t); t = time.time()
    if o.get('crop'):
        x0, y0, x1, y1 = o['crop']; r = bpy.context.scene.render; r.use_border = True; r.use_crop_to_border = True; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = (x0 + FX) / FW, (x1 + FX) / FW, 1 - (y1 + FY) / FH, 1 - (y0 + FY) / FH
    bpy.context.scene.render.filepath = out; bpy.ops.render.render(write_still=True); print('render', time.time() - t)
