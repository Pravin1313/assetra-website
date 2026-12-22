"""Models the Ahmedabad hall and path-traces its light into one lightmap (Blender as a Python module).

    pip install bpy==5.3.1 pillow numpy
    python3 build_hall.py <work dir> [texture px] [samples]

The work dir needs jali.png (open jali-pattern.html, save the canvas) and wall.jpg, floor.jpg, wood.jpg.
Writes hall.glb and light.npy there. Direct sun is baked apart from the rest, without the jali: the page's
shader projects it through the jali pattern, so the dapples stay sharp at any distance.
"""
import math, sys, random
import bpy, bmesh
import numpy as np
from mathutils import Vector

OUT = sys.argv[1]
RES = int(sys.argv[2]) if len(sys.argv) > 2 else 2048
SPP = int(sys.argv[3]) if len(sys.argv) > 3 else 96
random.seed(4)
W, L, H = 9.0, 20.0, 6.6          # hall: x -4.5..4.5, y -2..18, z 0..6.6 ; jali wall at y = 18
OW, OH, OZ = 5.2, 5.586, 0.35     # jali opening
SUN = Vector((0.22, -1.0, -0.50)).normalized()
SUN_W = 14.0

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bms = {m: bmesh.new() for m in ("wall", "floor", "wood", "dark", "brass", "paper", "tea", "screen")}


def quad(m, pts):
    b = bms[m]
    return b.faces.new([b.verts.new(p) for p in pts])


def box(m, c, s, rot=0.0, tilt=0.0, bev=0.0):
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    bmesh.ops.scale(b, vec=s, verts=b.verts)
    if bev:
        bmesh.ops.bevel(b, geom=b.edges[:], offset=bev, segments=2, affect="EDGES", profile=.6)
    from mathutils import Matrix
    M = Matrix.Translation(c) @ Matrix.Rotation(rot, 4, "Z") @ Matrix.Rotation(tilt, 4, "X")
    b.transform(M)
    me = bpy.data.meshes.new("t"); b.to_mesh(me); bms[m].from_mesh(me); b.free()


def lathe(m, c, prof, n=28):
    b = bms[m]; rings = []
    for r, z in prof:
        rings.append([b.verts.new((c[0] + r * math.cos(k * math.tau / n), c[1] + r * math.sin(k * math.tau / n), c[2] + z)) for k in range(n)])
    for a, d in zip(rings, rings[1:]):
        for k in range(n):
            b.faces.new((a[k], a[(k + 1) % n], d[(k + 1) % n], d[k])).smooth = True
    b.faces.new(rings[-1])


def arch(cx, half, z0, top, n=28, pointed=False):
    """outline from bottom-left up over the arch to bottom-right, in (u, z)"""
    spring = top - half * (1.25 if pointed else 1.0)
    pts = [(cx - half, z0)]
    for k in range(n + 1):
        a = math.pi - math.pi * k / n
        if pointed:
            # two-centred arch
            t = k / n; s = -1 if t <= .5 else 1; q = t * 2 if t <= .5 else (1 - t) * 2
            R = half * (1 + 1.25 ** 2) / 2; ang = q * math.asin(min(1, half * 1.25 / R))
            pts.append((cx + s * (half - (R - R * math.cos(ang))), spring + R * math.sin(ang)))
        else:
            pts.append((cx + half * math.cos(a), spring + half * math.sin(a)))
    pts.append((cx + half, z0))
    return pts


