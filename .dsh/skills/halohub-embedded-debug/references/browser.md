# 操作 Studio 页面

图表录制、端子定位、I²C 表格草稿和串口周期发送都依赖页面状态。用 `studio_browser_open` 启动插件专用浏览器。它与设备工具连接同一 Studio 服务，有独立的当前设备、串口会话和页面记录。已有 Studio 窗口里录好的曲线或日志只能回到原窗口导出。连接多台设备时在左栏按序列号选中目标，检查该行已连接。

## 找到并操作控件

1. `studio_browser_open {"page":"usb"}` 打开指定页。可选 `overview`、`usb`、`magnetic`、`power`、`gpio`、`i2c`、`serial`、`firmware`。省略 `page` 时保留当前页。Windows 上需要可用的 Edge 或 Chrome，可通过 `HUB_STUDIO_EDGE_PATH` 指向受支持的 Chromium 可执行文件。设置 `HALOHUB_BROWSER_HEADED=1` 可显示窗口。
2. 调用 `studio_browser_snapshot {}`，必要时加 `{"target":"#main","boxes":true}`。快照的 `[ref=e12]` 对应 `target: "e12"`，还可使用 CSS 选择器。换页、展开菜单或重新渲染后重新取快照。对话框可能在 `#main` 之外，此时读取完整快照。
3. `studio_browser_action` 的参数是 `{"action":{"kind":"click","target":"e12"}}`。文本输入用 `fill` 和 `value`，原生下拉框用 `select` 和选项的 `value`。自定义下拉要先点击展开再点击选项。复选框用 `check` 和 `checked`，按键用 `press` 和 `key`。页面对话框可从快照选择按钮。只有接受点击触发的原生确认框时才加 `"confirm":true`。
4. `studio_browser_screenshot {}` 返回当前视口。画布中的 `move_at`、`click_at`、`wheel` 使用截图左上角为原点的 CSS 像素坐标，滚轮另传 `deltaY`。`drag` 使用 `from`、`to` 两组 `{x,y}`。文件导入和导出用页面的 `upload`、`download` 操作，路径以插件所在电脑为准。系统文件管理器窗口在浏览器工具的操作范围之外。下载和采集完成后可用 `studio_browser_close {}` 释放会话，重新打开会得到新的页面状态。

## 录制 USB 或可调电源 CSV

1. 在 `usb` 页选择 P2、P3 或 P4 的卡片，对应的控件键为 `usb-2`、`usb-3`、`usb-4`。可调电源在 `power` 页，键为 `supply`。检查连接和测量更新。USB 图表暂停时先恢复图表。
2. 如需指定时长，在截图中操作该通道的时长滑块，读回显示值。范围是 1–120 秒，靠近 15、30、60、90、120 秒时会自动吸附。点击对应录制按钮开始，例如 `[data-record-toggle="usb-2"]`。开始新录制会清空该通道上一次的录制样本。
3. 到时自动停止，也可再点同一按钮提前结束。录制已结束且有样本时，执行下面的 `studio_browser_action`。文件写到运行插件的电脑，父目录须已存在，目标文件名须尚未使用。以返回的 `path` 为准。

```json
{"action":{"kind":"download","target":"[data-record-download='usb-2']","path":"C:/Users/Example/Downloads/p2-run-01.csv"}}
```

CSV 同时包含主机采集时间、相对毫秒、设备时间、电压 V、电流 mA 和功率 W。切换画面指标可单独看对应曲线。分析已采样的波形可在画布上悬停读值、滚轮缩放、水平拖动平移，然后用工具栏复位。

## 3D 和 U27 引脚定位

查看整机时打开 `overview`，从端口列表点击目标，可以用 `[data-cad-focus="U27"]` 选中 20 针端子，或用 `[data-cad-pin-focus="17"]` 定位 P17 可调电源输出。在 `#port-inspector` 快照中核对所选端口，截图查看模型高亮。画布支持拖动旋转、滚轮缩放，也有预设视角、标签和复位按钮。

从具体引脚反查位置时，在 `gpio` 页的 PIN MAP 点目标引脚（例如 `[data-pin="8"]`），再点 `[data-locate-u27]`。从 `serial` 或 `i2c` 页则先选当前通道，再点 `[data-locate-signal]`。UART3 会转到 CN1，U27 路由会高亮相应引脚。若模型显示预览失败，仍可查 GPIO 页的引脚图和标签，并报告 3D 视图的实际状态。

## I²C 配置文件

先打开 `i2c` 页并选定设备、总线和角色。主机选择“批传输”，使用 `batch` 控件。从机使用 `slave` 控件，在模拟停止时导入。两种 JSON 模板各自对应一种角色，可用模板或当前草稿导出作为编辑起点。

| 操作 | 主机批传输 | 从机映射 |
| --- | --- | --- |
| 下载示例模板 | `#batch-config-template` | `#slave-config-template` |
| 导出当前草稿 | `#batch-config-export` | `#slave-config-export` |
| 上传本地 JSON | `#batch-config-file` | `#slave-config-file` |

下载使用 `download` 加新文件路径。上传使用 `upload` 直接指向隐藏的文件输入。例如：

```json
{"action":{"kind":"upload","target":"#batch-config-file","path":"C:/Users/Example/Downloads/board-batch.json"}}
```

上传后读完整快照。在替换草稿对话框中核对文件名和条目数，点击 `#i2c-config-apply`。解析失败时读取页面错误和行号。文件上限 256 KiB。确认后核对寄存器宽度和各行数据。执行主机任务还需选择总线上的目标地址，点 `#batch-send` 并检查逐行结果。从机任务用 `#slave-sync` 同步映射，需要对外响应时再启动模拟。

## 串口周期发送与日志

需要保留 Studio 终端界面记录时，在 `serial` 页选择路由、线路参数，用页面打开该路串口。点击“串口调试”（`[data-serial-mode="button"]`），设置文本或 HEX、文本行尾并填入 `#serial-send`。一次发送点 `#serial-send-button`。周期发送先设置 `#serial-interval`（10–3600000 毫秒），再对 `#serial-periodic` 执行 `check`。勾选后会立即开始发送。采集期间保持当前设备、串口页、路由和发送模式，到指定时长后取消勾选。

先选择所需接收显示格式、时间戳及 TX 显示，确认该路已有终端记录，再用 `download` 指向 `#serial-save` 保存 UTF-8 文本日志并关闭本次打开的串口。需要保留原始接收字节时，从打开串口起全程使用 [串口工具的 Base64 读取流程](serial-firmware.md)。
