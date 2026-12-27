# MakeHuman (CC0) base mesh + morph targets -> numpy. Units: cm, Blender axes (x right, y back, z up), eyes at z=0.
import numpy as np, gzip, os
D = os.path.join(os.path.abspath(os.environ.get('ANNY_DATA', 'anny/data')), '')  # the data folder of the PyPI wheel anny 0.6.2
M = D + 'mpfb2/'
_c = {}
def base():
    if 'b' in _c: return _c['b']
    V, VT, F, g = [], [], [], None
    for l in open(M + '3dobjs/base.obj'):
        if l.startswith('v '): V.append(tuple(map(float, l.split()[1:4])))
        elif l.startswith('vt '): VT.append(tuple(map(float, l.split()[1:3])))
        elif l.startswith('g '): g = l.split()[1]
        elif l.startswith('f '):
            q = [t.split('/') for t in l.split()[1:]]
            F.append((g, [int(t[0]) - 1 for t in q], [int(t[1]) - 1 for t in q]))
    _c['b'] = (np.array(V), np.array(VT), F); return _c['b']
def target(path):
    if path in _c: return _c[path]
    op = gzip.open if path.endswith('.gz') else open
    I, X = [], []
    with op(path, 'rt') as f:
        for l in f:
            l = l.split('#')[0].split()
            if len(l) == 4: I.append(int(l[0])); X.append([float(t) for t in l[1:]])
    _c[path] = (np.array(I, int), np.array(X, float).reshape(-1, 3)); return _c[path]
def mpfb(name): return M + 'targets/' + name + '.target.gz'
def unit(name): return D + 'faceunits01/targets/faceunits/' + name + '.target'
def shape(macro, feats, units):
    """macro: {'asian':..,'caucasian':..,'african':..}, feats {target:weight}, units {faceunit:weight}"""
    V = base()[0].copy()
    def add(p, w):
        if not w: return
        i, x = target(p); V[i] += x * w
    s = sum(macro.values())
    for r, w in macro.items(): add(mpfb('macrodetails/%s-female-young' % r), w / s)
    add(mpfb('macrodetails/universal-female-young-averagemuscle-averageweight'), 1)
    for k, w in feats.items():
        if '*' in k: # l-/r- pairs
            add(mpfb(k.replace('*', 'l')), w); add(mpfb(k.replace('*', 'r')), w)
        else: add(mpfb(k), w)
    for k, w in units.items():
        if '*' in k: add(unit(k.replace('*', 'Left')), w); add(unit(k.replace('*', 'Right')), w)
        else: add(unit(k), w)
    return V
def to_cm(V, ref=None):
    """scale/translate so the eyes sit at z=0 and eye-chin is 11 cm; ref = (origin, scale) reused between expressions"""
    P = np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1) * 10
    if ref is None:
        e = (P[14598:14670].mean(0) + P[14670:14742].mean(0)) / 2
        body = P[:13380]; m = (np.abs(body[:, 0]) < 1.2) & (body[:, 2] < e[2] - 8) & (body[:, 2] > e[2] - 14) & (body[:, 1] < e[1] + 1)
        q = body[m]; chin = q[np.argmin(q[:, 1] + 0.55 * (q[:, 2] - e[2]))] # frontmost-lowest point
        ref = (np.array([0, e[1], e[2]]), 11.0 / (e[2] - chin[2]))
    return (P - ref[0]) * ref[1], ref
