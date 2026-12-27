# tools and products of the game: python -I spr.py <name>...  -> spr/tools|items/<name>.webp + .json
import sys, os, math, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, cv2, head as H, render as RD, props as PR, props2 as P2
from mathutils import Matrix, Vector
from PIL import Image
from props import principled, ball, tube, grid_mesh, fluff, scatter
PINK, ROSE, LILAC, CREAM, MINT, GOLD = '#f7a3bd', '#ec6d95', '#bfa2ea', '#fff3ea', '#a9e0cb', '#eec07a'
DRAFT = os.environ.get('DRAFT'); R = np.random.default_rng(5)
gold = lambda: principled('gold', '#efbd86', .2, metal=1)
chrome = lambda: principled('chrome', '#eceaf0', .12, metal=1)
gloss = lambda c, r=.22: principled('gl' + c, c, r, coat=.6, sss=.15)
satin = lambda c, r=.45: principled('sa' + c, c, r, coat=.15)
def fillet(pts, r=.12, k=5):
    P = np.array(pts, float); o = [P[0]]
    for a, b, c in zip(P[:-2], P[1:-1], P[2:]):
        u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); q = min(r, lu * .45, lv * .45); p0, p2 = b + u / lu * q, b + v / lv * q; o += list(H.bezier(p0, b, p2, k))
    o.append(P[-1]); return np.array(o)
def lathe(pts, mat, r=.12, seg=72, sq=(1, 1), at=(0, 0, 0), name='lathe', attrs=None):
    p = fillet(pts, r) if r else np.array(pts, float); q = [p[0]]
    for a, b in zip(p[:-1], p[1:]): n = max(1, int(np.linalg.norm(b - a) / .5)); q += [a + (b - a) * (i + 1) / n for i in range(n)]
    q = np.array(q); q[:, 0] = np.maximum(q[:, 0], 1e-3); w = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    G = np.stack([np.cos(w)[:, None] * q[:, 0] * sq[0], np.sin(w)[:, None] * q[:, 0] * sq[1], np.broadcast_to(q[:, 1], (seg, len(q)))], -1) + np.array(at); grid_mesh(name, G, mat, True, attrs=attrs); return G
def rbox(w, d, h, mat, r=.2, at=(0, 0, 0), name='box'):
    x, y, z = w / 2, d / 2, h / 2; V = [(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]; o = H.mesh_object(name, V, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat); o.location = at
    m = o.modifiers.new('b', 'BEVEL'); m.width = r; m.segments = 6; m.limit_method = 'NONE'; n = o.modifiers.new('n', 'WEIGHTED_NORMAL'); return o
def plate(outline, t, bevel, mat, y=0, name='plate'): # flat closed outline (x, z), thickness along y
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = t / 2; c.bevel_depth = bevel; c.bevel_resolution = 6; s = c.splines.new('POLY'); s.points.add(len(outline) - 1); s.use_cyclic_u = True
    for p, (a, b) in zip(s.points, outline): p.co = (a, b, 0, 1)
    s.use_smooth = True; o = bpy.data.objects.new(name, c); bpy.context.collection.objects.link(o); o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, y, 0); c.materials.append(mat); return o
def closed(pts, n=140): P = np.array(pts, float); m = len(P); Q = np.concatenate([P[-2:], P, P[:3]]); T = P2.spline(Q, (m + 4) * 20 + 1); a = T[2 * 20:(2 + m) * 20]; return a[np.linspace(0, len(a) - 1, n).astype(int)]
def white(): return principled('tipw', '#f4f2f2', .55, sheen=.2)
def heartmark(x, y, z, s, m): t = np.linspace(0, 2 * np.pi, 60, endpoint=False); plate(np.stack([x + s * 16 * np.sin(t) ** 3 / 16, z + s * (13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)) / 16], 1), .03, .004, m, y, 'mark')
def bottle(r, h, col, cap, label=True, neck=.45, sq=1.0): # standing on z = 0, returns the height of the neck
    lathe([(0, 0), (r, 0), (r, h), (r * neck, h + r * .55), (r * neck, h + r * .55 + .5)], gloss(col), .42, sq=(1, sq))
    if label: lathe([(r * 1.012, h * .16), (r * 1.012, h * .74)], satin('#fffaf5', .5), 0, sq=(1, sq)); [lathe([(r * 1.02, h * q), (r * 1.02, h * q + .10)], gold(), 0, sq=(1, sq)) for q in (.17, .71)]; heartmark(0, -r * sq * 1.03, h * .46, r * .34, gold())
    return h + r * .55
def bristles(n, r0, r1, L, dome, mat, w=.016, pinch=.55, seed=1, z0=0):
    """a brush head: z = 0 at the tips, hair goes up to the ferrule at z = L"""
    q = np.random.default_rng(seed); a = q.random(n) * 6.283; u = np.sqrt(q.random(n)); T = np.linspace(0, 1, 9)[None]; tip = dome * (u ** 2.2)[:, None]; rad = u[:, None] * (r0 + (r1 - r0) * np.sin(np.pi * np.clip(T * pinch / .5, 0, 1) * .5 if pinch >= .5 else np.pi * T * .5)); z = L - T * (L - tip) + q.normal(size=(n, 1)) * .04 * T
    if pinch > .5: rad = u[:, None] * (r0 + (r1 - r0) * np.sin(np.pi * .5 * np.clip(T / pinch, 0, 1)) - (r1 * .42) * np.clip((T - pinch) / (1 - pinch), 0, 1) ** 2)
    aa = a[:, None] + q.normal(size=(n, 1)) * .08 * T; C = np.stack([np.cos(aa) * rad, np.sin(aa) * rad, z + z0], -1); return H.strands('bristle', C, np.full(C.shape[:2], w) * (1 - .55 * T ** 3), mat)

