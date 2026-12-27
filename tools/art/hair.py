# Strand generators (numpy). Guides are walked over the skull, children are interpolated between guides and clumped.
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def unit(v): return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))

class VNoise: # cheap smooth 3-D noise built from random sines
    def __init__(s, R, n=14, f=1.0):
        s.k = R.normal(size=(n, 3)) * f; s.p = R.uniform(0, 6.283, n); s.a = 1 / np.sqrt(n / 2)
    def __call__(s, P): return np.sin(P @ s.k.T + s.p).sum(-1) * s.a

AZ = np.radians([0, 18, 32, 44, 54, 62, 70, 80, 92, 106, 122, 180])
HL = np.array([6.9, 6.8, 6.2, 5.1, 3.6, 1.2, -.6, -1.0, 2.6, .2, -5.2, -7.6])  # hairline height by azimuth
def hairline(P, wid=0, c=(0, 6.0)):
    a = np.arctan2(np.abs(P[:, 0]), -(P[:, 1] - c[1])); return np.interp(a, AZ, HL) + wid

def sample_scalp(R, V, tris, n, noise, extra=0.0):
    A, B, C = V[tris[:, 0]], V[tris[:, 1]], V[tris[:, 2]]
    m = (A + B + C) / 3; N = np.cross(B - A, C - A); ar = np.linalg.norm(N, axis=1)
    ok = (m[:, 2] > hairline(m) - 1.5) & (m[:, 2] > -9) & (np.abs(m[:, 0]) < 11)
    # skip the ears: their faces stick out from the skull
    ear = (np.abs(m[:, 0]) > 7.2) & (m[:, 1] > 3.4) & (m[:, 1] < 9.5) & (m[:, 2] < 2.6) & (m[:, 2] > -5.5); ok &= ~ear
    t = np.where(ok)[0]; p = ar[t] / ar[t].sum()
    out = []; nr = []
    while sum(map(len, out)) < n:
        k = R.choice(t, n, p=p); u, v = R.random((2, n)); f = u + v > 1; u[f], v[f] = 1 - u[f], 1 - v[f]
        P = A[k] + (B[k] - A[k]) * u[:, None] + (C[k] - A[k]) * v[:, None]
        d = P[:, 2] - hairline(P) - noise(P * .9) * .25 + extra
        s = R.random(n) < smooth(-.25, .55, d) # density fades in at the hairline
        out.append(P[s]); nr.append(unit(N[k][s]))
    return np.concatenate(out)[:n], np.concatenate(nr)[:n]

def walk(bvh, roots, normals, first, steps, ds, field, offset, stiff=.70):
    """drape guides: direction = inertia + field, kept `offset` away from the head"""
    n = len(roots); C = np.zeros((n, steps, 3)); C[:, 0] = roots
    d = unit(first); p = roots.copy(); s = 0
    for i in range(1, steps):
        s += ds; f = field(p, s, i); d = unit(d * stiff + f * (1 - stiff)); q = p + d * ds
        off = offset(roots, s)
        for j in range(n):
            loc, nor, _, dist = bvh.find_nearest(Vector(q[j]))
            if loc is None: continue
            v = np.array(q[j]) - np.array(loc); inside = v @ np.array(nor) < 0
            if inside: q[j] = np.array(loc) + np.array(nor) * off[j]
            elif dist < off[j]: q[j] = np.array(loc) + v / max(1e-6, dist) * off[j]
        step = q - p; L = np.linalg.norm(step, axis=1, keepdims=True); q = p + step / np.maximum(1e-6, L) * ds
        d = unit(d * .4 + unit(q - p) * .6); p = q; C[:, i] = p
    return C

def children(R, guides, groots, roots, k=3, sig=1.6, side=None, gside=None):
    kd = KDTree(len(groots)); [kd.insert(Vector(p), i) for i, p in enumerate(groots)]; kd.balance()
    n = len(roots); out = np.zeros((n, guides.shape[1], 3)); near = np.zeros(n, int)
    for j in range(n):
        h = kd.find_n(Vector(roots[j]), 8); ids = [t[1] for t in h]; ds = np.array([t[2] for t in h])
        if side is not None:
            ok = [a for a, i in enumerate(ids) if gside[i] == side[j]]
            if ok: ids = [ids[a] for a in ok]; ds = ds[ok]
        ids = ids[:k]; ds = ds[:k]; w = np.exp(-(ds / sig) ** 2) + 1e-6; w /= w.sum()
        g = (guides[ids] * w[:, None, None]).sum(0); g0 = (groots[ids] * w[:, None]).sum(0)
        out[j] = g + (roots[j] - g0); near[j] = ids[0]
    return out, near

