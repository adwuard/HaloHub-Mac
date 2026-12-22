# HALOHUB Studio HTML

HALOHUB Studio 的浏览器版上位机。项目复用原 HTML/CSS/JavaScript 界面和 3D 模型，由本机 Node.js 服务负责设备发现、USB/串口通信与 Protobuf 编解码。

应用可分别构建 Windows 和 Linux 版本。原有 Windows EXE 包只能直接在 Windows 运行；Linux 包使用对应平台的 Node 运行时和 USB/串口原生依赖。CI 分别生成 Windows x64 和 Linux x64 产物。

## 架构

```text
Chrome / Edge
  HTML + CSS + JavaScript + Three.js
              | HTTP / WebSocket (仅 127.0.0.1，随机端口，会话令牌)
Node.js 本地服务
  设备管理 + USB + 串口 + Protobuf
              | USB 复合设备
HUB MCU
```

浏览器不直接申请 USB 权限。Node 服务持有硬件连接，并把同一设备的 USB 控制接口和 4 个 CDC 串口按 USB 序列号关联起来。Windows 通过 WinUSB 驱动访问控制接口，Linux 通过 libusb 访问；串口分别显示为 `COM*` 和 `/dev/ttyACM*`。USB 请求在同一设备上串行执行，避免轮询与用户命令交叉。

## 已迁移能力

- 多 HUB 发现、插拔检测和按序列号区分设备。
- 可为当前 HUB 重命名，并在下次启动时恢复名称。
- USB 三路供电开关与电压、电流、功率实时采集，含可切换指标、可缩放的实时曲线。
- 三路磁吸供电控制。
- 可调电源目标电压、电流限制、输出开关与短路状态。
- 独立 GPIO 工作区：GPIO0-GPIO7 的输入、输出、电平和上下拉配置，以及 U27 完整 20 针 PIN MAP。配套固件禁用 UART0 调试控制台，P0/P1 恢复为 GPIO0/GPIO1；UART 使用蓝色，I2C 使用琥珀色。
- I2C0/I2C1 扫描、速率设置、原始传输、寄存器传输和最多 16 条操作的批传输。主机批传输与从机寄存器映射支持 JSON 导入、导出和模板下载；导入仅填写本地表格，确认后再执行批传输或同步映射，详见 [I2C 配置文件说明](docs/I2C-CONFIG.md)。
- 独立串口工作区：VCOM/UART3/UART4/UART6 的系统串口关联、打开、收发与关闭；可切换直接键盘交互的“命令行”和“串口调试”，支持文本/HEX 收发、时间戳、暂停显示、日志保存、收发计数、定时发送、原始文件发送和常用指令；UART 可配置波特率、数据位、停止位和校验位。VCOM 可进入 PikaPython 控制台，并可选取 `.py` 脚本上传后立即运行。

- 原 3D 产品模型、端口定位及桌面/窄屏响应式界面。
- 本地 HTTP API、WebSocket 实时状态和浏览器自动重连。

VCOM 脚本上传复用固件现有的 PikaPython 脚本帧协议：串口打开后选取 UTF-8 `.py` 文件，上位机会自动进入 PikaPython、分段传输并显示进度及运行输出。规范化后的脚本文本上限为 10238 字节，不写入设备文件系统，也不会在设备重启后自动运行。首行 shebang 会自动去掉；脚本其余位置不能包含协议保留序列 `#!`。

## 界面语言

点击左侧标签栏底部右侧的设置图标，在设置弹窗中选择“简体中文 / English”，点击“应用”后生效并保存；取消或关闭弹窗会放弃本次选择。选择保存在当前用户的 `%APPDATA%\HALOHUB Studio\preferences.json`（Linux 默认为 `~/.config/HALOHUB Studio/preferences.json`），重启后自动恢复。全部翻译随程序离线打包。国际化采用 i18next 核心库，语言清单和词条位于 `locales/`；新增语言步骤和代码约定位于 [国际化说明](docs/I18N.md)。

## 本地开发

要求 Node.js 22 或更高版本，Windows 需要设备当前使用的 WinUSB/CDC 驱动。Linux 开发机还需安装下文列出的系统依赖并配置设备权限；两种平台应使用独立的源码依赖目录和构建目录，避免共用不同平台的 `node_modules`。

```powershell
# 安装锁文件中的依赖；install 子命令会执行被允许的原生模块构建。
pnpm install

# 启动本地服务但不自动打开浏览器；start:no-browser 是 package.json 中的开发脚本。
pnpm start:no-browser

# 运行协议单元测试；test 子命令执行 Node.js test runner。
pnpm test

# 修改 shared/board_control.proto 后重新生成内嵌 schema（分发产物不携带 .proto）。
pnpm proto
```

服务启动后会在控制台打印带临时令牌的地址。API 只监听 `127.0.0.1`，页面首次读取令牌后会立即从地址栏清除。

## MCP 接入

Studio 可作为本机 MCP 服务向 AI 工具提供设备管理、电源、GPIO、I²C、串口和固件工具，也支持图表、3D 和配置文件等页面操作。配置及操作示例见 [MCP 接入说明](docs/MCP.md)。

## Windows 分发

