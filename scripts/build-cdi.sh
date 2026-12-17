#!/usr/bin/env bash
# 构建 Classworks++ CDI 离线 U 盘版（Windows x64）
# 用法: scripts/build-cdi.sh [--skip-web]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CHANNEL="CDI-202612-Beta-1"
APP_NAME="Classworks++"
FOLDER_NAME="${APP_NAME} ${CHANNEL}"
ELECTRON_VERSION="${ELECTRON_VERSION:-45.7.0}"
CACHE_DIR="${CACHE_DIR:-/workspace/.cache/cdi}"
STAGE_ROOT="${STAGE_ROOT:-/tmp/cdi-build}"
OUT_ZIP="${OUT_ZIP:-/workspace/${CHANNEL}.zip}"
SKIP_WEB=0

for arg in "$@"; do
  case "$arg" in
    --skip-web) SKIP_WEB=1 ;;
    *) echo "未知参数: $arg" >&2; exit 2 ;;
  esac
done

mkdir -p "$CACHE_DIR" "$STAGE_ROOT"
STAGE="$STAGE_ROOT/${FOLDER_NAME}"
export STAGE OUT_ZIP CACHE_DIR ELECTRON_VERSION CHANNEL FOLDER_NAME APP_NAME ROOT

step() { printf '\n\033[36m==> %s\033[0m\n' "$*"; }

# 1. 构建网页资源
if [ "$SKIP_WEB" -eq 0 ]; then
  step "构建 web 资源 (apps/web)"
  ( cd "$ROOT" && pnpm --filter @classworks/web run build )
else
  step "跳过 web 构建，复用现有 dist"
fi
WEB_DIST="$ROOT/apps/web/dist"
[ -f "$WEB_DIST/index.html" ] || { echo "缺少 $WEB_DIST/index.html" >&2; exit 1; }

# 2. 下载并解压 Electron 运行时
ELECTRON_ZIP="$CACHE_DIR/electron-v${ELECTRON_VERSION}-win32-x64.zip"
if [ ! -s "$ELECTRON_ZIP" ]; then
  step "下载 Electron v${ELECTRON_VERSION} (win32-x64)"
  curl -L --fail --retry 3 -o "$ELECTRON_ZIP.part" \
    "https://registry.npmmirror.com/-/binary/electron/v${ELECTRON_VERSION}/electron-v${ELECTRON_VERSION}-win32-x64.zip"
  mv "$ELECTRON_ZIP.part" "$ELECTRON_ZIP"
else
  step "复用已缓存的 Electron 运行时"
fi

step "组装运行时目录"
rm -rf "$STAGE"
mkdir -p "$STAGE"
unzip -q "$ELECTRON_ZIP" -d "$STAGE"

# 精简：只保留简中/英文语言包，移除默认应用
find "$STAGE/locales" -maxdepth 1 -type f ! -name 'zh-CN.pak' ! -name 'en-US.pak' -delete 2>/dev/null || true
rm -f "$STAGE/resources/default_app.asar"
mv "$STAGE/electron.exe" "$STAGE/${APP_NAME} CDI.exe"

# 3. 放入应用代码与内置网页
step "写入 app 代码与内置 web 资源"
APP_DIR="$STAGE/resources/app"
mkdir -p "$APP_DIR/src"
cp "$ROOT/apps/desktop/package.json" "$APP_DIR/package.json"
cp "$ROOT/apps/desktop/src/main.js" "$APP_DIR/src/main.js"
cp "$ROOT/apps/desktop/src/preload.js" "$APP_DIR/src/preload.js"
cp -R "$WEB_DIST" "$APP_DIR/web"
# 浏览器内核的 service worker 在自定义协议下不可用，移除注册入口避免控制台报错
rm -f "$APP_DIR/web/registerSW.js" "$APP_DIR/web/sw.js" "$APP_DIR/web/workbox-"*.js
perl -0pi -e 's{\s*<script id="vite-plugin-pwa:register-sw"[^>]*></script>}{}g' "$APP_DIR/web/index.html"

# 4. 安装器与说明（Windows PowerShell 5.1 需要 BOM 才能正确识别中文）
step "写入安装器与使用说明"
with_bom() {
  local src="$1" dst="$2"
  printf '\xEF\xBB\xBF' > "$dst"
  cat "$src" >> "$dst"
}
with_bom "$ROOT/apps/desktop/installer/install.ps1"   "$STAGE/install.ps1"
with_bom "$ROOT/apps/desktop/installer/uninstall.ps1" "$STAGE/uninstall.ps1"
with_bom "$ROOT/apps/desktop/installer/README.txt"    "$STAGE/README.txt"
cp "$ROOT/apps/desktop/installer/install.bat"   "$STAGE/安装.bat"
cp "$ROOT/apps/desktop/installer/uninstall.bat" "$STAGE/卸载.bat"

# 5. 打包 zip
step "生成压缩包"
rm -f "$OUT_ZIP"
( cd "$STAGE_ROOT" && zip -q -9 -r "$OUT_ZIP" "$FOLDER_NAME" )

# 6. 校验与统计
step "结果"
UNPACKED=$(du -sb "$STAGE" | cut -f1)
ZIP_SIZE=$(stat -c %s "$OUT_ZIP")
FILES=$(find "$STAGE" -type f | wc -l)
printf '目录: %s\n文件数: %s\n解压体积: %s MiB\n压缩包: %s (%s MiB)\n' \
  "$STAGE" "$FILES" "$(awk -v b="$UNPACKED" 'BEGIN{printf "%.1f", b/1048576}')" \
  "$OUT_ZIP" "$(awk -v b="$ZIP_SIZE" 'BEGIN{printf "%.1f", b/1048576}')"
