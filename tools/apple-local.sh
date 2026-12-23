#!/bin/zsh
# 이 맥에서만 볼 Apple 공식 자료를 local/에 준비합니다. local/은 Git과 배포본에 들어가지 않습니다.
# 공개하지 않는 이유는 README의 "Apple 자료" 절에 있습니다. Blender가 필요합니다.
set -euo pipefail
cd "${0:a:h}/.."; mkdir -p local/icons local/symbols
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
base=https://www.apple.com/105/media/us
curl -fsSL "$base/studio-display/2026/fcc06a33-5854-47b3-bf6e-b8619f5a4f10/ar/studio-display.usdz" -o "$TMP/display.usdz"
curl -fsSL "$base/mac-studio/2026/e5b92529-6fd3-439c-9461-9d111718310f/ar/mac-studio-studio.usdz" -o "$TMP/mac.usdz"
cat > "$TMP/convert.py" <<'PY'
import bpy, sys
src, out = sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.usd_import(filepath=src)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_animations=False, export_yup=True)
PY
for n in display mac; do /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P "$TMP/convert.py" -- "$TMP/$n.usdz" "$PWD/local/$n.glb" >/dev/null 2>&1; done
swiftc -O -framework AppKit tools/apple-local.swift -o "$TMP/assets"; "$TMP/assets" "$PWD/local"
ls -l local local/icons local/symbols | awk '{print $5, $9}'
