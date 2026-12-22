#!/bin/zsh
# 将 HALOHUB Studio 打包为可运行、可安装的 macOS 应用：
#   dist/HALOHUB Studio.app               自包含应用（内嵌 Node 运行时与全部依赖）
#   dist/安装 HALOHUB Studio.command      安装脚本：拷贝到 /Applications 并启动
#   dist/HALOHUB-Studio-<版本>-macos-arm64.zip  以上两者的压缩包，便于拷贝到其他 Mac
#   dist/HALOHUB-Studio-<版本>-macos-arm64.dmg  安装镜像：双击打开，把 App 拖入 Applications
#   dist/HALOHUB-Studio-<版本>-macos-arm64.pkg  系统安装包：双击按安装器向导装入 Applications
# 仅面向 Apple Silicon（arm64）。
set -euo pipefail

PROJECT_DIR="$(cd -- "$(dirname -- "$0")/.." && pwd)"
cd -- "$PROJECT_DIR"

APP_NAME="HALOHUB Studio"
BUNDLE_ID="studio.halohub.mac"
NODE_VERSION="22.23.2"
NODE_ARCH="arm64"

OUT_DIR="${HUB_STUDIO_MAC_BUILD_DIR:-$PROJECT_DIR/dist}"

say() { print -r -- "$1"; }
die() { print -u2 -r -- "错误: $1"; exit 1; }

[[ "$(uname -s)" == "Darwin" ]] || die "打包脚本只能在 macOS 上运行"
[[ "$(uname -m)" == "arm64" ]] || die "当前仅支持 Apple Silicon (arm64)，检测到 $(uname -m)"
[[ -f server/index.js && -f index.html ]] || die "请在 HALOHUB Studio 分发包目录内运行本脚本"
[[ -d "node_modules/@node-usb/usb-darwin-arm64" ]] || die "缺少 node_modules/@node-usb/usb-darwin-arm64（macOS USB 原生绑定）"

SERIAL_BINDING="node_modules/@serialport/bindings-cpp/prebuilds/darwin-x64+arm64/@serialport+bindings-cpp.node"
[[ -f "$SERIAL_BINDING" ]] || die "缺少 serialport 的 macOS 预编译绑定"
xattr -d com.apple.quarantine "$SERIAL_BINDING" 2>/dev/null || true
if ! codesign --verify "$SERIAL_BINDING" >/dev/null 2>&1; then
  say "==> 重新 ad-hoc 签名 serialport 原生绑定…"
  codesign --force --sign - "$SERIAL_BINDING" >/dev/null
fi

VERSION="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' BUILD-INFO.json 2>/dev/null | head -1)"
[[ -n "$VERSION" ]] || VERSION="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' package.json | head -1)"
[[ -n "$VERSION" ]] || VERSION="0.0.0"

mkdir -p "$OUT_DIR"
OUT_DIR="$(cd -- "$OUT_DIR" && pwd)"
APP="$OUT_DIR/$APP_NAME.app"
INSTALLER="$OUT_DIR/安装 $APP_NAME.command"
ARCHIVE="$OUT_DIR/HALOHUB-Studio-$VERSION-macos-$NODE_ARCH.zip"

# ---- 1. Node 运行时（与 Windows 包内置的 runtime/node.exe 同版本）----
CACHE_DIR="$OUT_DIR/.cache"
NODE_DIST="node-v$NODE_VERSION-darwin-$NODE_ARCH"
RUNTIME_DIR="$CACHE_DIR/$NODE_DIST"
NODE_BUNDLED="$RUNTIME_DIR/bin/node"
if [[ ! -x "$NODE_BUNDLED" || ! -f "$RUNTIME_DIR/bin/LICENSE" ]]; then
  say "==> 下载 Node v$NODE_VERSION ($NODE_ARCH) 运行时…"
  mkdir -p "$CACHE_DIR"
  BASE_URL="https://nodejs.org/dist/v$NODE_VERSION"
  curl -fsSL --retry 3 -o "$CACHE_DIR/$NODE_DIST.tar.gz.part" "$BASE_URL/$NODE_DIST.tar.gz"
  mv "$CACHE_DIR/$NODE_DIST.tar.gz.part" "$CACHE_DIR/$NODE_DIST.tar.gz"
  say "==> 校验 SHA256…"
  curl -fsSL -o "$CACHE_DIR/SHASUMS256.txt" "$BASE_URL/SHASUMS256.txt"
  (cd -- "$CACHE_DIR" && grep " $NODE_DIST.tar.gz\$" SHASUMS256.txt | shasum -a 256 -c - >/dev/null) || die "Node 运行时 SHA256 校验失败"
  rm -rf "$RUNTIME_DIR.tmp" "$RUNTIME_DIR"
  mkdir -p "$RUNTIME_DIR.tmp/bin"
  tar -xzf "$CACHE_DIR/$NODE_DIST.tar.gz" -C "$RUNTIME_DIR.tmp/bin" --strip-components=2 "$NODE_DIST/bin/node"
  tar -xzf "$CACHE_DIR/$NODE_DIST.tar.gz" -C "$RUNTIME_DIR.tmp/bin" --strip-components=1 "$NODE_DIST/LICENSE"
  mv "$RUNTIME_DIR.tmp" "$RUNTIME_DIR"
