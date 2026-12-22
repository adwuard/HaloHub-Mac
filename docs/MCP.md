# HALOHUB Studio MCP

MCP 客户端通过本机 Studio 服务管理 HaloHub 设备、供电、GPIO、I²C、串口和固件，也可以操作 Studio 页面的图表、配置文件和 3D 视图。

## DeepSeek Harness

在插着 HaloHub 的电脑上启动 DeepSeek Harness。Harness 通过 stdio 启动 Studio MCP，Studio 再通过 USB 控制 HaloHub。会话中的 `halohub-embedded-debug` Skill 提供目标板启动日志和 RT-Thread MSH 自检的操作步骤。

```mermaid
flowchart LR
    DSH[DeepSeek Harness] -->|MCP stdio| Studio[Studio MCP]
    Studio -->|本机 Studio 服务| Hub[HaloHub]
    Hub -->|UART3 / UART4 / UART6| Board[目标板]
    Hub -->|USB-A P2 / P3 / P4 供电| Board
```

### Windows 桌面插件

在官方 DeepSeek Harness Desktop `0.2.2-rc.5` 中，将 `halohub-studio-dsh-1.1.1-<Git短SHA>.tgz` 作为本地插件安装。插件包含 Windows x64 Studio 服务、运行时和调试 Skill，可直接连接本机 HaloHub。安装和首次调用见 [Windows 插件说明](../integrations/deepseek-harness/README.md)。

维护者可用当前源码构建的 Windows Studio 发行目录生成插件。将 `../html-build` 替换为实际输出路径，命令依赖 Node.js 和 `tar`。独立插件仓库同样可以通过自己的打包脚本生成发行包。

```bash
node scripts/pack-harness-windows.mjs ../html-build dist
```

### 用仓库配置启动 Web

