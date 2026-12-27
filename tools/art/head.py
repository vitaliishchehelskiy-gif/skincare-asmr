# Blender head builder: skin, eyes, lashes, brows. Used by render.py
import bpy, numpy as np, math, mh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

def lin(h):
    if isinstance(h, str): c = [int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]
    else: c = h
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

class N: # tiny node helper
    def __init__(s, nt): s.nt = nt
    def __call__(s, t, inputs=None, **kw):
        n = s.nt.nodes.new(t)
        for k, v in kw.items(): setattr(n, k, v)
        for k, v in (inputs or {}).items(): s.set(n, k, v)
        return n
    def set(s, n, k, v):
        i = n.inputs[k]
        if isinstance(v, bpy.types.NodeSocket): s.nt.links.new(v, i)
        else:
            if hasattr(i, 'default_value') and hasattr(i.default_value, '__len__') and hasattr(v, '__len__') and len(v) == 3 and len(i.default_value) == 4: v = (*v, 1)
            i.default_value = v
    def mix(s, f, a, b, mode='MIX'):
        n = s.nt.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = mode
        for idx, v in ((0, f), (6, a), (7, b)):
            i = n.inputs[idx]
            if isinstance(v, bpy.types.NodeSocket): s.nt.links.new(v, i)
            else: i.default_value = (*v, 1) if hasattr(v, '__len__') and len(v) == 3 else v
        return n.outputs[2]
    def math(s, op, a, b=0.0, c=None, clamp=False):
        n = s.nt.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate((a, b) if c is None else (a, b, c)):
            if isinstance(v, bpy.types.NodeSocket): s.nt.links.new(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[0]
    def ramp(s, f, stops, interp='LINEAR'):
        n = s.nt.nodes.new('ShaderNodeValToRGB'); n.color_ramp.interpolation = interp; e = n.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for el, (p, c) in zip(e, stops): el.position = p; el.color = (*c, 1) if hasattr(c, '__len__') else (c, c, c, 1)
        s.nt.links.new(f, n.inputs[0]); return n.outputs[0]
    def attr(s, name): n = s.nt.nodes.new('ShaderNodeAttribute'); n.attribute_name = name; return n

def material(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    o = nt.nodes.new('ShaderNodeOutputMaterial'); return m, N(nt), o

def mesh_object(name, verts, faces, mat=None, smooth=True, uvs=None, subdiv=0, attrs=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); 
    if uvs is not None:
        l = me.uv_layers.new(name='uv'); l.data.foreach_set('uv', np.asarray(uvs, np.float32).ravel())
    for k, v in (attrs or {}).items():
        a = me.attributes.new(k, 'FLOAT', 'POINT'); a.data.foreach_set('value', np.asarray(v, np.float32))
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if mat: me.materials.append(mat)
    if subdiv:
        s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = subdiv
    return o

def blob(P, c, r): # smooth falloff around a point, r = (rx, ry, rz)
    d = (((P - np.array(c)) / np.array(r)) ** 2).sum(1); return np.exp(-d * 1.2)

def body_mesh(P):
    """head + neck + shoulders part of the base mesh"""
    V, VT, F = mh.base()
    keep = P[:, 2] > -46
    fs, uv, old = [], [], {}
    def vid(i):
        if i not in old: old[i] = len(old)
        return old[i]
    for g, f, t in F:
        if g == 'body' and all(keep[i] for i in f):
            fs.append([vid(i) for i in f]); uv += [VT[k] for k in t]
    idx = np.array(sorted(old, key=old.get)); return idx, fs, uv

def skin_material(c):
    m, n, out = material('skin')
    img = {k: bpy.data.images.load(mh.M + 'textures/mpfb_%s.jpg' % k, check_existing=True) for k in ('lips', 'eyelids')}
    for i in img.values(): i.colorspace_settings.name = 'Non-Color'
    uv = n('ShaderNodeUVMap', uv_map='uv').outputs[0]
    lips = n('ShaderNodeTexImage', {'Vector': uv}, image=img['lips'], interpolation='Cubic').outputs[0]
    lids = n('ShaderNodeTexImage', {'Vector': uv}, image=img['eyelids'], interpolation='Cubic').outputs[0]
    obj = n('ShaderNodeTexCoord').outputs['Object']
    noise = lambda sc, det=4, rough=.55: n('ShaderNodeTexNoise', {'Vector': obj, 'Scale': sc, 'Detail': det, 'Roughness': rough}).outputs[0]
    base, shade = lin(c['skin']), lin(c['skinShade'])
    dark = sum(base) / 3 < .22
    red = lin(c.get('flush', '#d9705f' if not dark else '#8a3b2c'))
    col = n.mix(n.ramp(noise(.9, 5), [(.38, 0), (.66, .30)]), base, shade)                 # large mottling
    col = n.mix(n.ramp(noise(9, 4, .7), [(.45, 0), (.75, .16)]), col, shade)              # fine tone
    fl = n.math('MULTIPLY', n.attr('flush').outputs['Fac'], n.ramp(noise(3.2, 4), [(.3, .55), (.7, 1)]))
    col = n.mix(n.math('MULTIPLY', fl, c.get('flushAmt', .34 if not dark else .22)), col, red)
    ue = tuple(b * k for b, k in zip(shade, (.72, .62, .72)))
    col = n.mix(n.math('MULTIPLY', n.attr('under').outputs['Fac'], c.get('under', .30)), col, ue)
    if c.get('freckles'):
        v = n('ShaderNodeTexVoronoi', {'Vector': n('ShaderNodeVectorMath', {0: obj, 1: n('ShaderNodeTexNoise', {'Vector': obj, 'Scale': 6}).outputs[1]}, operation='MULTIPLY_ADD').outputs[0], 'Scale': 1.0}, feature='F1')
        # object coords + small jitter so the dots are irregular
        jit = n('ShaderNodeVectorMath', {0: n('ShaderNodeTexNoise', {'Vector': obj, 'Scale': 7}).outputs[1], 1: (.16, .16, .16), 2: obj}, operation='MULTIPLY_ADD').outputs[0]
        for sc, sz, a in ((3.4, .115, .8), (5.2, .13, .55)):
            v = n('ShaderNodeTexVoronoi', {'Vector': jit, 'Scale': sc}, feature='F1')
            rnd = n('ShaderNodeSeparateColor', {'Color': v.outputs['Color']}).outputs
            r = n.math('MULTIPLY', n.math('SUBTRACT', rnd[0], .35, clamp=True), sz * 2.2)
            dot = n.math('SMOOTH_MIN', n.math('MULTIPLY', n.math('SUBTRACT', r, v.outputs['Distance'], clamp=True), 14), 1.0, .2) if False else n.math('MULTIPLY', n.math('SUBTRACT', r, v.outputs['Distance'], clamp=True), 12, clamp=True)
            dot = n.math('MULTIPLY', n.math('MULTIPLY', dot, n.attr('freck').outputs['Fac']), a * c['freckles'])
            col = n.mix(dot, col, tuple(b * k for b, k in zip(shade, (.52, .36, .26))))
    lipc = tuple(a * .8 + b * .2 for a, b in zip(lin(c['lips']), base))
    lipm = n.ramp(lips, [(.25, 0), (.8, 1)])
    lc = n.mix(n.ramp(noise(5, 3), [(.35, 0), (.7, .5)]), lipc, tuple(b * .72 for b in lipc))
    col = n.mix(n.math('MULTIPLY', lipm, c.get('lipAmt', .72)), col, lc)
    col = n.mix(n.math('MULTIPLY', n.attr('inner').outputs['Fac'], .8), col, lin('#a8483f'))
    col = n.mix(n.math('MULTIPLY', n.attr('scalp').outputs['Fac'], n.ramp(noise(8, 4), [(.3, .55), (.7, .85)])), col, tuple(b * .55 + s_ * .10 for b, s_ in zip(lin(c['hair']), shade)))
    for (x, y, z, r) in c.get('moles', []):
        d = n('ShaderNodeVectorMath', {0: obj, 1: (x, y, z)}, operation='DISTANCE').outputs['Value']
        col = n.mix(n.math('MULTIPLY', n.math('SUBTRACT', r, d, clamp=True), 1.6 / r, clamp=True), col, tuple(b * k for b, k in zip(shade, (.22, .14, .12))))
    # relief: pores + fine wrinkles, lip lines
    por = n('ShaderNodeTexVoronoi', {'Vector': obj, 'Scale': 11, 'Randomness': 1}, feature='SMOOTH_F1').outputs['Distance']
    fine = noise(26, 5, .6)
    h = n.math('ADD', n.math('MULTIPLY', n.ramp(por, [(0, 0), (.35, 1)]), .5), n.math('MULTIPLY', fine, .8))
    mp = n('ShaderNodeMapping', {'Vector': obj, 'Scale': (9, 1.2, 1.2)}).outputs[0]
    ln = n('ShaderNodeTexNoise', {'Vector': mp, 'Scale': 1.1, 'Detail': 3}).outputs[0]
    hh = n.mix(lipm, h, n.math('MULTIPLY', ln, 5.5))
    bump = n('ShaderNodeBump', {'Height': hh, 'Strength': c.get('bump', .22), 'Distance': .035}).outputs[0]
    rough = n.math('ADD', c.get('rough', .53 if dark else .47), n.math('MULTIPLY', n.math('SUBTRACT', noise(5, 3), .5), .16))
    rough = n.math('SUBTRACT', rough, n.math('MULTIPLY', n.attr('oily').outputs['Fac'], .10))
    rough = n.math('SUBTRACT', rough, n.math('MULTIPLY', lipm, .10))
    p = n('ShaderNodeBsdfPrincipled', {'Base Color': col, 'Roughness': rough, 'IOR': 1.4, 'Normal': bump,
        'Subsurface Weight': 1.0, 'Subsurface Radius': (1.0, .36, .20) if not dark else (.8, .32, .18), 'Subsurface Scale': .26 if not dark else .18,
        'Specular IOR Level': .5, 'Coat Weight': .06, 'Coat Roughness': .28}, subsurface_method='RANDOM_WALK_SKIN')
    n.nt.links.new(p.outputs[0], out.inputs[0])
    return m

def eye(center, radius, iris, side, gaze):
    """eyeball with a painted-depth iris + clear cornea shell"""
    C = Vector(center); r = radius
    fwd = (Vector(gaze) - C).normalized(); up = Vector((0, 0, 1)); right = fwd.cross(up).normalized() ; up = right.cross(fwd)
    def ball(prof, seg=96):
        vs, fs = [], []
        for i, (a, rr) in enumerate(prof): # angle from the front, radius
            for s in range(seg):
                t = 2 * math.pi * s / seg
                vs.append(C + fwd * (math.cos(a) * rr) + right * (math.sin(a) * rr * math.cos(t)) + up * (math.sin(a) * rr * math.sin(t)))
        k = len(prof)
        for i in range(k - 1):
            for s in range(seg): fs.append([i * seg + s, i * seg + (s + 1) % seg, (i + 1) * seg + (s + 1) % seg, (i + 1) * seg + s])
        return vs, fs
    ai = .53  # iris half angle
    A = np.concatenate([np.linspace(1e-3, ai, 22), np.linspace(ai + .02, math.pi - 1e-3, 48)])
    # flat, slightly concave iris disc set behind the cornea
    prof = [(a, r * (math.cos(ai) / math.cos(a)) * (1 - .035 * (1 - (a / ai) ** 2)) if a <= ai else r * (1 - .02 * math.exp(-(a - ai) * 14))) for a in A]
    vs, fs = ball(prof)
    m, n, out = material('eye')
    ang = n.attr('ang').outputs['Fac']; th = n.attr('th').outputs['Fac']; q = n.math('DIVIDE', ang, ai)
    ic = lin(iris); lum = sum(ic) / 3
    vec = n('ShaderNodeCombineXYZ', {0: n.math('MULTIPLY', n.math('COSINE', th), 14), 1: n.math('MULTIPLY', n.math('SINE', th), 14), 2: n.math('MULTIPLY', q, 1.6)}).outputs[0]
    fib = n('ShaderNodeTexNoise', {'Vector': vec, 'Scale': 1.25, 'Detail': 4, 'Roughness': .65}).outputs[0]
    lig, drk = tuple(min(1, b * 2.1 + .035) for b in ic), tuple(b * .42 for b in ic)
    c1 = n.mix(n.ramp(fib, [(.36, 0), (.64, 1)]), drk, lig)
    warm = n.mix(.5, c1, lin('#b07a3a')) if lum > .05 else c1
    c1 = n.mix(n.ramp(q, [(.36, 1), (.62, 0)]), c1, warm)
    c1 = n.mix(n.ramp(q, [(.70, 0), (.97, .9)]), c1, tuple(b * .10 for b in ic))          # limbal ring
    wob = n.math('ADD', q, n.math('MULTIPLY', n.math('SUBTRACT', fib, .5), .05))
    c1 = n.mix(n.ramp(wob, [(.36, 1), (.41, 0)]), c1, (.003, .003, .003))                 # pupil
    obj = n('ShaderNodeTexCoord').outputs['Object']
    vein = n('ShaderNodeTexNoise', {'Vector': obj, 'Scale': 2.4, 'Detail': 8, 'Roughness': .72, 'Distortion': 1.4}).outputs[0]
    sc = n.mix(n.ramp(q, [(.12, 0), (.42, 1)]) if False else n.ramp(n.math('MULTIPLY', q, .25), [(.27, 0), (.55, .55)]), lin('#ece8e6'), lin('#dcaea6'))
    sc = n.mix(n.math('MULTIPLY', n.ramp(vein, [(.485, 0), (.5, 1), (.515, 0)]), .22), sc, lin('#b5463f'))
    col = n.mix(n.ramp(q, [(.95, 0), (1.0, 0)]) if False else n.math('MULTIPLY', n.math('SUBTRACT', q, .955), 14, clamp=True), c1, sc)
    p = n('ShaderNodeBsdfPrincipled', {'Base Color': col, 'Roughness': .35, 'Specular IOR Level': .25, 'Subsurface Weight': .25, 'Subsurface Radius': (1, .5, .35), 'Subsurface Scale': .08})
    n.nt.links.new(p.outputs[0], out.inputs[0])
    seg = 96; th_ = np.tile(np.arange(seg) * 2 * math.pi / seg, len(prof))
    o = mesh_object('eye' + side, vs, fs, m, attrs={'ang': np.repeat(A, seg), 'th': th_})
    # cornea: full clear shell with a bulge over the iris; only adds reflections
    pc = [(a, r * (1.006 + .058 * math.exp(-(a / (ai * .82)) ** 4))) for a in np.linspace(1e-3, math.pi - 1e-3, 90)]
    vs, fs = ball(pc)
    m2, n, out = material('cornea')
    g = n('ShaderNodeBsdfGlossy', {'Roughness': .025, 'Color': (1, 1, 1, 1)}); t = n('ShaderNodeBsdfTransparent')
    fr = n('ShaderNodeFresnel', {'IOR': 1.376}).outputs[0]
    lp = n('ShaderNodeLightPath').outputs
    f2 = n.math('MULTIPLY', fr, n.math('SUBTRACT', 1, lp['Is Shadow Ray']))
    mx = n('ShaderNodeMixShader', {0: f2}); n.nt.links.new(t.outputs[0], mx.inputs[1]); n.nt.links.new(g.outputs[0], mx.inputs[2]); n.nt.links.new(mx.outputs[0], out.inputs[0])
    mesh_object('cornea' + side, vs, fs, m2)
    return o

# ---------------- strands ----------------
def strands(name, curves, radii, mat):
    """curves: list of (k,3) arrays (or one (n,k,3) array); radii: matching"""
    hc = bpy.data.hair_curves.new(name)
    if isinstance(curves, np.ndarray): n, k = curves.shape[:2]; sizes = [k] * n; pts = curves.reshape(-1, 3); rad = np.asarray(radii).reshape(-1)
    else: sizes = [len(c) for c in curves]; pts = np.concatenate(curves); rad = np.concatenate(radii)
    hc.add_curves(sizes)
    hc.attributes['position'].data.foreach_set('vector', pts.astype(np.float32).ravel())
    a = hc.attributes.get('radius') or hc.attributes.new('radius', 'FLOAT', 'POINT'); a.data.foreach_set('value', rad.astype(np.float32))
    o = bpy.data.objects.new(name, hc); bpy.context.collection.objects.link(o); hc.materials.append(mat); return o

def hair_material(name, color, rough=.28, coat=0, randc=.35):
    m, n, out = material(name)
    info = n('ShaderNodeHairInfo').outputs
    p = n('ShaderNodeBsdfHairPrincipled', model='CHIANG', parametrization='COLOR')
    c = lin(color); a = tuple(b * .42 for b in c); b2 = tuple(min(.95, b * 1.05 + .001) for b in c)
    col = n.mix(info['Random'], a, b2)
    n.set(p, 'Color', col); n.set(p, 'Roughness', rough); n.set(p, 'Radial Roughness', .42); n.set(p, 'Coat', coat); n.set(p, 'Random Roughness', .3)
    n.nt.links.new(p.outputs[0], out.inputs[0]); return m

def dark_strands(name, color):
    m, n, out = material(name); p = n('ShaderNodeBsdfPrincipled', {'Base Color': lin(color), 'Roughness': .7, 'Specular IOR Level': .08}); n.nt.links.new(p.outputs[0], out.inputs[0]); return m

def bezier(p0, p1, p2, k):
    t = np.linspace(0, 1, k)[:, None]; return (1 - t) ** 2 * p0 + 2 * t * (1 - t) * p1 + t * t * p2

def lash_rows(P):
    """root/tip rows of the lash helper meshes: 125 verts per eye"""
    rows = {}
    V, VT, F = mh.base()
    for s in 'lr':
        for u in '12':
            q = {}
            for g, f, t in F:
                if g == 'helper-%s-eyelashes-%s' % (s, u):
                    for i, k in zip(f, t): q[i] = VT[k]
            rows[s + u] = q
    return rows
