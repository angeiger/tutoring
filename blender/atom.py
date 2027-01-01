"""Carbon atom and benzene as a layered model: build, bake AO, export GLB.

    blender -b --factory-startup -P atom.py -- --work WORKDIR --glb out.glb

1 unit = 1 angstrom, atom centre (and ring centre) at the origin. Every layer is
its own object. Blender is Z-up; the exporter turns +Z into glTF +Y, so the pz
orbital and the benzene ring axis point up in the live scene.
"""
import argparse
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import orbitale as orb  # noqa: E402

R_SHELL = 1.70        # van der Waals radius of carbon
SHELL_WALL = 0.030
FILLET_2S = 0.028     # rounded edges of the cut 2s sphere

LAYERS = {
    "huelle": ["huelle_a", "huelle_b"],
    "p": ["px_plus", "px_minus", "py_plus", "py_minus", "pz_plus", "pz_minus"],
    "s2": ["s2", "s2_innen"],
    "s1": ["s1"],
    "kern": ["kern_protonen", "kern_neutronen"],
    "geruest": ["benzol_geruest"],
    "pi": ["benzol_pi_oben", "benzol_pi_unten"],
}
NAMES = [n for g in LAYERS.values() for n in g]


# --- mesh helpers --------------------------------------------------------------

def add_object(name, verts, faces, normals=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    me.validate()
    me.shade_smooth()
    if normals is not None:
        me.normals_split_custom_set_from_vertices([tuple(map(float, n)) for n in normals])
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def apply_modifiers(ob):
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(deps), depsgraph=deps)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)
    me.name = ob.name


def mesh_arrays(me):
    v = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", v)
    me.calc_loop_triangles()
    t = np.empty(len(me.loop_triangles) * 3, dtype=np.int64)
    me.loop_triangles.foreach_get("vertices", t)
    return v.reshape(-1, 3), t.reshape(-1, 3)


def reduce_surface(verts, tris, target, f, iso, rounds=14):
    """Quadric collapse in Blender, then tangential smoothing on the exact surface."""
    ob = add_object("tmp", verts, tris)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(ob.data)
    bm.free()
    m = ob.modifiers.new("d", "DECIMATE")
    m.ratio = target / len(ob.data.polygons)
    apply_modifiers(ob)
    v, t = mesh_arrays(ob.data)
    bpy.data.objects.remove(ob)
    v = orb.relax(f, iso, v, t, rounds=rounds)
    return v, t, orb.normals(f, v)


def sphere_rows(n, theta_max, phi0=0.0, quads=4):
    """Unit sphere patch around +x: row i has quads*i segments, no pinched pole."""
    pts, rows = [(1.0, 0.0, 0.0)], [[0]]
    closed = quads == 4
    for i in range(1, n + 1):
        th = theta_max * i / n
        cnt = quads * i + (0 if closed else 1)
        row = []
        for j in range(cnt):
            ph = phi0 + math.pi / 2 * j / i
            row.append(len(pts))
            pts.append((math.cos(th), math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph)))
        rows.append(row)
    faces = []
    for i in range(n):
        a, b = rows[i], rows[i + 1]
        for q in range(quads):
            for j in range(i + 1):
                p = a[(q * i + j) % len(a)]
                faces.append((p, b[q * (i + 1) + j], b[(q * (i + 1) + j + 1) % len(b)]))
                if j < i:
                    faces.append((p, b[(q * (i + 1) + j + 1) % len(b)], a[(q * i + j + 1) % len(a)]))
    return np.array(pts), faces, rows


# --- layers ----------------------------------------------------------------------

def build_shell(name, side, n=26):
    """Half of a thin glass sphere with a rounded rim; opens along x."""
    t = SHELL_WALL / 2
    rm = R_SHELL - t
    th = math.acos((t + 0.001) / rm)
    unit, faces, rows = sphere_rows(n, th)
    count = len(unit)
    verts = [unit * R_SHELL, unit * (R_SHELL - SHELL_WALL)]
    norms = [unit, -unit]
    allf = list(faces) + [(a + count, c + count, b + count) for a, b, c in faces]
    rim = unit[rows[-1]]
    radial = rim
    tang = np.cross(np.cross(rim, [1.0, 0, 0]), rim)
    tang /= -np.linalg.norm(tang, axis=1, keepdims=True)   # towards the opening (-x)
    prev, steps = rows[-1], 5
    total = 2 * count
    for s in range(1, steps + 1):
        a = math.pi * s / steps
        nn = radial * math.cos(a) + tang * math.sin(a)
        if s == steps:
            cur = [i + count for i in rows[-1]]
        else:
            verts.append(rim * rm + nn * t)
            norms.append(nn)
            cur = list(range(total, total + len(rim)))
            total += len(rim)
        for j in range(len(rim)):
            k = (j + 1) % len(rim)
            allf += [(prev[j], cur[j], cur[k]), (prev[j], cur[k], prev[k])]
        prev = cur
    v, nrm = np.concatenate(verts), np.concatenate(norms)
    if side < 0:  # rotate half a turn around z, keeps the winding
        v, nrm = v * [-1, -1, 1], nrm * [-1, -1, 1]
    return add_object(name, v, allf, nrm)


