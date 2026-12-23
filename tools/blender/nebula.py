"""體積星雲：塵埃密度由程式雜訊決定，內部放彩色光源，讓 Cycles 計算真正的散射與陰影。
blender -b --factory-startup -P tools/blender/nebula.py -- <輸出資料夾> <sector> [寬] [取樣數]
"""
import bpy, sys, os, math, random
OUT, NAME, *rest = sys.argv[sys.argv.index('--') + 1:]
W = int(rest[0]) if rest else 1536; SPP = int(rest[1]) if len(rest) > 1 else 96
os.makedirs(OUT, exist_ok=True)

# dust 塵埃反照率、gas 發光氣體色帶、lights (x, y, z, 色, 強度)、warp 扭曲、thick 濃度、fil 絲狀程度
P = {
    'qinglong': dict(seed=3, dust=('#2a5a63', '#a9d6c4'), gas=('#021a20', '#0c7f7a', '#bfe9c0'), glow=.5, thick=15, warp=1.25, fil=.75, stretch=(.62, 1.25),
                     lights=[(-1.5, .35, .1, '#7ff5d8', 26), (-.3, -.45, -.1, '#2a86d8', 34), (.75, .3, .15, '#ffe0a0', 26), (1.6, -.3, 0, '#3fd0c8', 24)]),
    'xuanwu': dict(seed=11, dust=('#2b3568', '#8fa6d8'), gas=('#02040f', '#16307e', '#9cc4ff'), glow=.42, thick=13, warp=1.0, fil=.5, stretch=(.85, .95),
                   lights=[(-1.4, -.4, .1, '#4f7dff', 24), (-.4, .4, 0, '#a9d4ff', 15), (.7, -.35, .1, '#8a55ff', 30), (1.55, .4, -.05, '#58d8e8', 20)]),
    'baihu': dict(seed=23, dust=('#5b4a3a', '#e9dcc2'), gas=('#0b0806', '#7c6238', '#fff0cf'), glow=.3, thick=19, warp=1.1, fil=.62, stretch=(.75, 1.1),
                  lights=[(-1.6, .3, .15, '#ffe7ba', 32), (-.5, -.4, .1, '#8fb8ff', 30), (.6, .4, .1, '#ffb25e', 28), (1.5, -.25, .1, '#fff6e6', 30)]),
    'zhuque': dict(seed=37, dust=('#7a3a38', '#e8957a'), gas=('#100203', '#a3200f', '#ffb765'), glow=.7, thick=15, warp=1.35, fil=.85, stretch=(.6, 1.3),
                   lights=[(-1.5, -.3, .1, '#ff5a2a', 34), (-.35, .4, .1, '#ffb14e', 24), (.7, -.4, .05, '#e0246e', 38), (1.6, .3, .1, '#ffcf7a', 22)]),
    'ziwei': dict(seed=51, dust=('#4a2f74', '#d6b4ea'), gas=('#08030f', '#55218f', '#ffd98a'), glow=.55, thick=12, warp=.95, fil=.6, stretch=(.9, .9),
                  lights=[(-1.4, .3, .1, '#b06bff', 26), (0, 0, .2, '#ffdf9a', 34), (.9, .4, 0, '#4d6bff', 26), (1.5, -.4, .1, '#ff9ed8', 20)]),
}[NAME]


def hexc(h):
    h = h.lstrip('#'); f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
gpu = False
for kind in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = kind; prefs.get_devices()
        devs = [d for d in prefs.devices if d.type == kind]
        if devs:
            for d in prefs.devices: d.use = d.type == kind
            sc.cycles.device = 'GPU'; gpu = True; print('DEVICE', kind, devs[0].name, flush=True); break
    except Exception as e: print('no', kind, e)
sc.cycles.samples = SPP; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = .03
sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.cycles.volume_bounces = 2; sc.cycles.max_bounces = 3; sc.cycles.volume_step_rate = 1.6; sc.cycles.volume_max_steps = 160
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, W // 2, 100
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0; sc.world = w
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 4
co = bpy.data.objects.new('c', cam); co.location = (0, 0, 4); sc.collection.objects.link(co); sc.camera = co

bpy.ops.mesh.primitive_cube_add(size=1); box = bpy.context.object; box.scale = (4.4, 2.4, 1.1)
bpy.ops.object.transform_apply(scale=True)
m = bpy.data.materials.new('v'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); box.data.materials.append(m)
L = nt.links.new


def node(t, **k):
    n = nt.nodes.new(t)
    for a, b in k.items(): setattr(n, a, b)
    return n


def put(s, v):
    if isinstance(v, bpy.types.NodeSocket): L(v, s)
    else: s.default_value = v


def math_(op, a, b=0.0, c=None):
    n = node('ShaderNodeMath', operation=op); put(n.inputs[0], a); put(n.inputs[1], b)
    if c is not None: put(n.inputs[2], c)
    return n.outputs[0]


