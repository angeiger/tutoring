"""Still images of the layered carbon atom (Cycles on the CPU, denoised with OIDN).

    blender -b --factory-startup -P bilder.py -- --work WORKDIR --out OUTDIR \
        [--only 4-s-orbital-quer,...] [--scale 0.25] [--samples 16]

Objects are rendered with a transparent film and then composited here, so the
border of every picture is exactly the page colour #0B1716.
"""
import argparse
import math
import struct
import sys
import time
import zlib
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import atom  # noqa: E402

BG = "#0B1716"
PLUS, MINUS = "#2DD4BF", "#FFB454"      # signs of the wave function
GLASS = "#DDF3EF"
PROTON, NEUTRON = "#D4944C", "#7F8E8B"  # muted sodium yellow and cool grey, as in the live scene
BONES = "#F7F5F0"


def lin(hex_):
    c = np.array([int(hex_[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


# --- materials ---------------------------------------------------------------------

class Nodes:
    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.t = self.mat.node_tree
        self.t.nodes.clear()

    def add(self, kind, inputs=None, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            if isinstance(v, bpy.types.NodeSocket):
                self.t.links.new(v, n.inputs[k])
            else:
                n.inputs[k].default_value = v
        return n

    def math(self, op, a, b=0.0, clamp=False):
        return self.add("ShaderNodeMath", {0: a, 1: b}, operation=op, use_clamp=clamp).outputs[0]

    def mix(self, fac, a, b):
        return self.add("ShaderNodeMixShader", {0: fac, 1: a, 2: b}).outputs[0]

    def plus(self, a, b):
        return self.add("ShaderNodeAddShader", {0: a, 1: b}).outputs[0]

    def rim(self, power):
        """0 where the surface faces the camera, 1 at the silhouette."""
        f = self.add("ShaderNodeLayerWeight", {"Blend": 0.5}).outputs["Facing"]
        return self.math("POWER", f, power)

    def schlick(self, f0=0.04):
        """Fresnel reflection, equal on both sides of a wall.

        The built-in Fresnel node switches to total internal reflection on back
        faces, which paints a black ring into thin glass.
        """
        return self.math("ADD", self.math("MULTIPLY", self.rim(5.0), 1 - f0), f0)

    def done(self, shader):
        o = self.add("ShaderNodeOutputMaterial")
        self.t.links.new(shader, o.inputs["Surface"])
        return self.mat


def rgba(c):
    return (*[float(x) for x in c], 1.0)


def satin_glass(name, hex_, level=1.0, core=0.62, glow=0.26, rim_glow=0.50, rough=0.34, density=False, gloss=1.0):
    """Coloured, frosted glass. `level` < 1 dims the layer into the background."""
    n, c = Nodes(name), lin(hex_)
    diff = n.add("ShaderNodeBsdfDiffuse", {"Color": rgba(c)}).outputs[0]
    trans = n.add("ShaderNodeBsdfTranslucent", {"Color": rgba(c)}).outputs[0]
    body = n.mix(0.42, diff, trans)
    edge = n.rim(2.4)
    em = n.add("ShaderNodeEmission", {
        "Color": rgba(c),
        "Strength": n.math("ADD", n.math("MULTIPLY", edge, rim_glow), glow)}).outputs[0]
    body = n.plus(body, em)
    if density:  # cut 2s sphere: brightness follows |psi|^2 on the cut faces
        a = n.add("ShaderNodeAttribute", attribute_name="dichte").outputs["Fac"]
        black = n.add("ShaderNodeBsdfDiffuse", {"Color": rgba(lin(BG) * 0.5)}).outputs[0]
        body = n.mix(a, black, body)
    clear = n.add("ShaderNodeBsdfTransparent").outputs[0]
    # more glass than paint in the middle, dense at the silhouette
    opac = n.math("ADD", n.math("MULTIPLY", n.rim(1.3), 1 - core), core, clamp=True)
    body = n.mix(opac, clear, body)
    # only the outside mirrors the lights, upside-down inner reflections look restless
    front = n.math("SUBTRACT", 1.0, n.add("ShaderNodeNewGeometry").outputs["Backfacing"])
    fres = n.math("MULTIPLY", n.math("MULTIPLY", n.schlick(), front), gloss)
    gloss = n.add("ShaderNodeBsdfGlossy", {"Color": (1, 1, 1, 1), "Roughness": rough}).outputs[0]
    sharp = n.add("ShaderNodeBsdfGlossy", {"Color": (1, 1, 1, 1), "Roughness": 0.10}).outputs[0]
    body = n.mix(fres, body, n.mix(0.30, gloss, sharp))
    return n.done(n.mix(level, clear, body) if level < 1 else body)


def clear_glass(name, level=1.0, rim_glow=0.45, tint=GLASS, power=9.0):
    """Thin clear glass without refraction: the same trick as the live Fresnel shader."""
    n, c = Nodes(name), lin(tint)
    clear = n.add("ShaderNodeBsdfTransparent").outputs[0]
    fres = n.schlick()
    gloss = n.add("ShaderNodeBsdfGlossy", {"Color": (1, 1, 1, 1), "Roughness": 0.035}).outputs[0]
    # the far wall shows the window upside down, keep that quiet
    back = n.add("ShaderNodeNewGeometry").outputs["Backfacing"]
    fres = n.math("MULTIPLY", fres, n.math("SUBTRACT", 1.0, n.math("MULTIPLY", back, 0.7)))
    s = n.mix(fres, clear, gloss)
    em = n.add("ShaderNodeEmission", {
        "Color": rgba(c), "Strength": n.math("MULTIPLY", n.rim(power), rim_glow)}).outputs[0]
    s = n.plus(s, em)
    return n.done(n.mix(level, clear, s) if level < 1 else s)


def matte(name, hex_, level=1.0, rough=0.55, spec=0.35, glow=0.0):
    n = Nodes(name)
    p = n.add("ShaderNodeBsdfPrincipled", {
        "Base Color": rgba(lin(hex_)), "Roughness": rough, "Specular IOR Level": spec,
        "Emission Color": rgba(lin(hex_)), "Emission Strength": glow}).outputs[0]
    clear = n.add("ShaderNodeBsdfTransparent").outputs[0]
    return n.done(n.mix(level, clear, p) if level < 1 else p)


def paint(objs, level, glass=1.0, ember=0.0, rims=0.50, faint=(), gloss=1.0):
    """Assign materials; `level` maps object name to brightness (0 hides it)."""
    for name, ob in objs.items():
        lv = level.get(name, 0.0)
        ob.hide_render = lv <= 0
        ob.visible_shadow = not name.startswith("huelle")   # clear glass, saves time
        ob.visible_glossy = False   # reflections show the lights and the room only
        if lv <= 0:
            continue
        if name.startswith("huelle"):
            m = clear_glass(name, lv)
        elif name in faint:         # empty orbital: only a tinted glass skin
            m = clear_glass(name, lv, rim_glow=0.75, tint=MINUS if name.endswith("minus") else PLUS, power=2.6)
        elif name in ("kern_protonen", "kern_neutronen"):
            m = matte(name, PROTON if name == "kern_protonen" else NEUTRON, lv, glow=ember)
        elif name == "benzol_geruest":
            m = matte(name, BONES, lv, rough=0.38, spec=0.5)
        else:
            minus = name.endswith("_minus") or name in ("s2_innen", "benzol_pi_unten")
            core = {"s1": 0.24, "s2": 0.80, "s2_innen": 0.90}.get(name, 0.62)
            if name.startswith("benzol"):
                core = 0.24
            m = satin_glass(name, MINUS if minus else PLUS, lv, core=core * glass, rim_glow=rims,
                            glow={"s2": 0.05, "s2_innen": 0.30, "s1": 0.34}.get(name, 0.24), density=name in ("s2", "s2_innen"), gloss=gloss)
        ob.data.materials.clear()
        ob.data.materials.append(m)


# --- shots ------------------------------------------------------------------------------

P = ["px_plus", "px_minus", "py_plus", "py_minus", "pz_plus", "pz_minus"]


def lv(**kw):
    """Expand short names: p=1 sets all six lobes, huelle=1 both halves, ..."""
    out = {}
    for k, v in kw.items():
        names = {"p": P, "px": P[:2], "py": P[2:4], "pz": P[4:], "huelle": atom.LAYERS["huelle"],
                 "s2": atom.LAYERS["s2"], "kern": atom.LAYERS["kern"],
                 "pi": atom.LAYERS["pi"]}.get(k, [k])
        out.update({n: v for n in names})
    return out


# view: yaw, pitch in degrees. size: visible height in angstrom at the focus plane.
# put: layer -> (x, y, depth). x and y are screen positions in picture heights from
# the centre, depth is the extra distance in camera distances (1 = half as large).
WHOLE = dict(huelle=1, px=.42, py=.42, pz=.15, s1=.9, kern=1)
SHOTS = {
    "1-atom": dict(
        view=(30, 20), level=lv(**WHOLE), glass=.24, ember=1.6, rims=.8, gloss=.35, rim=.45, quer=dict(size=4.2), hoch=dict(size=4.5)),
    "2-huelle": dict(
        view=(24, 16), level=lv(huelle=1, p=.085, s1=.35, kern=.5), gloss=.5,
        quer=dict(size=5.0, put=dict(huelle_a=(-.23, 0, 0), huelle_b=(.23, 0, 0))),
        hoch=dict(size=6.4, put=dict(huelle_a=(-.13, -.15, 0), huelle_b=(.13, .15, 0)))),
    "3-p-orbitale": dict(
        # a shorter lens turns px and py towards the camera's picture plane
        view=(45, 58), lens=40, level=lv(px=1, py=1, pz=.8), glass=.34, rims=.8,
        faint=("pz_plus", "pz_minus"), no_rim=("pz_plus", "pz_minus"),
        quer=dict(size=6.2, put=dict(py=(-.29, -.14, 0), px=(.29, -.14, 0), pz=(0, .22, .25))),
        hoch=dict(size=7.7, put=dict(py=(-.20, -.16, 0), px=(.20, -.16, 0), pz=(0, .20, .05)))),
    "4-s-orbital": dict(
        view=(42, 31), level=lv(s2=1, p=.08, huelle=.5, s1=.7, kern=1),
        quer=dict(size=4.2, put=dict(s2=(.12, 0, 0), p=(-.36, .17, .8), huelle=(-.36, .17, .8),
                                     s1=(.49, -.33, 0), kern=(.49, -.33, 0))),
        hoch=dict(size=4.9, put=dict(s2=(.04, -.06, 0), p=(-.2, .26, 1), huelle=(-.2, .26, 1),
                                     s1=(.31, -.37, 0), kern=(.31, -.37, 0)))),
    "5-innere-schale": dict(
        view=(42, 31), level=lv(s1=1, kern=1, s2=.22, huelle=.5), fstop=6,
        quer=dict(size=.85, put=dict(s1=(.14, -.08, 0), kern=(.14, -.08, 0),
                                     s2=(-.17, .04, 4), huelle=(-.17, .04, 4))),
        hoch=dict(size=.95, put=dict(s1=(.09, -.15, 0), kern=(.09, -.15, 0),
                                     s2=(-.04, .08, 4), huelle=(-.04, .08, 4)))),
    "6-kern": dict(
        view=(42, 31), level=lv(kern=1, s1=.20, s2=.10, huelle=.35), fstop=6,
        quer=dict(size=.50, put=dict(kern=(.08, -.03, 0), s1=(-.10, .02, .25),
                                     s2=(-.16, .03, 7), huelle=(-.16, .03, 7))),
        hoch=dict(size=.58, put=dict(kern=(.04, -.07, 0), s1=(-.03, .04, .25),
                                     s2=(-.02, .05, 6.3), huelle=(-.02, .05, 6.3)))),
    "7-benzol": dict(
        view=(15, 42), level=lv(benzol_geruest=1, pi=1),
        quer=dict(size=4.7), hoch=dict(size=6.5)),
    "og-hintergrund": dict(
        view=(30, 20), level=lv(**WHOLE), glass=.24, ember=1.6, rims=.8, gloss=.35, rim=.45,
        og=dict(size=4.3, res=(1200, 630), centre=(-2.1, 0))),
}
SIZES = {"quer": (1600, 1200), "hoch": (1000, 1100)}


def softbox(name, loc, target, up, w, h, power, color):
    """Area light that fades out towards its edges, so reflections look soft."""
    l = bpy.data.lights.new(name, "AREA")
    l.shape, l.size, l.size_y = "RECTANGLE", w, h
    l.energy, l.color = power, [float(c) for c in color]
    l.use_nodes = True
    t = l.node_tree
    em = next(n for n in t.nodes if n.type == "EMISSION")
    tc = t.nodes.new("ShaderNodeTexCoord")
    sep = t.nodes.new("ShaderNodeSeparateXYZ")
    t.links.new(tc.outputs["UV"], sep.inputs[0])
    val = None
    for ax in "XY":
        d = None
        for op, arg in (("SUBTRACT", .5), ("ABSOLUTE", 0), ("SMOOTH", None)):
            if op == "SMOOTH":
                m = t.nodes.new("ShaderNodeMapRange")
                m.interpolation_type = "SMOOTHERSTEP"
                for k, v in (("From Min", .5), ("From Max", .18)):
                    m.inputs[k].default_value = v
                t.links.new(d, m.inputs["Value"])
                d = m.outputs["Result"]
            else:
                m = t.nodes.new("ShaderNodeMath")
                m.operation = op
                t.links.new(d or sep.outputs[ax], m.inputs[0])
                m.inputs[1].default_value = arg
                d = m.outputs[0]
        if val is None:
            val = d
        else:
            m = t.nodes.new("ShaderNodeMath")
            m.operation = "MULTIPLY"
            t.links.new(val, m.inputs[0])
            t.links.new(d, m.inputs[1])
            val = m.outputs[0]
    t.links.new(val, em.inputs["Strength"])
    o = bpy.data.objects.new(name, l)
    z = (Vector(loc) - Vector(target)).normalized()
    x = Vector(up).cross(z).normalized()
    o.matrix_world = Matrix.Translation(loc) @ Matrix((x, z.cross(x), z)).transposed().to_4x4()
    o.visible_camera = False
    bpy.context.scene.collection.objects.link(o)
    return o


def stage(objs, shot, fmt):
    sc = bpy.context.scene
    for o in [o for o in sc.collection.objects if o.type in ("LIGHT", "CAMERA")]:
        bpy.data.objects.remove(o)
    cfg = {**shot, **shot[fmt]}
    yaw, pitch = (math.radians(a) for a in cfg["view"])
    back = -Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch)))
    right = Vector((math.cos(yaw), math.sin(yaw), 0))
    up = right.cross(back)
    at = lambda v: right * v[0] + up * v[1] + back * v[2]

    size, lens = cfg["size"], cfg.get("lens", 70)
    dist = size * lens / 24
    offsets = {}
    for k, (x, y, d) in cfg.get("put", {}).items():
        v = (x * size * (1 + d), y * size * (1 + d), d * dist)
        offsets.update({n: v for n in lv(**{k: 1})})
    for n, ob in objs.items():
        ob.matrix_world = Matrix.Translation(at(offsets.get(n, (0, 0, 0))))
    paint(objs, cfg["level"], cfg.get("glass", 1.0), cfg.get("ember", 0.0), cfg.get("rims", 0.5),
          cfg.get("faint", ()), cfg.get("gloss", 1.0))

    w, h = cfg.get("res", SIZES.get(fmt))
    centre = at((*cfg.get("centre", (0, 0)), 0))
    cam = bpy.data.cameras.new("cam")
    cam.sensor_fit, cam.sensor_height = "VERTICAL", 24
    cam.lens = lens
    cam.clip_start, cam.clip_end = dist / 100, 200
    cam.dof.use_dof = True
    cam.dof.focus_distance = dist
    cam.dof.aperture_fstop = cfg.get("fstop", 2.0) * 0.05 / size * 20
    co = bpy.data.objects.new("cam", cam)
    co.matrix_world = Matrix.Translation(centre - back * dist) @ Matrix(
        (right, up, -back)).transposed().to_4x4()
    sc.collection.objects.link(co)
    sc.camera = co

    # light rig in camera axes, scaled with the visible height
    s = size / 4.3
    L = lambda v: at(Vector(v) * s)
    g = s * s
    softbox("key", L((-3.8, 4.0, -3.6)), (0, 0, 0), up, 4.5 * s, 8.0 * s, 1550 * g, (1.0, 0.985, 0.96))
    rim = softbox("rim", L((4.6, 1.8, 4.2)), (0, 0, 0), up, .8 * s, 7.0 * s, 900 * g * cfg.get("rim", 1.0), lin(MINUS))
    fill = softbox("fill", L((4.5, -2.6, -3.0)), (0, 0, 0), up, 3.5 * s, 3.5 * s, 90 * g, lin("#E6ECEA"))
    fill.visible_glossy = False   # one window in the glass is enough
    # the yellow edge light belongs to the active layer only
    active = bpy.data.collections.new("active")
    for n, ob in objs.items():
        if cfg["level"].get(n, 0) > 0.4 and n not in cfg.get("no_rim", ()):
            active.objects.link(ob)
    rim.light_linking.receiver_collection = active
    return w, h


# --- compositing ------------------------------------------------------------------------

def blur(img, sigma):
    """Separable gaussian with zero padding (numpy only)."""
    r = int(3 * sigma) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    for ax in (0, 1):
        n = img.shape[ax]
        m = n + 2 * r
        f = np.fft.rfft(img, m, axis=ax)
        kf = np.fft.rfft(k, m).reshape([-1 if i == ax else 1 for i in range(img.ndim)])
        img = np.take(np.fft.irfft(f * kf, m, axis=ax), np.arange(r, r + n), axis=ax)
    return img


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * x * (x * (6 * x - 15) + 10)


def composite(px, seed=1):
    """px: linear premultiplied RGBA, top row first. Returns 8 bit sRGB."""
    h, w = px.shape[:2]
    bg = lin(BG)
    rgb, a = px[..., :3].astype(float), np.clip(px[..., 3:4], 0, 1).astype(float)
    glow = blur(np.maximum(rgb - 0.35, 0), h / 40) * 0.07 + blur(rgb, h / 9) * 0.05
    add = rgb - a * bg + glow                       # light on top of the page colour
    # shoulder: everything below 0.7 stays exact, highlights roll off towards 1
    y = bg + add
    peak = y.max(-1, keepdims=True)
    knee = 0.70
    roll = knee + (1 - knee) * (1 - np.exp(-(peak - knee) / (1 - knee)))
    y = np.where(peak > knee, y * roll / np.maximum(peak, 1e-6), y)
    # fade to the page colour towards every border
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)) / min(w, h)
    m = smooth((edge - 0.004) / 0.06)[..., None]
    y = bg + (y - bg) * m
    y = np.clip(y, 0, 1)
    s = np.where(y <= 0.0031308, y * 12.92, 1.055 * y ** (1 / 2.4) - 0.055) * 255
    flat = np.array([int(BG[i:i + 2], 16) for i in (1, 3, 5)])
    # triangular dither against banding, faded in so that the border stays exact
    rng = np.random.default_rng(seed)
    noise = (rng.random((h, w, 1)) - rng.random((h, w, 1))) * np.clip(np.abs(s - flat).max(-1, keepdims=True), 0, 1)
    out = np.clip(np.rint(s + noise * 0.8), 0, 255).astype(np.uint8)
    out[(np.abs(s - flat) < 0.5).all(-1)] = flat
    return out


