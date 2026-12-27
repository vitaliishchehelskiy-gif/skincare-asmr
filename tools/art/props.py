# things worn on the head and body: terry headbands, towel wrap, tops, jewellery, hairdos
import bpy, math, numpy as np, head as H, hair as HR
from head import lin
from mathutils import Vector
from mathutils.bvhtree import BVHTree
smooth, unit = HR.smooth, HR.unit

def principled(name, col, rough=.6, metal=0, sheen=0, coat=0, bump=None, sss=0, emis=None, spec=.5):
    m, n, out = H.material(name); c = lin(col) if isinstance(col, str) else col
    p = n('ShaderNodeBsdfPrincipled', {'Base Color': c, 'Roughness': rough, 'Metallic': metal, 'Sheen Weight': sheen, 'Coat Weight': coat, 'Coat Roughness': .08, 'Subsurface Weight': sss, 'Subsurface Scale': .15, 'Specular IOR Level': spec})
    if bump: # (scale, distance)
        t = n('ShaderNodeTexCoord').outputs['Object']; nz = n('ShaderNodeTexNoise', {'Vector': t, 'Scale': bump[0], 'Detail': 3}).outputs[0]
        n.set(p, 'Normal', n('ShaderNodeBump', {'Height': nz, 'Strength': .6, 'Distance': bump[1]}).outputs[0])
    n.nt.links.new(p.outputs[0], out.inputs[0]); return m

def terry_material(name='terry'):
    m, n, out = H.material(name); c = n.attr('tint').outputs['Color']; info = n('ShaderNodeHairInfo').outputs
    dark = n.mix(1.0, c, n.ramp(info['Intercept'], [(0, .82), (1, 1)]), 'MULTIPLY')
    p = n('ShaderNodeBsdfPrincipled', {'Base Color': dark, 'Roughness': .95, 'Sheen Weight': .35, 'Specular IOR Level': .15, 'Emission Color': c, 'Emission Strength': .10})
    tr = n('ShaderNodeBsdfTranslucent', {'Color': c}); mx = n('ShaderNodeMixShader', {0: .42}); n.nt.links.new(p.outputs[0], mx.inputs[1]); n.nt.links.new(tr.outputs[0], mx.inputs[2])
    n.nt.links.new(mx.outputs[0], out.inputs[0]); return m

def fluff(name, R, P, Nn, cols, length=.32, rad=.011, mat=None, curl=.5):
    """short terry loops standing on points P with normals"""
    n = len(P); k = 6; T = np.linspace(0, 1, k)[None, :, None]; d = unit(Nn + R.normal(size=(n, 3)) * .45); s = unit(np.cross(d, R.normal(size=(n, 3)))); L = length * (.6 + .7 * R.random((n, 1, 1)))
    C = P[:, None] + d[:, None] * np.sin(T * 2.2) * L + s[:, None] * (T ** 1.5) * L * curl * 1.6
    o = H.strands(name, C, np.full((n, k), rad), mat or bpy.data.materials.get('terry') or terry_material())
    a = o.data.attributes.new('tint', 'FLOAT_COLOR', 'CURVE'); a.data.foreach_set('color', np.concatenate([cols, np.ones((n, 1))], 1).astype(np.float32).ravel()); return o

def grid_mesh(name, G, mat, close_u=False, close_v=False, subdiv=0, attrs=None):
    nu, nv = G.shape[:2]; V = G.reshape(-1, 3); fs = []
    for i in range(nu if close_u else nu - 1):
        for j in range(nv if close_v else nv - 1):
            a, b = i, (i + 1) % nu; c, d = j, (j + 1) % nv; fs.append([a * nv + c, b * nv + c, b * nv + d, a * nv + d])
    return H.mesh_object(name, V, fs, mat, subdiv=subdiv, attrs=attrs)

def grid_normals(G, close_u=False):
    du = np.roll(G, -1, 0) - np.roll(G, 1, 0) if close_u else np.gradient(G, axis=0); dv = np.gradient(G, axis=1); return unit(np.cross(du, dv))

def scatter(R, G, n, close_u=False, close_v=False):
    """random points on a parametric grid: returns position, normal, (u, v) in index units"""
    nu, nv = G.shape[:2]; N = grid_normals(G, close_u); A = np.pad(G, ((0, 1), (0, 1), (0, 0)), 'wrap'); Nn = np.pad(N, ((0, 1), (0, 1), (0, 0)), 'wrap')
    area = np.linalg.norm(np.cross(A[1:, :-1] - A[:-1, :-1], A[:-1, 1:] - A[:-1, :-1]), axis=-1)
    if not close_u: area[-1] = 0
    if not close_v: area[:, -1] = 0
    c = R.choice(nu * nv, n, p=(area / area.sum()).ravel()); i, j = c // nv, c % nv; u, v = R.random((2, n))
    f = lambda X: X[i, j] * ((1 - u) * (1 - v))[:, None] + X[i + 1, j] * (u * (1 - v))[:, None] + X[i, j + 1] * ((1 - u) * v)[:, None] + X[i + 1, j + 1] * (u * v)[:, None]
    return f(A), unit(f(Nn)), i + u, j + v