def build_cut_sphere(name, r_out, r_in=0.0, n_out=24, n_in=12, fillet=FILLET_2S):
    """Solid part of the 2s orbital; the octant x>0, y<0, z>0 is removed.

    With r_in the part outside the node, without it the small ball inside.
    """
    bm = bmesh.new()

    def patch(n, radius, flip):
        for sx in (1, -1):
            for q in range(4):
                sy, sz = [(1, 1), (-1, 1), (-1, -1), (1, -1)][q]
                if (sx, sy, sz) == (1, -1, 1):
                    continue
                pts, faces, _ = sphere_rows(n, math.pi / 2, 0, quads=1)
                pts = pts * [sx, sy, sz] * radius
                inv = (sx * sy * sz < 0) != flip
                vs = [bm.verts.new(p) for p in pts]
                for f in faces:
                    bm.faces.new([vs[i] for i in (f[::-1] if inv else f)])

    patch(n_out, r_out, False)
    if r_in:
        patch(n_in, r_in, True)

    # three quarter rings that close the cut
    ex, ey, ez = np.array([1.0, 0, 0]), np.array([0, -1.0, 0]), np.array([0, 0, 1.0])
    for u, w, nrm in ((ex, ey, ez), (ey, ez, ex), (ez, ex, ey)):
        if not r_in:   # quarter disc with a regular triangle grid
            rows = [[bm.verts.new(r_out * i / n_out * (u * math.cos(x) + w * math.sin(x)))
                     for x in np.arange(i + 1) * math.pi / 2 / max(i, 1)] for i in range(n_out + 1)]
            for a, b in zip(rows, rows[1:]):
                for j in range(len(a)):
                    bm.faces.new((a[j], b[j], b[j + 1]))
                    if j + 1 < len(a):
                        bm.faces.new((a[j], b[j + 1], a[j + 1]))
            continue
        radii = [(r_out, n_out)]
        # rows get denser towards the node, where the density changes fastest
        for i, r in enumerate((1.38, 1.22, 1.06, 0.92, 0.79, 0.68, 0.59, 0.51, 0.45)):
            radii.append((r, n_out if i < 4 else n_in))
        radii.append((r_in, n_in))
        rings = []
        for r, n in radii:
            a = np.arange(n + 1) * math.pi / 2 / n
            rings.append([bm.verts.new(r * (u * math.cos(x) + w * math.sin(x))) for x in a])
        fs = []
        for a, b in zip(rings, rings[1:]):
            if len(a) == len(b):
                for j in range(len(a) - 1):
                    fs += [(a[j], a[j + 1], b[j + 1]), (a[j], b[j + 1], b[j])]
            else:
                for j in range(len(b) - 1):
                    fs += [(b[j], a[2 * j], a[2 * j + 1]), (b[j], a[2 * j + 1], b[j + 1]),
                           (b[j + 1], a[2 * j + 1], a[2 * j + 2])]
        for f in fs:
            face = bm.faces.new(f)
            face.normal_update()
            if face.normal.dot(nrm) < 0:
                face.normal_flip()
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if not r_in:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    b = ob.modifiers.new("bevel", "BEVEL")
    b.width, b.segments, b.limit_method, b.angle_limit = fillet, 4, "ANGLE", math.radians(40)
    b.harden_normals = True
    ob.modifiers.new("tri", "TRIANGULATE").keep_custom_normals = True
    apply_modifiers(ob)
    # brightness on the cut faces follows the density |psi|^2 of each part (1 elsewhere),
    # so both sides fade towards the nodal surface
    v, _ = mesh_arrays(ob.data)
    n = np.empty(len(v) * 3)
    ob.data.vertices.foreach_get("normal", n)
    flat = np.clip((np.abs(n.reshape(-1, 3)).max(1) - 0.9) / 0.1, 0, 1)
    r = np.linalg.norm(v, axis=1)
    on_cut = (v * [1, -1, 1] > -1e-3).all(1) & (r > r_in + 1e-3) & (r < r_out - 1e-3)
    rel = orb.psi_2s(r) ** 2 / (orb.psi_2s(np.linspace(r_in, r_out, 500)) ** 2).max()
    dens = np.where(on_cut, 1 - flat * (1 - rel) * (0.80 if r_in else 0.50), 1.0)
    ob.data.attributes.new("dichte", "FLOAT", "POINT").data.foreach_set("value", dens.astype(np.float32))
    return ob