```powershell
# 生成带 Node 运行时、生产依赖和 Win32 启动器的完整目录；build:exe 是 package.json 中的构建脚本。
pnpm build:exe
```

默认输出到源码目录同级的 `../html-build`，由构建脚本自身位置计算，不依赖工作区名称或运行命令时所在的目录：

```text
<工作区>/
  hub-app-html/              源码
  html-build/
    HALOHUB Studio.exe      Windows 启动入口
```

EXE 构建需要 MinGW-w64 C++ 工具链，按 `HUB_STUDIO_CXX`、`CXX`、`PATH` 的顺序定位编译器；Windows 的 PATH 中查找 `g++` 或 `x86_64-w64-mingw32-g++`，Linux 默认查找后者。工具不在 PATH 时，可将 `HUB_STUDIO_CXX` 设为本机编译器路径。这里使用的是 Windows 启动器工具链，与固件的 RISC-V 工具链独立。

构建在正式输出目录旁的临时目录中安装依赖并完成 EXE 编译与校验，成功后才替换正式目录。构建或校验失败会保留上一份可运行包及固件库；目录替换失败会尝试恢复上一份目录。发布前再次检查 Windows 运行文件占用，运行中的发布包需先关闭。固件库在发布前再次复制，保留构建期间新保存的固件；无法清理的上一份目录会在控制台提示其保留位置。

默认发布构建要求 Git 工作区干净（包括暂存、未暂存和未忽略的新文件），支持 Git linked worktree；构建结束前会再次核对工作区和源提交。本地可直接构建未提交的工作区修改：

```powershell
# 启用本地工作区构建；该变量让构建记录实际源码 SHA-256，无需创建 commit。
$env:HUB_STUDIO_WORKING_TREE_BUILD = '1'
# 生成 Windows 完整运行目录；build:exe 是现成的 EXE 构建脚本。
pnpm build:exe
```

工作区构建会在构建前后核对实际源码文件的 SHA-256，源码变化时中止发布。`BUILD-INFO.json` 以 `sourceState: working-tree` 标记此类产物，记录 `sourceSha256`，其中 `gitSha1` 仅代表基线提交。默认发布产物以 `sourceState: commit` 标记。两种构建均记录应用版本、构建时间和目标平台；`SHA256SUMS.json` 列出最终交付文件（包括 EXE、Node、依赖、构建信息和当时的固件文件）的字节数与 SHA-256，明确排除清单自身。清单代表构建时的文件快照；使用中新增或修改的固件不属于原始快照。

Debian bookworm 的 MinGW-w64 10.0.0 缺少 UI Automation 客户端接口声明和 `uiautomationcore` 导入库。`scripts/uiautomation-compat.h` 为旧 SDK 提供完整 COM 接口声明，现代 SDK 使用自身声明；UIA 由 `CoCreateInstance` 创建，无需链接 `uiautomationcore`。两种工具链均保留后台标签页选择功能，兼容声明的来源许可随 `THIRD-PARTY-NOTICES.txt` 一同发布。

EXE 内嵌与网页标签页一致的 HALOHUB LOGO，包含 16、24、32、48、64、128、256 像素图标。构建优先使用 `HUB_STUDIO_WINDRES` 指定的资源编译器，否则查找与 C++ 编译器同目录、同前缀的 `windres`，再查找 PATH 中的 `windres`。

更新 `assets/halohub-mark.svg` 后，可先重新生成 `assets/halohub.ico`，再执行 `pnpm build:exe`。图标生成与浏览器冒烟测试通过系统安装目录和 PATH 查找 Edge/Chrome/Chromium，也可通过 `HUB_STUDIO_EDGE_PATH` 指定浏览器路径；普通 EXE 构建直接使用已保存的 ICO，不需要浏览器。

```powershell
# 从网页 LOGO 生成多尺寸、透明背景的 Windows 图标；脚本路径是 Node 的程序入口。
node scripts/generate-icon.mjs
```

双击 `HALOHUB Studio.exe` 后会隐藏控制台启动服务，并优先打开 Edge，其次 Chrome，最后使用系统默认浏览器。启动器使用 Windows 命名互斥锁保持单实例；重复双击会聚焦已打开的上位机浏览器窗口。同一 Edge/Chrome 窗口中即使当前选中了其他标签页，也会通过 Windows 无障碍接口选回原有的上位机标签，保留页面状态，不新增标签或第二个 Node 进程。最小化时通过 MSAA 定位目标标签后再恢复其窗口，不会恢复无关窗口或改变已最大化窗口的大小。若 Windows 阻止切换焦点，已有窗口的任务栏按钮会闪烁提示。

Windows 下可以运行独立浏览器回归，检查后台标签切换、多个窗口、最小化恢复、最大化保持及页面状态保留；测试使用临时浏览器配置和唯一页面标题。

```powershell
# 编译原生激活测试入口并在独立浏览器中验证；test:activation 是 package.json 中的测试脚本。
# 与 EXE 构建共用 HUB_STUDIO_CXX、HUB_STUDIO_WINDRES 工具链定位规则。
pnpm test:activation
```