def tube(path, r, k=12, name='tube', mat=None, closed=False):
    P = np.asarray(path, float); r = np.broadcast_to(r, len(P)); t = unit(np.roll(P, -1, 0) - np.roll(P, 1, 0)) if closed else unit(np.gradient(P, axis=0))
    a = np.zeros_like(P); v = np.cross(t[0], [0.3, .1, 1]); v /= np.linalg.norm(v)
    for i in range(len(P)): v = v - t[i] * (v @ t[i]); v /= np.linalg.norm(v); a[i] = v
    b = np.cross(t, a); w = np.linspace(0, 2 * np.pi, k, endpoint=False); G = P[:, None] + (a[:, None] * np.cos(w)[None, :, None] + b[:, None] * np.sin(w)[None, :, None]) * r[:, None, None]
    return (grid_mesh(name, G, mat, closed, True) if mat else None), G

def ball(c, r, mat, name='ball', squash=(1, 1, 1), nu=48, nv=24, tilt=None):
    u = np.linspace(0, 2 * np.pi, nu, endpoint=False); v = np.linspace(1e-3, np.pi - 1e-3, nv)
    G = np.stack([np.cos(u)[:, None] * np.sin(v), np.sin(u)[:, None] * np.sin(v), np.broadcast_to(np.cos(v), (nu, nv))], -1) * np.array(squash) * r
    if tilt is not None: a, ax = tilt; ca, sa = math.cos(a), math.sin(a); M = {'x': [[1, 0, 0], [0, ca, -sa], [0, sa, ca]], 'y': [[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]], 'z': [[ca, -sa, 0], [sa, ca, 0], [0, 0, 1]]}[ax]; G = G @ np.array(M).T
    G = G + np.array(c); 
    if mat: grid_mesh(name, G[:, ::-1], mat, True)
    return G[:, ::-1]

# ------------ headbands ------------
def ring_axes(tilt=.82):
    ct, st = math.cos(tilt), math.sin(tilt); return np.array([0, 6.2, 1.4]), np.array([0, -st, ct]) , np.array([0, ct, st]) # centre, front direction, width direction
def band_grid(bvh, width, thick, nu=180, nv=28, tilt=.86, vshift=0.0, puff=4):
    c, f, w = ring_axes(tilt); X = np.array([1.0, 0, 0]); th = np.linspace(0, 2 * np.pi, nu, endpoint=False); v = np.linspace(-1, 1, nv); r = np.zeros((nu, nv)); D = f[None] * np.cos(th)[:, None] + X[None] * np.sin(th)[:, None]
    W = width * (.80 + .20 * np.cos(th)); O = c + w * (v[None, :, None] * W[:, None, None] / 2 + vshift * (.5 + .5 * np.cos(th))[:, None, None])
    for i in range(nu):
        for j in range(nv):
            h = bvh.ray_cast(Vector(O[i, j] + D[i] * 30), Vector(-D[i])); r[i, j] = 30 - h[3] if h[0] is not None else 6
    from numpy.fft import fft, ifft # smooth over the ears
    k = np.exp(-.5 * (np.minimum(np.arange(nu), nu - np.arange(nu)) / 4.5) ** 2); k /= k.sum(); r = np.maximum(r, np.real(ifft(fft(r, axis=0) * fft(k)[:, None], axis=0))); r = np.real(ifft(fft(r, axis=0) * fft(k)[:, None], axis=0))
    kv = np.exp(-.5 * (np.arange(-6, 7) / 2.5) ** 2); kv /= kv.sum(); r = np.stack([np.convolve(np.pad(q, 6, 'edge'), kv, 'valid') for q in r])
    G = O + D[:, None] * (r + .10 + thick * (1 - np.abs(v[None]) ** puff) ** .5)[..., None]; return G, th, v, W