fi
[[ -x "$NODE_BUNDLED" ]] || die "缺少 Node 运行时：$NODE_BUNDLED"
file -b "$NODE_BUNDLED" | grep -q 'arm64' || die "下载的 Node 运行时不是 arm64 Mach-O"

# ---- 2. 组装 App 包 ----
STAGE_ROOT="$OUT_DIR/.staging"
rm -rf "$STAGE_ROOT"
STAGE_APP="$STAGE_ROOT/$APP_NAME.app"
CONTENTS="$STAGE_APP/Contents"
mkdir -p "$CONTENTS/MacOS" "$CONTENTS/Resources/app" "$CONTENTS/Resources/runtime"

say "==> 拷贝程序文件…"
cp "$NODE_BUNDLED" "$CONTENTS/Resources/runtime/node"
cp "$RUNTIME_DIR/bin/LICENSE" "$CONTENTS/Resources/runtime/LICENSE"
rsync -a \
  --exclude '/runtime/' \
  --exclude "/$APP_NAME.exe" \
  --exclude "/$APP_NAME.command" \
  --exclude '/dist/' \
  --exclude '/scripts/' \
  --exclude '/SHA256SUMS.json' \
  --exclude '/pnpm-lock.yaml' \
  --exclude '/pnpm-workspace.yaml' \
  --exclude '.DS_Store' \
  --exclude '/node_modules/@node-usb/usb-win32-x64-msvc/' \
  "$PROJECT_DIR/" "$CONTENTS/Resources/app/"
[[ -f "$CONTENTS/Resources/app/node_modules/serialport/dist/index.js" ]] || die "程序文件不完整：缺少 node_modules/serialport/dist"
[[ -f "$CONTENTS/Resources/app/node_modules/usb/dist/index.js" ]] || die "程序文件不完整：缺少 node_modules/usb/dist"
chmod -R u+rwX,go+rX "$CONTENTS/Resources/app"
# 只保留 macOS 的串口预编译文件
find "$CONTENTS/Resources/app/node_modules/@serialport/bindings-cpp/prebuilds" -mindepth 1 -maxdepth 1 ! -name 'darwin-*' -exec rm -rf {} +

# ---- 3. 图标：取 assets/halohub.ico 中最大 PNG 帧生成 AppIcon.icns ----
ICONSET="$STAGE_ROOT/AppIcon.iconset"
mkdir -p "$ICONSET"
"$NODE_BUNDLED" - "$PROJECT_DIR/assets/halohub.ico" "$ICONSET/source.png" <<'NODEJS'
const fs = require('fs');
const [icoPath, pngPath] = process.argv.slice(2);
const bytes = fs.readFileSync(icoPath);
const count = bytes.readUInt16LE(4);
const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
let best = null;
for (let i = 0; i < count; i += 1) {
  const entry = 6 + i * 16;
  const width = bytes[entry] || 256;
  const height = bytes[entry + 1] || 256;
  const size = bytes.readUInt32LE(entry + 8);
  const offset = bytes.readUInt32LE(entry + 12);
  const frame = bytes.subarray(offset, offset + size);
  if (frame.subarray(0, 8).equals(pngMagic) && (!best || width * height > best.width * best.height)) {
    best = { width, height, frame };
  }
}
if (!best) { console.error('assets/halohub.ico 中没有 PNG 图标帧'); process.exit(1); }
fs.writeFileSync(pngPath, best.frame);
NODEJS
sips -z 16 16 "$ICONSET/source.png" --out "$ICONSET/icon_16x16.png" >/dev/null
sips -z 32 32 "$ICONSET/source.png" --out "$ICONSET/icon_16x16@2x.png" >/dev/null
sips -z 32 32 "$ICONSET/source.png" --out "$ICONSET/icon_32x32.png" >/dev/null
sips -z 64 64 "$ICONSET/source.png" --out "$ICONSET/icon_32x32@2x.png" >/dev/null
sips -z 128 128 "$ICONSET/source.png" --out "$ICONSET/icon_128x128.png" >/dev/null
sips -z 256 256 "$ICONSET/source.png" --out "$ICONSET/icon_128x128@2x.png" >/dev/null
cp "$ICONSET/source.png" "$ICONSET/icon_256x256.png"
sips -z 512 512 "$ICONSET/source.png" --out "$ICONSET/icon_256x256@2x.png" >/dev/null
cp "$ICONSET/icon_256x256@2x.png" "$ICONSET/icon_512x512.png"
sips -z 1024 1024 "$ICONSET/source.png" --out "$ICONSET/icon_512x512@2x.png" >/dev/null
rm "$ICONSET/source.png"
iconutil -c icns "$ICONSET" -o "$CONTENTS/Resources/AppIcon.icns"

