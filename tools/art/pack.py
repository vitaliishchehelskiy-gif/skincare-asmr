# turns the renders in prod/ and prod_s/ (and sprites in spr/) into the game's art/ folder and js/heads.js
import sys, os, json, glob; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
from PIL import Image
from cast import CAST
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); OX, OY = 80, 60; S = 1.5; VER = sys.argv[1] if len(sys.argv) > 1 else '15'
art = R + '/art'; os.makedirs(art, exist_ok=True)
E, M = (115, 285, 370, 170), (125, 428, 350, 226); AT = dict(closed=(0, 0), happy=(0, 340))
def copy(src, dst):
    b = open(src, 'rb').read(); p = '%s/%s' % (art, dst)
    if not os.path.exists(p) or open(p, 'rb').read() != b: open(p, 'wb').write(b)
def collar(src, dst): # the inside of a collar renders black (the skin is held out): make it the cloth in shade
    a = np.array(Image.open(src).convert('RGBA')).astype(np.float32); al = a[..., 3]; c = np.median(a[al > 250][:, :3], 0); w = np.clip((62 - a[..., :3].max(2)) / 34, 0, 1) * (np.arange(a.shape[0])[:, None] < 150) * (al > 0)
    n_, lab, st, _ = cv2.connectedComponentsWithStats((al < 200).astype(np.uint8)); hole = np.isin(lab, [i for i in range(1, n_) if st[i, 4] < 900 and st[i, 0] > 0 and st[i, 1] > 0 and st[i, 0] + st[i, 2] < a.shape[1] and st[i, 1] + st[i, 3] < a.shape[0]]) # pin-holes
    if hole.any(): k = cv2.dilate(hole.astype(np.uint8), np.ones((9, 9), np.uint8)); a[..., :3] = cv2.inpaint(a[..., :3].clip(0, 255).astype(np.uint8), k, 5, cv2.INPAINT_TELEA); a[..., 3] = np.where(k > 0, np.where(hole, 255, np.maximum(al, 255 * (al > 200))), al)
    a[..., :3] += w[..., None] * (c * .46 - a[..., :3]) * 1.0; b = Image.fromarray(a.clip(0, 255).astype(np.uint8)); b.save('%s/%s' % (art, dst), 'WEBP', quality=86, method=6, alpha_quality=92); return b
def unhole(src, J, dst): # the eyeballs were not hidden in the hair pass: cut them out
    p = '%s/%s' % (art, dst)
    if os.path.exists(p) and os.path.getmtime(p) > os.path.getmtime(src): return
    a = np.array(Image.open(src).convert('RGBA'))
    for x, y in J['iris']: cv2.ellipse(a, (int((x + 180) * S), int((y + 80) * S)), (int(46 * S), int(24 * S)), 0, 0, 360, (0, 0, 0, 0), -1)
    Image.fromarray(a).save(p, 'WEBP', quality=88, method=6, alpha_quality=92)
num = lambda v: int(round(v)) if abs(v - round(v)) < .26 else round(v * 2) / 2
def sh(p): return [num(p[0] + OX), num(p[1] + OY)]
def poly(p, eps=.9): q = cv2.approxPolyDP(np.array(p, np.float32).reshape(-1, 1, 2), eps, True)[:, 0]; return [v for a in q.tolist() for v in sh(a)]
flat = lambda p: [v for a in p for v in sh(a)]
def brow(J):
    """the face outline without the bare skin of the parting: thin parts above the brows are cut away"""
    m = np.zeros((1100, 900), np.uint8); cv2.fillPoly(m, [np.round(np.array(J['face'][0]) + [150, 150]).astype(np.int32)], 255)
    o = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (151, 151))); y = int(min(q[1] for b in J['brows'] for q in b) + 150 - 6); m[:y] = o[:y]
    return max(cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=cv2.contourArea)[:, 0] - 150.0
