# 串口和固件

## 二进制串口通信

1. 用 `serial_open` 打开实际接线对应的 `UART3`、`UART4` 或 `UART6`。支持 300–3000000 baud、5–8 数据位、1/2 停止位以及 `none`、`odd`、`even` 校验。改参数前先关闭该路。
2. `serial_write` 传文本 `text` 或字节数组 `data` 中的一项，单次最多 4096 字节，文本行尾需要显式附加。例如 `serial_write {deviceId, route: "UART3", data: [0, 16, 255]}` 发送 HEX `00 10 FF`。发送 1 字节至 16 MiB 的本地文件用 `serial_send_file {deviceId, route, path}`，按块送出文件原始字节。文件路径以运行 MCP 的电脑为准，优先用绝对路径。
3. 调用 `serial_read {deviceId, route, maxBytes: 4096, waitMs: 1000}` 消费接收数据。每次最多读 4096 字节，`waitMs` 可设 0–5000。二进制数据从 `dataBase64` 解码后按报文长度或结束标记拼接。每路缓存为 64 KiB，持续采集时分段读取并累加 `droppedBytes`。`bytesRead: 0` 且 `error: null` 表示本次没有收到数据。若 `error` 提示事件流断开，关闭并重新打开该路后再采集。完成后调用 `serial_close`。

## HaloHub 的 VCOM

1. 用 `serial_open {deviceId, route: "VCOM"}` 打开 HaloHub 自身的调试控制台。发 `serial_write {deviceId, route: "VCOM", text: "\r"}` 并读取提示符。
2. 在 `vcom>` 可发 `"version\r"` 查询版本。要进入 PikaPython 可发 `"pika\r"`，看到 `>>>` 后可执行已有脚本或命令。发 `"exit()\r"` 返回 `vcom>`，再读取确认。
3. 上传并运行本机 UTF-8 Python 文件用 `serial_run_pika {deviceId, path}`。先打开 VCOM，工具会检查提示符，必要时从 `vcom>` 进入 `>>>`。脚本经规范化后最多 10238 字节，除首行可剥离的 shebang 外，正文不能含 `#!`。返回的 `written` 表示已发送的协议字节数。继续使用 `serial_read`，按脚本预期输出或完成标志判断结果，再关闭 VCOM。

## HaloHub 固件

1. 用 `hub_status {deviceId}` 记录 HaloHub 的 USB 序列号、当前固件和协议版本。需要核对 Studio 构建时用 `studio_info {}`。
2. 用 `firmware_list {}` 取固件库的 `files[].id`，或用 `firmware_inspect {path}` 校验本机目标为 `app` 的 `.rbl` 并加入库，取返回的 `firmwareId`。提交前核对包的固件版本、协议版本、大小以及该设备需要的发布包。导出包用 `firmware_export {firmwareId, path}`，目标文件须尚未存在。打开系统文件管理器用 `firmware_open_folder {}`。
3. 需要更新时，调用 `firmware_update {deviceId, firmwareId}`。传输和重启期间保持 USB 连接和供电。`accepted: true` 代表设备已接受升级提交。同一 MCP 会话可以用 `firmware_progress {deviceId}` 查 `phase`、`transferred`、`size` 和 `reconnect`，其他入口发起的升级可能显示 `idle`。
4. 提交后等待设备重启并自动重连。Studio 的重连窗口为 90 秒。用 `hub_list` 和 `hub_status` 核对同一序列号、`connected` 和更新后的固件版本。报告传输报错、重连超时或版本不符的具体阶段。若提示旧固件不支持直接上传，记录错误，使用该版本适用的恢复流程。外接目标板的烧录走该板自身的下载工具。