要验证 Linux CI 工具链生成的代码，可先用同样的编译参数构建 `tests/fixtures/browser-activation.cpp`，再在 Windows 设置 `HUB_STUDIO_ACTIVATION_HELPER` 为该 EXE 的绝对路径后运行上述测试；此时直接测试该程序，不调用本机编译器。`tests/windows-firefox-activation-smoke.mjs` 也支持此设置。测试使用外部程序时不会删除它。

固件升级页的“上位机信息”显示 `package.json` 的版本号与当前检出提交 SHA1 的前 8 位。发布目录的 `BUILD-INFO.json` 和 `BUILD-INFO.txt` 保存完整 SHA1。

页面打开期间由 `hub-client.js` 每 2 秒向 `/api/heartbeat` 上报一次心跳。每个页面使用独立会话 ID；休眠、浏览器冻结及异常断线后，后台保留页面会话供恢复连接，不再因超过 60 秒重连期限而退出。页面正常关闭时通过 WebSocket 和 `/api/page-close` 的 keepalive 请求通知后台，最后一个页面关闭后，服务通常约 2 秒即可释放端口。旧版无页面 ID、仅靠 HTTP 心跳的客户端仍在停止心跳约 11 秒后退出。启动后从未打开过页面的情况不会自动退出。`--no-browser` 开发模式下始终不自动退出。默认构建目录为源码目录旁的 `html-build`，可通过 `HUB_STUDIO_BUILD_DIR` 覆盖。

顶栏“重连服务”按钮采用薄荷绿圆角样式，首次连接和服务正常连接时隐藏，服务断开或报错后显示，恢复连接后自动隐藏。点击后立即取消旧心跳并重建 WebSocket，收到认证后的设备快照才提示成功；等待期间禁止重复点击，15 秒仍未连接时提示重新运行 EXE，自动重试继续进行。此操作只恢复浏览器与本地服务的通信，不会发送 HUB 开关或固件升级命令。后台进程已被系统终止时，需要重新运行 `HALOHUB Studio.exe` 打开新的页面；浏览器页面无法直接启动 Windows 进程。

EXE 隐藏控制台时也会保存日志：`%LOCALAPPDATA%\HALOHUB Studio\logs\service-<PID>.log`。日志包含连接断开代码、服务退出原因、未捕获异常以及每分钟的内存/发送队列统计，不记录会话令牌；每个文件上限约 2 MiB，保留一个轮转文件，启动时清理较早的日志。测试可通过 `HUB_STUDIO_LOG_DIR` 使用独立日志目录。

Node 启动后以非零退出码结束时，启动器会显示退出码、标准错误末尾和日志路径，并提供打开日志的选项；正常退出不提示。`launcher.log` 在每次启动时重新创建，直接捕获 Node 标准错误，因此模块加载失败等服务日志初始化之前的错误也能保留。它使用上述日志目录或 `HUB_STUDIO_LOG_DIR`；标准输出不会写入此文件。

插入 HUB 后，界面先显示“已发现”，但不会自动占用 USB 接口。在设备总览点击“连接设备”后才建立通信；需要释放设备时点击同一位置的“断开设备”。连接时读取并展示设备上报的协议版本和固件版本，不再要求协议版本等于固定值；握手响应和实际通信仍须有效。“本地服务已连接”只表示浏览器已连到本机 Node 服务，不代表 HUB 已连接。

选中设备后，点击设备列表标题栏的铅笔图标即可重命名；同一对话框可恢复默认名称。名称保存在当前 Windows 用户的 `%APPDATA%\HALOHUB Studio\device-names.json`（Linux 默认为 `~/.config/HALOHUB Studio/device-names.json`），不依赖每次启动时变化的浏览器端口。设备有 USB 序列号时按序列号匹配；没有序列号时按 USB 端口路径匹配，换到其他物理端口后可能需要重新命名。

分发结果是“一个 EXE 入口 + 一个配套运行目录”，不是单文件 EXE。`usb` 与 `serialport` 都包含平台原生模块，把它们强行塞入单文件会增加临时解包、杀毒误报和版本兼容风险。

### 在 Linux CI 上交叉编译

`.gitlab-ci.yml` 的 `build:windows` 用 mingw-w64 在 Linux runner 上产出同一份 Windows 包。artifact
就是 `html-build/` 目录本身（不再套一层 tar.gz），所以在 GitLab 下载
`HALOHUB-Studio-<timestamp>-win-x64-<commit>.zip` 后**只需解压一次**，即可得到 `html-build/HALOHUB Studio.exe`。
等价的手工步骤：

```bash
# 指定 Windows x64 目标；export 将两个构建变量传给后续进程。
export HUB_STUDIO_TARGET_OS=win32 HUB_STUDIO_TARGET_CPU=x64
# 选择 mingw-w64 交叉编译器；变量值是 PATH 中的编译器命令名。
export HUB_STUDIO_CXX=x86_64-w64-mingw32-g++
# 指定从官方 win-x64 压缩包解出的 node.exe；请将 v22.x.y 替换为实际版本。
export HUB_STUDIO_RUNTIME_NODE="$PWD/node-v22.x.y-win-x64/node.exe"
# 指定 pnpm 入口；command -v 输出当前 PATH 中 pnpm 的路径。
export HUB_STUDIO_PNPM="$(command -v pnpm)"
# 构建带 Windows 启动器的完整目录；脚本路径是 Node 的程序入口。
node scripts/build-exe.mjs
```