在 `hub-app-html` 的仓库根目录运行以下命令。示例使用 `@deepseek-ai/dsh@0.2.2-rc.5`，需要 Node.js 24.9 或更新版本。`pnpm install` 用于首次从源码安装 Studio 依赖。补丁中的 `server/mcp/index.js` 相对于启动 Harness 时所在的目录。[Harness CLI 说明](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/apps/cli/README.md#entry-modes) · [Node.js 版本要求](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/apps/cli/package.json#L187-L188)

```bash
cd /home/rain/usbhub/hub-app-html
node --version
pnpm install --frozen-lockfile
npx -y @deepseek-ai/dsh@0.2.2-rc.5 web --patch "$PWD/.dsh/halohub.cordis.yml"
```

打开终端打印的地址，默认是 `http://127.0.0.1:3080`。首次使用时，在 **设置 → 模型** 的 DeepSeek 卡片填写并保存开放平台 API 密钥，再通过 **选择工作区** 添加并选中 `/home/rain/usbhub/hub-app-html`。新任务使用 **标准模式**，Harness 会发现工作区的 [调试 Skill](../.dsh/skills/halohub-embedded-debug/SKILL.md)。[DeepSeek 开放平台](https://platform.deepseek.com/) · [Web 使用指南](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/docs/user/guide/index.zh.md) · [Skill 搜索路径](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/packages/skill/skill-filesystem/README.md#roots-and-priority)

### 在固件工程或发布包中使用

要让 Harness 同时读取和修改目标板固件源码，在 Web 里选择目标板工程作为工作区，并把整个 `halohub-embedded-debug` 目录放到该工程 Git 根目录的 `.dsh/skills/` 或用户的 `~/.dsh/skills/` 下。仍可从 `hub-app-html` 启动 Harness，再在 Web 中切换工作区。

如果从其他目录启动 Harness，把补丁中 `args` 的入口改为 `/home/rain/usbhub/hub-app-html/server/mcp/index.js` 这样的绝对路径。使用 Studio 发布包时，将 `command` 改为包内 `runtime/node`（Windows 为 `runtime/node.exe`）的绝对路径，将 `args` 中的入口改为同一包内 `server/mcp/index.js` 的绝对路径。

也可以把调整好绝对路径的 `insert` 条目合并到 `~/.dsh/profiles/web/cordis.patch.yml`，以后运行 `dsh web` 即可加载。[Harness 补丁说明](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.2.2-rc.5/docs/user/guide/mcp-memory.zh.md#启用一个)

### 验证设备和串口

先在 Harness 对话中发送下面这句。返回设备列表表示 Harness 已成功调用 Studio。列表为空时，在启动 Harness 的电脑上检查 HaloHub 的 `5Gbps` Type-C 上行连接。Linux 驱动和权限见 [Linux 分发说明](../README.md#linux-分发)。

> 只调用 `mcp__halohub__hub_list`，列出本机发现的 HaloHub 和设备 ID。

然后按实际接线修改下列示例。`UART3` 对应 HaloHub 的磁吸 UART 口。

> 使用 `halohub-embedded-debug`。目标板接 UART3，115200 8N1。打开串口读取 MSH 提示符，执行一次 `help`，返回串口输出并关闭串口。

要抓启动日志，在请求里写明目标板实际接在哪个供电口，以及需要上电还是重启。Harness 可先打开 UART，再操作对应的 USB-A 供电口，最后读启动日志和运行目标板已有的自检命令。

## 从源码启动

在 `hub-app-html` 目录使用 Node.js 22 或更新版本。Windows 需要可用的 WinUSB 和 CDC 驱动，Linux 需要按 [Studio 使用说明](../README.md#linux-分发) 配置 USB 和串口权限。

```bash
pnpm install --frozen-lockfile
pnpm mcp
```

`pnpm mcp` 启动后通过标准输入输出等待 MCP 消息。日常使用时让 MCP 客户端启动进程。按客户端格式填写下列 stdio 配置，并替换入口的绝对路径。Windows 示例路径为 `C:/projects/hub-app-html/server/mcp/index.js`。

```json
{
  "mcpServers": {
    "halohub": {
      "command": "node",
      "args": ["/absolute/path/to/hub-app-html/server/mcp/index.js"]
    }
  }
}
```

默认每个 MCP 会话在首次调用工具时启动一个本机 Studio 服务。要让浏览器界面和 MCP 共用服务，在项目目录另开终端运行 `pnpm start:no-browser`。在客户端配置的 `halohub.env.HALOHUB_STUDIO_URL` 填入它打印的完整地址（含 `#token=…`），在同一台电脑的浏览器打开该地址即可使用 Studio。用 MCP 打开串口前，先在 Studio 关闭同一路串口。

使用发布目录时，将客户端配置的命令改为包内的 `runtime/node`（Windows 为 `runtime/node.exe`），参数仍为 `server/mcp/index.js` 的绝对路径。

## 操作指南

通过 `tools/list` 获取工具及参数定义。提供 `hub_read_skill` 的版本在 `initialize` 响应的 `instructions` 中返回 [halohub-embedded-debug](../.dsh/skills/halohub-embedded-debug/SKILL.md) 主说明。Agent 可调用 `hub_read_skill {}` 重读主说明，或用 `section` 选取 `overview`、`power-gpio`、`i2c`、`serial-firmware`、`browser`。例如 `hub_read_skill {"section":"i2c"}` 返回 I²C 接线、地址和寄存器操作指南。

Windows 和 Linux 的新版 Studio 发行包内含完整的 `.dsh/skills/halohub-embedded-debug/`。需要客户端原生 Skill 菜单时，按客户端约定注册该目录。较早的 Studio 包（如提交 `2c326a3f` 的产物）缺少该目录与工具，可以使用配套 DSH 插件包中 `package/skills/halohub-embedded-debug/` 的副本。

从 `studio_browser_open` 打开会话专用的 Studio 页面，再用 `studio_browser_snapshot` 查看控件、用 `studio_browser_action` 执行操作。图表、3D、文件选择与下载的用法见 [Studio 页面操作](../.dsh/skills/halohub-embedded-debug/references/browser.md)。页面工具使用本机安装的 Edge、Chrome 或 Chromium。
