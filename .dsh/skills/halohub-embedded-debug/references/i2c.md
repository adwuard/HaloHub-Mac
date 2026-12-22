# I²C

磁吸 CN2 对应 `I2C0`，CN3 对应 `I2C1`，两者的 P1 为 SDA、P2 为 SCL，P4 为 GND。U27 的 P12/P13 是 I2C0 的 SCL/SDA，P14/P15 是 I2C1 的 SCL/SDA。按接线选 `bus`。确认目标上电及 SDA/SCL 上拉电压与目标兼容。

工具的从机地址是数值形式的 **7 位地址**。例如数据手册若列出 8 位写/读地址 0xA0/0xA1，工具参数传 `address: 80`（十六进制 0x50）。寄存器地址宽度使用字节数。

从 MCP 切换到 Studio 页面时，主、从机地址矩阵的按钮显示 **8 位写地址**。上述设备在页面上选 0xA0，悬停可核对 7 位地址 0x50。此换算仅用于总线上的设备地址，寄存器编号沿用手册原值。

## 主机扫描与读写

1. 必要时用 `i2c_set_speed {deviceId, bus: "I2C0", frequencyHz: 100000}` 设置目标支持的速率，可选 100000、400000 或 1000000 Hz。用 `i2c_scan {deviceId, bus: "I2C0", startAddress: 8, endAddress: 119}` 查找响应地址，省略起止时使用上述范围。已知地址时可将扫描范围限制到该地址。响应说明收到应答，芯片型号需由数据手册中的 ID 等信息核对。
2. 读寄存器示例为 `i2c_transfer {deviceId, bus: "I2C0", address: 80, register: {address: 0, width: 1}, operation: {kind: "read", readLength: 2}}`。省略 `register` 可进行原始传输。写入用 `operation: {kind: "write", writeData: [18, 52]}`，需要先写后读时用 `kind: "write_read"` 并同时提供 `writeData` 和 `readLength`。数据使用字节数值数组。
3. 批量操作用 `i2c_batch`。例如 `{deviceId, bus: "I2C0", address: 80, registerAddressWidth: 1, operations: [{direction: "read", address: 0, dataType: "8-bit", length: 1}]}`。寄存器宽度可为 0–4 字节，0 对应无寄存器地址，操作地址填 0。每批最多 16 条，每条 1–240 字节，还受 512 字节协议包容量限制。`8-bit`、`16-bit`、`32-bit` 的 `length` 分别为 1、2、4。`direction: "write"` 的 `writeData` 长度应等于 `length`，`write_read` 则用 `length` 表示读取长度，并另给非空的 `writeData`。逐条检查 `items` 中的 `status`，0 表示成功。报告结果时保留原始 HEX。

遇到无应答时检查接线、供电、上拉和 7 位地址，必要时降低时钟。对未知寄存器避免试写，按目标数据手册解释读回值。

## 诊断从机模拟

1. 用 `i2c_slave_status {deviceId, bus}` 查看总线上的模拟状态。修改映射前，如果正在运行，调用 `i2c_slave_stop {deviceId, bus}`。
2. 调用 `i2c_slave_set_mappings {deviceId, bus: "I2C0", registerAddressWidth: 1, mappings: [{address: 0, length: 2, data: [18, 52]}]}` 替换完整映射。只改一项时先读取现有映射并提交完整数组。支持最多 32 项，每项 1–240 字节，总长度最多 1024 字节，`data` 中省略的末尾字节用 255 填充。逻辑地址须能用寄存器宽度表示。`address + length` 超过 1024 时需要支持 32 位目录的设备固件。返回错误后先用 `i2c_slave_get_mappings {deviceId, bus}` 回读，确认替换到了哪一步。
3. 用 `i2c_slave_start {deviceId, bus: "I2C0", address: 80, registerAddressWidth: 1}` 以相同寄存器宽度启动模拟并检查状态。让外部主机访问，再用 `i2c_slave_read_events {deviceId, bus}` 取出事件和读写数据。该读取会清空已取出的事件。采集时分次读取并检查 `droppedEvents`。结束时调用 `i2c_slave_stop` 并回读状态。