`serialport` 的预编译二进制随包发布、运行期按平台选择，`usb` 走 N-API 平台包，因此交叉构建只需要
mingw-w64，不需要在 Linux 上编译 Windows 原生模块。目标平台与宿主不同时，build 会把
`--os win32 --cpu x64` 传给 pnpm，以安装 win32 专用的可选依赖；同时会校验
`HUB_STUDIO_RUNTIME_NODE` 是 PE（MZ）文件，避免误把 Linux 的 node 打进 Windows 包。

Linux 上的 pnpm 会把 `node_modules/.bin` 做成**符号链接**（Windows 上则是 `.cmd/.ps1` 真实文件），
而 Windows 解压符号链接需要额外特权。因此构建结束前会把产物里的符号链接统统替换成真实副本
（断链直接删除），并断言产物里不再有任何符号链接——详见 `scripts/strip-symlinks.mjs`。

## Linux 分发

Linux 发布包面向 **x86_64 / glibc** 桌面系统，建议使用 Ubuntu 22.04 或更新版本、Debian 12 或更新版本。当前 CI 不生成 ARM64 包，也不承诺 Alpine/musl 系统兼容。包内自带 Node 和生产依赖，使用者无需另装 Node.js。

Ubuntu/Debian 首次使用时安装系统依赖：

```bash
# 刷新软件包索引；sudo 以管理员身份运行，apt-get update 不升级已安装软件。
sudo apt-get update
# 安装运行依赖；-y 自动确认，--no-install-recommends 省略建议包。
# udev 提供串口枚举所需的 udevadm；libudev1 提供原生模块运行库；xdg-utils 提供打开浏览器的 xdg-open。
sudo apt-get install -y --no-install-recommends udev libudev1 xdg-utils
```

还需可用的桌面浏览器。GitLab 下载得到的 `HALOHUB-Studio-<timestamp>-linux-x64-<commit>.zip` 内含同名 `.tar.gz`。先取出该文件，再用 tar 解包，以保留启动脚本与 Node 的执行权限：

```bash
# 解开 Linux 发布归档；-x 解包，-z 解压 gzip，-f 指定归档文件；请将占位文件名替换为实际下载的文件名。
tar -xzf 'HALOHUB-Studio-<timestamp>-linux-x64-<commit>.tar.gz'
# 进入发布目录；目录参数是归档中的应用根目录。
cd html-build
# 安装本设备的 udev 规则；sudo 提升安装权限，sh 执行包内脚本，脚本路径为唯一参数。
sudo sh linux/install-udev-rules.sh
# 以当前普通用户启动服务并自动打开浏览器；引号保留入口文件名中的空格。
./'HALOHUB Studio.sh'
```

`linux/70-halohub.rules` 匹配 VID `34b7`、PID `a000` 或 `ffff` 的 HUB，使用 `uaccess` 为当前本地桌面会话用户授予 USB 及 CDC 串口访问权限。安装规则后重新插拔 HUB，再启动应用；应以普通用户运行上位机。SSH 或无桌面会话的设备访问权限由系统管理员另行配置。

Linux 的浏览器启动通过 `xdg-open` 完成。没有桌面浏览器时可以手动运行常驻服务，并使用控制台打印的本机地址：

```bash
# 启动常驻服务；--no-browser 禁用自动打开浏览器及页面关闭后的自动退出，Ctrl+C 停止服务。
./'HALOHUB Studio.sh' --no-browser
```

Linux 的设备名默认保存在 `~/.config/HALOHUB Studio/device-names.json`；语言、主题和常用串口指令保存在同目录的 `preferences.json`。日志默认保存在系统临时目录下的 `HALOHUB Studio/logs/`（通常为 `/tmp/HALOHUB Studio/logs/`），也可通过 `HUB_STUDIO_LOG_DIR` 指定目录。应用目录需要对当前用户可写，以便保存 `firmware/` 中的固件备份。

在 Linux x64 开发机上本地构建：

```bash
# 安装锁文件中记录的开发与生产依赖；--frozen-lockfile 禁止修改锁文件。
pnpm install --frozen-lockfile
# 生成内置 Node、生产依赖及 Linux 启动入口的发布目录；build:linux 是 package.json 中的构建脚本。
pnpm build:linux
```

Linux 默认发布构建同样要求工作区干净，也支持设置 `HUB_STUDIO_WORKING_TREE_BUILD=1` 构建未提交的工作区；同样采用临时目录构建、校验通过后替换，并生成 `BUILD-INFO.json` 与 `SHA256SUMS.json`。原生依赖需要编译时，还需系统的 Python 3、make、g++ 和 libudev 开发头文件。默认输出为源码目录同级的 `../html-build`；同时保存 Windows 与 Linux 包时，可设置 `HUB_STUDIO_BUILD_DIR` 为另一绝对路径，但最后一级目录必须仍为 `html-build`，例如 `/home/user/halohub-linux/html-build`。

