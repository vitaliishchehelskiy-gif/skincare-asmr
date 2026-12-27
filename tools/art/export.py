# production export of one head: export.py <name> <outdir> [parts]
import sys, os, json, time, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np, render as RR, mh, head as H, hair as HR
from render import FW, FH, FX, FY, PXCM, EYE_Y, build, studio, camera, settings, lashgrid
from cast import CAST
import cv2
S = float(os.environ.get('SCALE', 1.5)); SPP = int(os.environ.get('SPP', 16)); EXP = .0
E, M = (115, 285, 370, 170), (125, 428, 350, 226)   # eye and mouth patches (x, y, w, h) in texture px
L_ = (185, 480, 230, 130)   # lip masks
AT = dict(closed=(0, 0), half=(370, 0), lidO=(0, 170), lidC=(370, 170), happy=(0, 340), wince=(350, 340), lipN=(0, 566), lipH=(230, 566), lipW=(460, 566)); AW, AH = 740, 696
UNITS = dict(closed={'eyeBlink*': 1.0}, half={'eyeBlink*': .52}, happy={'mouthSmile*': .80, 'cheekSquint*': .35, 'mouthDimple*': .15, 'browInnerUp': .22}, wince={'mouthSmile*': 0, 'mouthFrown*': .38, 'mouthStretch*': .25, 'mouthPress*': .35, 'mouthShrugLower': .2})
tmp = os.environ.get('TMPDIR', '/tmp') + '/exp%d.png' % os.getpid()
t0 = time.time(); say = lambda *a: print('%6.1f' % (time.time() - t0), *a, flush=True)

def shoot(box=None, spp=SPP, raw=False):
    """render a texture-px box (or the whole frame) -> float RGBA array"""
    settings(spp, EXP); sc = bpy.context.scene; r = sc.render; r.resolution_x, r.resolution_y = int(FW * S), int(FH * S)
    if raw: sc.view_settings.view_transform = 'Raw'; sc.view_settings.exposure = 0; sc.cycles.use_denoising = False
    r.use_border = r.use_crop_to_border = bool(box)
    if box: x, y, w, h = box; r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = (x + FX) / FW, (x + w + FX) / FW, 1 - (y + h + FY) / FH, 1 - (y + FY) / FH
    r.filepath = tmp; bpy.ops.render.render(write_still=True); a = cv2.imread(tmp, cv2.IMREAD_UNCHANGED).astype(np.float32); a = a[..., [2, 1, 0, 3]]
    if box: a = cv2.resize(a, (round(w * S), round(h * S)), interpolation=cv2.INTER_LINEAR) if a.shape[1::-1] != (round(w * S), round(h * S)) else a
    return a
def soften(a):
    """thin hairs at the outline come out dithered: smooth only the half-transparent rim"""
    al = a[..., 3:] / 255; p = np.concatenate([a[..., :3] * al, a[..., 3:]], 2); b = cv2.GaussianBlur(p, (0, 0), .62 * S); w = np.clip((250 - cv2.GaussianBlur(a[..., 3], (0, 0), 1.0 * S)) / 60, 0, 1)[..., None]; q = p * (1 - w) + b * w; q[..., :3] /= np.maximum(q[..., 3:] / 255, 1e-3); return np.clip(q, 0, 255)
def save(path, a, q=84):
    from PIL import Image; Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=q, method=6, alpha_quality=90)
def px(P): P = np.atleast_2d(P); k = PXCM * 148 / (150 + P[:, 1]); zc = (EYE_Y + FY - FH / 2) / PXCM; return np.stack([300 + P[:, 0] * k, FH / 2 - FY - (P[:, 2] - zc) * k], 1)
R1 = lambda a: [[round(float(x), 1) for x in p] for p in a]
def feather(a, m=24):
    h, w = a.shape[:2]; m = m * S; fx = np.clip(np.minimum(np.arange(w) + .5, w - np.arange(w) - .5) / m, 0, 1); fy = np.clip(np.minimum(np.arange(h) + .5, h - np.arange(h) - .5) / m, 0, 1); f = HR.smooth(0, 1, fx)[None] * HR.smooth(0, 1, fy)[:, None]; a = a.copy(); a[..., 3] *= f; return a
