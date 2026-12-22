# 电源和 GPIO

先连接目标 HaloHub，用 `hub_status {deviceId}` 记录相应输出的状态。示例中的电压、电流、端口和逻辑电平须按接线和目标板规格替换。

## USB-A 和磁吸供电

1. USB-A 下游口用 `hub_set_port_power`，例如 `{deviceId, port: 2, enabled: true}` 对实体 P2 上电。端口为 P2/P3/P4，检查返回的对应 `enabled`、`overcurrent`，需要测量时读取 `voltageMv`、`currentMa`、`powerMw`。
2. 磁吸供电用 `hub_set_magnetic_power`，例如 `{deviceId, channel: 1, enabled: true}`。通道 1/2/3 对应 CN1/CN2/CN3，切换连接器的 3.3 V 电源，分别配有 UART3/I2C0/I2C1 信号。核对对应通道的 `enabled`。断电传入 `enabled: false`。
3. 需要批量操作时用 `hub_set_bulk_power {deviceId, scope, enabled}`。范围 `usb` 为三个 USB-A 下游口，`magnetic` 为三个磁吸口，`all` 还包括可调电源。批量关闭时检查 `outputResults`。`confirmed_off` 表示该路已确认关闭，`failed` 表示关闭失败，`unknown` 表示回读无法确认。按物理端口或通道报告结果。对单个目标板重启时用其实际接入的一路。

处理 USB 过流时，排除负载问题后用 `hub_clear_port_fault {deviceId, port}`，读回过流状态，再按任务要求上电。USB 无负载校准会短暂为三个端口上电。先物理拔掉 P2/P3/P4 上的负载，再用 `hub_calibrate_usb_power {deviceId, confirmNoLoad: true}`，完成后查看采样值。

## 可调电源

U27 P17 是 VADJ_OUT，P16/P18 是 GND。目标电压使用毫伏，限流使用毫安。按目标板规格设置；示例为 3.3 V、500 mA。

1. 调用 `hub_set_adjustable_power {deviceId, targetMv: 3300, maxCurrentMa: 500, enabled: true}`。电压范围为 1300–4400 mV，步长 50 mV。限流范围为 100–2000 mA，步长 100 mA。
2. 从返回或 `hub_status` 中检查 `dcdc` 的目标值、实际电压和电流、输出开关及 `shortCircuit`。工具每次提交整组参数。只开关输出时，把设备当前的 `targetMv` 和 `maxCurrentMa` 一起传回。
3. 若发生短路，排除故障后调用 `hub_clear_adjustable_power_fault {deviceId}`，先核对短路状态，再按任务要求开启输出。

## GPIO

U27 的 P0–P7 对应 GPIO0–GPIO7。调用 `gpio_read {deviceId, pin: 2}` 时，Studio 通过 USB 向 HaloHub 发起一次 GPIO 读取，然后返回 GPIO2。省略 `pin` 会返回当前固件提供的所有 GPIO。USB 读取失败时工具会报错。指定的引脚缺少硬件回读时，核对该设备固件支持的引脚。

- 读外部信号时用输入模式，例如 `gpio_configure {deviceId, pin: 2, mode: "input", pull: "pull-up"}`。`pull` 可选 `floating`、`pull-up`、`pull-down`。让外部信号稳定在要测的电平，再调用 `gpio_read` 确认实际输入。
- 驱动接好且允许驱动的信号时，用 `gpio_configure {deviceId, pin: 2, mode: "output", level: "high"}`。`level` 可选 `low` 或 `high`。输出模式的回读表示输出寄存器的值，实际引脚电压可用逻辑分析仪或万用表确认。实体端子位置可在 [Studio 的 PIN MAP 和 3D 视图](browser.md#3d-和-u27-引脚定位) 中查看。