`.gitlab-ci.yml` 中的 `build:linux` 在 Linux runner 原生构建，验证包内 Node 能加载 USB/串口原生模块，并启动无硬件服务检查 HTTP 接口。具备 USB 总线的环境可以执行 USB 枚举；无 USB 总线时只验证原生模块加载与 HTTP 服务，不能据此认定硬件通信已通过。Linux 实机的 HUB 控制、四路 CDC 串口及固件升级通信仍待验证。

Linux CI 将完整 `html-build/`（包括 `firmware/`、构建信息和完整性清单）打包为 `.tar.gz`。Windows CI 保留原来的 EXE 目录 ZIP。两个平台均只构建上位机，不从固件仓库下载产物。

## 协议文件的处理

`shared/board_control.proto` 仍是协议的唯一定义来源，但**分发产物里不含任何 .proto 文件**：

- `scripts/embed-proto.mjs`（`pnpm proto`）把解析后的协议描述符 base64 编码写入
  `shared/board-control-schema.js`，`server/protocol.js` 只从这个生成模块加载 schema；
- 构建时按同一份 .proto 重新生成该模块写进产物，并扫描产物确认 `node_modules` 之外没有 .proto；
- `tests/proto-embed.test.js` 保证生成模块与 .proto 同步、且两者编码出的报文逐字节一致。

注意生成模块本身仍要随程序分发（上位机和固件必须讲同一种协议），只是不再以可读的 .proto 形式出现。

## 实时曲线

USB 端口页与可调电源页的曲线由 `chart.js` 绘制到 canvas（不再是内联 SVG 折线）。

- **采样率**：`server/config.js` 的 `POLL_INTERVAL_MS.ports = 14`，实测浏览器端约 **59 Hz**
  （14 ms + 一次往返）。这个数字不是随手定的，见下面「为什么是 14 ms」。
  `dcdc`/`gpio` 为 100 ms，`magnetic` 为 1.5 s。USB 端口采样时固件连续读 2 次 ADC 求平均
  （`PORT_SAMPLE_COUNT`，见 `usb_to_port.c` 的 `port_sample`），一次往返约 1 ms。
  曲线缓冲区保留 6000 个采样点，约 2 分钟。
- **为什么是 14 ms**：Windows 上 Node 的 `setTimeout` 被量化到系统定时器刻度，本机实测
  **15.6 ms** —— `setTimeout(14)` 实际睡 15.7 ms，而 `setTimeout(16)`/`setTimeout(20)` 会睡
  31 ms。也就是说请求 20 ms 只会得到 32 Hz，请求 14 ms 反而拿到 ~59 Hz。
  `tests/poll-cadence.test.js` 把这个不变式钉住了（间隔必须 ≤16 ms），
  `tests/rate-probe.mjs` 会打印本机的真实刻度。
- **采样不走全量快照**：采样数据通过独立的 `telemetry` 消息下发，只有在**结构性状态**
  （供电开关、锁存的过流、短路、连接/断开、GPIO 状态）变化时才广播整份 `devices.snapshot`。
  上位机服务将这些变化合并 500 ms 后广播。
  50 次/秒地把整份设备状态 JSON 化并让浏览器重新解析是不必要的，实测 4 秒内全量快照只有个位数。
- **指标切换**：页面右上角可在功率（W）、电压（V）、电流（mA）之间切换。同一次采样记录
  `{t, v, a, w}`，切换只改绘制字段，不重新采样。
- **坐标轴**：Y 轴按可见区间自动标定，取 1/2/2.5/5/10 × 10ⁿ 的整齐步长；X 轴以最新采样点为
  锚点标注「距现在多少秒」，最右一格正好是 `0s`。
- **缩放**：滚轮以光标为中心缩放（窗口 1 s ~ 全部缓冲），按住左键拖动回溯历史，双击或
  `⟲` 回到默认的 45 s 窗口。图表上的滚轮不会滚动页面。
- **悬停**：鼠标移到图上会画出十字线，并在顶部显示该时刻的数值与时间偏移。
- **暂停**：每张 USB 卡片工具栏里的「暂停」停止记录该卡片的曲线点，实时读数继续更新。恢复时仅接入最新一个测量值，不补入暂停期间的数据；曲线横轴排除暂停等待时间，从暂停处继续。

设备时间戳来自固件运行时长，软件断开重连不会归零，设备重启才会归零。曲线使用独立的连续采样时间轴：
设备或本地服务断开后保留历史，恢复时排除中间等待时间，再接入最新测量；离线快照中的旧测量不写入曲线。
已知重连时即使设备重启也能继续原曲线，未发生已知中断的时间戳回退则清空曲线重新开始。
CSV 录制中的 `device_time_ms` 始终保留原始固件时间戳。

## 串口调试与字节流

串口页提供两种输入方式：“命令行”直接转发键盘输入并显示设备终端回显；“串口调试”（原“按钮发送”）提供独立的收发设置。两种方式共用各通道的发送队列，避免切换方式或上传脚本时交叉发送。

UART3/UART4/UART6 打开前可设置 300–3000000 baud、5–8 数据位、1/2 停止位以及无/奇/偶校验；默认是 115200 / 8N1。已打开的串口需先关闭再修改参数，通道之间的配置和打开状态独立。

