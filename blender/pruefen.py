#!/usr/bin/env python3
"""Checks the exported atom.glb against the contract with the live scene."""
import gzip
import json
import struct
import sys
from pathlib import Path

NAMES = """huelle_a huelle_b px_plus px_minus py_plus py_minus pz_plus pz_minus s2 s2_innen s1
kern_protonen kern_neutronen benzol_geruest benzol_pi_oben benzol_pi_unten""".split()

raw = Path(sys.argv[1]).read_bytes()
size = struct.unpack_from("<I", raw, 12)[0]
g = json.loads(raw[20:20 + size])
errors, total = [], 0


def expect(ok, text):
    if not ok:
        errors.append(text)


roots = {g["nodes"][i]["name"]: g["nodes"][i] for i in g["scenes"][0]["nodes"]}
expect(sorted(roots) == sorted(NAMES), f"root nodes: {sorted(roots)}")
for name in NAMES:
    node = roots.get(name, {})
    expect(not {"translation", "rotation", "scale", "matrix"} & set(node), f"{name} is transformed")
    kids = node.get("children", [])
    expect(len(kids) == 1, f"{name}: {len(kids)} children")
    for k in kids:
        prims = g["meshes"][g["nodes"][k]["mesh"]]["primitives"]
        expect(len(prims) == 1, f"{name}: {len(prims)} primitives")
        for p in prims:
            expect({"POSITION", "NORMAL", "COLOR_0"} <= set(p["attributes"]), f"{name}: {p['attributes']}")
            total += g["accessors"][p["indices"]]["count"] // 3
            print(f"{name:<16}{g['accessors'][p['indices']]['count'] // 3:>8} triangles")
packed = len(gzip.compress(raw, 9))
expect(not g.get("images") and not g.get("textures"), "textures found")
expect(set(g.get("extensionsUsed", [])) <= {"KHR_mesh_quantization"}, str(g.get("extensionsUsed")))
expect(total <= 120_000, "too many triangles")
expect(packed <= 900_000, "too large")
print(f"{'total':<16}{total:>8} triangles, {len(raw):,} bytes raw, {packed:,} bytes gzip -9")
if errors:
    sys.exit("atom.glb: " + "; ".join(errors))