def arched_panel(m, u0, u1, zt, pts, place, depth, back=None):
    """wall panel u0..u1 x 0..zt with an arched hole; place(u, z, d) -> xyz, d = depth into the wall"""
    b = bms[m]
    inward = Vector(place(u0, 1, 0)) - Vector(place(u0, 1, 1))
    mid = Vector(place((u0 + u1) / 2, pts[0][1] + 1.2, depth / 2))

    def face(bm, ps, to=None):   # wind every face so it looks into the hall (the light is baked on that side)
        f = bm.faces.new([bm.verts.new(p) for p in ps]); f.normal_update()
        if f.normal.dot(to if to is not None else mid - f.calc_center_median()) < 0: f.normal_flip()

    def edge(u, z):  # push a hole point out to the panel's border
        cu = (u0 + u1) / 2; zc = pts[0][1] + (max(p[1] for p in pts) - pts[0][1]) * .45
        du, dz = u - cu, z - zc
        k = min(((u1 - cu) / abs(du)) if abs(du) > 1e-6 else 1e9, ((zt - zc) / dz) if dz > 1e-6 else ((zc - 0) / -dz if dz < -1e-6 else 1e9))
        return cu + du * k, zc + dz * k
    dense = []
    for a, c in zip(pts, pts[1:]):
        seg = 10 if abs(a[0] - c[0]) < 1e-6 else 1
        dense += [(a[0] + (c[0] - a[0]) * i / seg, a[1] + (c[1] - a[1]) * i / seg) for i in range(seg)]
    dense.append(pts[-1])
    outer = [edge(*p) for p in dense]
    corners = [(u0, zt), (u1, zt)]
    for i in range(len(dense) - 1):
        a, c, d, e = dense[i], dense[i + 1], outer[i + 1], outer[i]
        poly = [a, c, d]
        for k in corners:
            if (e[0] - k[0]) * (d[0] - k[0]) <= 1e-9 and (e[1] - k[1]) * (d[1] - k[1]) <= 1e-9 and abs(e[0] - d[0]) > 1e-6 and abs(e[1] - d[1]) > 1e-6:
                poly.append(k)
        poly.append(e)
        face(b, [place(p[0], p[1], 0) for p in poly], inward)
        face(b, [place(p[0], p[1], q) for p, q in ((a, 0), (a, depth), (c, depth), (c, 0))])
    # strip under the hole
    if pts[0][1] > 0:
        z0 = pts[0][1]
        lo = [(u0, 0), (u1, 0), outer[-1], (pts[-1][0], z0), (pts[0][0], z0), outer[0]]
        face(b, [place(p[0], p[1], 0) for p in lo], inward)
        a, c = pts[0], pts[-1]
        face(b, [place(p[0], p[1], q) for p, q in ((a, 0), (c, 0), (c, depth), (a, depth))])
    for a in ((u0, pts[0][0]), (pts[-1][0], u1)):   # close the sliver beside the sill
        face(b, [place(p[0], p[1], .012) for p in ((a[0], 0), (a[1], 0), (a[1], pts[0][1] + .5), (a[0], pts[0][1] + .5))], inward)
    if back:
        face(bms[back], [place(p[0], p[1], depth) for p in pts], inward)


# ---- shell
quad("floor", [(-4.5, -2, 0), (4.5, -2, 0), (4.5, 18, 0), (-4.5, 18, 0)])
quad("wall", [(-4.5, -2, H), (-4.5, 18, H), (4.5, 18, H), (4.5, -2, H)])
quad("wall", [(-4.5, -2, 0), (-4.5, -2, H), (4.5, -2, H), (4.5, -2, 0)])
for side in (-1, 1):
    for i in range(5):
        y0 = -2 + i * 4
        p = arch(y0 + 2, 1.25, .5, 4.6, pointed=True)
        arched_panel("wall", y0, y0 + 4, H, p, lambda u, z, d, s=side: (s * (4.5 + d), u, z), .42, "wall")
        box("wall", (side * 4.36, y0, H / 2), (.28, .5, H), bev=.02)
        box("wall", (side * 4.32, y0, .22), (.40, .66, .44), bev=.03)
        box("wall", (side * 4.32, y0, 4.95), (.38, .64, .16), bev=.03)
    box("wall", (side * 4.38, 8, 5.12), (.2, 20, .16), bev=.03)
    lathe("brass", (side * 3.65, 16.9, 0), [(.0, 0), (.2, 0), (.24, .03), (.14, .1), (.3, .3), (.36, .5), (.3, .7), (.15, .82), (.17, .9), (.25, .96), (.23, .97), (.12, .86)])
arched_panel("wall", -4.5, 4.5, H, arch(0, OW / 2, OZ, OZ + OH, n=48), lambda u, z, d: (u, 18 + d, z), .55)
for y in np.arange(-1.2, 18, 1.55):
    box("wood", (0, y, H - .13), (9, .2, .26), bev=.015)

# ---- the long table
TY0, TY1, TH = 4.4, 13.9, .76
box("wood", (0, (TY0 + TY1) / 2, TH - .03), (1.7, TY1 - TY0, .06), bev=.012)
for y in (TY0 + .5, (TY0 + TY1) / 2, TY1 - .5):
    for x in (-.62, .62):
        box("wood", (x, y, (TH - .06) / 2), (.1, .1, TH - .06), bev=.01)
    box("wood", (0, y, .16), (1.24, .07, .09), bev=.01)
for x in (-.62, .62):
    box("wood", (x, (TY0 + TY1) / 2, TH - .12), (.05, TY1 - TY0 - .9, .12), bev=.008)


def laptop(x, y, face):
    s = face
    box("dark", (x, y, TH + .009), (.235, .335, .016), bev=.005)
    # lid leans away from the sitter; its screen faces them
    lean = .32; h = .225
    cx = x - s * (.117 + math.sin(lean) * h / 2); cz = TH + .018 + math.cos(lean) * h / 2
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); bmesh.ops.scale(b, vec=(.008, .335, h), verts=b.verts)
    from mathutils import Matrix
    M = Matrix.Translation((cx, y, cz)) @ Matrix.Rotation(-s * lean, 4, "Y")
    b.transform(M); me = bpy.data.meshes.new("t"); b.to_mesh(me); bms["dark"].from_mesh(me); b.free()
    e = .0048 * s
    q = [M @ Vector((e, -s * .158, -h / 2 + .01)), M @ Vector((e, s * .158, -h / 2 + .01)), M @ Vector((e, s * .158, h / 2 - .008)), M @ Vector((e, -s * .158, h / 2 - .008))]
    quad("screen", q)