- **收发格式**：发送和接收分别选择文本或 HEX。文本发送采用 UTF-8，可选 LF、CRLF、CR 或不追加行尾；内容已有末尾换行时不重复追加。HEX 发送原始字节，不追加文本行尾。接收文本支持跨接收块的 UTF-8 解码，可显示毫秒时间戳、发送记录，并控制自动滚动。
- **暂停、日志和计数**：暂停仅冻结显示，仍保留新数据并累计 RX/TX 字节数，恢复后显示缓存。每路调试缓存最多保留 **1 MiB 原始收发数据或 4096 条记录**，先达到上限时淘汰最早记录；保存日志导出当前保留的记录，包含暂停期间收到的数据。清空删除显示和缓存，计数通过“复位计数”单独清零。
- **定时发送**：间隔范围为 **10–3600000 ms**。开始时固定发送内容，当前发送完成后再等待设定间隔发送下一次，实际周期包含传输时间，发送请求不会重叠。切换通道、设备、页面或输入方式，以及串口/本地服务断开时停止定时发送。
- **原始文件发送**：支持 **1 字节至 16 MiB** 的文件，按最多 4096 字节分块顺序发送原始内容，不转换编码或追加行尾；显示发送进度并可取消。取消允许当前块完成，随后停止；切换工作区或断线也会停止后续分块。
- **常用指令**：最多保存 30 条，记录内容、文本/HEX 格式及行尾设置。指令与语言、主题一起保存在当前 Windows 用户的 `%APPDATA%\HALOHUB Studio\preferences.json`（Linux 默认为 `~/.config/HALOHUB Studio/preferences.json`）中，重新启动应用后恢复；加载只回填发送框，不自动发送。

UART3/UART4/UART6 和 VCOM 的串口接收按字节流完整转发，没有 256 字节单次接收限制。
串口驱动、USB CDC 和 WebSocket 的分块边界不代表应用报文边界；较长报文可能由多次接收事件组成。
串口调试的单次发送上限是 **4096 字节**（文本按 UTF-8 编码后的字节数计算，含追加的换行），HEX 可发送任意字节；命令行键盘粘贴会自动按 4096 字节分段。
命令行按终端协议显示控制字符，历史缓存保留最多 128 KiB/512 个接收块，滚屏保留 2000 行。终端颜色跟随浅色/深色主题切换。

旧固件的三路 UART 软件接收缓冲只有 256 字节，而 HPM5361 的空闲检测 DMA 一次最多提交 1024 字节，超出的数据会在固件中被丢弃。
修复固件将 UART3/4/6 接收缓冲改为 2048 字节，使用非阻塞 UART 发送并保留短写余量，使同一线程能及时处理双向流量。
遇到“发送 722 字节只收到 256 字节”时需要更新配套固件。VCOM Shell 的单行命令上限 256 字节是独立限制。

`tests/hub-device.test.js` 覆盖三路 UART 的 257/722/4096 字节发送与 32768 字节分块接收；
固件仓库的 `tests/cdc_uart_bridge/run.py` 直接编译实际桥接和 RT-Thread 环形缓冲，覆盖 DMA 长数据、双向传输、短写、USB 忙与波特率切换。

## USB 通道与并发（重要）

`UsbTransport` 把**全部 6 个通道放在同一个队列**里串行发送，而不是每通道一个队列。
原因是 node-usb 的原生层在一次传输期间会持有设备的可变借用，两个传输重叠会直接报
`The same native value cannot be borrowed mutably while another borrow is active`，
并且可能把该端点卡死到需要重新插拔。设备固件本身能跑几百次/秒的往返，所以串行不是瓶颈：
59 Hz 的端口轮询 + 10 Hz 的 DCDC 只占约 10% 的时间片。
`tests/usb-transport.test.js` 断言「同一设备上任意时刻最多一个传输在飞」。

轮询通道失败以前是静默的——页面继续显示上一次读数，只有曲线不动。现在会在服务日志里
打印一次失败与一次恢复（`[hub] <device> <channel> channel failed: …`），方便直接定位。

## 页面存活与自动退出

`hub-client.js` 每 2 秒向 `/api/heartbeat` 上报一次。**页面被切到后台时不能继续按 2 秒心跳**
（浏览器会把隐藏页面的定时器降到约 1 次/分钟）。服务端以已认证 WebSocket 的消息和 pong
判定页面仍然存在；即使页面 JavaScript 暂停、未及时发送隐藏通知或心跳，正常回应的 socket
仍会保持服务运行。WebSocket 连续 30 秒不回应时会被丢弃以释放连接和发送队列，页面会话仍保留，允许长时间冻结后恢复；异常断线也不会因固定期限而结束后台。普通 HTTP 心跳允许 10 秒延迟。WebSocket 的错误事件和发送失败仅关闭相应连接，不会直接结束本地服务；慢客户端的遥测发送队列限制为 1 MiB。
`tests/idle-shutdown-check.mjs` 的 6 个场景覆盖了这些边界。
电脑休眠会暂停服务端的检查定时器；唤醒后的首次检查若发现明显的时间跳跃，会给页面 60 秒恢复心跳和 WebSocket 通信，避免将休眠误判为页面关闭。
浏览器在心跳时间跳跃、页面恢复可见、窗口获得焦点或网络恢复时检查连接；休眠前未完成的
心跳会被取消，长时间没有消息的 WebSocket 会主动重建。心跳与连接建立均设有超时，旧
socket 的迟到事件不会覆盖新连接。只有收到已认证的设备快照后才显示“本地服务已连接”；
断线时设备栏显示“服务离线”，保留最后的测量数据，等待重连后的快照更新。
页面在 `pagehide` 时发送明确关闭通知，进入浏览器往返缓存时保留会话。被浏览器丢弃的标签页恢复时复用 `sessionStorage` 中的页面 ID，避免留下无法关闭的旧会话；正常刷新和复制标签页使用新的页面 ID。关闭某一页面不会结束其他页面的会话；迟到心跳不能重新激活已经关闭的页面。浏览器被强制结束且未发送关闭通知时，后台可能继续等待恢复；恢复原页面后正常关闭即可释放服务。
`pnpm test:recovery` 使用真实浏览器验证页面暂停、socket 重连、手动重连成功/超时、离线显示及关窗退出。`tests/service-lifecycle.test.js` 验证超过原 60 秒期限的断线恢复和多页面关闭；空闲测试还覆盖停止回应 95 秒后的恢复。

