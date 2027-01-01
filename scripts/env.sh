# Sourced by the other scripts: puts a Node version that Astro 7.5 accepts first in PATH.
need=22.23.4
have=$(node -p 'process.versions.node' 2>/dev/null || echo 0)
if [ "$(printf '%s\n%s\n' "$need" "$have" | sort -V | head -1)" != "$need" ]; then
  for dir in "$HOME"/.local/opt/node-v*/bin; do
    [ -x "$dir/node" ] && PATH="$dir:$PATH"
  done
  export PATH
  have=$(node -p 'process.versions.node' 2>/dev/null || echo 0)
  if [ "$(printf '%s\n%s\n' "$need" "$have" | sort -V | head -1)" != "$need" ]; then
    echo "Node >= $need is required, found $have." >&2
    exit 1
  fi
fi