def put(atlas, key, a):
    x, y = (round(v * S) for v in AT[key]); atlas[y:y + a.shape[0], x:x + a.shape[1]] = a

def masks(P):
    """flat id materials: R lips, G face, B lids, everything else black"""
    m, n, out = H.material('mask'); uv = n('ShaderNodeUVMap', uv_map='uv').outputs[0]
    tex = lambda k: n('ShaderNodeTexImage', {'Vector': uv}, image=bpy.data.images['mpfb_%s.jpg' % k], interpolation='Cubic').outputs[0]
    c = n('ShaderNodeCombineColor', {0: n.ramp(tex('lips'), [(.25, 0), (.8, 1)]), 1: n.attr('faceid').outputs['Fac'], 2: 1.0}).outputs[0]
    e = n('ShaderNodeEmission', {'Color': c}); n.nt.links.new(e.outputs[0], out.inputs[0]); k, n2, o2 = H.material('black'); e = n2('ShaderNodeEmission', {'Color': (0, 0, 0, 1)}); k.node_tree.links.new(e.outputs[0], o2.inputs[0])
    me = bpy.data.objects['skin'].data; a = me.attributes.new('faceid', 'FLOAT', 'POINT'); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    f = HR.smooth(-.25, .25, co[:, 2] - (-11.5 + 1.02 * np.maximum(0, co[:, 1] + 1.4))) * (co[:, 1] < 5.4); a.data.foreach_set('value', f.astype(np.float32))
    for o in bpy.data.objects:
        if o.type in ('MESH', 'CURVES') and not o.name.startswith('cornea'): o.data.materials.clear(); o.data.materials.append(m if o.name == 'skin' else k)
        if o.name.startswith(('garment', 'wrapf', 'lashes', 'brows')): o.hide_render = True
        elif o.name.startswith('cornea') or o.name.startswith('lashes'): o.hide_render = True
    if 'lashes' in bpy.data.objects: bpy.data.objects['lashes'].hide_render = True
    bpy.context.scene.world.node_tree.nodes['Background'].inputs[1].default_value = 0
def poly(mask, x0=0, y0=0, eps=.8, amin=60, k=S):
    m = (mask > 127).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return [R1(cv2.approxPolyDP(c, eps * k, True)[:, 0] / k + [x0, y0]) for c in sorted(cs, key=cv2.contourArea, reverse=True) if cv2.contourArea(c) > amin * k * k]
def white(ch): a = np.full((*ch.shape, 4), 255, np.float32); a[..., 3] = ch; return a
def rims(P):
    o = []
    for s in 'rl':
        g = {u: lashgrid(P, 'helper-%s-eyelashes-%s' % (s, u)) for u in '21'}; q = {u: px(P[G[:, 0]] * .5 + P[G[:, 1]] * .5) for u, G in g.items()}; q = {u: a[np.argsort(a[:, 0])] for u, a in q.items()}; o.append(dict(up=R1(q['2']), lo=R1(q['1'])))
    return sorted(o, key=lambda e: e['up'][0][0])

