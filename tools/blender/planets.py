"""用 Blender 程式化節點 + ambientCG 的 CC0 貼圖，烘出星球的等距柱狀貼圖。
blender -b --factory-startup -P tools/blender/planets.py -- <貼圖資料夾> <輸出資料夾> <look,look,...> [寬度]
每種星球輸出 <look>_c.png（顏色）、<look>_h.png（高度）、<look>_g.png（發光／金屬遮罩）。
"""
import bpy, sys, os, math

TEX, OUT, WHICH, *rest = sys.argv[sys.argv.index('--') + 1:]
W = int(rest[0]) if rest else 1024
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 12
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 0
sc.render.threads_mode = 'FIXED'
sc.render.threads = 4
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, W // 2, 100
sc.view_settings.look = 'None'
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2
co = bpy.data.objects.new('c', cam); co.location = (0, 0, 2); sc.collection.objects.link(co); sc.camera = co
bpy.ops.mesh.primitive_plane_add(size=1); ob = bpy.context.object; ob.scale = (2, 1, 1)
mat = bpy.data.materials.new('m'); mat.use_nodes = True; ob.data.materials.append(mat)


class G:
    """極簡節點圖語法糖：參數可以是 socket 或常數"""
    def __init__(s, nt): s.nt = nt; nt.nodes.clear()

    def put(s, sock, v):
        if v is None: return
        if isinstance(v, bpy.types.NodeSocket): s.nt.links.new(v, sock)
        elif isinstance(v, (tuple, list)) and sock.type == 'RGBA' and len(v) == 3: sock.default_value = (*v, 1)
        else: sock.default_value = v

    def node(s, t, **kw):
        n = s.nt.nodes.new(t)
        for k, v in kw.items(): setattr(n, k, v)
        return n

    def m(s, op, a, b=None, c=None, clamp=False):
        n = s.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)): s.put(n.inputs[i], v)
        return n.outputs[0]

    def v(s, op, a, b=None, scale=None):
        n = s.node('ShaderNodeVectorMath', operation=op)
        s.put(n.inputs[0], a); s.put(n.inputs[1], b)
        if scale is not None: s.put(n.inputs['Scale'], scale)
        return n.outputs['Value'] if op in ('DOT_PRODUCT', 'LENGTH') else n.outputs[0]

    def xyz(s, v):
        n = s.node('ShaderNodeSeparateXYZ'); s.put(n.inputs[0], v); return n.outputs[0], n.outputs[1], n.outputs[2]

    def vec(s, x, y, z):
        n = s.node('ShaderNodeCombineXYZ'); [s.put(n.inputs[i], a) for i, a in enumerate((x, y, z))]; return n.outputs[0]

    def noise(s, vec, scale, detail=8, rough=0.55, dist=0, kind='FBM', off=0):
        n = s.node('ShaderNodeTexNoise', noise_type=kind, normalize=True)
        s.put(n.inputs['Vector'], s.v('ADD', vec, (off, off * .7, off * 1.3))); s.put(n.inputs['Scale'], scale)
        s.put(n.inputs['Detail'], detail); s.put(n.inputs['Roughness'], rough); s.put(n.inputs['Distortion'], dist)
        return n

    def fbm(s, *a, **k): return s.noise(*a, **k).outputs[0]

    def warp(s, vec, amt, scale=2, off=0, detail=4):
        c = s.noise(vec, scale, detail, off=off).outputs[1]
        return s.v('ADD', vec, s.v('SCALE', s.v('SUBTRACT', c, (.5, .5, .5)), scale=amt))

    def edge(s, vec, scale):
        n = s.node('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); s.put(n.inputs['Vector'], vec); s.put(n.inputs['Scale'], scale)
        return n.outputs['Distance']

    def cell(s, vec, scale, rand=1):
        n = s.node('ShaderNodeTexVoronoi'); s.put(n.inputs['Vector'], vec); s.put(n.inputs['Scale'], scale); s.put(n.inputs['Randomness'], rand)
        return n.outputs['Distance'], n.outputs['Color']

    def rng(s, v, a, b, c=0, d=1, smooth=True):
        n = s.node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP' if smooth else 'LINEAR')
        for i, x in enumerate((v, a, b, c, d)): s.put(n.inputs[i], x)
        return n.outputs[0]

    def ramp(s, f, stops, ease=False):
        n = s.node('ShaderNodeValToRGB'); r = n.color_ramp; r.interpolation = 'EASE' if ease else 'LINEAR'
        while len(r.elements) < len(stops): r.elements.new(0.5)
        for e, (p, c) in zip(r.elements, stops): e.position = p; e.color = (*hexc(c), 1) if isinstance(c, str) else (*c, 1)
        s.put(n.inputs[0], f); return n.outputs[0]

    def mix(s, f, a, b, mode='MIX'):
        n = s.node('ShaderNodeMix', data_type='RGBA', blend_type=mode)
        s.put(n.inputs[0], f); s.put(n.inputs[6], hexc(a) if isinstance(a, str) else a); s.put(n.inputs[7], hexc(b) if isinstance(b, str) else b)
        return n.outputs[2]

    def hsv(s, c, h=.5, sat=1, val=1):
        n = s.node('ShaderNodeHueSaturation')
        for k, x in (('Hue', h), ('Saturation', sat), ('Value', val), ('Color', c)): s.put(n.inputs[k], x)
        return n.outputs[0]

    def lum(s, c):
        n = s.node('ShaderNodeRGBToBW'); s.put(n.inputs[0], c); return n.outputs[0]

    def image(s, asset, kind, vec):
        p = os.path.join(TEX, asset, f'{asset}_1K-JPG_{kind}.jpg')
        im = bpy.data.images.load(p, check_existing=True)
        if kind not in ('Color', 'Emission'): im.colorspace_settings.name = 'Non-Color'
        n = s.node('ShaderNodeTexImage', image=im, interpolation='Cubic'); s.put(n.inputs[0], vec); return n.outputs[0]

    def tri(s, asset, kind, d, scale):
        """三向投影，避免極點拉扯"""
        x, y, z = s.xyz(s.v('SCALE', d, scale=scale)); nx, ny, nz = s.xyz(DIR)
        w = [s.m('POWER', s.m('ABSOLUTE', a), 5) for a in (nx, ny, nz)]; tot = s.m('ADD', s.m('ADD', w[0], w[1]), w[2])
        a, b, c = (s.image(asset, kind, s.vec(p, q, 0)) for p, q in ((y, z), (x, z), (x, y)))
        return s.mix(s.m('DIVIDE', w[2], tot), s.mix(s.m('DIVIDE', w[1], s.m('ADD', s.m('ADD', w[0], w[1]), 1e-4)), a, b), c)

    def band(s, asset, kind, wobble, rep=2, tall=1.0, off=0.0):
        """沿緯度的條紋（氣態行星）：u 重複整數次所以左右接得起來"""
        return s.image(asset, kind, s.vec(s.m('MULTIPLY', U, rep), s.m('ADD', s.m('MULTIPLY_ADD', V, tall, off), wobble), 0))


def hexc(h):
    h = h.lstrip('#'); f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))