def marks(J): return dict(face=poly(brow(J)), lips=poly(J['lips'][0], .5), body=[poly(p, 1.2) for p in J['body'][:2]], eyes=[dict(up=flat(e['up']), lo=flat(e['lo'])) for e in J['eyes']], closed=[flat(e['up']) for e in J['closed']], lids=[poly(p, .5) for p in J['lids']], lobes=[sh(p) for p in J['lobes']], nose=sh(J['nose']), cheeks=[sh(p) for p in J['cheeks']], brows=[flat(p) for p in J['brows']], iris=[sh(p) for p in J['iris']])
hexc = lambda c: '#%02x%02x%02x' % tuple(int(round(float(v))) for v in c)
def med(a, mask): q = a[mask > 0][:, :3]; return np.median(q, 0) if len(q) else np.array([128, 100, 90.])
H, SP = {}, {}
for n, c in CAST.items():
    f = 'prod/%s.webp' % n
    if not os.path.exists('prod/%s.json' % n): continue
    a = np.array(Image.open(f).convert('RGBA')); J = json.load(open('prod/%s.json' % n)); T = lambda p: np.round((np.array(p) + [180, 80]) * S).astype(np.int32)
    m = np.zeros(a.shape[:2], np.uint8); [cv2.circle(m, tuple(int(v) for v in T([q])[0]), int(26 * S), 255, -1) for q in ([J['cheeks'][0][0] + 8, J['cheeks'][0][1] + 24], [300, 275])]; skin = med(a.astype(float), m)
    m[:] = 0; cv2.fillPoly(m, [T(J['lips'][0])], 255); lips = med(a.astype(float), m); salon = not c.get('band')
    ys, xs = np.where(a[..., 3] > 90); top = ys.min() / S - 80; u = a[:int((720 + 80) * S)]; ys2, xs2 = np.where(u[..., 3] > 90)
    if salon: xw = (xs2.min() / S - 180, xs2.max() / S - 180)
    d = dict(band=c.get('band') or 0, skin=hexc(skin), lips=hexc(lips), top=num(top + OY), n=marks(J)); copy(f, n + '.webp'); copy('prod/%s_x.webp' % n, n + '_x.webp')
    hf = 'prod/%s_hair.webp' % n
    if salon and os.path.exists('prod/%s_hair.json' % n):
        h = np.array(Image.open(hf).convert('RGBA')).astype(float); lum = h[..., :3].mean(2); ok = h[..., 3] > 250; t = np.percentile(lum[ok], [35, 80]); d['hair'] = hexc(med(h, (ok & (lum > t[0]) & (lum < t[1])).astype(np.uint8))); d['hairPoly'] = [poly(p, 2) for p in json.load(open('prod/%s_hair.json' % n))[:5]]; unhole(hf, J, n + '_hair.webp')
        ys, xs = np.where(h[..., 3] > 120); d['hw'] = [num(np.percentile(xs, .4) / S - 180 + OX), num(np.percentile(xs, 99.6) / S - 180 + OX), num(ys.max() / S - 80 + OY)]
    elif not salon:   # hair colour for the stray brow hairs
        m[:] = 0; [cv2.polylines(m, [T(b)], False, 255, 4) for b in J['brows']]; d['hair'] = hexc(med(a.astype(float), m))
    if salon and os.path.exists('prod/%s_up.json' % n): d['up'] = marks(json.load(open('prod/%s_up.json' % n))); copy('prod/%s_up.webp' % n, n + '_up.webp'); copy('prod/%s_up_x.webp' % n, n + '_up_x.webp')
    if salon and os.path.exists('prod/%s_dos.json' % n):
        d['dos'] = {k: [num(v[0] + OX), num(v[1] + OY), v[2], v[3]] for k, v in json.load(open('prod/%s_dos.json' % n)).items()}; [copy('prod/%s_%s.webp' % (n, k), '%s_%s.webp' % (n, k)) for k in d['dos']]
    H[n] = d
    # menu thumbnail: calm face and smile side by side
    b = Image.fromarray(a); x = Image.open('prod/%s_x.webp' % n).convert('RGBA'); R_ = lambda v: round(v * S); sm = b.copy(); q = x.crop((R_(0), R_(340), R_(350), R_(566))); sm.alpha_composite(q, (R_(125 + 180), R_(428 + 80)))
    w = 520 if not salon else 640; w = max(w, 0); h_ = w * 1.18; y0 = max(-80, top - 14); y0 = min(y0, 700 - h_ + 40) if h_ < 720 else y0; bx = tuple(R_(v) for v in (300 - w / 2 + 180, y0 + 80, 300 + w / 2 + 180, y0 + h_ + 80)); t = Image.new('RGBA', (480, 283)); [t.paste(i.crop(bx).resize((240, 283), Image.LANCZOS), (k * 240, 0)) for k, i in enumerate((b, sm))]; t.save('%s/t_%s.webp' % (art, n), 'WEBP', quality=84, method=6)