PAL = {'bow': ('#d6f6ec', '#ffffff'), 'frog': ('#c0eaac', '#8fd07c'), 'cloud': ('#cbe4fb', '#ffffff'), 'bear': ('#dbb594', '#bd8a62'), 'towel': ('#fbf2e2', '#eacca0')}
def headband(kind, R, bvh, dens=1.0):
    base, alt = (np.array(lin(c)) for c in PAL[kind]); wrap = kind == 'towel'
    G, th, v, W = band_grid(bvh, 9.0 if wrap else 6.0, 1.25 if wrap else 1.0, vshift=2.6 if wrap else 1.0)
    nz = HR.VNoise(R, 16, .9); G = G + grid_normals(G, True) * (nz(G.reshape(-1, 3)).reshape(G.shape[:2]) * .06)[..., None]
    core = principled('core', tuple(base * .8), .95, sheen=.3); grid_mesh('band', G, core, True)
    P, N, i, j = scatter(R, G, int((95000 if wrap else 72000) * dens), True); a = i / 180 * 2 * np.pi; a = np.where(a > np.pi, a - 2 * np.pi, a); y = j / 27 * 2 - 1
    arc = a * 9.0; h = y * W[0] / 2; col = np.repeat(base[None], len(P), 0) * (1 + .10 * R.normal(size=(len(P), 1)))
    if kind in ('bow', 'frog'): # dots / darker spots
        q = np.stack([arc / (2.1 if kind == 'bow' else 3.0), h / (2.1 if kind == 'bow' else 2.2)], 1); q[:, 0] += .5 * (np.floor(q[:, 1]) % 2); f = q - np.floor(q) - .5
        jit = (np.sin(np.floor(q[:, 0]) * 12.9 + np.floor(q[:, 1]) * 78.2) * 43758.5) % 1; dot = np.hypot(f[:, 0], f[:, 1]) < (.17 if kind == 'bow' else .12 + .2 * jit); col[dot] = alt
    if kind == 'towel': s = (np.abs((h + 4.7) % 3.1 - 1.55) < .22); col[s] = alt
    if kind == 'cloud':
        for (cx, cy) in ((-5.4, .1), (1.2, .9), (7.4, -.7), (-12.5, .4), (13.5, .3)):
            for dx, dy, r in ((0, 0, .95), (-1.05, -.25, .66), (1.05, -.22, .72), (.45, .45, .6), (-.4, .4, .55)): col[(np.hypot(arc - cx - dx, h - cy - dy) < r)] = alt
    fluff('bandf', R, P, N, np.clip(col, 0, 1), .34, .012)
    c, f, w = ring_axes(.86); topz = G[0, :, :]; at = lambda ang, vv, lift=0: (lambda q, n: q + n * lift)(G[int(round((ang % (2 * np.pi)) / (2 * np.pi) * 180)) % 180, int((vv + 1) / 2 * 27)], grid_normals(G, True)[int(round((ang % (2 * np.pi)) / (2 * np.pi) * 180)) % 180, int((vv + 1) / 2 * 27)])
    def plush(c, r, colour, n, squash=(1, 1, 1), tilt=None, length=.3):
        B = ball(c, r, principled('pc', tuple(np.array(lin(colour)) * .8), .95), 'pl', squash, tilt=tilt); p, nn, _, _ = scatter(R, B, int(n * dens), True); fluff('plf', R, p, nn, np.repeat(np.array(lin(colour))[None], len(p), 0) * (1 + .1 * R.normal(size=(len(p), 1))), length, .012)
    if kind == 'bow':
        o = at(0, .15, .9); satin = principled('satin', '#f583ad', .33, sheen=.4, coat=.15)
        for s in (-1, 1): # two puffy loops
            u = np.linspace(0, 1, 40); q = np.linspace(0, 2 * np.pi, 40, endpoint=False); prof = np.sin(np.pi * np.clip(u, 0, 1)) ** .62 * (.55 + .75 * u)
            pleat = 1 + .10 * np.cos(q * 5)[None] * (1 - u[:, None]) * 1.6
            Gx = np.stack([s * (.3 + u[:, None] * 4.0) * np.ones((1, 40)), np.sin(q)[None] * prof[:, None] * .95 * pleat, np.cos(q)[None] * prof[:, None] * 2.0 * pleat + .55 * u[:, None]], -1)
            Gx = Gx + o; grid_mesh('bow', Gx if s > 0 else Gx[:, ::-1], satin, False, True, 1)
        ball(o + np.array([0, -.55, 0]), .85, principled('knot', '#e86a99', .35, sheen=.4), squash=(.85, .8, 1.05))
    if kind == 'frog':
        for s in (-1, 1):
            e = at(s * .40, .55, .9); plush(e, 1.75, '#c0eaac', 9000); g = e + np.array([0, -.95, .18]); ball(g, 1.22, principled('w', '#ffffff', .18, coat=.8)); ball(g + np.array([-s * .12, -.80, .02]), .62, principled('b', '#0c0c10', .12, coat=1))
            ball(g + np.array([-s * .12 - .2, -1.36, .24]), .15, principled('hl', '#ffffff', .2, emis=1))
            plush(at(s * .62, -.45, .10), .85, '#f59ab0', 2500, (1, .35, .7), length=.22)
        nose = at(0, -.2, .35)
    if kind == 'bear':
        for s in (-1, 1): e = at(s * .62, .75, .75); plush(e, 1.95, '#dbb594', 11000, (1, .55, 1)); plush(e + np.array([-s * .1, -.75, -.12]), 1.15, '#fbe6cf', 5000, (1, .45, 1), length=.24)
        plush(at(0, -.05, .25), 1.35, '#fbe6cf', 6000, (1.25, .5, .85), length=.24); q = at(0, .12, .95); ball(q, .42, principled('n', '#2b1a14', .2, coat=.8), squash=(1.25, .8, .85))
        for s in (-1, 1): ball(at(s * .235, .28, .55), .34, principled('be', '#17100d', .12, coat=1))
    if kind == 'cloud':
        p = at(.62, .55, .75); st = []; # puffy star
        for ring, (rr, d) in enumerate(((1.0, 0), (.82, .42), (.45, .62), (.02, .66))):
            st.append([[math.sin(k * math.pi / 5) * (1.75 if k % 2 == 0 else .86) * rr, -d, math.cos(k * math.pi / 5) * (1.75 if k % 2 == 0 else .86) * rr] for k in range(10)])
        S = np.array(st); S = S + p + np.array([0, -.1, 0]); grid_mesh('star', S, principled('st', '#ffd24a', .42, sheen=.3, coat=.2), False, True, 2)
    if kind == 'towel': # twisted knot on top
        tp = at(0, .55, .3); cc = tp + np.array([0, 2.2, 1.0]); t = np.linspace(0, 1, 220); an = t * 2 * np.pi * 2.35
        path = np.stack([np.cos(an) * (3.1 - 1.9 * t), np.sin(an) * (2.8 - 1.7 * t), t * 3.0 - .6], 1) + cc; _, T = tube(path, 1.18 - .30 * t, 22)
        grid_mesh('knot', T, bpy.data.materials['core'], False, True); p, nn, i, j = scatter(R, T, int(42000 * dens), False, True)
        cl = np.repeat(base[None], len(p), 0) * (1 + .08 * R.normal(size=(len(p), 1))); cl[np.abs((j - i * .05) % 11 - 5.5) < 1.0] = alt; fluff('knotf', R, p, nn, np.clip(cl, 0, 1), .30, .012)
    return G

