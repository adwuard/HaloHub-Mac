---
name: halohub-embedded-debug
description: 用 HaloHub Studio MCP 调试外接板或 RT-Thread MSH，操作 HaloHub 电源、GPIO、I²C、串口及固件，或在 Studio 页面采集曲线、导出日志、定位引脚和编辑 I²C 配置。
---

# HaloHub 嵌入式调试

## 选择设备和工具

1. 调用 `hub_list {}` 发现 HaloHub。多台设备时，用用户给出的 USB 序列号匹配，或用能唯一定位的别名选择。选择后把结果里的 `id` 用作后续的 `deviceId`。工具在 Harness 中带 `mcp__halohub__` 前缀。
2. 设备 `available` 且尚未 `connected` 时，用 `hub_connect {deviceId}`。若 `reconnecting` 为真，等重连后再操作。列表为空时检查运行插件的电脑是否通过 HaloHub 标注 `5Gbps` 的上行口连接，及 WinUSB/CDC 驱动是否就绪。若独立 Studio 已占用设备，从该实例释放连接。
3. `hub_status {deviceId}` 读取 Studio 最近一次设备快照。需要主动回读电源和 GPIO 时用 `hub_refresh {deviceId}`，只测 GPIO 用 `gpio_read {deviceId, pin}`。USB-A 或可调电源的电压、电流和功率曲线可从 [Studio 页面](references/browser.md) 录制并导出 CSV。

更改设备别名用 `hub_rename {deviceId, name}`，`name: null` 清除别名。用户需要释放整台设备时用 `hub_disconnect {deviceId}`，该操作也会关闭它的串口。只需结束调试时关闭本次打开的串口即可。

## 按实际接线安排调试

- 查目标板供电时，按用户接线匹配 USB-A P2/P3/P4、磁吸 CN1/CN2/CN3 或 U27 可调输出。读数按端口返回，USB-A P2 与 U27 P2（GPIO2）是不同接口。如果缺少端口信息，可以先列出各路读数，再请用户指认目标；电流变化本身无法确定板卡型号。
- 查目标板启动时，分别确定供电口和控制台走线。开发板 TX/RX 接 HaloHub 时，用下节的 UART 工具。接板载调试器的虚拟串口时，走主机上该调试器的 COM 口。HaloHub 的 VCOM 用于 Hub 自身的控制台和 PikaPython。
- 验证固件修改时，用项目的工具链编译，通过目标板对应的下载器烧录。将本次产物和探针校验结果，与 Hub 观察到的启动日志、外设响应或引脚电平分别记录。`firmware_update` 的目标是 HaloHub 本身。
- 测数字信号时，先核对测点、共地和输入配置。单次 `gpio_read` 能回答当前是高还是低。要测脉宽、频率或占空比，需要有时间戳且能分辨边沿的连续数字采集或逻辑分析仪；仅有单次回读时报告观测到的电平。

## 外接板 UART 和 RT-Thread MSH

1. 根据接线选串口。磁吸 CN1 对应 `UART3`。U27 的 TX/RX 分别为 P8/P9（`UART4`）、P10/P11（`UART6`）。连接时 TX 与对端 RX 交叉并共地。
2. 调用 `serial_open {deviceId, route, baudRate}`，默认 115200 8N1。按目标板参数可另给 `dataBits`、`stopBits` 和 `parity`。若该路已在 Studio 打开，在原页面继续采集，或从原页面关闭后改用串口工具。
3. 采集启动日志时，在目标启动前打开串口。需要通过 HaloHub 上电或重启时，按实际接线使用 [供电操作](references/power-gpio.md)。断电重启前先读出旧数据，再按目标板要求断电和上电。调用 `serial_read {deviceId, route, waitMs}` 分段读取到启动提示符或采集时限结束。读取会消费缓冲，按返回顺序保留日志。
4. 执行 MSH 自检时，等目标提示符出现，必要时先发送回车。用 `serial_write {deviceId, route, text}` 发送一次用户指定或目标项目文档中已有的自检命令，文本须带目标要求的行尾，例如 `"help\r"`。读到自检结果、提示符返回或等待时限结束。报告关键输出，区分自检报错和等待超时。
5. 记录 `serial_read` 的 `error` 和 `droppedBytes`。若连续读取无数据，结合接线、参数与目标是否已经启动判断。完成读写后调用 `serial_close {deviceId, route}`，持续采集由用户要求的时长决定。

## 其他硬件任务

- USB-A 或磁吸供电、可调电源、GPIO 输入和输出，读 [电源和 GPIO](references/power-gpio.md)。
- 扫描 I²C、读写寄存器、批传输或模拟从机，读 [I²C](references/i2c.md)。
- 发送二进制数据或文件、使用 HaloHub 的 VCOM 和 PikaPython、升级 HaloHub 固件，读 [串口和固件](references/serial-firmware.md)。

## Studio 页面和偏好

设备操作优先用对应的 MCP 接口。涉及图表和 CSV 录制、3D 引脚定位、I²C JSON 配置、串口周期发送和日志下载时，使用 [Studio 页面操作](references/browser.md)。插件浏览器和设备工具共享 Studio 服务。已有浏览器标签页里的曲线、草稿和终端历史留在原标签页。串口的读取和关闭使用打开它的入口。

语言、主题和串口常用指令用 `studio_get_preferences {}` 查询，用 `studio_set_preferences` 保存。例如 `{"theme":"dark"}`。如需逐项编辑常用指令，先取回已有 `serialCommands` 再修改数组并提交整份列表。每项使用 `name`、`content`、`format`（`text` 或 `hex`）和 `ending`（`LF`、`CRLF`、`CR` 或 `NONE`）。用 `studio_info {}` 核对 Studio 应用版本和 Git 修订号。