def vm(op, a, b, scale=None):
    n = node('ShaderNodeVectorMath', operation=op); put(n.inputs[0], a)
    if scale is None: put(n.inputs[1], b)
    else: n.inputs['Scale'].default_value = scale
    return n.outputs[0]


def noise(v, scale, detail, rough, kind='FBM', off=0.0):
    n = node('ShaderNodeTexNoise', noise_type=kind, normalize=True); put(n.inputs['Vector'], vm('ADD', v, (off, off * .63, off * 1.7)))
    n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough
    return n


def smooth(v, a, b, c=0.0, d=1.0):
    n = node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
    for i, x in enumerate((v, a, b, c, d)): put(n.inputs[i], x)
    return n.outputs[0]


def ramp(f, cols, pos):
    n = node('ShaderNodeValToRGB'); r = n.color_ramp
    while len(r.elements) < len(cols): r.elements.new(.5)
    for e, c, p in zip(r.elements, cols, pos): e.color = (*hexc(c), 1); e.position = p
    put(n.inputs[0], f); return n.outputs[0]


S = P['seed']; tc = node('ShaderNodeTexCoord').outputs['Object']
base = vm('MULTIPLY', tc, (P['stretch'][0], P['stretch'][1], 1.0))
w1 = vm('SCALE', vm('SUBTRACT', noise(base, 1.05, 3, .5, off=S).outputs[1], (.5, .5, .5)), None, P['warp'] * .8)
p1 = vm('ADD', base, w1)
w2 = vm('SCALE', vm('SUBTRACT', noise(p1, 3.4, 6, .6, off=S + 5).outputs[1], (.5, .5, .5)), None, .3)
p2 = vm('ADD', p1, w2)
body = noise(p2, 1.35, 13, .62, off=S + 9).outputs[0]
rid = noise(p2, 2.0, 12, .6, 'RIDGED_MULTIFRACTAL', off=S + 2).outputs[0]
z = node('ShaderNodeSeparateXYZ'); L(tc, z.inputs[0])
fall = smooth(math_('ABSOLUTE', z.outputs[2]), .52, .08)
shape = math_('ADD', math_('MULTIPLY', body, 1 - P['fil'] * .5), math_('MULTIPLY', rid, P['fil'] * .62))
dens = math_('MULTIPLY', math_('POWER', smooth(shape, .36, .70), 1.35), fall)
hue = noise(p1, .6, 4, .5, off=S + 21).outputs[0]
sca = node('ShaderNodeVolumeScatter'); put(sca.inputs['Color'], ramp(hue, P['dust'], (.3, .7))); put(sca.inputs['Density'], math_('MULTIPLY', dens, P['thick'])); sca.inputs['Anisotropy'].default_value = .25
ab = node('ShaderNodeVolumeAbsorption'); put(ab.inputs['Color'], (.55, .5, .5, 1)); put(ab.inputs['Density'], math_('MULTIPLY', dens, P['thick'] * .35))
em = node('ShaderNodeEmission'); g_ = math_('MULTIPLY', math_('POWER', smooth(rid, .16, .7), 1.9), math_('MULTIPLY', smooth(body, .34, .6), fall))
put(em.inputs[0], ramp(math_('ADD', math_('MULTIPLY', g_, .9), math_('MULTIPLY', hue, .35)), P['gas'], (.08, .36, .85))); put(em.inputs[1], math_('MULTIPLY', g_, P['glow'] * 7))
a1 = node('ShaderNodeAddShader'); a2 = node('ShaderNodeAddShader'); L(sca.outputs[0], a1.inputs[0]); L(ab.outputs[0], a1.inputs[1]); L(a1.outputs[0], a2.inputs[0]); L(em.outputs[0], a2.inputs[1])
out = node('ShaderNodeOutputMaterial'); L(a2.outputs[0], out.inputs['Volume'])

random.seed(S)
spots = [(x, y, zz, c, e) for x, y, zz, c, e in P['lights']]
for i in range(22):  # 藏在塵埃裡的年輕恆星：小而多，讓邊緣與暗帶都有層次
    c, e = random.choice(P['lights'])[3:]
    spots.append((-2.1 + 4.2 * (i + random.random()) / 22, random.uniform(-1.05, 1.05), random.uniform(-.35, .45), c, e * random.uniform(.12, .5)))
for x, y, zz, c, e in spots:
    l = bpy.data.lights.new('l', 'POINT'); l.color = hexc(c); l.energy = e * 2.1; l.shadow_soft_size = .05
    o = bpy.data.objects.new('l', l); o.location = (x, y, zz); sc.collection.objects.link(o)
im = sc.render.image_settings; im.file_format = 'PNG'; im.color_mode = 'RGB'; im.color_depth = '16'
sc.render.filepath = os.path.join(OUT, NAME + '.png')
bpy.ops.render.render(write_still=True)
print('NEBULA', NAME, 'gpu' if gpu else 'cpu', flush=True)