# ------------ garments: a shell around the shared body ------------
def shell(B, fs, off, zmax, relax=3, levels=2):
    use = sorted({i for f in fs for i in f if B[f].max(0)[2] < zmax + 2.5}); mp = {v: k for k, v in enumerate(use)}; F = [[mp[i] for i in f] for f in fs if all(i in mp for i in f)]; V = B[use].copy()
    nb = [set() for _ in V]
    for f in F:
        for a, b in zip(f, f[1:] + f[:1]): nb[a].add(b); nb[b].add(a)
    nor = np.zeros_like(V)
    for f in F: n = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]); nor[f] += n
    nor = unit(nor); nb = [np.array(sorted(s)) for s in nb]
    for _ in range(relax): V = V * .5 + np.array([V[s].mean(0) for s in nb]) * .5
    V = V + nor * off; o = H.mesh_object('sh', V, F, None, subdiv=levels); dg = bpy.context.evaluated_depsgraph_get(); ev = o.evaluated_get(dg); me = bpy.data.meshes.new_from_object(ev); bpy.data.objects.remove(o)
    q = bpy.data.objects.new('garment', me); bpy.context.collection.objects.link(q); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3).astype(float); no = np.empty(len(co) * 3, np.float32); me.vertices.foreach_get('normal', no); return q, co, no.reshape(-1, 3).astype(float)

def neck(kind, X):
    """>0 inside the garment (roughly cm from the edge)"""
    x, y, z = X[:, 0], X[:, 1], X[:, 2]; ax = np.abs(x); az = np.degrees(np.arctan2(ax, -(y - 8.0)))
    turn = lambda a: 180 - np.abs(180 - np.abs(a)) # a round neckline: the corner points are averaged over an arc
    ring = lambda f, s, b: np.mean([np.interp(turn(az + d), [0, 45, 90, 135, 180], [f, f * .75 + s * .25, s, (s + b) / 2, b]) for d in range(-32, 33, 8)], 0) - z
    front = az < 90
    if kind == 'crew': return ring(-15.6, -13.0, -11.0)
    if kind == 'crewlow': return ring(-16.8, -13.6, -11.4)
    if kind == 'turtle': return ring(-9.4, -8.6, -7.0)
    if kind == 'stand': return ring(-13.0, -11.0, -9.0)
    if kind[0] == 'v': d, w = {'v': (7.6, 6.2), 'vdeep': (8.2, 6.6), 'vwide': (7.0, 8.2)}[kind]; return np.minimum(ring(-14.0, -13.0, -11.2), (ax - w * np.clip((z + 13.6 + d) / d, 0, 9)) * .8 + np.clip(y - 4.5, 0, 9) * 2.2)
    arm = (14.6 - ax) * .8
    if kind == 'tube': return np.minimum(-22.2 - z - .05 * np.clip(ax - 8, 0, 9) ** 1.6, arm)
    if kind == 'off': return -18.9 - .012 * ax * ax * .4 - z
    if kind in ('cami', 'sweet', 'cowl'):
        top = {'cami': -21.2 - .9 * np.cos(np.clip(ax / 8, 0, 1) * np.pi) * .5, 'sweet': -21.6 + 1.5 * np.exp(-((ax - 5.2) / 3.2) ** 2), 'cowl': -20.4 - 1.6 * np.exp(-(ax / 4.2) ** 2)}[kind] - np.clip(ax - 9, 0, 9) * 1.05
        w = {'cami': .32, 'sweet': .85, 'cowl': .26}[kind]; s = w - np.abs(ax - np.interp(z, [-22, -13], [8.6, 7.2])); return np.maximum(np.minimum(top - z, arm), np.where(z < -11.5, s, -9))