def build_ball(name, radius, subdiv):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    v, t = mesh_arrays(me)
    bpy.data.meshes.remove(me)
    return add_object(name, v, t, v / np.linalg.norm(v, axis=1, keepdims=True))


def join(name, parts):
    """Merge (verts, faces, normals) triples into one object."""
    off, vs, fs, ns = 0, [], [], []
    for v, f, n in parts:
        vs.append(v)
        ns.append(n)
        fs.append(np.asarray(f) + off)
        off += len(v)
    return add_object(name, np.concatenate(vs), np.concatenate(fs), np.concatenate(ns))


def ball_part(centre, radius, subdiv):
    ob = build_ball("tmp", radius, subdiv)
    v, t = mesh_arrays(ob.data)
    bpy.data.objects.remove(ob)
    return v + centre, t, v / np.linalg.norm(v, axis=1, keepdims=True)


def rod_part(a, b, radius, seg=20):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    u = np.cross(d, [0, 0, 1.0])
    u /= np.linalg.norm(u)
    w = np.cross(d, u)
    ang = np.arange(seg) * 2 * math.pi / seg
    n = np.outer(np.cos(ang), u) + np.outer(np.sin(ang), w)
    v = np.concatenate([a + n * radius, b + n * radius])
    f = []
    for j in range(seg):
        k = (j + 1) % seg
        f += [(j, k, seg + k), (j, seg + k, seg + j)]
    return v, f, np.concatenate([n, n])