g = G(mat.node_tree)
tc = g.node('ShaderNodeTexCoord'); U, V, _ = g.xyz(tc.outputs['UV'])
lon = g.m('MULTIPLY', U, 2 * math.pi); lat = g.m('MULTIPLY', g.m('SUBTRACT', V, .5), math.pi)
cl = g.m('COSINE', lat)
DIR = g.vec(g.m('MULTIPLY', cl, g.m('COSINE', lon)), g.m('MULTIPLY', cl, g.m('SINE', lon)), g.m('SINE', lat))
ABSLAT = g.m('ABSOLUTE', g.m('SINE', lat))
emit = g.node('ShaderNodeEmission'); out = g.node('ShaderNodeOutputMaterial'); g.nt.links.new(emit.outputs[0], out.inputs[0])


def gas(asset, stops, seed, rep=2, tall=1.0, wob=.05, spot=None, keep=.35):
    """氣態行星：真實縞瑪瑙紋理當亂流，再用色帶重新上色"""
    d = g.warp(DIR, .35, 1.6, off=seed)
    w = g.m('MULTIPLY', g.m('SUBTRACT', g.fbm(d, 2.4, 6, .5, off=seed), .5), wob * 2)
    src = g.band(asset, 'Color', w, rep, tall, seed * .137)
    f = g.lum(src)
    broad = g.fbm(g.vec(0, 0, g.m('ADD', g.m('SINE', lat), g.m('MULTIPLY', w, .8))), 3.1, 5, .6, off=seed * 2)
    f2 = g.m('ADD', g.m('MULTIPLY', g.rng(f, .12, .62, smooth=False), .72), g.m('MULTIPLY', broad, .42))
    if spot:
        la, lo, r = spot; c = (math.cos(la) * math.cos(lo), math.cos(la) * math.sin(lo), math.sin(la))
        dist = g.v('LENGTH', g.v('MULTIPLY', g.v('SUBTRACT', DIR, c), (1, 1, 1.7)))
        swirl = g.m('SINE', g.m('ADD', g.m('MULTIPLY', dist, 34 / r * .3), g.m('MULTIPLY', w, 40)))
        f2 = g.m('ADD', f2, g.m('MULTIPLY', g.rng(dist, r, r * .35), g.m('MULTIPLY_ADD', swirl, .1, .28)))
    col = g.ramp(f2, stops)
    pole = g.rng(ABSLAT, .86, .985)
    col = g.mix(pole, g.mix(keep, col, g.mix(1, col, src, 'OVERLAY')), g.ramp(g.fbm(DIR, 5, 6, off=seed), [(0.2, stops[0][1]), (.8, stops[2][1])]))
    return col, g.m('MULTIPLY', f2, .5), 0.0


