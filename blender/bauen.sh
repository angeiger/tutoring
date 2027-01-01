#!/usr/bin/env bash
# Builds everything: orbital surfaces -> atom.glb -> still images.
#   ./bauen.sh            all steps
#   ./bauen.sh modell     only surfaces and atom.glb
#   ./bauen.sh bilder     only the still images (needs the surfaces)
#   ./bauen.sh bilder 4-s-orbital-quer,7-benzol   only some of them
# SAMPLES=24 is enough with the denoiser; a full picture takes 3 to 15 minutes.
# BLENDER=/path/to/blender overrides the search, ARBEIT=/dir the work folder.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
site="$here/../site"
out="$site/src/assets/3d"
work="${ARBEIT:-${TMPDIR:-/tmp}/einfachchemie-blender}"
what="${1:-alles}"
only="${2:-}"
samples="${SAMPLES:-24}"
case "$what" in alles|modell|bilder) ;; *) echo "usage: $0 [alles|modell|bilder] [names]" >&2; exit 2 ;; esac
mkdir -p "$work" "$out"

# The apt package has no OpenImageDenoise, so prefer the official build.
if [[ -z "${BLENDER:-}" ]]; then
  BLENDER="$(ls -d "$HOME"/.local/opt/blender-*-linux-x64/blender 2>/dev/null | sort -V | tail -1 || true)"
fi
[[ -x "${BLENDER:-}" ]] || { echo "Official Blender not found in ~/.local/opt, see README.md" >&2; exit 1; }
node_dir="$(ls -d "$HOME"/.local/opt/node-v*/bin 2>/dev/null | sort -V | tail -1 || true)"
[[ -n "$node_dir" ]] && export PATH="$node_dir:$PATH"

blend() { "$BLENDER" -b --factory-startup --python-exit-code 1 -P "$@"; }

if [[ "$what" != bilder || ! -f "$work/netze.npz" ]]; then
  python3 "$here/orbitale.py" --out "$work"
fi

if [[ "$what" != bilder ]]; then
  blend "$here/atom.py" -- --work "$work" --glb "$work/roh.glb" | grep -E '^(triangles|AO|lobe|pi ring|Error)' || true
  "$site/node_modules/.bin/gltf-transform" quantize "$work/roh.glb" "$work/atom.glb"
  python3 "$here/pruefen.py" "$work/atom.glb"
  cp "$work/atom.glb" "$out/atom.glb"
fi

if [[ "$what" != modell ]]; then
  blend "$here/bilder.py" -- --work "$work" --out "$out" --samples "$samples" --only "$only" \
    | grep --line-buffered -E '^(BILD|Error)'
fi
