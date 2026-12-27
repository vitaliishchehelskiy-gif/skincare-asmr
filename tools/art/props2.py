# hairdos (worn over the combed-back hair) and jewellery
import bpy, math, numpy as np, head as H, hair as HR, props as PR
from props import principled, ball, tube, grid_mesh, ribbon, onto
from mathutils import Vector
unit, smooth = HR.unit, HR.smooth
PINK, BLUE, LILAC, GOLD = '#f77fae', '#8fc4f5', '#b795f0', '#f0bd52'

def spline(pts, n):
    P = np.array(pts, float); t = np.linspace(0, len(P) - 1, n); Q = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]]); i = np.minimum(t.astype(int), len(P) - 2); u = (t - i)[:, None]
    a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[i + 3]; return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3)
def frames(P):
    t = unit(np.gradient(P, axis=0)); a = np.zeros_like(P); v = np.cross(t[0], [0.2, 1, .1])
    for i in range(len(P)): v = v - t[i] * (v @ t[i]); v /= np.linalg.norm(v); a[i] = v
    return t, a, np.cross(t, a)
def scrunchie(c, r, thick, col, axis=(0, 0, 1), squash=1.0):
    ax = unit(np.array([axis], float))[0]; u = np.cross(ax, [0, 1, .01]); u /= np.linalg.norm(u); v = np.cross(ax, u); a = np.linspace(0, 2 * np.pi, 140, endpoint=False); b = np.linspace(0, 2 * np.pi, 22, endpoint=False)
    pl = 1 + .20 * np.sin(a * 17) + .10 * np.sin(a * 29 + 1); rr = r + thick * pl[:, None] * np.cos(b); G = np.array(c) + (u * np.cos(a)[:, None] + v * np.sin(a)[:, None])[:, None] * rr[..., None] + ax * (thick * pl[:, None] * np.sin(b) * squash)[..., None]
    grid_mesh('scr', G, principled('scr' + col, col, .38, sheen=.5, coat=.1), True, True, 1)
def bun(R, c, r, mat, n=4200, col=None):
    c = np.array(c); C = []; k = 44; core = principled('buncore', tuple(np.array(H.lin(col)) * .25), .8); ball(c, r * .84, core)
    for i in range(n): # strands wound round the bun, a bit messy
        ax = unit(np.array([[R.normal() * .42, R.normal() * .42 - .25, 1]]))[0]; u = np.cross(ax, [0.3, 1, 0]); u /= np.linalg.norm(u); v = np.cross(ax, u); a0 = R.random() * 6.283; a = a0 + np.linspace(0, 2.2 + R.random() * 2.2, k); h = (R.random() * 2 - 1) * .92
        rad = r * (.86 + .17 * R.random() ** .6) * (1 + .05 * np.sin(a * 3 + i % 7)); hh = h + .16 * np.sin(a * 1.3 + i % 5); hh = np.clip(hh, -.97, .97); q = np.sqrt(1 - hh ** 2)
        C.append(c + (u * np.cos(a)[:, None] + v * np.sin(a)[:, None]) * (rad * q)[:, None] + ax * (rad * hh * .92)[:, None])
    C = np.array(C); own = R.integers(0, 90, n); fly = R.random(n) < .03; C[fly] += R.normal(size=(fly.sum(), 1, 3)) * .35 * np.linspace(0, 1, k)[None, :, None]
    H.strands('bun', C, np.full(C.shape[:2], .0095), mat)
def bundle(R, path, rad, n, mat, twist=.6, noise=.10, width=.0095, flat=1.0, name='bundle'):
    t, a, b = frames(path); m = len(path); th = R.random(n) * 6.283; q = np.sqrt(R.random(n)); T = np.linspace(0, 1, m); ang = th[:, None] + twist * T[None] * 2 + .15 * np.sin(T[None] * 9 + th[:, None] * 3)
    rr = q[:, None] * np.asarray(rad)[None] * (1 + noise * np.sin(T[None] * 14 + th[:, None] * 2)); C = path[None] + a[None] * (np.cos(ang) * rr)[..., None] + b[None] * (np.sin(ang) * rr * flat)[..., None]
    H.strands(name, C, np.full(C.shape[:2], width) * (1 - .6 * T[None] ** 4), mat); return C