def chair(x, y, face, r=0.0):
    from mathutils import Matrix
    b = bmesh.new()
    def bx(c, s):
        t = bmesh.new(); bmesh.ops.create_cube(t, size=1); bmesh.ops.scale(t, vec=s, verts=t.verts)
        bmesh.ops.bevel(t, geom=t.edges[:], offset=.008, segments=1, affect="EDGES")
        t.transform(Matrix.Translation(c)); me = bpy.data.meshes.new("t"); t.to_mesh(me); b.from_mesh(me); t.free()
    bx((0, 0, .45), (.46, .46, .045))
    for i in (-.2, .2):
        bx((-.2, i, .22), (.04, .04, .44)); bx((.21, i, .46), (.04, .04, .92))
    bx((.21, 0, .88), (.03, .4, .09)); bx((.21, 0, .72), (.02, .4, .04)); bx((.21, 0, .58), (.02, .4, .04))
    for i in (-.1, 0, .1):
        bx((.21, i, .70), (.014, .02, .3))
    b.transform(Matrix.Translation((x, y, 0)) @ Matrix.Rotation(r + (0 if face > 0 else math.pi), 4, "Z"))
    me = bpy.data.meshes.new("t"); b.to_mesh(me); bms["wood"].from_mesh(me); b.free()


def papers(x, y, n, r):
    for i in range(n):
        box("paper", (x + random.uniform(-.004, .004), y + random.uniform(-.004, .004), TH + .0015 + i * .0032), (.21, .297, .003), rot=r + random.uniform(-.03, .03))


def chai(x, y):
    lathe("tea", (x, y, TH), [(0, 0), (.021, 0), (.022, .004), (.0285, .062), (.0, .062)], 20)


for y in (5.6, 7.7, 9.8):
    for s in (-1, 1):
        yy = y + (s * .35)
        laptop(s * .42, yy, s)
        chair(s * 1.12, yy, s, random.uniform(-.25, .25))
        papers(s * .55, yy + .43, random.randint(6, 22), random.uniform(-.2, .2) + 1.57)
        if random.random() < .7:
            chai(s * .3, yy - .33)
for s, y in ((-1, 12.1), (1, 12.4)):
    chair(s * 1.15, y, s, s * .2)
papers(-.52, 12.75, 26, .12); papers(.56, 13.2, 14, -.2)
chai(.36, 12.72)
box("dark", (-.52, 12.2, TH + .012), (.24, .32, .022), rot=.35, bev=.004)
for y in (6.2, 9.2, 12.2):
    box("dark", (0, y, 5.2), (.012, .012, 2.4))
    lathe("brass", (0, y, 3.7), [(.30, 0), (.29, .05), (.24, .15), (.14, .24), (.05, .28), (.03, .36), (0, .36)], 36)

# ---- one object, one lightmap
tex = {"wall": ("wall.jpg", 2.6), "floor": ("floor.jpg", 3.2), "wood": ("wood.jpg", 1.6)}
flat = {"dark": (.05, .052, .058), "brass": (.62, .40, .16), "paper": (.80, .79, .75), "tea": (.42, .17, .06), "screen": (.02, .025, .03)}
objs = []
light = bpy.data.images.new("light", RES, RES, float_buffer=True)
for name, b in bms.items():
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
    if name in ("wood", "dark", "paper", "brass", "tea"):
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
    uv = b.loops.layers.uv.new("UVMap")
    k = tex.get(name, ("", 1))[1]
    for f in b.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            p = l.vert.co
            u, v = ((p.y, p.z), (p.x, p.z), (p.x, p.y))[ax]
            if name == "wood" and f.calc_area() > 0:   # grain runs along the longest edge
                e = max(f.edges, key=lambda q: q.calc_length()); d = e.verts[1].co - e.verts[0].co
                if abs(d.y) > max(abs(d.x), abs(d.z)): u, v = (p.y, p.x + p.z)
                elif abs(d.z) > abs(d.x): u, v = (p.z, p.x + p.y)
                else: u, v = (p.x, p.y + p.z)
            l[uv].uv = (u / k, v / k)
    me = bpy.data.meshes.new(name); b.to_mesh(me)
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); objs.append(o)
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = False
    nt = m.node_tree; bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); bs.inputs["Roughness"].default_value = 1
    bs.inputs["Specular IOR Level"].default_value = 0
    if name in tex:
        t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(f"{OUT}/{tex[name][0]}")
        nt.links.new(t.outputs[0], bs.inputs["Base Color"])
    else:
        bs.inputs["Base Color"].default_value = (*flat[name], 1)
    li = nt.nodes.new("ShaderNodeTexImage"); li.image = light; li.name = "bake"
    nt.nodes.active = li; li.select = True
    me.materials.append(m)
bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.data.uv_layers.new(name="Light"); o.data.uv_layers.active = o.data.uv_layers["Light"]; o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
hall = bpy.context.view_layer.objects.active; hall.name = "hall"
hall.data.uv_layers.active = hall.data.uv_layers["Light"]
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0012, area_weight=0, scale_to_bounds=False)
bpy.ops.object.mode_set(mode="OBJECT")
print("tris", sum(len(p.vertices) - 2 for p in hall.data.polygons))

# ---- the jali as a cut-out, sun and hazy sky
jm = bpy.data.meshes.new("jali")
jm.from_pydata([(-OW / 2, 18.11, OZ), (OW / 2, 18.11, OZ), (OW / 2, 18.11, OZ + OH), (-OW / 2, 18.11, OZ + OH)], [], [(0, 1, 2, 3)])
u = jm.uv_layers.new(name="UVMap")
for l, c in zip(u.data, ((0, 0), (1, 0), (1, 1), (0, 1))): l.uv = c
jo = bpy.data.objects.new("jali", jm); sc.collection.objects.link(jo)
m = bpy.data.materials.new("jali"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
o_, mx, tr, df, im = (nt.nodes.new(t) for t in ("ShaderNodeOutputMaterial", "ShaderNodeMixShader", "ShaderNodeBsdfTransparent", "ShaderNodeBsdfDiffuse", "ShaderNodeTexImage"))
im.image = bpy.data.images.load(f"{OUT}/jali.png"); im.image.colorspace_settings.name = "Non-Color"; im.extension = "EXTEND"
df.inputs[0].default_value = (.72, .55, .36, 1)
nt.links.new(im.outputs[0], mx.inputs[0]); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(df.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o_.inputs[0])
jm.materials.append(m)
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (.86, .92, 1.0, 1); bg.inputs[1].default_value = 2.6
sd = bpy.data.lights.new("sun", "SUN"); sd.energy = SUN_W; sd.angle = .012; sd.color = (1, .80, .55)
so = bpy.data.objects.new("sun", sd); so.rotation_euler = SUN.to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(so)
# the light fittings: a warm bulb under each brass shade
for y in (6.2, 9.2, 12.2):
    pd = bpy.data.lights.new("bulb", "POINT"); pd.energy = 26; pd.color = (1, .68, .36); pd.shadow_soft_size = .06
    po = bpy.data.objects.new("bulb", pd); po.location = (0, y, 3.72); sc.collection.objects.link(po)

hall.select_set(True); bpy.context.view_layer.objects.active = hall
jo.select_set(False); so.select_set(False)
bpy.ops.export_scene.gltf(filepath=f"{OUT}/hall_raw.glb", use_selection=True, export_materials="PLACEHOLDER", export_yup=True, export_normals=True, export_texcoords=True)
sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = SPP
sc.cycles.diffuse_bounces = 7; sc.cycles.max_bounces = 10; sc.cycles.transparent_max_bounces = 12; sc.cycles.sample_clamp_indirect = 6
sc.render.bake.margin = 6; sc.render.bake.use_pass_color = False; sc.render.bake.use_pass_indirect = True


def bake(direct):
    sc.render.bake.use_pass_direct = direct
    bpy.ops.object.bake(type="DIFFUSE")
    a = np.empty(RES * RES * 4, np.float32); light.pixels.foreach_get(a)
    return a.reshape(RES, RES, 4)[..., :3].copy()


so.hide_render = True
sky = bake(True)
so.hide_render = False
for ob in sc.collection.objects:
    if ob.type == "LIGHT" and ob.name.startswith("bulb"): ob.hide_render = True
bg.inputs[1].default_value = 0
sun = bake(False)
# direct sun with the jali taken out: where furniture and walls cast shadow. The page multiplies it by the pattern.
jo.hide_render = True
sc.cycles.samples = 16; sc.render.bake.use_pass_direct = True; sc.render.bake.use_pass_indirect = False
bpy.ops.object.bake(type="DIFFUSE")
a = np.empty(RES * RES * 4, np.float32); light.pixels.foreach_get(a)
np.save(f"{OUT}/light.npy", np.stack([sky, sun, a.reshape(RES, RES, 4)[..., :3]]))
print("done", sky.mean(), sun.mean(), sky.max(), sun.max(), a.max())
