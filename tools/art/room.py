# the salon behind the client: python -I room.py <width> <spp> -> spr/bg/room.webp (lens blur added afterwards)
import sys, math, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import spr as Q, bpy, numpy as np, cv2, head as H, render as RD, props2 as P2
from props import principled, ball, tube, grid_mesh
from mathutils import Matrix, Vector
from PIL import Image
W, spp = int(sys.argv[1]), int(sys.argv[2]); H.reset(); R = np.random.default_rng(4); L = Q.lathe; box = Q.rbox
V = lambda f, at, s=1.0, rz=0: place(f, at, s, rz)
def place(f, at, s, rz):
    a = set(bpy.data.objects); f(); bpy.context.view_layer.update()
    for o in set(bpy.data.objects) - a: o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Scale(s, 4) @ o.matrix_world
wall = principled('wall', '#f7d6da', .8); trim = principled('trim', '#fff4ee', .5); wood = Q.wood(); gd = Q.gold(); wh = principled('w', '#fffaf6', .4, coat=.3)
box(420, 2, 260, wall, .1, (0, 40, 40)); box(420, 90, 2, wood, .1, (0, 0, -62))
for i in range(-6, 7): # wainscot panels
    x = i * 31; box(27, 1.2, 42, trim, .5, (x, 38.6, -36)); box(22, 1.2, 37, wall, .5, (x, 38.0, -36))
box(420, 3, 3, trim, .6, (0, 38, -12))
# round mirror with bulbs, right behind her head
a = np.linspace(0, 2 * np.pi, 90, endpoint=False); rm, cz = 37, 22; tube(np.stack([np.cos(a) * rm, a * 0 + 37, cz + np.sin(a) * rm], 1), 2.4, 14, 'frame', gd, closed=True)
ball((0, 38.4, cz), rm, principled('mir', '#efe3ee', .10, metal=1), squash=(1, .03, 1), nu=96, nv=48); bulb = principled('bulb', '#fff1d6', .3, emis=1); m = bulb.node_tree; p = [n for n in m.nodes if n.type == 'BSDF_PRINCIPLED'][0]; p.inputs['Emission Color'].default_value = (1, .80, .52, 1); p.inputs['Emission Strength'].default_value = 9
for k in range(16): t = k * math.pi / 8 + .196; ball((math.cos(t) * (rm + 6.4), 35.5, cz + math.sin(t) * (rm + 6.4)), 2.5, bulb, nu=20, nv=12)
tube(np.stack([np.cos(a) * (rm + 6.4), a * 0 + 38, cz + np.sin(a) * (rm + 6.4)], 1), 1.5, 10, 'ring', wh, closed=True)
# shelves with products on both sides
IT = Q.ITEMS
def shelf(x, z, w, things):
    box(w, 13, 1.6, wood, .3, (x, 32, z)); [box(.8, 11, 3, gd, .2, (x + s * w * .38, 33, z - 1.8)) for s in (-1, 1)]; n = len(things)
    for i, (k, s) in enumerate(things): place(IT[k] if isinstance(k, str) else k, (x + (i - (n - 1) / 2) * w / n, 29.5, z + .8), s, 0)
towel = lambda c: (lambda: [L([(0, 0 + i * 3.1), (4.6, 0 + i * 3.1), (4.9, 1.5 + i * 3.1), (4.6, 3 + i * 3.1), (0, 3 + i * 3.1)], principled('tw' + str(i) + c, c, .9, sheen=.5), .8, sq=(1.25, .9)) for i in range(3)])
def plant():
    L([(0, 0), (3.2, 0), (4.2, 6), (3.9, 6.2), (3.7, 5.6), (0, 5.4)], wh, .4); g = ['#5fae6b', '#7cc27a', '#4c9a63']
    for i in range(46): t = R.random() * 6.283; u = .25 + R.random() * .9; P2.leaf((math.cos(t) * .8, math.sin(t) * .8, 5.6 + R.random() * 3), (math.cos(t) * u, math.sin(t) * u, 1.25 - u * .7), 7.5 + 5 * R.random(), (math.cos(t) * .4, -1, .5), g[i % 3])
def candle(): L([(0, 0), (2.2, 0), (2.2, 4.6), (1.9, 4.6), (1.9, 4.0), (0, 4.0)], principled('cd', '#fbe3d2', .4, sss=.5), .15); ball((0, 0, 5.3), .55, bulb, squash=(.6, .6, 1.4), nu=14, nv=10)
shelf(-84, 38, 44, [('pump', 1.45), ('jar', 1.5), ('tube', 1.35), ('spray', 1.4)]); shelf(-84, 4, 44, [(towel('#fbb8cc'), 1.05), ('mascara', 1.3), (plant, .95)])
shelf(84, 38, 44, [(plant, .9), ('palette', 1.5), ('pump', 1.35)]); shelf(84, 4, 44, [('jar', 1.6), (candle, 1.3), ('spray', 1.4), (towel('#cdb6ee'), .95)])
# tall plant on the floor and garland of lights
place(plant, (-126, 20, -60), 4.4, 0); place(plant, (128, 18, -60), 4.0, 1)
s = np.linspace(-1, 1, 60); [tube(np.stack([c + s * 62, s * 0 + 37, 88 - 12 * (1 - s ** 2)], 1), .25, 6, 'wire', gd) for c in (-124, 0, 124)]
for c in (-124, 0, 124):
    for q in np.linspace(-.93, .93, 13): ball((c + q * 62, 36, 87 - 12 * (1 - q * q)), 1.0, bulb, nu=12, nv=8)
RD.light('win', (-190, -60, 120), (0, 40, 10), (90, 120), 330000, (1, .95, .90)); RD.light('fill', (160, -140, 60), (0, 40, 0), (140, 120), 230000, (.94, .92, 1)); w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = (1, .9, .93, 1); bg.inputs[1].default_value = .35; out = w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(bg.outputs[0], out.inputs[0])
RD.settings(spp, .1); sc = bpy.context.scene; cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); sc.collection.objects.link(o); sc.camera = o; o.location = (0, -330, 12); o.rotation_euler = (math.pi / 2, 0, 0); cam.sensor_width = 36; cam.lens = 36 * 362 / 250; cam.clip_end = 2000; sc.render.resolution_x, sc.render.resolution_y = W, int(W * .625)
f = 'spr/_room.png'; sc.render.filepath = os.path.abspath(f); bpy.ops.render.render(write_still=True)