## 目录

- `server/index.js`：本地 HTTP、WebSocket、鉴权和浏览器启动。
- `server/device/`：USB 传输、设备状态、轮询、Windows/Linux 串口关联。
- `shared/board_control.proto`：与当前固件同步的协议定义（仅源码仓库保留，不进产物）。
- `shared/board-control-schema.js`：由 `pnpm proto` 生成的内嵌协议 schema，服务运行期读取它。
- `.gitlab-ci.yml`：单元测试 + Windows x64 交叉构建 + Linux x64 原生构建的流水线。
- `hub-client.js`：浏览器端 API/WebSocket 客户端。
- `app.js`：界面状态映射和硬件操作。
- `chart.js`：实时曲线 canvas 组件（坐标轴、缩放平移、悬停读数、指标切换）。
- `viewer3d.js`、`assets/halohub-flat.glb`：3D 产品视图。
- `scripts/`：Windows/Linux 分发、启动入口及包验证。
- `tests/`：协议测试与 Edge 浏览器冒烟测试。需要真实 HUB 的有 `chart-smoke.mjs`（曲线绘制、
  指标切换、缩放平移、实测轮询速率）与 `ui-layout-smoke.mjs`（各页布局）；
  `idle-shutdown-check.mjs`（页面存活与自动退出 6 场景）和 `rate-probe.mjs`（USB 往返延迟与本机
  定时器刻度）不需要浏览器。

## 当前边界

- 固件升级入口位于顶部栏。选择目标为 `app` 的 `.rbl` 文件后，上位机先校验 RBL 头部、包体 CRC 和 download 分区容量，再通过 Misc WinUSB 接口分块写入设备的 download 区；设备回读并校验整包后才写入 RBL 文件头并复位，boot 随后自动安装。上位机在提交后释放旧 USB 句柄，并在设备恢复时验证控制接口、自动重连；90 秒未恢复会提示手动检查。传输中断不会覆盖当前 app。
- 选择 RBL 后，升级页显示包头里的文件固件版本和协议版本。旧 RBL 没有协议版本标记时显示 `—`；新固件构建会从 `firmware_version.h` 和 `protocol_version.h` 分别写入这两项。校验通过的本地文件备份到发布目录的 `firmware/`；上传同名文件时依次添加 `_(1)`、`_(2)` 等编号，例如 `xxx_(1).rbl`，保留已有文件，下拉框自动选中实际保存的文件。选择已有固件或开始升级时复用该备份。点击“打开保存文件夹”可直接打开 `firmware/`，无需连接设备。重新构建上位机时保留这些备份，旧版 `firmware/uploads/` 中的固件会迁入 `firmware/`，迁移中的同名不同内容文件也会自动编号。
- Windows/Linux CI 只构建上位机发布包，不再下载或依赖固件仓库的 CI 产物，也不需要配置固件仓库令牌或分支。需要升级设备时，可手动选择本地 RBL 文件，或将固件放入发布目录的 `firmware/`，再从升级页下拉选择。
- 新流程需要先安装支持 `MISC_UPDATE_BEGIN/WRITE/COMMIT` 的 app 和相应 boot，旧固件会返回“不支持”。原有 `MISC_ENTER_UPDATE` 和 VCOM `update` 命令仍可进入 USB MSC 恢复盘。协议版本保持 `1.0.0`；I²C 从机寄存器映射需要配套使用本次修改后的上位机与固件。实际设备上的完整升级及掉电恢复仍需验证。
- 设备总览只显示输出功率和启用输出数量；现有 Protobuf 没有温度字段，已移除设备温度显示。
- I2C 批传输沿用 Qt 与固件的 `I2cBatchRequest`，每批最多 16 条、单条最多 240 字节，同时受固件单包 512 字节限制。
- I2C 从机寄存器映射的添加、删除和编辑只修改本地草稿；点击“同步”统一提交到设备，点击“开始模拟”也会先同步一次。同步失败保留草稿供重试，未同步编辑不会被后台回读覆盖；运行中需要先停止模拟再编辑或同步。

---

# HaloHub-Mac