# ---- 4. Info.plist ----
cat > "$CONTENTS/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleDevelopmentRegion</key><string>zh_CN</string>
	<key>CFBundleDisplayName</key><string>$APP_NAME</string>
	<key>CFBundleExecutable</key><string>$APP_NAME</string>
	<key>CFBundleIconFile</key><string>AppIcon</string>
	<key>CFBundleIdentifier</key><string>$BUNDLE_ID</string>
	<key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
	<key>CFBundleName</key><string>$APP_NAME</string>
	<key>CFBundlePackageType</key><string>APPL</string>
	<key>CFBundleShortVersionString</key><string>$VERSION</string>
	<key>CFBundleVersion</key><string>$VERSION</string>
	<key>LSApplicationCategoryType</key><string>public.app-category.developer-tools</string>
	<key>LSMinimumSystemVersion</key><string>12.0</string>
	<key>NSHighResolutionCapable</key><true/>
	<key>NSAppTransportSecurity</key>
	<dict>
		<key>NSAllowsArbitraryLoads</key><true/>
	</dict>
</dict>
</plist>
EOF
plutil -lint "$CONTENTS/Info.plist" >/dev/null

# ---- 5. 启动器：App 主程序（Swift/AppKit + WebKit 原生窗口）+ 启动脚本 ----
cat > "$CONTENTS/Resources/launcher.sh" <<'LAUNCHER'
#!/bin/zsh
# HALOHUB Studio 启动脚本：由 App 主程序调用，找到 Node 运行时后 exec 启动本地服务。
APP_DIR="$(cd -- "$(dirname -- "$0")/.." && pwd)"
PAYLOAD="$APP_DIR/Resources/app"
LOG_DIR="$HOME/Library/Logs/HALOHUB Studio"
LOG_FILE="$LOG_DIR/launcher.log"
mkdir -p "$LOG_DIR" 2>/dev/null
umask 077

show_alert() {
  /usr/bin/osascript - "$1" "$2" <<'APPLESCRIPT' >/dev/null 2>&1 || true
on run argv
  display alert (item 1 of argv) message (item 2 of argv) as critical
end run
APPLESCRIPT
}

node_ok() {
  [[ -x "$1" ]] || return 1
  "$1" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' >/dev/null 2>&1
}

NODE_BIN=""
for candidate in "${HUB_STUDIO_NODE:-}" "$APP_DIR/Resources/runtime/node" /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node" "$(command -v node 2>/dev/null)"; do
  if [[ -n "$candidate" ]] && node_ok "$candidate"; then NODE_BIN="$candidate"; break; fi
done
if [[ -z "$NODE_BIN" ]]; then
  show_alert "HALOHUB Studio 无法启动" "未找到 Node.js 22 或更高版本。请安装 Node.js，或设置环境变量 HUB_STUDIO_NODE 指向 node 可执行文件。"
  exit 42
fi

cd -- "$PAYLOAD" || { show_alert "HALOHUB Studio 无法启动" "程序文件不完整：$PAYLOAD"; exit 42; }
: > "$LOG_FILE"
# 标准输出里有带令牌的本地地址，只写入按 600 权限保存的启动日志；不进入系统日志。
# --no-auto-open：不再拉起系统浏览器，界面由 App 自带的原生窗口（WKWebView）加载。
exec "$NODE_BIN" server/index.js --no-auto-open "$@" > "$LOG_FILE.stdio" 2> "$LOG_FILE"
LAUNCHER
chmod +x "$CONTENTS/Resources/launcher.sh"