def fabric(name, col, pattern='plain', rough=.75, sheen=.4, col2=None, edge=(.45, .82), thickn=True, metal=0):
    m, n, out = H.material(name); c = np.array(lin(col)); t = n('ShaderNodeTexCoord').outputs['Object']; sx = n('ShaderNodeSeparateXYZ', {0: t}).outputs; cut = n.attr('cut').outputs['Fac']; b = tuple(c)
    nz = lambda s, d=3: n('ShaderNodeTexNoise', {'Vector': t, 'Scale': s, 'Detail': d}).outputs[0]; h = n.math('MULTIPLY', nz(14, 2), .35); dist = .05
    if pattern == 'knit' or pattern == 'rib':
        w = n('ShaderNodeTexWave', {'Vector': n('ShaderNodeCombineXYZ', {0: n.attr('arc').outputs['Fac'], 1: 0, 2: 0}).outputs[0], 'Scale': .62 if pattern == 'knit' else .85, 'Distortion': 0}, bands_direction='X').outputs[1]
        st = n('ShaderNodeTexWave', {'Vector': t, 'Scale': 1.3, 'Distortion': 1.0, 'Detail Scale': 2}, bands_direction='Z').outputs[1]; h = n.math('ADD', n.math('MULTIPLY', w, 1.6), n.math('MULTIPLY', st, .7)); dist = .10; b = n.mix(n.ramp(w, [(.0, .45), (.5, 0)]), tuple(c), tuple(c * .55))
    if pattern == 'denim': b = n.mix(n.ramp(nz(20, 5), [(.35, 0), (.7, .6)]), tuple(c * .75), tuple(np.minimum(1, c * 1.5 + .04)))
    if pattern == 'flowers':
        v = n('ShaderNodeTexVoronoi', {'Vector': t, 'Scale': .42}, feature='F1'); d = v.outputs['Distance']; r = n('ShaderNodeSeparateColor', {'Color': v.outputs['Color']}).outputs[0]
        fl = n.ramp(d, [(.10, 1), (.105, 0)] if False else [(.26, 1), (.29, 0)]); b = n.mix(fl, tuple(c), n.mix(n.math('GREATER_THAN', r, .5), (1, 1, 1), lin('#ff9fc0'))); b = n.mix(n.ramp(d, [(.09, 1), (.11, 0)]), b, lin('#ffd76a'))
    if pattern == 'stripe2': b = n.mix(n.ramp(n.math('ABSOLUTE', n.math('SUBTRACT', cut, .75)), [(.10, 1), (.14, 0)]), tuple(c), lin(col2 or '#ffffff'))
    hem = n.math('SUBTRACT', n.math('MULTIPLY', n.math('ABSOLUTE', n.math('SUBTRACT', cut, edge[0])), -9), -1, clamp=True) # stitched hem line
    h = n.math('SUBTRACT', h, n.math('MULTIPLY', hem, .9 if thickn else 0))
    p = n('ShaderNodeBsdfPrincipled', {'Base Color': b, 'Roughness': rough, 'Sheen Weight': sheen, 'Metallic': metal, 'Normal': n('ShaderNodeBump', {'Height': h, 'Strength': .8, 'Distance': dist}).outputs[0], 'Specular IOR Level': .3 if rough > .5 else .6})
    tr = n('ShaderNodeBsdfTransparent'); mx = n('ShaderNodeMixShader', {0: n.math('GREATER_THAN', cut, 0)}); n.nt.links.new(tr.outputs[0], mx.inputs[1]); n.nt.links.new(p.outputs[0], mx.inputs[2]); n.nt.links.new(mx.outputs[0], out.inputs[0]); return m

def dress(R, B, fs, cut, off, mat, zmax=-8, folds=.10, relax=3):
    o, co, no = shell(B, fs, off, zmax, relax); nz = HR.VNoise(R, 14, .55); f = (nz(co * np.array([1, 1, .35])) + .9) * folds * smooth(-15, -20, co[:, 2]); co = co + no * f[:, None]
    me = o.data; me.vertices.foreach_set('co', co.astype(np.float32).ravel()); a = me.attributes.new('cut', 'FLOAT', 'POINT'); a.data.foreach_set('value', neck(cut, co).astype(np.float32) if isinstance(cut, str) else cut(co).astype(np.float32))
    ang = np.arctan2(co[:, 0], -(co[:, 1] - 8)); a = me.attributes.new('arc', 'FLOAT', 'POINT'); a.data.foreach_set('value', (ang * 11).astype(np.float32)); me.materials.clear(); me.materials.append(mat); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()
    bv = BVHTree.FromPolygons([Vector(v) for v in co], [list(p.vertices) for p in me.polygons]); return o, co, bv