HALOHUB Studio 的 macOS（Apple Silicon / arm64，macOS 12+）适配版。在原有 HTML 上位机基础上补齐了 macOS 的 USB 访问、串口枚举、原生应用窗口，以及自包含 `.app` 的打包与安装。

## 下载安装

在 [Releases](../../releases) 中下载安装产物（任选其一）：

| 文件 | 用法 |
|---|---|
| `HALOHUB-Studio-<版本>-macos-arm64.pkg` | 双击，按系统安装器向导装入 `/Applications` |
| `HALOHUB-Studio-<版本>-macos-arm64.dmg` | 双击挂载，把 `HALOHUB Studio.app` 拖入 `Applications` |
| `HALOHUB-Studio-<版本>-macos-arm64.zip` | 解压后运行 `Install HALOHUB Studio.command`（拷贝到 `/Applications` 并启动） |

App 已内嵌 Node.js 运行时与界面窗口（WKWebView），无需另装 Node 或浏览器。由于是 ad-hoc 签名、未经 Apple 公证，从网络下载后首次打开可能被 Gatekeeper 拦截：对 App 或安装包右键 →「打开」，或到 系统设置 → 隐私与安全性 点「仍要打开」。

## 应用窗口

- 双击 App 打开一个独立的原生窗口（类似 Electron 的单窗口应用），不经过浏览器，窗口内不显示本地地址、端口与访问令牌。
- 再次点击 Dock 图标（或 `open` App）只会把已有窗口带到最前：最小化时自动还原，不会新建第二个窗口、第二个服务进程或浏览器标签页。
- 关闭窗口即退出应用：向本地服务发送 `SIGTERM` 优雅停止后退出，并清理含令牌的临时文件。`⌘Q` 同样优雅退出。窗口大小与位置自动记忆。
- 菜单栏提供：重新载入（`⌘R`）、页面缩放（`⌘+` / `⌘-` / `⌘0`）、全屏（`⌃⌘F`）、最小化（`⌘M`）、关闭（`⌘W`）以及标准编辑快捷键；外部链接交给系统默认浏览器打开。
- 导出文件（Blob 下载）保存到 `~/Downloads`，同名文件自动追加序号；文件选择、`window.alert/confirm/prompt` 使用原生对话框；剪贴板读写通过原生桥接，复制/粘贴终端内容不受 WebKit 剪贴板权限限制。
- 运行日志位于 `~/Library/Logs/HALOHUB Studio/`（`launcher.log`、`launcher-ui.log`；含令牌的 `launcher.log.stdio` 仅退出前临时存在，权限 600）。

## 从源码运行

需要本机已有 Node.js 22+：

```sh
npm install          # 或 pnpm install；macOS 会自动装好 usb 的 darwin-arm64 原生绑定
node server/index.js # 启动本地服务并打开浏览器
./HALOHUB\ Studio.command   # 与上面等价，自动查找可用的 Node
```

## 打包 macOS 应用

```sh
./scripts/build-macos-app.sh
```

需要 macOS（Apple Silicon）与 Xcode Command Line Tools（`swiftc`）。脚本会下载并校验 Node v22.23.2 arm64 运行时，重新 ad-hoc 签名 serialport 的 macOS 原生绑定，并在 `dist/` 下生成：`.app`、`.command` 安装脚本、`.zip`、`.dmg`、`.pkg`。

## macOS 适配内容

- `server/device/serial-associations.js`：新增 `readDarwinSerialInterfaces`，通过 `ioreg` 解析 `IOUSBHostInterface`，把 `/dev/cu.usbmodem*`（挂在 CDC 数据接口上）映射回通信接口，从而识别 VCOM / UART3 / UART4 / UART6 四路串口；不依赖 `SerialPort.list()` 在 macOS 上不提供的 `pnpId`。
- `server/open-browser.js`：macOS 上通过 `open` 打开默认浏览器。
- `HALOHUB Studio.command`：源码目录一键启动脚本（自动定位 Node 22+）。
- `scripts/build-macos-app.sh`：打包脚本。生成 `Contents/{Info.plist, MacOS, Resources/{app, runtime/node, launcher.sh, AppIcon.icns}}`；图标由 `assets/halohub.ico` 生成；裁剪 Windows 专用文件（`HALOHUB Studio.exe`、usb-win32 绑定、非 darwin 串口预编译文件）；产出 `.app` / 安装脚本 / `.zip` / `.dmg` / `.pkg`。
- `scripts/macos-launcher.swift`：App 主程序（Swift/AppKit + WebKit）。创建单个原生窗口并用 `WKWebView` 加载本机服务（`launcher.sh` 以 `--no-auto-open` 启动服务，不再拉起系统浏览器）；处理窗口复用（Dock 图标点击 / 文件选择 / 下载 / JS 对话框 / 剪贴板桥接 / 导航白名单）；退出时向服务发送 `SIGTERM` 并清理临时文件。
- 原生模块：`usb@3.1.0` 通过 optionalDependencies 自动安装 `@node-usb/usb-darwin-arm64`；`serialport@13.0.0` 自带 `darwin-x64+arm64` 通用预编译绑定，打包脚本会重新 ad-hoc 签名以便在本机加载。