def lidmask(rim, brows, open_):
    """soft eyeshadow area between the lash line and the crease; returns (image, outlines)"""
    w, h = round(E[2] * S), round(E[3] * S); A = np.zeros((h, w), np.float32); out = []; T = lambda p: ((np.array(p) - E[:2]) * S * 8).astype(np.int32); eye = np.zeros((h, w), np.uint8)
    for r, b in zip(rim, brows):
        u = np.array(r['up']); b = np.array(b); b = b[np.argsort(b[:, 0])]; cx = u[:, 0].mean(); s = 1 if cx > 300 else -1; o = u[-1 if s > 0 else 0]; x = np.linspace(u[0, 0] - (9 if s < 0 else 2), u[-1, 0] + (9 if s > 0 else 2), 24)
        lo = np.interp(x, u[:, 0], u[:, 1]); lo = lo + np.where((x - o[0]) * s > 0, -(np.abs(x - o[0]) * .45), 0); up = np.interp(x, b[:, 0], b[:, 1]); t = np.linspace(0, 1, 24); arch = np.sin(np.pi * np.clip(t if s > 0 else 1 - t, .0, 1)) ** .55; top = lo - (lo - up) * (.56 if open_ else .60) * arch
        P = np.concatenate([np.stack([x, lo], 1), np.stack([x, top], 1)[::-1]]); out.append(R1(P)); m = np.zeros((h, w), np.uint8); cv2.fillPoly(m, [T(P)], 255, cv2.LINE_AA, 3); A = np.maximum(A, m)
        if open_: cv2.fillPoly(eye, [T(np.concatenate([u, np.array(r['lo'])[::-1]]))], 255, cv2.LINE_AA, 3)
    A = cv2.GaussianBlur(A, (0, 0), 4.2 * S); A = np.clip(A * 1.25, 0, 255) * (1 - cv2.GaussianBlur(eye.astype(np.float32), (0, 0), .6 * S) / 255); return white(A), out

def scene(c, units, hair, band, top='wrap', **k): r = build(c, units, hair, band, top, **k); studio(); camera(scale=S); return r