def clump(R, C, roots, m, strength, power=1.0, spread=.0):
    """pull strands towards m clump centres along their length"""
    idx = R.choice(len(roots), min(m, len(roots)), replace=False); kd = KDTree(len(idx)); [kd.insert(Vector(roots[i]), a) for a, i in enumerate(idx)]; kd.balance()
    own = np.array([kd.find(Vector(p))[1] for p in roots]); T = np.linspace(0, 1, C.shape[1])[None, :, None]
    cen = C[idx][own]; w = strength * T ** power
    return C * (1 - w) + cen * w + R.normal(size=(len(C), 1, 3)) * spread * T, own

def frame(C):
    t = unit(np.gradient(C, axis=1)); up = np.array([0.0, 1.0, 0.0]); a = unit(np.cross(t, up) + 1e-6); b = np.cross(t, a); return t, a, b

def taper(C, r, tip=.25, root=.8):
    T = np.linspace(0, 1, C.shape[1])[None]; return np.repeat(r * (root + (1 - root) * np.minimum(1, T * 8)) * (1 - (1 - tip) * T ** 3), len(C), 0)

def loose(R, bvh, V, tris, style, n=26000, part=0.0, length=34, vol=1.0, wide=8.6):
    noise = VNoise(R, 18, .55); nz2 = VNoise(R, 18, .9)
    curly, coily = style == 'curly', style == 'coily'
    ng = 900; ds = .62; steps = int(length / ds)
    G, Gn = sample_scalp(R, V, tris, ng, noise); P, Pn = sample_scalp(R, V, tris, n, noise)
    if coily: # round afro: straight out, coiled
        L = length; T = np.linspace(0, 1, 34)[None, :, None]
        c0 = np.array([0, 6.4, 2.4]); dr = unit(unit(P - c0) * .55 + Pn * .6 + np.array([0, .1, .12]) + R.normal(size=P.shape) * .10)
        front = smooth(2.0, -3.0, P[:, 1:2]); dr = unit(dr + front * np.array([0, .5, .55]))
        LL = L * (.80 + .2 * R.random((n, 1, 1))) * (1 + .10 * noise(P * .8)[:, None, None])
        C = P[:, None] + dr[:, None] * T * LL; C[..., 2] -= (T[..., 0] ** 2) * 1.1 * (np.abs(dr[:, 0:1]) + .2)
        C, own = clump(R, C, P, 1100, .78, .8)
        t, a, b = frame(C); ph = (own * 2.399)[:, None] + R.normal(size=(n, 1)) * .55; ra = .34 * smooth(0, .15, T[..., 0]) * (.8 + .5 * R.random((n, 1)))
        w = 2 * np.pi * LL[..., 0] / 1.25 * T[..., 0] + ph
        C = C + a * (np.cos(w) * ra)[..., None] + b * (np.sin(w) * ra)[..., None]
        ok = ~((C[..., 1] < 4.5) & (np.abs(C[..., 0]) < 7.6) & (C[..., 2] < 1.5)).any(1) & ~((C[..., 2] < -7.5) & (np.abs(C[..., 0]) < 8.5) & (C[..., 1] < 9)).any(1); C = C[ok]
        return C, taper(C, .0062, .5)
    side = lambda Q: np.where(Q[:, 0] + noise(Q * 1.3) * .22 > part, 1, -1)
    def first(Q, Nn):
        s = side(Q)[:, None]; back = smooth(3, 10, Q[:, 1:2]); top = smooth(3, 8, Q[:, 2:3])
        f = np.concatenate([s * 1.0, .10 + back * .8, np.full_like(back, -.25)], 1); return unit(f * .85 + Nn * (.25 + .35 * top))
    gs = side(G); s0 = gs[:, None]
    face = smooth(4.0, -1.0, G[:, 1]) # guides born at the front frame the face
    def field(p, s, i):
        f = np.zeros_like(p); f[:, 2] = -1
        hi = smooth(6.0, 11, p[:, 2])          # still on the crown: sideways and slightly back
        f[:, 0] += gs * hi * .9; f[:, 1] += hi * (.5 * face + .1)
        side_ = 1 - smooth(-1, 5, p[:, 2]); f[:, 0] -= side_ * np.sign(p[:, 0]) * .30 * smooth(wide - .8, wide + 1.2, np.abs(p[:, 0]))  # fall in towards the neck
        fr = smooth(5.5, 2.5, p[:, 1])                                       # in front of the ears: sweep out and back, off the face
        lim = np.interp(p[:, 2], [-14, -9, -4, 1, 5, 8], [7.0, 7.4, 8.1, 8.2, 7.2, 4.0])
        push = fr * smooth(lim + .3, lim - 1.6, np.abs(p[:, 0])); f[:, 0] += gs * push * 1.5; f[:, 1] += push * .75
        return unit(f)
    lay = (.8 + .4 * R.random(ng)) * vol
    top = smooth(1, 8, G[:, 2])
    offset = lambda r, s: .10 + np.minimum(.075 * s * (.4 + .8 * top), .95) * lay
    C = walk(bvh, G, Gn, first(G, Gn), steps, ds, field, offset)
    # waves / curls on the guides: phase drifts slowly over the scalp so neighbours move together
    S = np.arange(steps)[None] * ds; t, a, b = frame(C)
    if style in ('long', 'bob'):
        amp = .16 * smooth(5, 16, S); w = S * .52 + noise(G * .5)[:, None] * 2.2
        C += a * (np.sin(w) * amp)[..., None] + b * (np.cos(w * .8) * amp)[..., None]
    if style == 'wavy':
        amp = .62 * smooth(6, 15, S); w = 2 * np.pi * S / 6.4 + noise(G * .42)[:, None] * 2.4
        C += b * (np.sin(w) * amp * .5)[..., None] + np.array([1, 0, 0]) * (np.sin(w) * amp)[..., None]
    K, near = children(R, C, G, P, 3, 1.5, side(P), gs)
    if style == 'bob':
        K, own = clump(R, K, P, 1300, .45, 1.2, .06)
    elif style == 'long': K, own = clump(R, K, P, 1100, .50, 1.1, .10)
    elif style == 'wavy': K, own = clump(R, K, P, 800, .66, 1.0, .16)
    else: # curly ringlets
        K, own = clump(R, K, P, 620, .86, .5, .10)
        t, a, b = frame(K); cr = R.random(len(P)) ; ph = (own * 2.399)[:, None] + R.normal(size=(len(P), 1)) * .30
        per = 2.6 + .9 * np.sin(own * 7.1)[:, None]; ra = (.62 + .22 * np.sin(own * 3.3)[:, None]) * smooth(1.0, 6, S)
        sg = np.where(own % 2, 1, -1)[:, None]; w = sg * 2 * np.pi * S / per + ph
        K = K + a * (np.cos(w) * ra)[..., None] + b * (np.sin(w) * ra)[..., None]
        K[..., 0] *= 1 + .10 * smooth(4, 14, S); 
    # stray hairs
    if style in ('long', 'wavy', 'bob', 'curly'): # nothing hangs across the face or the middle of the neck
        lim = np.interp(K[..., 2], [-30, -14, -9, -4, 1, 5], [3.6, 5.2, 6.4, 7.0, 7.2, 0]); bad = ((K[..., 1] < np.interp(K[..., 2], [-14, -10], [9.5, 4.5])) & (np.abs(K[..., 0]) < lim)).any(1); K, P = K[~bad], P[~bad]
    fly = (R.random(len(P)) < .035)[:, None, None]; fd = R.normal(size=(len(P), 1, 3)) * .7; fd[..., 0] = np.abs(fd[..., 0]) * np.sign(K[:, -1:, 0]); K = K + fly * (fd * smooth(3, 22, S)[..., None])
    return K, taper(K, .0050, .35)