# ---- tools: the working end sits at the origin, the handle goes up local +Z; pose() turns it towards the player's hand ----
def hold(objs, a=38, b=16, roll=0):
    a, b = math.radians(a), math.radians(b); d = Vector((math.sin(a) * math.cos(b), -math.sin(b), -math.cos(a) * math.cos(b))); y = (Vector((0, 1, 0)) - d * d.y).normalized(); x = y.cross(d); M = Matrix((x, y, d)).transposed().to_4x4() @ Matrix.Rotation(math.radians(roll), 4, 'Z')
    for o in objs: o.matrix_world = M @ o.matrix_world
def handle(z0, L, r, col, m=None): # turned handle with a gold ring and rounded end
    lathe([(r * .7, z0), (r, z0 + .5), (r * 1.18, z0 + L * .35), (r * .8, z0 + L * .85), (r * .62, z0 + L), (0, z0 + L + .05)], m or gloss(col), .3); lathe([(r * .75, z0 - .02), (r * 1.06, z0 + .05), (r * 1.06, z0 + .42), (r * .8, z0 + .5)], gold(), .08)
def pad():
    m = principled('cotton', '#fbf7f4', .95, sheen=.6, sss=.2); G = lathe([(0, -.42), (2.35, -.42), (2.85, -.1), (2.85, .1), (2.35, .42), (0, .42)], m, .3, 120)
    w = np.linspace(0, 6.283, 90, endpoint=False); tw = principled('tw', '#e6d9d6', .95)
    for r in (2.2,): tube(np.stack([np.cos(w) * r, np.sin(w) * r, w * 0 + .42], 1), .05, 6, 'st', tw, closed=True)
    for k in np.arange(-1.5, 1.6, .75): # quilted lines
        L = math.sqrt(2.1 ** 2 - k * k); t = np.linspace(-L, L, 30); [tube(np.stack([(t, t * 0 + k)[i], (t * 0 + k, t)[i], t * 0 + .425], 1), .035, 6, 'st', tw) for i in (0, 1)]
    P, N, _, _ = scatter(R, G, 9000, True); N = N * np.sign((P * [1, 1, 3] * N).sum(1))[:, None]; fluff('fz', R, P, N, np.tile([[.93, .90, .88]], (len(P), 1)), .16, .007); return dict(rot=((102, 0, 0), (0, 0, 24)), f=.9)
def puff(): pass
def bottletool():
    h = 7.6; z = bottle(1.75, h, PINK, None); lathe([(.95, z), (.95, z + .9), (.42, z + 1.2), (.30, z + 2.5), (.17, z + 2.6), (0, z + 2.55)], gold(), .08)
    bpy.context.view_layer.update()
    for o in bpy.data.objects: o.matrix_world = Matrix.Rotation(math.pi, 4, 'X') @ Matrix.Translation((0, 0, -(z + 2.9))) @ o.matrix_world
    return dict(hold=(148, 10, 0), f=.72)