def write_png(path, img):
    h, w = img.shape[:2]
    left = np.concatenate([np.zeros_like(img[:, :1]), img[:, :-1]], 1)
    upper = np.concatenate([np.zeros_like(img[:1]), img[:-1]], 0)
    rows = []
    for flt, pred in ((0, None), (1, left), (2, upper)):
        d = img if pred is None else (img.astype(np.int16) - pred).astype(np.uint8)
        d = d.reshape(h, -1)
        rows.append((flt, d, np.abs(d.astype(np.int8).astype(int)).sum(1)))
    best = np.argmin([r[2] for r in rows], 0)
    raw = b"".join(bytes([rows[b][0]]) + rows[b][1][y].tobytes() for y, b in enumerate(best))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    Path(path).write_bytes(
        b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
        + chunk(b"sRGB", b"\0") + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


# --- main ---------------------------------------------------------------------------------

def setup(samples):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    c = sc.cycles
    c.device, c.samples = "CPU", samples
    c.use_adaptive_sampling, c.adaptive_threshold = True, 0.02
    c.use_denoising, c.denoiser = True, "OPENIMAGEDENOISE"
    c.denoising_input_passes = "RGB_ALBEDO_NORMAL"
    c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 4, 2, 2
    c.transmission_bounces, c.transparent_max_bounces = 2, 32
    c.caustics_reflective = c.caustics_refractive = False
    c.sample_clamp_indirect = 4
    c.use_light_tree = False      # three lights only: half the render time, same picture
    sc.render.threads_mode, sc.render.threads = "FIXED", 3
    sc.render.film_transparent = True
    sc.render.use_persistent_data = False
    sc.view_settings.view_transform = "Standard"
    sc.world = bpy.data.worlds.new("dark")
    sc.world.cycles.sampling_method = "NONE"
    # dark room, slightly brighter above: gives the clear glass something to reflect
    sc.world.use_nodes = True
    t = sc.world.node_tree
    tc, sep = t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeSeparateXYZ")
    ramp = t.nodes.new("ShaderNodeMapRange")
    ramp.inputs["From Min"].default_value, ramp.inputs["To Min"].default_value = -0.6, 1.0
    ramp.inputs["To Max"].default_value = 7.0
    bgn = next(n for n in t.nodes if n.type == "BACKGROUND")
    bgn.inputs["Color"].default_value = rgba(lin(BG) * 1.3)
    t.links.new(tc.outputs["Generated"], sep.inputs[0])
    t.links.new(sep.outputs["Z"], ramp.inputs["Value"])
    t.links.new(ramp.outputs[0], bgn.inputs["Strength"])
    sc.render.image_settings.file_format = "OPEN_EXR"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.image_settings.color_depth = "16"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--only", default="")
    ap.add_argument("--scale", type=float, default=1.0)
    ap.add_argument("--samples", type=int, default=24)
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
    atom.empty_scene()
    objs = atom.build_all(args.work, detail=2)
    setup(args.samples)
    args.out.mkdir(parents=True, exist_ok=True)
    jobs = [(n if f == "og" else f"{n}-{f}", s, f) for n, s in SHOTS.items() for f in ("quer", "hoch", "og") if f in s]
    only = [o for o in args.only.split(",") if o]
    sc = bpy.context.scene
    for name, shot, fmt in jobs:
        if only and not any(name.startswith(o) for o in only):
            continue
        t = time.time()
        w, h = stage(objs, shot, fmt)
        sc.render.resolution_x, sc.render.resolution_y = round(w * args.scale), round(h * args.scale)
        exr = args.work / f"{name}.exr"
        sc.render.filepath = str(exr)
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(str(exr))
        px = np.empty(len(im.pixels), np.float32)
        im.pixels.foreach_get(px)
        px = px.reshape(im.size[1], im.size[0], 4)[::-1]
        bpy.data.images.remove(im)
        exr.unlink()
        write_png(args.out / f"{name}.png", composite(px))
        print(f"BILD {name} {time.time() - t:.0f} s", flush=True)


if __name__ == "__main__":
    main()