def cut(C, r, zf, w=1.0):
    """end strands below the height zf(root-independent function of the strand index)"""
    out, rr = [], []
    for j in range(len(C)):
        b = np.where(C[j, :, 2] < zf[j])[0]; e = b[0] + 1 if len(b) else C.shape[1]
        e = max(3, e); out.append(C[j, :e]); q = r[j, :e].copy(); q[-1] *= .4; rr.append(q * w)
    return out, rr

def tied(R, bvh, V, tris, n=42000, tie=(0, 15.2, 5.0), lift=.35):
    """combed back tightly to a tie point at the back of the head"""
    noise = VNoise(R, 18, .7); ng = 700; tie = np.array(tie)
    G, Gn = sample_scalp(R, V, tris, ng, noise); P, Pn = sample_scalp(R, V, tris, n, noise)
    steps = 40; D = np.linalg.norm(G - tie, axis=1); C = np.zeros((ng, steps, 3)); c0 = np.array([0, 6.6, 3.4]); E = 0
    for i in range(steps):
        t = (i / (steps - 1)) ** .9; q = G * (1 - t) + tie * t
        for j in range(ng):
            loc, nor, _, dist = bvh.find_nearest(Vector(c0 + unit((q[j] - c0)[None])[0] * 14)); off = .06 + lift * np.sin(np.pi * min(1, t * 1.15)) * (.7 + .6 * ((j * 37) % 100) / 100) * smooth(0, 6, np.array(D[j]))
            q[j] = np.array(loc) + np.array(nor) * off if t < .985 else q[j]
        if i == 0: E = G - q
        q = q + E * (1 - t) ** 2.5; C[:, i] = q
    C[:, 0] = G
    K, near = children(R, C, G, P, 3, 1.2); K, own = clump(R, K, P, 1500, .55, 1.0)
    fly = (R.random(n) < .05)[:, None, None]; T = np.linspace(0, 1, steps)[None, :, None]; K = K + fly * Pn[:, None] * (np.sin(np.pi * T) * .35)
    return K, taper(K, .0050, .6)