command -v swiftc >/dev/null 2>&1 || die "需要 Xcode Command Line Tools（swiftc）来编译 App 主程序"
say "==> 编译启动器…"
swiftc -O -swift-version 5 -parse-as-library -target arm64-apple-macos12.0 -framework AppKit -framework WebKit \
  -o "$CONTENTS/MacOS/$APP_NAME" "$PROJECT_DIR/scripts/macos-launcher.swift"
chmod +x "$CONTENTS/MacOS/$APP_NAME"

say "==> ad-hoc 签名 App…"
codesign --force --deep --sign - "$STAGE_APP" >/dev/null 2>&1 \
  || print -u2 -r -- "警告: ad-hoc 签名失败（不影响本机安装运行）"

# ---- 6. 安装脚本 ----
cat > "$STAGE_ROOT/install.command" <<'INSTALLER'
#!/bin/zsh
# 安装 HALOHUB Studio：把同目录的 “HALOHUB Studio.app” 拷贝到 /Applications 并启动。
cd -- "$(dirname -- "$0")" || exit 1
APP_NAME="HALOHUB Studio.app"

pause_on_error() {
  print -r -- ""
  print -r -- "按回车键关闭窗口…"
  read -r _
}

if [[ ! -d "$APP_NAME" ]]; then
  print -r -- "未找到 $APP_NAME：请把本安装脚本和 $APP_NAME 放在同一目录后再运行。"
  pause_on_error
  exit 1
fi

DEST="/Applications"
if [[ ! -w "$DEST" ]]; then
  DEST="$HOME/Applications"
  mkdir -p "$DEST"
fi
TARGET="$DEST/$APP_NAME"

if [[ -d "$TARGET" ]]; then
  print -r -- "替换已安装的旧版本：$TARGET"
  rm -rf "$TARGET"
fi
if ! ditto "$APP_NAME" "$TARGET"; then
  print -r -- "复制失败，请检查磁盘空间与权限。"
  pause_on_error
  exit 1
fi
xattr -dr com.apple.quarantine "$TARGET" 2>/dev/null || true

print -r -- "已安装到：$TARGET"
print -r -- "正在启动 HALOHUB Studio（将打开应用窗口）…"
open "$TARGET"
INSTALLER
chmod +x "$STAGE_ROOT/install.command"

# ---- 7. 产出 zip 与最终目录 ----
PKG_DIR="$STAGE_ROOT/HALOHUB-Studio-$VERSION-macos-$NODE_ARCH"
mkdir -p "$PKG_DIR"
mv "$STAGE_APP" "$PKG_DIR/"
# 压缩包内使用 ASCII 文件名，避免不同解压工具对中文文件名的编码差异
cp "$STAGE_ROOT/install.command" "$PKG_DIR/Install $APP_NAME.command"
chmod +x "$PKG_DIR/Install $APP_NAME.command"
rm -f "$ARCHIVE"
ditto -c -k --sequesterRsrc --keepParent "$PKG_DIR" "$ARCHIVE"

rm -rf "$APP" "$INSTALLER"
mv "$PKG_DIR/$APP_NAME.app" "$OUT_DIR/"
mv "$PKG_DIR/Install $APP_NAME.command" "$INSTALLER"
rm -rf "$STAGE_ROOT"

# ---- 8. 安装包：DMG（拖入 Applications）与 PKG（系统安装器向导）----
DMG="$OUT_DIR/HALOHUB-Studio-$VERSION-macos-$NODE_ARCH.dmg"
PKG="$OUT_DIR/HALOHUB-Studio-$VERSION-macos-$NODE_ARCH.pkg"

say "==> 生成 DMG 安装镜像…"
DMG_ROOT="$OUT_DIR/.dmg-root"
rm -rf "$DMG_ROOT"
mkdir -p "$DMG_ROOT"
ditto "$APP" "$DMG_ROOT/$APP_NAME.app"
ln -s /Applications "$DMG_ROOT/Applications"
rm -f "$DMG"
hdiutil create -quiet -volname "$APP_NAME" -srcfolder "$DMG_ROOT" -ov -format UDZO "$DMG"
rm -rf "$DMG_ROOT"

say "==> 生成 PKG 安装包…"
rm -f "$PKG"
pkgbuild --quiet --component "$APP" --install-location /Applications \
  --identifier "$BUNDLE_ID" --version "$VERSION" "$PKG"

say ""
say "打包完成："
du -sh "$APP" | sed 's/^/  /'
print -r -- "  $INSTALLER"
du -sh "$ARCHIVE" | sed 's/^/  /'
du -sh "$DMG" | sed 's/^/  /'
du -sh "$PKG" | sed 's/^/  /'