def braid(R, path, r0, n, mat, col, w=.95):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); t, a, b = frames(path); 
    # width axis = horizontal in the picture
    a = unit(np.cross(t, [0, 1, 0])); b = unit(np.cross(t, a)); T = s / s[-1]; k = 2 * np.pi / 3.3; env = np.interp(T, [0, .06, .8, 1], [.5, 1, .8, .45])
    for j in range(3):
        ph = s * k + j * 2.0944; P = path + a * (np.sin(ph) * w * env)[:, None] + b * (np.sin(2 * ph) * .42 * env)[:, None]; bundle(R, P, r0 * env * (1 + .10 * np.cos(2 * ph)), n, mat, .5, .05, flat=.85)
    e = path[-1]; d = t[-1]; el = principled('el', PINK, .4, sheen=.3); scr = e - d * .1; scrunchie(scr, .62, .30, PINK, d); tl = spline([e, e + d * 1.6 + np.array([0, -.3, 0]), e + d * 3.4], 24); bundle(R, tl, np.interp(np.linspace(0, 1, 24), [0, .4, 1], [.45, .95, .25]), n, mat, .2)

def flower(c, r, col, R, face=(0, -1, .15), centre='#ffd45e', petals=6, layers=2):
    f = unit(np.array([face], float))[0]; u = np.cross(f, [0, 0, 1.0]); u /= np.linalg.norm(u); v = np.cross(u, f); m = principled('pt' + col, col, .55, sheen=.4, sss=.35); c = np.array(c, float)
    for L in range(layers):
        for k in range(petals):
            a = (k + .5 * L) * 2 * np.pi / petals + R.normal() * .06; d = u * math.cos(a) + v * math.sin(a); s = -u * math.sin(a) + v * math.cos(a); rr = r * (1 - .32 * L); x = np.linspace(0, 1, 12); y = np.linspace(-1, 1, 9)
            wd = np.sin(np.pi * np.clip(x * .82 + .10, 0, 1)) ** .7 * .56 * rr; lift = (.10 + .55 * L * .6) * rr * x + .22 * rr * x ** 2
            G = c + d * (x * rr)[:, None, None] + s * (wd[:, None] * y)[..., None] + f * (lift[:, None] + .16 * rr * (y ** 2)[None] * x[:, None] - .05 * rr * np.sin(x * 9)[:, None] * (1 - abs(y))[None])[..., None]; grid_mesh('petal', G, m, subdiv=1)
    ball(c + f * r * .16, r * .24, principled('fc' + centre, centre, .7, bump=(6 / r, .06)), nu=24, nv=14)
def leaf(c, d, L, face, col='#6db56f'):
    f = unit(np.array([face], float))[0]; d = unit(np.array([d], float))[0]; s = np.cross(f, d); x = np.linspace(0, 1, 12); y = np.linspace(-1, 1, 7); w = np.sin(np.pi * x ** .8) * .26 * L
    grid_mesh('leaf', np.array(c) + d * (x * L)[:, None, None] + s * (w[:, None] * y)[..., None] + f * (.12 * L * np.abs(y)[None] * np.sin(np.pi * x)[:, None] + .12 * L * x[:, None] ** 2)[..., None], principled('lf', col, .5, sss=.2), subdiv=1)