def build_all(work, detail=1):
    """Create every layer from the computed surfaces and return {name: object}.

    detail=1 is the web model, detail=2 doubles the edge count for the stills.
    """
    fine = detail - 1
    d = np.load(Path(work) / "netze.npz")
    out = {}
    out["huelle_a"] = build_shell("huelle_a", -1, 26 * detail)
    out["huelle_b"] = build_shell("huelle_b", +1, 26 * detail)

    # one exact lobe, turned into six; pure rotations keep the winding
    iso = float(d["iso_p"])
    v, t, n = reduce_surface(d["lobe_v"], d["lobe_t"], 3000 * detail**2, orb.psi_2p, iso)
    err = abs(orb.psi_2p(v) / iso - 1).max()
    print(f"lobe after reduction: {len(t)} triangles, max |psi| error {err:.2%}")
    rot = {  # columns: images of x, y, z
        "pz_plus": [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
        "pz_minus": [[1, 0, 0], [0, -1, 0], [0, 0, -1]],
        "px_plus": [[0, 0, 1], [0, 1, 0], [-1, 0, 0]],
        "px_minus": [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
        "py_plus": [[1, 0, 0], [0, 0, 1], [0, -1, 0]],
        "py_minus": [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
    }
    for name, m in rot.items():
        m = np.array(m, float)
        out[name] = add_object(name, v @ m.T, t, n @ m.T)

    out["s2"] = build_cut_sphere("s2", float(d["r_2s"]), float(d["r_2s_gap"]),
                                 n_out=24 * detail, n_in=12 * detail)
    out["s2_innen"] = build_cut_sphere("s2_innen", float(d["r_2s_core"]), n_out=14 * detail, fillet=0.010)
    out["s1"] = build_ball("s1", float(d["r_1s"]), 5 + fine)

    rn = float(d["r_nucleon"])
    out["kern_protonen"] = join("kern_protonen", [ball_part(p, rn, 4 + fine) for p in d["protons"]])
    out["kern_neutronen"] = join("kern_neutronen", [ball_part(p, rn, 4 + fine) for p in d["neutrons"]])

    parts, c = [], orb.carbon_positions()
    for i in range(6):
        h = c[i] * (orb.CC + orb.CH) / orb.CC
        parts += [ball_part(c[i], 0.17, 4 + fine), ball_part(h, 0.11, 3 + fine),
                  rod_part(c[i], c[(i + 1) % 6], 0.065, 20 * detail),
                  rod_part(c[i], h, 0.05, 20 * detail)]
    out["benzol_geruest"] = join("benzol_geruest", parts)

    iso = float(d["iso_pi"])
    v, t, n = reduce_surface(d["ring_v"], d["ring_t"], 6000 * detail**2, orb.pi_amplitude, iso)
    err = abs(orb.pi_amplitude(v) / iso - 1).max()
    print(f"pi ring after reduction: {len(t)} triangles, max amplitude error {err:.2%}")
    flip = np.array([1, -1, -1])
    out["benzol_pi_oben"] = add_object("benzol_pi_oben", v, t, n)
    out["benzol_pi_unten"] = add_object("benzol_pi_unten", v * flip, t, n * flip)
    assert sorted(out) == sorted(NAMES)
    return out


# --- ambient occlusion ---------------------------------------------------------------

def bake_ao(objs, samples=128):
    """Cycles AO into the point colours of each layer, layer by layer."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.render.threads_mode, sc.render.threads = "FIXED", 3
    sc.render.bake.target = "VERTEX_COLORS"
    sc.render.bake.use_clear = True
    if sc.world is None:
        sc.world = bpy.data.worlds.new("World")
    mat = bpy.data.materials.new("bake")
    reach = {"huelle": 1.2, "p": 0.8, "s2": 1.0, "s1": 0.3, "kern": 0.09, "geruest": 0.5, "pi": 0.8}
    for layer, names in LAYERS.items():
        # p orbitals: only the two lobes of one orbital see each other
        groups = [names[i:i + 2] for i in range(0, 6, 2)] if layer == "p" else [names]
        sc.world.light_settings.distance = reach[layer]
        for group in groups:
            for n, ob in objs.items():
                ob.hide_render = n not in group
            for n in group:
                ob = objs[n]
                me = ob.data
                while me.color_attributes:
                    me.color_attributes.remove(me.color_attributes[0])
                col = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
                me.color_attributes.active_color = col
                me.color_attributes.render_color_index = 0
                me.materials.clear()
                me.materials.append(mat)
                bpy.ops.object.select_all(action="DESELECT")
                ob.select_set(True)
                bpy.context.view_layer.objects.active = ob
                bpy.ops.object.bake(type="AO")
                a = np.empty(len(me.vertices) * 4, np.float32)
                col.data.foreach_get("color", a)
                a = a.reshape(-1, 4)
                g = np.clip(a[:, :1], 0, 1)
                if n == "s2_innen":   # hidden in a narrow pit, would come out almost black
                    g = np.clip(g / np.quantile(g, 0.9), 0.25, 1)
                if "dichte" in me.attributes:
                    k = np.empty(len(me.vertices), np.float32)
                    me.attributes["dichte"].data.foreach_get("value", k)
                    g = g * k[:, None]
                a[:, :3], a[:, 3] = g, 1
                col.data.foreach_set("color", a.ravel())
                print(f"AO {n:<16} min {g.min():.2f} mean {g.mean():.2f} max {g.max():.2f}")
    for ob in objs.values():
        ob.hide_render = False
        ob.data.materials.clear()


def export_glb(objs, path):
    """Each layer becomes an untransformed node NAME with one mesh child NAME_netz.

    gltf-transform quantize stores an offset and scale on the node that holds the
    mesh. Thanks to the extra parent, NAME itself keeps the identity transform and
    its origin in the atom centre.
    """
    parents = []
    for n, ob in objs.items():
        ob.name = ob.data.name = n + "_netz"
        e = bpy.data.objects.new(n, None)
        bpy.context.scene.collection.objects.link(e)
        ob.parent = e
        parents.append(e)
    bpy.ops.object.select_all(action="DESELECT")
    for o in parents + list(objs.values()):
        o.select_set(True)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format="GLB", use_selection=True, export_yup=True,
        export_normals=True, export_texcoords=False, export_tangents=False,
        export_materials="NONE", export_vertex_color="ACTIVE",
        export_active_vertex_color_when_no_material=True,
        export_animations=False, export_cameras=False, export_lights=False)


def empty_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", type=Path, required=True)
    ap.add_argument("--glb", type=Path, required=True)
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
    empty_scene()
    objs = build_all(args.work)
    total = 0
    for n in NAMES:
        k = len(mesh_arrays(objs[n].data)[1])
        total += k
        print(f"triangles {n:<16} {k:>7}")
    print(f"triangles {'total':<16} {total:>7}")
    bake_ao(objs)
    export_glb(objs, args.glb)


if __name__ == "__main__":
    main()