def main(name, out, parts):
    c = dict(CAST[name]); band = c.get('band'); os.makedirs(out, exist_ok=True); f = lambda s: '%s/%s%s.webp' % (out, name, s)
    if 'base' in parts or 'up' in parts:
        for state in (['tied'] if band else ['loose', 'tied']):
            tag = '' if state == ('tied' if band else 'loose') else '_up'
            if tag and 'up' not in parts or not tag and 'base' not in parts: continue
            r = scene(c, {}, state, band); a = soften(shoot()); save(f(tag), a); say(name, state, 'main')
            at = np.zeros((round(AH * S), round(AW * S), 4), np.float32); L = {}
            P0 = r['P0']; masks(r['P']); m = shoot(None, 6, True); face = m[..., 1] * (m[..., 3] / 255); lip = m[..., 0] * m[..., 3] / 255; body = np.clip(m[..., 2] - m[..., 1], 0, 255); Y = np.arange(len(body)) / S - FY; body[(Y < px([0, 5, -12.2])[0, 1]) | (Y > px([0, -1, -21.4])[0, 1])] = 0; body = cv2.erode(body, np.ones((5, 5))); cut = lambda q, b: q[round((b[1] + FY) * S):round((b[1] + FY) * S) + round(b[3] * S), round((b[0] + FX) * S):round((b[0] + FX) * S) + round(b[2] * S)]
            put(at, 'lipN', white(cut(cv2.GaussianBlur(lip, (0, 0), .7 * S), L_)))
            sm = lambda q, r=5: cv2.GaussianBlur(cv2.morphologyEx(q, cv2.MORPH_CLOSE, np.ones((9, 9))), (0, 0), r * S); L['face'] = poly(np.minimum(sm(face), 255), -FX, -FY)[:1]; L['lips'] = poly(lip, -FX, -FY, .5)[:1]; L['eyes'] = rims(r['P']); L['body'] = poly(sm(body), -FX, -FY, 1.2, 400)
            sk = P0[:13380]; q = sk[(np.abs(sk[:, 0]) > 7.0) & (sk[:, 1] > 3.0) & (sk[:, 1] < 9.5) & (sk[:, 2] < 2) & (sk[:, 2] > -7)]; L['lobes'] = [R1(px(q[q[:, 0] * s > 0][np.argsort(q[q[:, 0] * s > 0][:, 2])[:6]].mean(0)))[0] for s in (-1, 1)]
            mid = sk[(np.abs(sk[:, 0]) < .5) & (sk[:, 1] < 2)]; no = mid[np.argmin(mid[:, 1] + 99 * (np.abs(mid[:, 2] + 4.2) > 2.2))]; L['nose'] = R1(px(no))[0]; L['cheeks'] = [R1(px([s * 4.9, -2, -3.4]))[0] for s in (-1, 1)]
            b = dict(x0=1.35, x1=6.0, z0=1.75, peak=2.55, tail=1.9, at=.66); b.update(c.get('brow', {})); b['z0'] = max(b['z0'], b['peak'] - .52); b['tail'] = max(b['tail'], b['peak'] - .55); X = np.array([0, b['at'] * .5, b['at'], 1.0]); cz = np.polyfit(X, [b['z0'], b['z0'] + (b['peak'] - b['z0']) * .62, b['peak'], b['tail']], 3); u = np.linspace(0, 1, 7)
            L['brows'] = [R1(px(np.stack([s * (b['x0'] + (b['x1'] - b['x0']) * u), u * 0 - 3.5, np.polyval(cz, u)], 1))) for s in (-1, 1)]; e = [P0[a:a + 72] for a in (14598, 14670)]; L['r'] = round(float(px([0, 0, 0])[0, 1] - px([0, 0, .55 * 1.0])[0, 1]), 1); L['iris'] = sorted(R1(np.concatenate([px((q.min(0) + q.max(0)) / 2 + [0, -1, 0]) for q in e])))
            for q in L['lobes']: q[0] += 5 if q[0] > 300 else -5; q[1] -= 4
            put(at, 'lidO', lidmask(L['eyes'], L['brows'], True)[0])
            for k in ('closed', 'half', 'happy', 'wince'):
                B = E if k in ('closed', 'half') else M; r = scene(c, UNITS[k], state, band); put(at, k, feather(shoot(B)))
                if k == 'half': continue
                if k == 'closed': L['closed'] = rims(r['P']); q, L['lids'] = lidmask(L['closed'], L['brows'], False); put(at, 'lidC', q); continue
                masks(r['P']); m = shoot(L_, 6, True); put(at, 'lipH' if k == 'happy' else 'lipW', white(cv2.GaussianBlur(m[..., 0], (0, 0), .7 * S)))
            save(f(tag + '_x'), at, 86); say(name, state, 'patches'); json.dump(L, open('%s/%s%s.json' % (out, name, tag), 'w'), separators=(',', ':'))
    if 'hair' in parts and not band:
        scene(c, {}, 'loose', None, None, only=1); a = soften(shoot()); save(f('_hair'), a, 80); json.dump(poly(a[..., 3], -FX, -FY, 1.0), open('%s/%s_hair.json' % (out, name), 'w')); say(name, 'hair')
    if 'dos' in parts and not band:
        J = {}
        for d, h in (('bun', 'tied'), ('spacebuns', 'tied'), ('pony', 'tied'), ('braids', 'tied'), ('crown', 'loose')):
            scene(c, {}, h, None, None, only='do', do=d); a = soften(shoot()); ys, xs = np.where(a[..., 3] > 6); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1; save(f('_' + d), a[y0:y1, x0:x1], 82); J[d] = [round(float(v), 2) for v in (x0 / S - FX, y0 / S - FY, (x1 - x0) / S, (y1 - y0) / S)]; say(name, d)
        json.dump(J, open('%s/%s_dos.json' % (out, name), 'w'))
def feather_y(a): h = a.shape[0]; m = 60 * S; a = a.copy(); a[..., 3] *= HR.smooth(0, 1, np.clip((h - np.arange(h) - .5) / m, 0, 1))[:, None]; return a
if __name__ == '__main__': main(sys.argv[1], sys.argv[2], (sys.argv[3] if len(sys.argv) > 3 else 'base,up,hair,dos').split(','))
