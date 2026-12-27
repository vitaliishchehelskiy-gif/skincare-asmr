# overlays shared by everyone: clothes and jewellery
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import export as X, numpy as np, json
from export import S, FX, FY
kind, out, col = sys.argv[1], sys.argv[2], sys.argv[3]; os.makedirs(out, exist_ok=True)
c = dict(X.CAST['mia'], topCol=col)
if kind.startswith('acc_'):
    k = kind[4:]; X.scene(c, {}, None, None, None, only=1, acc=k)
    if k in ('hoops', 'stars', 'studs', 'drops', 'flower'):
        import bpy; [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name in ('skin', 'eyel', 'eyer', 'corneal', 'cornear')]
else: X.scene(c, {}, None, None, kind, only=1)
a = X.soften(X.shoot())
if kind.startswith('acc_') is False or kind[4:] not in ('hoops', 'stars', 'studs', 'drops', 'flower'): a[:int((450 + FY) * S)] = 0  # the eyeballs are not held out: nothing here belongs above the chin
ys, xs = np.where(a[..., 3] > 6); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
X.save('%s/%s.webp' % (out, kind), a[y0:y1, x0:x1], 84); json.dump([round(float(v), 2) for v in (x0 / S - FX, y0 / S - FY, (x1 - x0) / S, (y1 - y0) / S)], open('%s/%s.json' % (out, kind), 'w')); X.say(kind, 'done')