def onto(bv, x, z, lift=.0, y0=-40):
    h = bv.ray_cast(Vector((x, y0, z)), Vector((0, 1, 0))); 
    if h[0] is None: # past the silhouette: slide down to its edge
        for d in np.arange(.08, 4, .08):
            h = bv.ray_cast(Vector((x - math.copysign(d * .35, x), y0, z - d)), Vector((0, 1, 0)))
            if h[0] is not None: return np.array(h[0]) + np.array([0, -.2, .75]) * lift, np.array([0, -.3, 1])
        h = bv.find_nearest(Vector((x, 5.0, z))); return np.array(h[0]) + np.array(h[1]) * lift, np.array([0, 9, 0])
    return np.array(h[0]) + np.array(h[1]) * lift, np.array(h[1])
def ribbon(bv, pts, w, lift, mat, n=40, name='rib', taper_=None):
    """flat strip laid on a surface along (x,z) points"""
    pts = np.array(pts, float); s = np.linspace(0, len(pts) - 1, n); c = np.stack([np.interp(s, range(len(pts)), pts[:, k]) for k in (0, 1)], 1); t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); q = np.stack([-t[:, 1], t[:, 0]], 1); W = w * (np.ones(n) if taper_ is None else np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(taper_)), taper_))
    G = np.array([[onto(bv, *(c[i] + q[i] * W[i] * v), lift * (1 - .6 * abs(v) ** 6 * 2 if abs(v) > .9 else 1))[0] for v in np.linspace(-1, 1, 9)] for i in range(n)]); return grid_mesh(name, G, mat, subdiv=1)
def flap(bv, poly, lift, mat, name='flap', step=.32):
    """a flat cloth piece (collar) given by an outline in the frontal plane"""
    from mathutils.geometry import delaunay_2d_cdt
    P = np.array(poly, float); out = []
    for a, b in zip(P, np.roll(P, -1, 0)): k = max(2, int(np.hypot(*(b - a)) / step)); out += [a + (b - a) * t for t in np.linspace(0, 1, k, endpoint=False)]
    gx = np.arange(P[:, 0].min(), P[:, 0].max(), step); gz = np.arange(P[:, 1].min(), P[:, 1].max(), step); inn = [np.array([x, z]) for x in gx for z in gz]; e = [(i, (i + 1) % len(out)) for i in range(len(out))]
    r = delaunay_2d_cdt([Vector(p) for p in out + inn], e, [list(range(len(out)))], 1, 1e-4); Q = [onto(bv, p[0], p[1], lift) for p in r[0]]; V = [q[0] for q in Q]; ok = lambda f: max(V[i][1] for i in f) - min(V[i][1] for i in f) < 4 and all(Q[i][1][1] < 5 for i in f); F = [f for f in r[2] if ok(f)]
    o = H.mesh_object(name, V, F, mat); s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = .16; s.offset = 0; return o
def buttons(bv, xz, col, r=.42):
    m = principled('btn', col, .25, coat=.6)
    for x, z in xz: p, n = onto(bv, x, z, .12); ball(p, r, m, squash=(1, .4, 1))

