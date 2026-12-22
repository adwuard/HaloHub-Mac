#!/bin/zsh
# macOS launcher for HALOHUB Studio: starts the local service and opens the browser.
cd -- "$(dirname -- "$0")" || exit 1

pause_on_error() {
  echo ""
  echo "按回车键关闭窗口… / Press Enter to close…"
  read -r _
}

NODE_BIN="${HUB_STUDIO_NODE:-}"
if [[ -z "$NODE_BIN" ]]; then
  for candidate in "$(command -v node 2>/dev/null)" /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.volta/bin/node"; do
    if [[ -n "$candidate" && -x "$candidate" ]]; then NODE_BIN="$candidate"; break; fi
  done
fi
if [[ -z "$NODE_BIN" ]]; then
  echo "HALOHUB Studio 需要 Node.js 22 或更高版本。"
  echo "请先安装 Node.js（https://nodejs.org 或 brew install node），"
  echo "或设置 HUB_STUDIO_NODE 指向 node 可执行文件后重试。"
  pause_on_error
  exit 1
fi
if ! "$NODE_BIN" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' 2>/dev/null; then
  echo "当前 Node.js 版本过低：$("$NODE_BIN" -v 2>/dev/null)（需要 22 或更高版本）。"
  pause_on_error
  exit 1
fi

exec "$NODE_BIN" server/index.js "$@"