FL = ['#ff9cc2', '#fff3f8', '#c9a7ff', '#ffb38a', '#9fd8ff']
def hairdo(k, R, mat, bvh, K, c):
    col = c['hair']
    if k == 'bun': bun(R, (0, 9.2, 14.0), 3.35, mat, col=col); scrunchie((0, 9.4, 11.7), 2.2, .62, PINK, (0, .1, 1))
    elif k == 'spacebuns':
        for s in (-1, 1): d = np.array([s * .62, .0, .80]); b = np.array([s * 5.0, 7.4, 10.3]); bun(R, b + d * 1.9, 2.45, mat, 3200, col); scrunchie(b + d * .1, 1.75, .46, BLUE, d)
    elif k == 'pony':
        P = spline([(1.0, 13.0, 9.6), (4.3, 14.2, 13.2), (8.2, 13.0, 11.8), (10.6, 10.6, 5.0), (10.6, 7.0, -3.5), (11.4, 3.4, -10.5), (10.6, .8, -15.5), (11.3, -.4, -20.0)], 90); T = np.linspace(0, 1, 90)
        C = bundle(R, P, np.interp(T, [0, .08, .3, .7, 1], [.7, 1.15, 1.7, 1.9, .5]), 7500, mat, .9, .16); wv = np.array([1, 0, 0]); scrunchie(P[3], 1.15, .62, LILAC, P[6] - P[2])
    elif k == 'braids':
        for s in (-1, 1): braid(R, spline([(s * 7.6, 9.0, -5.0), (s * 8.8, 7.6, -8.5), (s * 9.6, 4.6, -12.6), (s * 9.9, 1.3, -16.5), (s * 9.5, -1.0, -21.5)], 150), .92, 2200, mat, col)
    elif k == 'crown':
        Q = np.concatenate(K) if isinstance(K, list) else K.reshape(-1, 3); Q = Q[Q[:, 2] > -2]; c0 = np.array([0, 6.2, 3.0]); d0 = Q - c0; L = np.linalg.norm(d0, axis=1); U = d0 / L[:, None]; n = 13
        for i in range(n):
            a = (i / (n - 1) - .5) * 2.75; d = unit(np.array([[math.sin(a) * 1.0, -.62 + .10 * abs(a), .80 * math.cos(a) + .30]]))[0]; near = U @ d > .985; r = np.percentile(L[near], 95) if near.sum() > 20 else 10.5; p = c0 + d * (r + .15); f = d * .8 + np.array([0, -.75, 0])
            big = 1.75 if i % 2 == 0 else 1.35; [leaf(p - unit(f[None])[0] * .3, np.array([math.cos(a) * q, 0, -math.sin(a) * q]) + np.array([0, 0, .5 * (1 if j else -1)]), 2.4, f) for j, q in enumerate((1, -1))]; flower(p, big, FL[i % 5], R, f, petals=6 if i % 2 == 0 else 5)

def drape(bvh, zf, zs, zb, lift, n=160, a0=-np.pi, a1=np.pi, drop=None):
    """closed line around the neck: heights at the front / side / back"""
    out = []
    for a in np.linspace(a0, a1, n, endpoint=False):
        z = zs + (zf - zs) * max(0, math.cos(a)) ** 1.7 if abs(a) < 1.57 else np.interp(abs(a), [1.57, np.pi], [zs, zb]); d = np.array([math.sin(a), -math.cos(a), 0]); c = np.array([0, 8.2, z]); h = bvh.ray_cast(Vector(c + d * 30), Vector(-d)); out.append(np.array(h[0]) + np.array(h[1]) * lift if h[0] is not None else c + d * 6)
    P = np.array(out); k = np.array([1, 2, 3, 2, 1]) / 9
    if a1 - a0 > 6.2: P = np.stack([np.convolve(np.r_[P[-2:, i], P[:, i], P[:2, i]], k, 'valid') for i in range(3)], 1)
    return P
def gold(c=GOLD): return principled('gold', c, .16, metal=1)
def pearl(): return principled('pearl', '#fbf3ea', .16, coat=.8, sheen=.3)
def chain(P, m, r=.075):
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[P, P[:1]], axis=0), axis=1))]; n = int(s[-1] / .30); Q = np.r_[P, P[:1]]
    for i in range(n):
        q = np.array([np.interp((i + o) * .30 + .01, s, Q[:, k]) for o in (0, .5) for k in range(3)]).reshape(2, 3); d = q[1] - q[0]
        if q[0][1] > 9: continue
        d /= np.linalg.norm(d); u = np.cross(d, [0, 1, 0]) if i % 2 else np.array([0, 1.0, 0]); u = u - d * (u @ d); u /= np.linalg.norm(u); w = np.linspace(0, 2 * np.pi, 14, endpoint=False); tube(q[0] + d[None] * (np.cos(w) * .21)[:, None] + u[None] * (np.sin(w) * .12)[:, None], .045, 6, 'lk', m, closed=True)