def scrub():
    wd = wood(); u = np.linspace(0, 6.283, 60, endpoint=False); v = np.linspace(0, 1, 14)
    f = lambda k, dz: np.stack([np.cos(u)[:, None] * np.sin(v * 1.57) * 1.75 * k, dz - np.cos(v * 1.57)[None] * -.85 * k * np.ones((60, 1)) , np.sin(u)[:, None] * np.sin(v * 1.57) * 2.25 * k], -1)
    grid_mesh('bowl', f(1, 0), wd, True); grid_mesh('bowl2', f(.93, 0)[:, ::-1], wd, True); w = u; tube(np.stack([np.cos(w) * 1.69, w * 0, np.sin(w) * 2.18], 1), .075, 8, 'rim', wd, closed=True)
    zz = np.linspace(2.1, 11, 40); tube(np.stack([zz * 0, .28 - .12 * (zz - 2) / 9, zz], 1), np.interp(zz, [2.1, 3, 8, 10.6, 11], [.52, .36, .34, .50, .2]), 18, 'hd', wd)
    n = 2600; rr = np.sqrt(R.random(n)); a = R.random(n) * 6.283; X, Z = np.cos(a) * rr * 1.62, np.sin(a) * rr * 2.1; Y = .1 - .72 * (1 - rr ** 2) - R.random(n) * .16; s = .05 + .055 * R.random(n); V = []; F = []; C = np.array([(x, y, z) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float)
    for i in range(n): q = np.linalg.qr(R.normal(size=(3, 3)))[0]; V.append(C @ q * s[i] + [X[i], Y[i], Z[i]]); F += [[8 * i + k for k in f_] for f_ in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]
    H.mesh_object('sugar', np.concatenate(V), F, principled('sg', '#ff9fbe', .3, coat=.3, sss=.3), smooth=False); th = np.linspace(0, 1, 12); w = np.linspace(0, 6.283, 40, endpoint=False); grid_mesh('heap', np.stack([np.cos(w)[:, None] * th * 1.62, .16 - .70 * (1 - th ** 2)[None] * np.ones((40, 1)), np.sin(w)[:, None] * th * 2.1], -1), principled('sgb', '#f783a8', .6, sss=.4), True); return dict(hold=(40, 18, 0), f=.92)
def wood():
    m, n, out = H.material('wood'); t = n('ShaderNodeTexCoord').outputs['Object']; mp = n('ShaderNodeMapping', {'Vector': t, 'Scale': (3, 3, .35)}).outputs[0]; nz = n('ShaderNodeTexNoise', {'Vector': mp, 'Scale': 3, 'Detail': 6, 'Distortion': .6}).outputs[0]
    p = n('ShaderNodeBsdfPrincipled', {'Base Color': n.ramp(nz, [(.3, H.lin('#c98f5a')), (.5, H.lin('#e2b07a')), (.7, H.lin('#efc795'))]), 'Roughness': .42, 'Coat Weight': .25}); n.nt.links.new(p.outputs[0], out.inputs[0]); return m
def spongeblock(col='#ffcf8d', dark='#c9813f', size=(3.0, 1.15, 2.1), holes=760, n=(340, 170), hr=(.05, .24)):
    u = np.linspace(0, 6.283, n[0], endpoint=False); v = np.linspace(.001, 3.1406, n[1]); se = lambda t, e: np.sign(t) * np.abs(t) ** e; e = .42
    G = np.stack([se(np.cos(u), e)[:, None] * se(np.sin(v), e), se(np.sin(u), e)[:, None] * se(np.sin(v), e), np.broadcast_to(se(np.cos(v), e), n)], -1) * np.array([size[0], size[1], size[2]]); N = PR.grid_normals(G, True); N *= np.sign((N * G).sum(-1, keepdims=True)); P = G.reshape(-1, 3); D = np.zeros(len(P)); K = scatter(R, G, holes, True)[0]; r = hr[0] + (hr[1] - hr[0]) * R.random(holes) ** 2.6
    for c, q in zip(K, r): d = np.linalg.norm(P - c, axis=1) / q; D = np.maximum(D, np.clip(1.25 - d, 0, 1) * min(1, q / .16))
    nz = HRnoise(P); G2 = G - N * (D.reshape(n) * .42)[..., None] + N * (nz.reshape(n) * .03)[..., None]; m, nn, out = H.material('sponge'); a = nn.attr('hole').outputs['Fac']; p = nn('ShaderNodeBsdfPrincipled', {'Base Color': nn.mix(a, H.lin(col), H.lin(dark)), 'Roughness': .85, 'Sheen Weight': .3, 'Subsurface Weight': .25, 'Subsurface Scale': .2}); nn.nt.links.new(p.outputs[0], out.inputs[0]); grid_mesh('sponge', G2, m, True, attrs=dict(hole=np.clip(D * 1.1, 0, 1)))
def HRnoise(P): return PR.HR and sum(np.sin(P @ np.random.default_rng(i).normal(size=3) * (3 + i) + i) for i in range(8)) / 3
def sponge(): spongeblock(); return dict(rot=((14, 0, 0), (0, -18, 0), (0, 0, 16)), f=.92)
def cream(L, r):
    u = np.linspace(0, 6.283, 40, endpoint=False); z = np.linspace(0, 1, 18); rr = np.sin(np.pi * np.clip(z * .78 + .10, 0, 1)) ** .7 * r; G = np.stack([np.cos(u)[:, None] * rr, np.sin(u)[:, None] * rr * .55, np.broadcast_to(z * L - .25, (40, 18)) + .10 * np.sin(u * 3)[:, None] * z], -1); G[..., 0] += .10 * np.sin(z * 7) * z; o = grid_mesh('tip', G, principled('creamw', '#f7f5f5', .3, coat=.6, sss=.3), True, subdiv=1); return o
def brush():
    q = np.random.default_rng(3); n = 5200; a = q.random(n) * 2 - 1; b = (q.random(n) * 2 - 1) * .30; T = np.linspace(0, 1, 9)[None]; dome = .75 * np.abs(a[:, None]) ** 2.4; x = a[:, None] * (.72 + .62 * np.sin(T * 1.57)); y = b[:, None] * (1 - .55 * T); z = 3.6 - T * (3.6 - dome); H.strands('bristle', np.stack([x, y, z], -1), np.full((n, 9), .017) * (1 - .5 * T ** 3), H.hair_material('br', '#e8b48c', .35)); cream(1.75, 1.42)
    lathe([(.8, 3.25), (.84, 3.4), (.8, 4.4), (.52, 5.6), (.5, 5.8)], gold(), .15, sq=(1.05, .55)); handle(5.7, 9.2, .5, PINK); return dict(hold=(38, 14, 0), f=.86, tip=('tip',))
def guasha():
    m, n, out = H.material('quartz'); t = n('ShaderNodeTexCoord').outputs['Object']; nz = n('ShaderNodeTexNoise', {'Vector': t, 'Scale': .22, 'Detail': 4, 'Distortion': .8}).outputs[0]; col = n.ramp(nz, [(.25, H.lin('#ee88a4')), (.46, H.lin('#f4a3b7')), (.515, H.lin('#fbd0d9')), (.57, H.lin('#f4a0b5')), (.8, H.lin('#e97f9c'))]); p = n('ShaderNodeBsdfPrincipled', {'Base Color': col, 'Roughness': .12, 'Coat Weight': 1, 'Coat Roughness': .04, 'Subsurface Weight': .8, 'Subsurface Scale': .6, 'Subsurface Radius': (1, .5, .5)}); n.nt.links.new(p.outputs[0], out.inputs[0])
    o = closed([(-.2, 2.2), (.9, 3.1), (2.6, 2.75), (4.6, 1.5), (6.2, -.5), (6.6, -2.4), (5.6, -3.1), (4.2, -2.3), (3.1, -1.6), (2.0, -2.0), (.9, -2.5), (-.2, -1.6), (-.55, .3)]); plate(o, .12, .30, m); return dict(rot=((0, 0, 14), (8, 0, 0)), f=.80)
def tweezers(gap=1.0):
    m = principled('rosegold', '#f2a596', .2, metal=1); z = np.linspace(0, 11, 60)
    for s in (-1, 1):
        x = s * gap * (.62 * np.sin(np.pi * np.clip(z / 11, 0, 1) ** .72) + .10 * (1 - z / 11)); w = np.interp(z, [0, .5, 3, 7, 10.5, 11], [.10, .16, .40, .52, .5, .42]); G = np.stack([np.stack([x + dx, w * dy, z], 1) for dx, dy in ((-.05, -1), (-.05, 1), (.05, 1), (.05, -1))], 0); grid_mesh('prong', G, m, True, subdiv=1)
        for k in range(5): zz = 5.4 + k * .42; rbox(.05, .7, .10, principled('grip', '#ffffff', .3, metal=.8), .02, (float(np.interp(zz, z, x)) + s * .07, 0, zz))
    rbox(.42, 1.0, .9, m, .16, (0, 0, 10.9)); return dict(hold=(42, 18, 38), f=.82)
def tweezers_on(): return tweezers(.32)
def comb(stand=False):
    m = principled('comb', '#f58fb0', .16, coat=.9, sss=.35); L = 7.4; n = 19; o = closed([(-3.9, .9), (-3.7, 1.75), (0, 1.95), (4.2, 1.7), (8.2, 1.35), (11.4, 1.35), (12.2, .75), (11.4, .15), (8.2, .3), (5.2, .55), (4.0, .35), (0, .35), (-3.6, .35)]); plate(o, .16, .13, m)
    for i in range(n): x = -3.6 + i * L / (n - 1); z = np.linspace(.6, -2.0, 10); tube(np.stack([z * 0 + x, z * 0, z], 1), np.interp(z, [-2, -1.8, .6], [.05, .10, .155]), 10, 'tooth', m)
    plate(closed([(5.4, .95), (8.2, 1.02), (11, .95), (11.2, .75), (11, .6), (8.2, .62), (5.6, .8)]), .30, .03, gold(), name='inlay'); return dict(rot=((0, 0, 0), (0, 36, 0), (0, 0, 14)), off=(0, 0, 1.6), f=.74)
def dryer():
    b = gloss('#f7a8c0', .3); w = principled('wht', '#fffaf6', .3, coat=.4); X = lambda f: [f()] and None; before = set(bpy.data.objects)
    lathe([(0, 1.0), (1.35, 1.0), (1.45, 2.6), (1.9, 3.2)], principled('noz', '#3d3440', .4, coat=.3), .12, sq=(1, .62)); lathe([(1.5, 2.9), (2.15, 3.2), (2.35, 5.2), (2.75, 7.2), (2.75, 9.8), (2.3, 11.2), (1.2, 11.7), (0, 11.75)], b, .5); lathe([(2.30, 5.05), (2.45, 5.12), (2.47, 5.36), (2.38, 5.45)], gold(), .04); lathe([(2.80, 9.4), (2.86, 9.45), (2.86, 9.7), (2.80, 9.75)], gold(), .04)
    for o in set(bpy.data.objects) - before: o.matrix_world = Matrix.Rotation(math.pi / 2, 4, 'Y') @ o.matrix_world
    before = set(bpy.data.objects); lathe([(1.15, 0), (1.2, -2.2), (1.1, -6), (1.25, -8.6), (0, -8.8)], b, .4, sq=(1, .8)); lathe([(1.22, -8.0), (1.29, -8.05), (1.29, -8.3), (1.22, -8.35)], gold(), .04, sq=(1, .8)); rbox(.9, .3, 1.5, w, .14, (0, -.98, -3.0)); rbox(.7, .3, .5, gold(), .12, (0, -.95, -4.5))
    bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - before: o.matrix_world = Matrix.Translation((8.0, 0, -1.6)) @ Matrix.Rotation(math.radians(-14), 4, 'Y') @ o.matrix_world
    heartmark(8.2, -2.76, .4, .7, w); return dict(rot=((0, -14, 0), (0, 0, 18)), off=(1.4, 0, .5), f=.56)
def spraybottle(tool=True):
    z = bottle(1.7, 5.6, MINT, None); w = principled('wht', '#fffaf6', .3, coat=.5); lathe([(.9, z), (.9, z + .8), (.6, z + .9)], gold(), .08); lathe([(.5, z + .8), (.55, z + 1.7), (0, z + 1.75)], w, .1)
    plate(closed([(-1.9, z + 2.1), (-1.8, z + 2.7), (-.6, z + 2.95), (1.3, z + 2.9), (2.0, z + 2.3), (1.5, z + 1.9), (.5, z + 1.55), (-.5, z + 1.6), (-1.2, z + 1.85)]), .7, .22, w); rbox(.42, .5, .5, gold(), .1, (-2.2, 0, z + 2.36)); y = np.linspace(0, 1, 16); tube(np.stack([-1.15 - .45 * np.sin(y * 2.2), y * 0, z + 1.8 - 1.9 * y], 1), .17, 10, 'trig', principled('tr', ROSE, .3, coat=.4)); return z
def spray(): z = spraybottle(); return dict(rot=((0, 10, 0), (0, 0, 20)), off=(3.6, 0, -(z + 2.36)), f=.80)
def mbrush():
    bristles(9000, .55, 1.35, 3.3, 1.35, H.hair_material('br', '#fdeee2', .5, randc=.1), .014, .62).name = 'tip'; lathe([(.62, 3.0), (.68, 3.1), (.58, 4.8), (.5, 5.6)], gold(), .1); handle(5.5, 8.6, .48, LILAC); return dict(hold=(38, 14, 0), off=(0, 0, .25), f=.62, tip=('tip',), tipfade=(1.2, 3.2), tipmat=True)
def bullet(at=0, m=None):
    n = 40; k = 26; w = np.linspace(0, 6.283, n, endpoint=False); z = np.linspace(0, 1, k); r = .82 * np.where(z < .12, np.sqrt(1 - (1 - z / .12) ** 2) * .55 + .45, 1); G = np.stack([np.cos(w)[:, None] * r, np.sin(w)[:, None] * r, np.broadcast_to(z * 3.4, (n, k)).copy()], -1); cut = .95 - G[..., 0] * 1.05; G[..., 2] = cut + np.logaddexp(0, (G[..., 2] - cut) * 9) / 9 - .0; cap = np.concatenate([G[:, :1] * [0, 0, 1] + [0, 0, 0], G], 1); cap[:, 0] = G[:, 0].mean(0); return grid_mesh('tip', cap, m or principled('lipw', '#f6f3f3', .28, coat=.5, sss=.2), True)
def lipstick():
    bullet(); lathe([(.88, 3.0), (.92, 3.1), (.92, 4.7), (1.2, 4.75), (1.2, 5.0)], gold(), .06); lathe([(1.2, 5.0), (1.24, 5.1), (1.24, 8.4), (0, 8.5)], gloss('#5a3a55', .2), .12); lathe([(1.25, 5.5), (1.29, 5.52), (1.29, 5.8), (1.25, 5.82)], gold(), .03); return dict(hold=(40, 14, 0), off=(0, 0, -.15), f=.56, tip=('tip',))
def blender(): m = principled('bl', '#f77da4', .85, sheen=.5, sss=.4, bump=(16, .05)); G = lathe([(0, 0), (.9, .08), (1.6, .55), (2.0, 1.4), (2.02, 2.2), (1.7, 3.1), (1.2, 3.9), (.72, 4.7), (.36, 5.3), (.12, 5.6), (0, 5.65)], m, .5, 100); return dict(hold=(148, -14, 0), off=(0, 0, -.9), f=.80)
def shower():
    c = principled('rg', '#f3c3b0', .16, metal=1); w = principled('wht', '#fffaf6', .25, coat=.6); lathe([(0, 0), (2.15, 0), (2.35, .12), (2.35, .42), (2.1, .6)], w, .1); lathe([(2.34, .30), (2.42, .34), (2.42, .5), (2.1, .75), (1.2, 1.3), (.75, 2.0), (.5, 2.2), (0, 2.2)], c, .3)
    for r, n in ((.5, 6), (1.1, 12), (1.7, 18)):
        for k in range(n): a = k * 6.283 / n; ball((r * math.cos(a), r * math.sin(a), -.03), .10, principled('nz', ROSE, .4), nu=12, nv=8)
    P = P2.spline([(0, 0, 1.3), (.1, .1, 2.6), (1.0, -.2, 4.0), (2.6, -.5, 5.6), (5.0, -.9, 8.2), (6.4, -1.1, 9.8)], 60); tube(P, np.interp(np.linspace(0, 1, 60), [0, .25, .5, .8, 1], [.62, .58, .72, .85, .74]), 24, 'hd', w); tube(P[-9:-5], .84, 24, 'ring', c); ball(P[-1], .73, c); return dict(rot=((18, 0, 0), (0, 6, 0)), off=(0, 0, .75), f=.80)
def curler():
    c = principled('rg', '#f3b79c', .18, metal=1); d = principled('dk', '#4a3c4a', .45, coat=.3); lathe([(0, -4.6), (.7, -4.6), (.78, -4.2), (.78, -3.6)], d, .2); lathe([(.86, -3.7), (.92, -3.6), (.92, 4.6)], c, .05); lathe([(.95, 4.5), (1.25, 4.8), (1.2, 7), (1.05, 11.5), (1.15, 13.2), (0, 13.4)], gloss(PINK, .3), .3); lathe([(1.26, 5.0), (1.33, 5.05), (1.33, 5.35), (1.26, 5.4)], gold(), .04)
    w = np.linspace(-2.5, -.65, 14); z = np.linspace(-3.4, 5.6, 40); r = 1.02 + .22 * np.clip((z - 3.6) / 2, 0, 1) ** 2; grid_mesh('clamp', np.stack([np.cos(w)[:, None] * r, np.sin(w)[:, None] * r, np.broadcast_to(z, (14, 40))], -1), c); rbox(.9, .35, 1.6, d, .15, (0, -1.38, 5.9)); ball((0, -1.17, 8.6), .22, principled('led', '#ff6f91', .3, emis=1), squash=(1, .4, 1)); return dict(hold=(48, 12, 0), f=.74)
# ---- products: stand on z = 0 ----
def i_patch():
    m = principled('gel', '#f7c67c', .14, coat=1, sss=.7); o = closed([(-2.2, .15), (-1.9, .72), (-1.1, .62), (0, .36), (1.1, .42), (1.95, .62), (2.2, .32), (1.9, -.12), (1.1, -.55), (0, -.82), (-1.1, -.78), (-1.9, -.4)]); plate(o, .02, .10, m); k = o[R.integers(0, len(o), 160)] * R.random((160, 1)) ** .5 * .9; gl = principled('gli', '#ffe9b8', .15, metal=1); [ball((x, -.11, z), .022 + .02 * R.random(), gl, nu=8, nv=6, squash=(1, .3, 1)) for x, z in k]; return dict(c=1, h=130)
def i_cucumber():
    n, k = 160, 70; w = np.linspace(0, 6.283, n, endpoint=False); q = np.linspace(0, 1, k); r = q * 2.2; lob = .5 + .5 * np.cos(w * 3)[:, None]; G = np.stack([np.cos(w)[:, None] * r, np.broadcast_to(-.28 - .03 * np.sin(q * 9), (n, k)), np.sin(w)[:, None] * r], -1); core = PR.smooth(.66, .52, q)[None] * (.55 + .45 * lob); m, nn, out = H.material('cu'); a = nn.attr('t').outputs['Fac']; b = nn.attr('core').outputs['Fac']; t = nn('ShaderNodeTexCoord').outputs['Object']; nz = nn('ShaderNodeTexNoise', {'Vector': t, 'Scale': 4, 'Detail': 5}).outputs[0]
    base = nn.ramp(a, [(0, H.lin('#dcefa9')), (.62, H.lin('#cfe894')), (.84, H.lin('#b9dc78')), (.93, H.lin('#7fb548')), (.97, H.lin('#2f7a34'))]); col = nn.mix(nn.math('MULTIPLY', b, .55), base, H.lin('#f3fad0')); col = nn.mix(nn.math('MULTIPLY', nz, .25), col, H.lin('#e6f5b8')); p = nn('ShaderNodeBsdfPrincipled', {'Base Color': col, 'Roughness': .16, 'Coat Weight': .6, 'Subsurface Weight': .5, 'Subsurface Scale': .3}); nn.nt.links.new(p.outputs[0], out.inputs[0]); grid_mesh('cu', G[:, ::-1], m, True, attrs=dict(t=np.broadcast_to(q[::-1], (n, k)).ravel(), core=core[:, ::-1].ravel()))
    sk = principled('skin', '#2c7533', .3, coat=.5); z = np.linspace(-.28, .28, 6); grid_mesh('rim', np.stack([np.cos(w)[:, None] * (2.2 + .05 * np.cos(z * 5)), np.broadcast_to(z, (n, 6)), np.sin(w)[:, None] * (2.2 + .05 * np.cos(z * 5))], -1), sk, True); sd = principled('seed', '#f7f6d2', .25, coat=.6)
    for L in range(3):
        for j in range(7): a = (L * 120 + (j - 3) * 13 + 0) * math.pi / 180; rr = 1.02 - .10 * abs(j - 3) * .6 + (j % 2) * .16; ball((math.cos(a) * rr, -.31, math.sin(a) * rr), .20, sd, squash=(1.0, .35, .42), nu=20, nv=10, tilt=(-a, 'y'))
    for _ in range(12): a, rr = R.random() * 6.283, 1.9 * R.random() ** .5; ball((math.cos(a) * rr, -.33, math.sin(a) * rr), .05 + .07 * R.random(), principled('wat', '#eef8d8', .03, coat=1), squash=(1, .5, 1), nu=16, nv=10)
    return dict(c=1, h=200, rot=((6, 0, 0), (0, 0, 10)))
def i_jar(): lathe([(0, 0), (1.9, 0), (2.05, .3), (2.05, 1.9), (1.8, 2.05)], gloss('#8fd9bd', .15), .3); lathe([(2.06, .55), (2.07, 1.5)], satin('#fffaf5'), 0); lathe([(1.95, 2.05), (2.1, 2.1), (2.1, 3.0), (1.95, 3.15), (0, 3.2)], gold(), .15); heartmark(0, -2.1, 1.0, .36, gold()); return dict(h=170)
def i_tube():
    k = 40; z = np.linspace(1.3, 8.2, k); w = np.linspace(0, 6.283, 72, endpoint=False); t = (z - 1.3) / 6.9; rx = 1.35 + .35 * t; ry = 1.3 * (1 - t ** 1.6) + .06; G = np.stack([np.cos(w)[:, None] * rx, np.sin(w)[:, None] * ry, np.broadcast_to(z, (72, k))], -1); grid_mesh('tb', G, gloss('#a8e2c8', .28), True); rbox(3.5, .14, .7, gloss('#a8e2c8', .28), .05, (0, 0, 8.35)); [rbox(3.3, .17, .05, satin('#8fcdb3'), .02, (0, 0, 8.15 + i * .14)) for i in range(4)]
    lathe([(0, 0), (1.25, 0), (1.32, .1), (1.32, 1.25), (1.2, 1.35)], gold(), .1); s = slice(10, 26); a = (w > 3.35) & (w < 6.07); g2 = G[a][:, s] * [1.01, 1.03, 1]; grid_mesh('lb', g2, satin('#fffaf5')); heartmark(0, -1.36, 4.2, .42, gold()); return dict(h=270)
def i_pump():
    z = bottle(1.75, 5.2, '#7fd0b1', None); w = principled('wht', '#fffaf6', .3, coat=.5); lathe([(.92, z), (.92, z + .9), (.5, z + 1.0)], gold(), .08); lathe([(.24, z + .9), (.24, z + 2.0)], chrome(), 0); lathe([(0, z + 1.9), (.75, z + 1.9), (.78, z + 2.5), (0, z + 2.55)], w, .12); tube(P2.spline([(0, 0, z + 2.3), (-1.0, -.1, z + 2.35), (-1.7, -.2, z + 2.2), (-1.95, -.25, z + 1.8)], 20), np.linspace(.34, .2, 20), 14, 'sp', w); return dict(h=290)
def i_brush(): # paddle hair brush
    m = gloss('#6fa0e6', .25); o = closed([(-1.9, 6.2), (-2.05, 8.3), (-1.5, 10.6), (0, 11.4), (1.5, 10.6), (2.05, 8.3), (1.9, 6.2), (.75, 4.6), (.42, 3.4), (.5, 1.5), (.38, .1), (0, 0), (-.38, .1), (-.5, 1.5), (-.42, 3.4), (-.75, 4.6)]); plate(o, .35, .22, m)
    ball((0, -.30, 8.3), 1, principled('cush', '#fff0f2', .5, sss=.2), squash=(1.55, .42, 2.4)); pin = principled('pin', '#5b5f8c', .3)
    for z in np.arange(6.4, 10.5, .52):
        for x in np.arange(-1.2, 1.25, .48):
            if (x / 1.4) ** 2 + ((z - 8.3) / 2.2) ** 2 < .95: tube(np.array([[x, -.6, z], [x * 1.02, -1.0, z], [x * 1.05, -1.4, z]]), .035, 6, 'pin', pin); ball((x * 1.05, -1.42, z), .085, principled('pb', '#ffffff', .3), nu=10, nv=8)
    ball((0, -.33, 1.0), .2, gold(), squash=(1, .4, 1)); return dict(h=290)
def i_spray(): spraybottle(); return dict(h=290, recolor=('#a9e0cb', '#9cc2f2'))
def i_combk():
    m = gloss('#7fa9ea', .2); plate(closed([(-.9, .1), (-1.15, 3), (-1.1, 8.3), (-.6, 8.9), (0, 8.7), (.1, 8.2), (.05, 4), (.05, .8), (-.2, .05)]), .22, .14, m)
    for i in range(20): z = .7 + i * .40; x = np.linspace(-.1, 1.75, 8); tube(np.stack([x, x * 0, x * 0 + z], 1), np.linspace(.13, .055, 8), 10, 't', m)
    return dict(h=270)
def i_lipstick(): b = bullet(0, gloss('#d8325c', .25)); b.matrix_world = Matrix.Translation((0, 0, 7.6)) @ Matrix.Rotation(math.pi, 4, 'X'); lathe([(.88, 5.0), (.92, 5.0), (.92, 3.4), (1.15, 3.35), (1.15, 3.2)][::-1], gold(), .05); lathe([(0, 0), (1.25, 0), (1.25, 3.2), (1.15, 3.3)], gloss('#4d3350', .2), .1); lathe([(1.26, 2.6), (1.31, 2.62), (1.31, 2.9), (1.26, 2.92)], gold(), .03); return dict(h=230)
def i_palette():
    rbox(6.6, .55, 5.0, gloss('#f2a0bb', .25), .28, (0, 0, 2.5)); rbox(6.0, .2, 4.4, principled('in', '#fff6f2', .4), .12, (0, -.24, 2.5)); cols = ['#f3c9a9', '#e58f9a', '#b46a6e', '#c9a3e0', '#e7b95a', '#8a5648']
    for i, c in enumerate(cols): x, z = (i % 3 - 1) * 1.9, 3.5 - (i // 3) * 2.0; a = np.linspace(0, 6.283, 48, endpoint=False); tube(np.stack([x + np.cos(a) * .82, a * 0 - .36, z + np.sin(a) * .82], 1), .06, 8, 'rg', gold(), closed=True); ball((x, -.30, z), .80, principled('p' + c, c, .55, sheen=.6, bump=(9, .03)), squash=(1, .14, 1))
    return dict(h=190)
def i_mascara(): lathe([(0, 0), (.72, 0), (.72, 4.3), (.6, 4.35)], gloss('#ef7fa6', .18), .1); lathe([(.70, 4.35), (.75, 4.4), (.75, 4.75), (.7, 4.8)], gold(), .04); lathe([(.72, 4.8), (.72, 8.6), (.55, 8.9), (0, 8.95)], gloss('#4d3350', .2), .15); heartmark(0, -.74, 2.2, .28, gold()); return dict(h=280)

TOOLS = dict(pad=pad, bottle=bottletool, scrub=scrub, sponge=sponge, brush=brush, guasha=guasha, tweezers=tweezers, tweezers_on=tweezers_on, comb=comb, dryer=dryer, spray=spray, mbrush=mbrush, lipstick=lipstick, blender=blender, shower=shower, curler=curler)
ITEMS = dict(patch=i_patch, cucumber=i_cucumber, jar=i_jar, tube=i_tube, pump=i_pump, brush=i_brush, spray=i_spray, combk=i_combk, lipstick=i_lipstick, palette=i_palette, mascara=i_mascara)
def shoot(ppc, half, spp):
    RD.settings(spp, .28); sc = bpy.context.scene; cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); sc.collection.objects.link(o); sc.camera = o; o.location = (0, -150, 0); o.rotation_euler = (math.pi / 2, 0, 0); cam.type = 'ORTHO'; cam.ortho_scale = half * 2; cam.clip_end = 1000; n = int(half * 2 * ppc); sc.render.resolution_x = sc.render.resolution_y = n
    f = os.path.abspath('spr/_%d.png') % os.getpid(); sc.render.filepath = f; bpy.ops.render.render(write_still=True); a = np.array(Image.open(f).convert('RGBA')).astype(np.float32); os.remove(f); bpy.data.objects.remove(o); return a, n / 2
def crop(a, pad=3): ys, xs = np.where(a[..., 3] > 5); y0, y1, x0, x1 = max(0, ys.min() - pad), ys.max() + pad + 1, max(0, xs.min() - pad), xs.max() + pad + 1; return a[y0:y1, x0:x1], x0, y0
def save(p, a, j): Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8), 'RGBA').save(p + '.webp', 'WEBP', quality=90, method=6, alpha_quality=95); json.dump(j, open(p + '.json', 'w'))
def make(kind, name):
    H.reset(); global R; R = np.random.default_rng(5); d = (TOOLS if kind == 'tools' else ITEMS)[name](); bpy.context.view_layer.update(); objs = list(bpy.data.objects)
    if d.get('off') : [setattr(o, 'matrix_world', Matrix.Translation(d['off']) @ o.matrix_world) for o in objs]
    if d.get('hold'): hold(objs, *d['hold'])
    for r in d.get('rot', ()): # degrees round x, y, z in turn
        M = Matrix.Rotation(math.radians(r[0]), 4, 'X') @ Matrix.Rotation(math.radians(r[1]), 4, 'Y') @ Matrix.Rotation(math.radians(r[2]), 4, 'Z'); [setattr(o, 'matrix_world', M @ o.matrix_world) for o in objs]
    if d.get('recolor'):
        for m in bpy.data.materials:
            if m.name == 'gl' + d['recolor'][0]: [setattr(n.inputs['Base Color'], 'default_value', (*H.lin(d['recolor'][1]), 1)) for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED']
    if kind == 'items' and not d.get('c'): M = Matrix.Rotation(math.radians(7), 4, 'X') @ Matrix.Rotation(math.radians(8), 4, 'Z'); [setattr(o, 'matrix_world', M @ o.matrix_world) for o in objs]
    RD.studio(); spp = 24 if DRAFT else 72; ppc = (20 if DRAFT else 40); a, c = shoot(ppc, 15 if kind == 'tools' else 13, spp); out = 'spr/%s/%s' % (kind, name); os.makedirs('spr/' + kind, exist_ok=True)
    b, x0, y0 = crop(a)
    if kind == 'items':
        k = min(1, d['h'] / b.shape[0]) if not DRAFT else 1; b = cv2.resize(b, None, fx=k, fy=k, interpolation=cv2.INTER_AREA); save(out, b, [round(b.shape[1] / 2, 1), round(b.shape[0] / 2 if d.get('c') else b.shape[0] - 6 * k, 1)]); print(kind, name, b.shape, flush=True); return
    save(out, b, [round(c - x0, 1), round(c - y0, 1), round(23 * d['f'] / ppc, 4)])
    if d.get('tip'):
        hm = RD.holdout()
        for o in objs:
            if o.name.split('.')[0] in d['tip']:
                if d.get('tipmat'): o.data.materials.clear(); o.data.materials.append(white())
            else: o.data.materials.clear(); o.data.materials.append(hm)
        t, c = shoot(ppc, 15, spp)
        if d.get('tipfade'): # colour only the loaded end of the hairs
            u = Vector((math.sin(math.radians(d['hold'][0])), math.cos(math.radians(d['hold'][0])))); yy, xx = np.mgrid[:t.shape[0], :t.shape[1]]; q = ((xx - c) * u.x + (yy - c) * u.y) / ppc; t[..., 3] *= PR.smooth(d['tipfade'][1], d['tipfade'][0], q)
        t = t[y0:y0 + b.shape[0], x0:x0 + b.shape[1]]; e, x1, y1 = crop(t); g = e[..., :3].max(-1); v = np.percentile(g[e[..., 3] > 200], 90); e[..., :3] = np.clip(e[..., :3] * 250 / v, 0, 255); save(out + '_tip', e, [int(x1), int(y1)])
    print(kind, name, b.shape, flush=True)
if __name__ == '__main__':
    import traceback
    for n in sys.argv[1:]:
        try: make(*n.split('/'))
        except Exception: print('FAIL', n); traceback.print_exc()