# clothes: full overlay + one sheet of small pictures; jewellery: one sheet
def sheet(items, name, width, pad=4, q=86):
    """shelf-pack (key, image) into art/<name>.webp -> {key: [sx, sy, sw, sh]}"""
    o = {}; x = y = rowh = 0; pos = []
    for k, im in sorted(items, key=lambda t: -t[1].height):
        if x + im.width > width: x, y, rowh = 0, y + rowh + pad, 0
        pos.append((k, im, x, y)); o[k] = [x, y, im.width, im.height]; x += im.width + pad; rowh = max(rowh, im.height)
    s = Image.new('RGBA', (width, y + rowh)); [s.paste(im, (a, b)) for k, im, a, b in pos]; s.save('%s/%s.webp' % (art, name), 'WEBP', quality=q, method=6, alpha_quality=92); return o
mini, acc, tops, accs = [], [], {}, {}
for j in sorted(glob.glob('prod_s/*.json')):
    k = os.path.basename(j)[:-5]; b = json.load(open(j)); im = Image.open(j[:-5] + '.webp').convert('RGBA') if k.startswith('acc_') else collar(j[:-5] + '.webp', 'top_%s.webp' % k)
    if k.startswith('acc_'):
        k = k[4:]; loose = k in ('hoops', 'stars', 'studs', 'drops', 'flower'); accs[k] = [round(b[0] - 300, 1), round(b[1] - 372.9, 1), b[2], b[3], 1] if loose else [num(b[0] + OX), num(b[1] + OY), b[2], b[3], 0]; acc.append((k, im))
    else:
        tops[k] = [num(b[0] + OX), num(b[1] + OY), b[2], b[3]]; r = 200 / im.width; mini.append((k, im.resize((200, round(im.height * r)), Image.LANCZOS)))
A = dict(v=VER, S=S, heads=H, tops=tops, acc=accs)
if mini: A['mini'] = sheet(mini, 'mini', 820)
if acc: A['accAt'] = sheet(acc, 'acc', 1000)
sprs = {}
for name in ('tools', 'items'):
    it = [(os.path.basename(f)[:-5], Image.open(f).convert('RGBA')) for f in sorted(glob.glob('spr/%s/*.webp' % name))]
    if it: A[name] = {k: v + json.load(open('spr/%s/%s.json' % (name, k))) for k, v in sheet(it, name, 1400).items()}
for f in glob.glob('spr/bg/*.webp') + glob.glob('spr/bg/*.jpg'): copy(f, os.path.basename(f))
if os.path.exists(art + '/room.webp'): A['room'] = 1
if os.path.exists('spr/bg/bg.json'): A['bg'] = json.load(open('spr/bg/bg.json'))
js = '// Generated by the art pipeline (see README): where things are on every rendered portrait, in texture units.\nwindow.SA = window.SA || {};\nSA.ART = ' + json.dumps(A, separators=(',', ':')).replace('},"', '},\n"') + ';\n'
open(R + '/js/heads.js', 'w').write(js); print(len(H), 'heads', len(tops), 'tops', len(js) // 1024, 'KB js', sum(os.path.getsize(f) for f in glob.glob(art + '/*')) // 1024, 'KB art')