def drop(p, m, s=1.0, gem=None):
    a = np.linspace(0, 1, 24); r = np.sin(np.pi * a ** .62) ** .9 * .46 * s * (a > 0) + 1e-3; w = np.linspace(0, 2 * np.pi, 28, endpoint=False); G = np.stack([np.cos(w)[:, None] * r, np.sin(w)[:, None] * r * .55, np.broadcast_to(-a * 1.35 * s, (28, 24))], -1) + p; grid_mesh('dr', G, gem or m, True); w = np.linspace(0, 2 * np.pi, 16, endpoint=False); tube(np.stack([np.cos(w) * .16, w * 0, np.sin(w) * .16], 1) + p + np.array([0, 0, .1]), .05, 6, 'rg', m, closed=True)
def star3(c, r, m, d=.35):
    S = np.array([[[math.sin(k * math.pi / 5) * (r if k % 2 == 0 else r * .5) * q, -h, math.cos(k * math.pi / 5) * (r if k % 2 == 0 else r * .5) * q] for k in range(10)] for q, h in ((1.0, 0), (.85, d * r * .7), (.45, d * r), (.02, d * r * 1.06))]) + np.array(c); grid_mesh('star', S, m, False, True, 2)
def acc(k, R, bvh):
    g = gold(); front = lambda P: P[np.argmin(np.abs(P[:, 0]) + (P[:, 1] > 6) * 99)]
    if k == 'pearls':
        P = drape(bvh, -16.9, -13.9, -12.0, .42, 400); m = pearl(); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        for q in np.arange(0, s[-1], .82): p = np.array([np.interp(q, s, P[:, i]) for i in range(3)]); (p[1] < 10) and ball(p, .43, m, nu=32, nv=18)
    if k == 'choker':
        P = drape(bvh, -13.0, -12.2, -11.4, .12); m = principled('velvet', '#3a2440', .8, sheen=1.0); v = np.linspace(-1, 1, 7); G = P[:, None] + np.array([0, 0, 1.0])[None, None] * (v * .55)[None, :, None] + unit(P - np.array([0, 8.2, 0]) * [1, 1, 0] - P * [0, 0, 1])[:, None] * (.10 * (1 - v ** 6))[None, :, None]; grid_mesh('ch', G, m, True); p = front(P) + np.array([0, -.35, -.55]); tube(np.stack([np.cos(np.linspace(0, 6.283, 16, endpoint=False)) * .2, np.zeros(16), np.sin(np.linspace(0, 6.283, 16, endpoint=False)) * .2], 1) + p, .05, 6, 'r', g, closed=True)
        t = np.linspace(0, 2 * np.pi, 60, endpoint=False); hx, hz = 16 * np.sin(t) ** 3, 13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t); G = np.stack([np.stack([hx * q, np.full(60, -h * 16), hz * q], 1) for q, h in ((1, -.10), (1.0, .05), (.86, .22), (.5, .34), (.02, .38))]) * .062 + p + np.array([0, 0, -.95]); grid_mesh('hrt', G, principled('hr', '#f0487f', .12, coat=1), False, True, 1)
    if k in ('pendant', 'layers'):
        P = drape(bvh, -18.4, -13.6, -11.8, .12, 300); chain(P, g); drop(front(P) + np.array([0, -.25, -.12]), g, 1.15)
        if k == 'layers': Q = drape(bvh, -15.4, -13.2, -11.6, .12, 300); chain(Q, g); Q = drape(bvh, -22.2, -14.2, -12.0, .15, 340); chain(Q, g); drop(front(Q) + np.array([0, -.25, -.12]), g, 1.4, principled('gem', '#e8527f', .06, coat=1))
    if k == 'scarf':
        P = drape(bvh, -14.0, -12.6, -11.6, .55, 220); a = np.linspace(-np.pi, np.pi, 220, endpoint=False); w = np.linspace(0, 2 * np.pi, 40, endpoint=False); rd = unit((P - np.array([0, 8.2, 0])) * [1, 1, 0]); pl = 1 + .10 * np.sin(w * 6 + np.sin(a * 3)[:, None] * 1.6) + .05 * np.sin(w * 11 - a[:, None] * 4)
        G = P[:, None] + rd[:, None] * (np.cos(w) * .75 * pl)[..., None] + np.array([0, 0, 1.0]) * (np.sin(w) * 1.55 * pl)[..., None]; m = scarfmat(); grid_mesh('scf', G, m, True, True, 1); s = 1; j = np.argmin(np.abs(a - .62)); p = P[j] + rd[j] * .9
        ball(p, 1.05, m, squash=(1, .8, .95))
        for q, (dx, dz) in enumerate(((1.4, -5.6), (3.6, -4.4))):
            c = spline([p, p + [dx * .4, -.9, dz * .4], p + [dx, -.9, dz]], 30); y = np.linspace(-1, 1, 15); T = np.linspace(0, 1, 30); wd = .35 + 1.25 * T ** .8; side = unit(np.array([[-dz, 0, dx]]))[0]; grid_mesh('tail', c[:, None] + side * (wd[:, None] * y)[..., None] + np.array([0, -1, 0]) * (.28 * np.sin(y * 7 + q)[None] * (1 - .4 * T[:, None]))[..., None], m, subdiv=1)
    # sprites: drawn around the origin, hung on the ear lobe / hair in the game
    if k == 'hoops': w = np.linspace(0, 2 * np.pi, 70, endpoint=False); tube(np.stack([np.sin(w) * 1.05, np.cos(w) * .25, np.cos(w) * 1.25 - 1.25], 1), .14, 16, 'hp', g, closed=True)
    if k == 'stars': star3((0, 0, -.45), .95, g); 
    if k == 'studs': 
        d = principled('dia', '#eaf6ff', .02, coat=1, metal=.65); ball((0, 0, -.1), .40, d, nu=9, nv=7, squash=(1, .7, 1)); tube(np.stack([np.cos(np.linspace(0, 6.283, 24, endpoint=False)) * .42, np.zeros(24), np.sin(np.linspace(0, 6.283, 24, endpoint=False)) * .42 - .1], 1), .07, 8, 'st', g, closed=True)
    if k == 'drops': ball((0, 0, -.1), .17, g); tube(np.array([[0, 0, -.1], [0, 0, -.7], [0, 0, -1.15]]), .05, 8, 's', g); ball((0, 0, -1.65), .56, pearl())
    if k == 'flower': leaf((0, .3, 0), (-1, 0, -.4), 3.0, (0, -1, .1)); leaf((0, .3, 0), (.7, 0, -1), 2.8, (0, -1, .1)); flower((0, 0, 0), 2.0, '#ff8fb1', R); flower((2.0, .1, -1.9), 1.25, '#fff6f8', R); flower((-1.7, .1, 1.7), 1.05, '#ffd0dd', R)
def scarfmat():
    m, n, out = H.material('scarf'); t = n('ShaderNodeTexCoord').outputs['Object']; v = n('ShaderNodeTexVoronoi', {'Vector': t, 'Scale': 1.05, 'Randomness': .15}, feature='F1').outputs['Distance']; b = n.mix(n.ramp(v, [(.17, 1), (.20, 0)]), H.lin('#ec6485'), (1, 1, 1))
    p = n('ShaderNodeBsdfPrincipled', {'Base Color': b, 'Roughness': .32, 'Sheen Weight': .4}); n.nt.links.new(p.outputs[0], out.inputs[0]); return m
