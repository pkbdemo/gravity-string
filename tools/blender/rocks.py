"""雕小行星：高面數球體做雜訊位移與切削，再減面，輸出緊湊的二進位網格 assets/rocks.bin。
blender -b --factory-startup -P tools/blender/rocks.py -- <輸出檔>
格式：u32 網格數；每個網格 u32 頂點數；之後逐頂點 i16×3 位置、i16 補位、i8×3 法線、u8 環境光遮蔽（未索引三角形）。
"""
import bpy, bmesh, sys, struct, random, math
from mathutils import Vector, noise
OUT = sys.argv[sys.argv.index('--') + 1]
SHAPES = [  # 種子, 目標三角形數, 切削次數, 拉長, 粗糙
    (1, 420, 9, (1.0, .82, .86), .30), (7, 420, 14, (1.12, .78, .8), .24), (13, 380, 6, (.95, .9, .8), .40), (29, 420, 18, (1.2, .7, .74), .20),
    (41, 60, 10, (1.0, .45, .7), .1), (47, 60, 12, (1.1, .5, .5), .1),  # 後兩個是碎片
]
blob = struct.pack('<I', len(SHAPES))
for seed, tris, cuts, stretch, rough in SHAPES:
    rnd = random.Random(seed)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6, radius=1); ob = bpy.context.object; me = ob.data
    off = Vector((seed * 3.1, seed * 1.7, seed * .9))
    planes = [(Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(), rnd.uniform(.72, .93)) for _ in range(cuts)]
    pits = [(Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(), rnd.uniform(.16, .42)) for _ in range(9)]
    for v in me.vertices:
        d = v.co.normalized(); r = 1 + rough * (noise.fractal(d * 1.3 + off, .9, 2.1, 5) + .35 * noise.ridged_multi_fractal(d * 2.2 + off, 1, 2.1, 4, 1, 2) - .3)
        for c, w in pits:
            a = d.angle(c) / w
            if a < 1.25: r += (.16 * w * ((a * a - 1) if a < 1 else (1.25 - a) * .8))
        p = d * r
        for n, o in planes:
            e = p.dot(n) - o
            if e > 0: p -= n * e * .92
        v.co = Vector((p.x * stretch[0], p.y * stretch[1], p.z * stretch[2]))
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(me.polygons)
    dg = bpy.context.evaluated_depsgraph_get(); em = ob.evaluated_get(dg).to_mesh()
    bm = bmesh.new(); bm.from_mesh(em); bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update(); bm.verts.ensure_lookup_table()
    size = max(v.co.length for v in bm.verts); c0 = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    out = []
    for f in bm.faces:
        for lp in f.loops:
            v = lp.vert; n = Vector()
            for g in v.link_faces:
                if g.normal.angle(f.normal, 0) < math.radians(38): n += g.normal * g.calc_area()
            n.normalize()
            nb = sum((e.other_vert(v).co for e in v.link_edges), Vector()) / len(v.link_edges)
            ao = max(0, min(1, .62 + (v.co - nb).dot(v.normal) * 3.4))
            p = (v.co - c0) / size
            out.append((p, n, ao))
    blob += struct.pack('<I', len(out))
    for p, n, ao in out:
        blob += struct.pack('<hhhhbbbB', *(int(max(-1, min(1, k)) * 32767) for k in p), 0, *(int(k * 127) for k in n), int(ao * 255))
    print('ROCK', seed, len(out) // 3, 'tris', flush=True)
open(OUT, 'wb').write(blob); print('BYTES', len(blob))