TOPS = ['tee', 'hoodie', 'cami', 'sweater', 'kimono', 'blouse', 'cardigan', 'sport', 'denim', 'sailor', 'offshoulder', 'dress', 'satin']
def top(kind, col, R, B, fs):
    D = lambda cut, off, mat, **k: dress(R, B, fs, cut, off, mat, **k); white = '#fbf8f6'
    if kind == 'tee': D('crewlow', .35, fabric('tee', col)); return
    if kind == 'hoodie':
        o, co, bv = D('crew', .55, fabric('hood', col, sheen=.6), folds=.2); a = np.linspace(0, 2 * np.pi, 90, endpoint=False); az = np.abs((a + np.pi) % (2 * np.pi) - np.pi) # soft hood roll around the neck
        P = np.stack([np.sin(a) * (8.6 + .4 * np.cos(a)), 8.4 - np.cos(a) * np.where(np.cos(a) > 0, 9.6, 6.6), np.interp(az, [0, 1.0, 2.0, np.pi], [-17.6, -14.8, -11.4, -9.8])], 1); nz = HR.VNoise(R, 12, .5); _, G = tube(P, np.interp(az, [0, .5, 1.6, np.pi], [.9, 1.55, 2.2, 2.6]), 26, closed=True); G = G + grid_normals(G, True) * (nz(G.reshape(-1, 3)).reshape(G.shape[:2]) * .16)[..., None]
        m = fabric('hood2', col, sheen=.6); grid_mesh('hoodr', G, m, True, True, 1, {'cut': np.full(G.shape[0] * G.shape[1], 5.0), 'arc': np.zeros(G.shape[0] * G.shape[1])})
        for s in (-1, 1): z = np.linspace(-18.2, -26, 40); p = np.array([onto(bv, s * (1.5 + .35 * np.sin((zz + 18) * .5)), zz, .45)[0] for zz in z]); p[0, 1] -= .3; tube(p, .22, 10, 'cord', principled('cord', white, .7, sheen=.3)); ball(p[-1], .34, principled('ctip', '#d8d8de', .3, metal=.7), squash=(.8, .8, 1.5))
    elif kind == 'cami': D('cami', .36, fabric('cami', col, rough=.45, sheen=.5), folds=.07)
    elif kind == 'sweater': D('turtle', .75, fabric('knit', col, 'knit', .9, .7, thickn=False), relax=5, zmax=-5)
    elif kind == 'kimono':
        o, co, bv = D('vdeep', .5, fabric('kim', col, 'flowers', .5, .5), folds=.12); m = fabric('kb', '#fff3f7', rough=.6)
        for s, l in ((1, .30), (-1, .48)): r = ribbon(bv, [(s * 7.0, -12.8), (s * 5.4, -15.4), (s * 2.6, -19), (-s * 1.6, -23.4), (-s * 4.6, -27.5)], .95, l, m); 
        add_const(m)
    elif kind == 'blouse':
        o, co, bv = D('crew', .4, fabric('bl', col, rough=.55, sheen=.3), folds=.16); m = principled('col', white, .7, sheen=.3)
        for s in (-1, 1): flap(bv, [(s * .15, -16.1), (s * 2.6, -15.3), (s * 5.6, -13.9), (s * 7.6, -13.4), (s * 8.3, -15.6), (s * 6.3, -18.4), (s * 3.2, -19.0), (s * 1.0, -18.0)], .45, m)
        buttons(bv, [(0, -19.4), (0, -22.6), (0, -25.8)], '#f4eee8', .36)
    elif kind == 'cardigan':
        D('tube', .2, fabric('in', white)); o, co, bv = D('v', .75, fabric('card', col, 'knit', .9, .6, thickn=False), relax=5); m = fabric('cb', col, 'rib', .9, .6); add_const(m)
        for s in (-1, 1): ribbon(bv, [(s * 6.7, -13.2), (s * 5.2, -15.4), (s * 2.7, -18.8), (s * .55, -21.8), (s * .35, -28)], .62, .28, m)
        buttons(bv, [(0, -22.6), (0, -25.6)], '#f2e6d2', .44)
    elif kind == 'sport':
        o, co, bv = D('stand', .6, fabric('sp', col, rough=.42, sheen=.2), folds=.16); w = principled('sw', '#ffffff', .5)
        for s in (-1, 1): ribbon(bv, [(s * 8.4, -15.0), (s * 11.6, -17.9), (s * 13.9, -21.4), (s * 15.2, -26.5)], .34, .22, w); ribbon(bv, [(s * 7.4, -15.8), (s * 10.5, -18.7), (s * 12.7, -22.0), (s * 13.9, -26.5)], .34, .22, w)
        z = np.linspace(-13.4, -28, 60); p = np.array([onto(bv, 0, zz, .10)[0] for zz in z]); tube(p, .22, 10, 'zip', principled('zip', '#d9dae0', .25, metal=1)); ball(p[4] + np.array([0, -.35, 0]), .45, bpy.data.materials['zip'], squash=(.6, .35, 1.3))
    elif kind == 'denim':
        D('crewlow', .3, fabric('in', white)); o, co, bv = D('vwide', .75, fabric('den', col, 'denim', .8, .2), folds=.12); m = fabric('dc', col, 'denim', .8, .2); add_const(m)
        for s in (-1, 1): flap(bv, [(s * 1.5, -20.5), (s * 4.4, -16.6), (s * 7.0, -13.6), (s * 8.8, -13.0), (s * 9.9, -15.8), (s * 6.8, -18.4)], .5, m); ribbon(bv, [(s * 8.9, -16.2), (s * 6.6, -18.0), (s * 1.9, -20.2)], .05, .62, principled('sti', '#e39a4e', .6))
        buttons(bv, [(1.0, -22.6), (1.0, -26)], '#c98f4a', .42); [ribbon(bv, [(s * 11.2, -20.4), (s * 11.2, -27)], .05, .06, bpy.data.materials['sti']) for s in (-1, 1)]
    elif kind == 'sailor':
        o, co, bv = D('v', .45, fabric('sa', col, rough=.7), folds=.12); m = principled('nav', '#22335f', .7, sheen=.2); w = principled('sst', '#ffffff', .6)
        for s in (-1, 1): flap(bv, [(s * .1, -21.6), (s * 3.2, -17.6), (s * 6.4, -13.4), (s * 9.6, -12.8), (s * 13.8, -16.6), (s * 11.2, -20.2), (s * 5, -22.4)], .35, m); ribbon(bv, [(s * 13.0, -16.7), (s * 10.7, -19.7), (s * 5.0, -21.6), (s * .9, -21.2)], .10, .50, w)
        rd = principled('red', '#d93d4f', .35, sheen=.4); c, _ = onto(bv, 0, -22.4, .9)
        for s in (-1, 1): ball(c + np.array([s * 1.9, 0, .1]), 1.0, rd, squash=(1.75, .55, .85), tilt=(s * .25, 'y')); ribbon(bv, [(s * .3, -22.6), (s * 1.5, -25), (s * 2.2, -28)], .55, .5, rd)
        ball(c + np.array([0, -.35, 0]), .62, rd)
    elif kind == 'offshoulder':
        import props2 as PD; o, co, bv = D('off', .4, fabric('of', col, rough=.6, sheen=.4), folds=.2); n, m_ = 420, 16; rows = [] # a gathered ruffle hanging from the neckline, all the way round
        a = np.linspace(-np.pi, np.pi, n, endpoint=False); wave = .62 * np.sin(a * 34 + 1.3 * np.sin(a * 5)) + .30 * np.sin(a * 53 + 2 * np.sin(a * 3 + 1)); fine = .5 * np.sin(a * 90 + np.sin(a * 7))
        for v in np.linspace(0, 1, m_):
            d = 4.6 * v; q = PD.drape(bv, -18.5 - d, -18.7 - d, -18.5 - d, .28, n=n, a0=-np.pi, a1=np.pi); k = np.ones(15) / 15; q = np.stack([np.convolve(np.r_[q[-7:, c], q[:, c], q[:7, c]], k, 'valid') for c in range(3)], 1)
            if v == 0: L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; u = np.interp(np.linspace(0, L[-1], n), L, np.arange(n)) # even pleats along the cloth
            q = np.stack([np.interp(u, np.arange(n), q[:, c]) for c in range(3)], 1); b = np.interp(u, np.arange(n), a); out = np.stack([np.sin(b), -np.cos(b), 0 * b], 1); amp = .10 * fine * (1 - v) ** 3 + wave * (.10 + .55 * v ** .8); rows.append(q + out * (.55 + .7 * v ** .6 + amp)[:, None] + np.array([0, 0, 1]) * (.16 * v * wave)[:, None])
        m = fabric('ru', col, rough=.6, sheen=.4); add_const(m); g = grid_mesh('ruf', np.array(rows).transpose(1, 0, 2), m, close_u=True, subdiv=1); t = g.modifiers.new('t', 'SOLIDIFY'); t.thickness = .07
    elif kind == 'dress': D('sweet', .3, fabric('dr', col, rough=.4, sheen=.6), folds=.10)
    elif kind == 'satin': D('cowl', .50, fabric('sat', col, rough=.24, sheen=.2), folds=.20)

