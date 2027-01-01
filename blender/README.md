# 3D model and still images

Everything is computed and rendered by scripts. There is no hand-made .blend file.

```
./bauen.sh                          # surfaces -> atom.glb -> all pictures
./bauen.sh modell                   # only the surfaces and atom.glb (about 1 minute)
./bauen.sh bilder                   # only the pictures (an hour or more on 4 cores)
./bauen.sh bilder 7-benzol-quer     # one picture, comma-separated name prefixes
python3 orbitale.py --test          # only the control values
```

| File | Runs in | Does |
|---|---|---|
| `orbitale.py` | system Python (numpy, scipy, scikit-image) | wave functions, 90 % surfaces, control values, nucleus |
| `atom.py` | Blender | meshes, ambient occlusion in vertex colours, GLB export |
| `pruefen.py` | system Python | checks names, origins, attributes and size of the GLB |
| `bilder.py` | Blender | still images, composited onto `#0B1716` |

Output goes to `site/src/assets/3d/`, intermediate files to `$ARBEIT` (default: temp folder).

## Requirements

- Official Blender 5.3.1 in `~/.local/opt/` (the apt package lacks OpenImageDenoise), or set `BLENDER`.
- Node in `~/.local/opt/` or on the `PATH`, and `npm ci` in `site/` for `gltf-transform`.

## Contract with the live scene

- 1 unit = 1 angstrom. Each layer is a node without transform (`px_plus`, `s2`, ...) with one mesh
  child `<name>_netz`. Move the node; leave position and scale of the child alone, quantization uses them.
- Blender (x, y, z) becomes glTF (x, z, -y). pz and the benzene ring axis point to glTF +y.
  A ring corner lies on the x axis. The origin of the benzene objects is the ring centre.
- The shell opens along x. The 2s sphere is open in the glTF octant +x, +y, +z.
- `COLOR_0` is grey: ambient occlusion, on the 2s cut faces multiplied by the relative density.
- Signs: `*_plus`, `s1`, `s2`, `benzol_pi_oben` positive; `*_minus`, `s2_innen`, `benzol_pi_unten`
  negative. The overall sign of each function is a free choice, the change at a node is not.

## Deliberate simplifications

- The nucleus is enlarged about 7,000 times.
- The benzene rings are the 65 % contour of the pi density of all six electrons, not the 90 % one,
  which nearly closes the hole. Their colours show the sign of the lowest pi orbital.
- The density shading of the two 2s parts is scaled separately, the inner part is really much denser.