def craters(d, scales):
    h = 0.0
    for sc_, amp in scales:
        dist, _c = g.cell(d, sc_, 1)
        bowl = g.m('SUBTRACT', g.rng(dist, .0, .32), 1); rim = g.m('MULTIPLY', g.rng(g.m('ABSOLUTE', g.m('SUBTRACT', dist, .34)), .09, 0), .55)
        h = g.m('ADD', h, g.m('MULTIPLY', g.m('ADD', bowl, rim), amp))
    return h


def looks(name):
    n = lambda *a, **k: g.fbm(DIR, *a, **k)
    if name == 'jade':
        d = g.warp(DIR, .12, 2.2); c = g.tri('Ice002', 'Color', d, .62); l = g.lum(c); cloud = n(1.7, 8, .6, 1.1)
        col = g.ramp(g.m('ADD', g.m('MULTIPLY', l, .95), g.m('MULTIPLY', cloud, .28)), [(.1, '#04231f'), (.3, '#0d5a48'), (.5, '#2f9a78'), (.72, '#9fd9b8'), (.95, '#f2fff2')])
        return g.mix(.35, col, c, 'SOFT_LIGHT'), l, g.m('MULTIPLY', g.rng(l, .62, .95), .35)
    if name == 'qinglong':
        return gas('Onyx011', [(.12, '#04252d'), (.32, '#0a5560'), (.5, '#2b9c97'), (.62, '#c9b98a'), (.78, '#e9f3e2'), (.95, '#ffffff')], 1.3, spot=(.35, 3.6, .3), keep=.5)
    if name == 'ocean':
        d = g.warp(DIR, .3, 1.7); h = g.m('ADD', g.m('MULTIPLY', g.fbm(d, 1.55, 11, .56), .78), g.m('MULTIPLY', g.fbm(d, 3.1, 8, .6, kind='RIDGED_MULTIFRACTAL', off=4), .16))
        h = g.m('ADD', h, .035); land = g.rng(h, .505, .522); det = g.lum(g.tri('Moss002', 'Color', DIR, 1.7))
        sea = g.ramp(h, [(.25, '#021a2b'), (.42, '#04485c'), (.49, '#139a9a'), (.51, '#7fe3cf')])
        ground = g.ramp(g.m('ADD', h, g.m('MULTIPLY', det, .16)), [(.52, '#d9c98f'), (.555, '#5d8f4c'), (.64, '#23563c'), (.74, '#57605a'), (.82, '#eef4ef')])
        cl_ = g.rng(g.fbm(g.warp(DIR, .7, 1.3, off=9), 2.1, 11, .62, off=7), .53, .72)
        col = g.mix(g.m('MULTIPLY', cl_, .9), g.mix(land, sea, ground), '#f4fbff')
        coast = g.m('MULTIPLY', g.rng(g.m('ABSOLUTE', g.m('SUBTRACT', h, .5)), .02, 0), g.m('SUBTRACT', 1, cl_))
        return col, g.m('ADD', g.m('MULTIPLY', land, g.m('MULTIPLY', h, .7)), g.m('MULTIPLY', cl_, .35)), g.m('MULTIPLY', coast, .5)
    if name == 'moss':
        d = g.warp(DIR, .08, 3); r = g.tri('Rock029', 'Color', d, .8); rh = g.lum(g.tri('Rock029', 'Displacement', d, .8)); mo = g.tri('Moss002', 'Color', d, 1.5)
        h = g.m('ADD', g.m('MULTIPLY', rh, .5), g.m('MULTIPLY', n(1.8, 9, .58), .6)); lake = g.rng(h, .47, .43)
        base = g.mix(g.rng(n(2.6, 8, .6, off=3), .44, .58), g.hsv(r, .5, .5, .55), g.hsv(mo, .6, .8, 1.25))
        col = g.mix(lake, base, g.ramp(h, [(.3, '#02343c'), (.46, '#2fd3b0')]))
        return col, g.m('MAXIMUM', h, .45), g.m('MULTIPLY', lake, .55)
    if name == 'ice':
        d = g.warp(DIR, .1, 2); c = g.tri('Ice001', 'Color', d, .55); l = g.lum(c); e = g.edge(g.warp(DIR, .35, 1.6, off=2), 2.3); e2 = g.edge(g.warp(DIR, .2, 3, off=5), 5.5)
        cr = g.m('MAXIMUM', g.rng(e, .045, .0), g.m('MULTIPLY', g.rng(e2, .035, 0), .6))
        col = g.ramp(g.m('ADD', g.m('MULTIPLY', l, .9), g.m('MULTIPLY', n(2, 7), .25)), [(.12, '#0b2350'), (.35, '#2f6fae'), (.58, '#9fd0ee'), (.85, '#f6fcff')])
        return g.mix(g.m('MULTIPLY', cr, .8), col, '#0a2f66'), g.m('SUBTRACT', l, g.m('MULTIPLY', cr, .5)), g.m('MULTIPLY', cr, .8)
    if name == 'xuan':
        w = g.m('MULTIPLY', g.m('SUBTRACT', n(1.7, 6, .5, .4), .5), .16); c = g.band('Onyx013', 'Color', w, 2, 1); l = g.rng(g.lum(c), .015, .2)
        col = g.ramp(l, [(0, '#0c1226'), (.2, '#1c2950'), (.5, '#6f86b8'), (1, '#f0f6ff')]); pole = g.rng(ABSLAT, .85, .98)
        return g.mix(pole, col, '#16203f'), g.m('MULTIPLY', l, g.m('SUBTRACT', 1, pole)), g.m('MULTIPLY', g.rng(l, .6, 1), g.m('MULTIPLY', g.m('SUBTRACT', 1, pole), .3))
    if name == 'frost':
        return gas('Onyx015', [(.42, '#2f62a8'), (.66, '#7fb4e0'), (.86, '#cfe6f6'), (1, '#ffffff')], 4.1, wob=.03, keep=.6)
    if name == 'abyss':
        return gas('Onyx006', [(.1, '#040a2c'), (.3, '#0f2a78'), (.5, '#2b62c9'), (.68, '#7fb4f2'), (.9, '#eaf5ff')], 7.7, wob=.07, spot=(-.3, 1.2, .26), keep=.2)
    if name == 'dune':
        d = g.warp(DIR, .15, 1.8); c = g.tri('Ground097', 'Color', d, .75); h = g.lum(g.tri('Ground097', 'Displacement', d, .75)); b = n(1.5, 9, .6)
        col = g.mix(.55, g.ramp(g.m('ADD', g.m('MULTIPLY', h, .4), g.m('MULTIPLY', b, .7)), [(.25, '#7d6242'), (.48, '#c8aa78'), (.7, '#efe2c2'), (.92, '#fffaf0')]), g.mix(1, c, '#fff6df', 'MULTIPLY'))
        return col, g.m('ADD', g.m('MULTIPLY', h, .55), g.m('MULTIPLY', b, .4)), 0.0
    if name == 'crater':
        d = g.warp(DIR, .05, 5); h = craters(d, ((2.1, .5), (4.3, .3), (9, .16))); c = g.lum(g.tri('Ground054', 'Color', d, 1.0)); mar = g.rng(n(1.3, 8, .6), .42, .6)
        v_ = g.m('ADD', g.m('ADD', g.m('MULTIPLY', c, .55), g.m('MULTIPLY', h, .22)), g.m('MULTIPLY', mar, .3))
        return g.ramp(v_, [(.05, '#2c2a2c'), (.3, '#77716c'), (.55, '#c4bcae'), (.85, '#fdf9ee')]), g.m('ADD', g.m('MULTIPLY', h, .5), g.m('ADD', .5, g.m('MULTIPLY', c, .18))), 0.0
    if name == 'baihu':
        return gas('Onyx001', [(.15, '#6d5a43'), (.36, '#b79a6c'), (.55, '#e6d3a6'), (.75, '#fbf4e2'), (.95, '#ffffff')], 2.6, wob=.04, keep=.55)
    if name == 'kintsugi':
        d = g.warp(DIR, .3, 1.9, off=3); e = g.edge(d, 1.75); e2 = g.edge(g.warp(DIR, .25, 3, off=8), 4.6); part = g.rng(n(1.5, 4, off=6), .5, .6)
        line = g.m('MAXIMUM', g.rng(e, .05, .018), g.m('MULTIPLY', g.rng(e2, .03, .01), part)); c = g.lum(g.tri('Marble012', 'Color', d, .6))
        glaze = g.ramp(c, [(.25, '#8fa7b3'), (.55, '#dfe9e8'), (.85, '#fffdf6')]); gold = g.ramp(n(9, 5), [(.3, '#a8691c'), (.6, '#f2c14e'), (.8, '#fff0b8')])
        return g.mix(line, glaze, gold), g.m('ADD', .5, g.m('SUBTRACT', g.m('MULTIPLY', line, .22), g.m('MULTIPLY', g.rng(e, .1, .05), .16))), line
    if name == 'crust':
        d = g.warp(DIR, .12, 2); c = g.tri('Lava001', 'Color', d, .6); e = g.rng(g.lum(g.tri('Lava001', 'Emission', d, .6)), .02, .4); h = g.lum(g.tri('Lava001', 'Displacement', d, .6)); r = g.rng(n(1.4, 7), .28, .52)
        gl = g.m('MULTIPLY', e, r)
        return g.mix(gl, g.mix(1, c, '#6a5a58', 'MULTIPLY'), g.ramp(e, [(0, '#7a1206'), (.5, '#ff5a12'), (1, '#ffe08a')])), h, gl
    if name == 'magma':
        d = g.warp(DIR, .25, 1.6); c = g.tri('Lava004', 'Color', d, .55); l = g.lum(c); b = n(1.6, 8, .6, .6); f = g.m('ADD', g.m('MULTIPLY', l, 1.1), g.m('MULTIPLY', b, .5))
        return g.ramp(f, [(.2, '#3a0605'), (.4, '#b3200a'), (.58, '#ff6a18'), (.78, '#ffc24d'), (.98, '#fff6cf')]), l, g.rng(f, .35, .95, .12, .9)
    if name == 'zhuque':
        return gas('Onyx006', [(.1, '#2a0508'), (.3, '#8f1f16'), (.48, '#dd5524'), (.64, '#f7a452'), (.82, '#ffe3b0'), (.97, '#fffaf0')], 5.2, wob=.06, spot=(-.35, 4.4, .34), keep=.3)
    if name == 'ember':
        d = g.warp(DIR, .14, 2.4); c = g.lum(g.tri('Rock050', 'Color', d, .8)); h = g.lum(g.tri('Rock050', 'Displacement', d, .8)); e = g.edge(g.warp(DIR, .4, 1.8, off=1), 2.6); heat = g.rng(n(1.7, 6, off=2), .38, .6)
        cr = g.m('MULTIPLY', g.rng(e, .075, .0), heat)
        return g.mix(cr, g.ramp(c, [(.05, '#0d0808'), (.3, '#3a2622'), (.6, '#8a6a5c')]), g.ramp(cr, [(0, '#5a0d04'), (.5, '#ff5414'), (1, '#ffd27a')])), g.m('SUBTRACT', h, g.m('MULTIPLY', cr, .5)), cr
    if name == 'amethyst':
        d = g.warp(DIR, .12, 2.1, off=4); c = g.tri('Ice001', 'Color', d, .6); l = g.lum(c)
        return g.ramp(g.m('ADD', g.m('MULTIPLY', l, .95), g.m('MULTIPLY', n(1.8, 8, .6, .8), .26)), [(.1, '#1c0a3a'), (.3, '#54249a'), (.5, '#9a5fd8'), (.72, '#dcb8f7'), (.95, '#fff7ff')]), l, g.m('MULTIPLY', g.rng(l, .6, .95), .4)
    if name == 'ziwei':
        w = g.m('MULTIPLY', g.m('SUBTRACT', n(1.5, 6, .5, .5), .5), .2); c = g.band('Onyx013', 'Color', w, 2, 1, .3); l = g.rng(g.lum(c), .02, .2); pole = g.rng(ABSLAT, .85, .98); k = g.m('MULTIPLY', g.rng(l, .35, .9), g.m('SUBTRACT', 1, pole))
        return g.mix(k, g.ramp(n(2, 7), [(.25, '#1b0b36'), (.6, '#4a2382'), (.85, '#7a49b8')]), g.ramp(l, [(.3, '#a86a1e'), (.7, '#f5cd6a'), (1, '#fff4cc')])), g.m('MULTIPLY', l, g.m('SUBTRACT', 1, pole)), g.m('MULTIPLY', k, .75)
    if name == 'pearl':
        return gas('Onyx015', [(.4, '#7d4aa6'), (.6, '#c78ad0'), (.76, '#f0c3cf'), (.9, '#ffe6c4'), (1, '#ffffff')], 9.3, wob=.05, keep=.5)
    raise SystemExit('unknown look ' + name)


for name in WHICH.split(','):
    col, h, glow = looks(name)
    for tag, val, raw in (('c', col, 0), ('h', h, 1), ('g', glow, 1)):
        for l in list(emit.inputs[0].links): g.nt.links.remove(l)
        if isinstance(val, (int, float)): emit.inputs[0].default_value = (val, val, val, 1)
        else: g.nt.links.new(val, emit.inputs[0])
        sc.view_settings.view_transform = 'Raw' if raw else 'Standard'
        im = sc.render.image_settings; im.file_format = 'PNG'; im.color_mode = 'BW' if raw else 'RGB'; im.color_depth = '16' if raw else '8'
        sc.render.filepath = os.path.join(OUT, f'{name}_{tag}.png')
        bpy.ops.render.render(write_still=True)
    print('LOOK', name, flush=True)