CUTS = dict(tee='crewlow', hoodie='crew', cami='cami', sweater='turtle', kimono='vdeep', blouse='crew', cardigan='v', sport='stand', denim='vwide', sailor='v', offshoulder='off', dress='sweet', satin='cowl', wrap='tube')
def hide_under(B, fs, kind, margin=2.4):
    """skin faces that stay visible when the garment is worn"""
    c = neck(CUTS[kind], B); margin = .7 if kind == 'offshoulder' else margin; return [f for f in fs if min(c[i] for i in f) < margin or B[f].max(0)[2] > -7]

def add_const(m): # helper meshes have no 'cut' attribute: make the mask always on
    for n in m.node_tree.nodes:
        if n.type == 'ATTRIBUTE' and n.attribute_name == 'cut':
            v = m.node_tree.nodes.new('ShaderNodeValue'); v.outputs[0].default_value = 5
            for l in list(n.outputs['Fac'].links): m.node_tree.links.new(v.outputs[0], l.to_socket)

def towelwrap(R, B, fs, col='#fdf6f2'):
    o, co, bv = dress(R, B, fs, 'tube', .55, fabric('wrap', col, rough=.95, sheen=.5, thickn=False), folds=.10); c = neck('tube', co); no = np.empty(len(co) * 3, np.float32); o.data.vertices.foreach_get('normal', no); no = no.reshape(-1, 3); ok = np.where((c > -.05) & (co[:, 2] > -31) & (co[:, 1] < 12))[0]; k = R.choice(ok, 46000); j = R.normal(size=(len(k), 3)) * .22; p = co[k] + j; p -= no[k] * (j * no[k]).sum(1, keepdims=True); p = p[(neck('tube', p) > -.1)]; k = k[:len(p)]
    q = bv; nn = np.array([np.array(q.find_nearest(Vector(v))[1]) for v in p]); fluff('wrapf', R, p, nn, np.repeat(np.array(lin(col))[None], len(p), 0) * (1 + .04 * R.normal(size=(len(p), 1))), .30, .012)
