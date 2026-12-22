import { z } from 'zod';

const gpioPin = z.number().int().min(0).max(7);
const gpioModes = ['input', 'output'];
const gpioLevels = ['low', 'high'];
const gpioPulls = ['pull-down', 'pull-up', 'floating'];
export const usbPort = z.literal([2, 3, 4]).describe('Physical USB-A port P2, P3 or P4');
const magneticChannel = z.literal([1, 2, 3]).describe('Physical magnetic channel MAG1, MAG2 or MAG3');
const bus = z.enum(['I2C0', 'I2C1']);
const address = z.number().int().min(0).max(127).describe('7-bit I²C address');
const registerAddress = z.number().int().min(0).max(0xffffffff);
const registerAddressWidth = z.literal([0, 1, 2, 3, 4]).describe('Register-address width in bytes; 0 means no register address');
const byteLength = z.number().int().min(1).max(240);
const bytes = z.array(z.number().int().min(0).max(255)).max(240);
const writeData = bytes.min(1);
const i2cDataTypes = ['default', '8-bit', '16-bit', '32-bit', 'custom'];

export const physicalPorts = ports => ports.map(state => ({ ...state, port: state.port + 2 }));
const physicalMagnetic = magnetic => magnetic.map(state => ({ ...state, channel: state.channel + 1 }));
export const physicalDevice = device => ({ ...device, ports: physicalPorts(device.ports), magnetic: physicalMagnetic(device.magnetic) });
const gpioState = ({ pin, mode, level, pull }) => ({ pin, mode: gpioModes[mode], level: gpioLevels[level], pull: gpioPulls[pull] });

export function registerHardwareTools(tool, studio, deviceId) {
  tool('gpio_read', 'Read GPIO mode, level and pull directly from the connected HaloHub. Omit pin to read every GPIO returned by the device. Level is the sampled pin state in input mode and the output latch in output mode.', {
    deviceId, pin: gpioPin.optional()
  }, async ({ deviceId, pin }) => {
    const pins = await studio.command(deviceId, 'gpio.read');
    if (pin === undefined) return { pins: pins.map(gpioState) };
    const selected = pins.find(item => item.pin === pin);
    if (!selected) throw new Error(`GPIO ${pin} was not returned by this device`);
    return { pins: [gpioState(selected)] };
  }, true);

  tool('gpio_configure', 'Configure one GPIO pin. Supply pull for input mode or level for output mode. The configured pin is refreshed from the device response.', {
    deviceId, pin: gpioPin, mode: z.enum(gpioModes),
    pull: z.enum(gpioPulls).optional().describe('Required in input mode'),
    level: z.enum(gpioLevels).optional().describe('Required in output mode')
  }, async ({ deviceId, pin, mode, pull, level }) => {
    if (mode === 'input' && pull === undefined) throw new Error('pull is required in input mode');
    if (mode === 'output' && level === undefined) throw new Error('level is required in output mode');
    const pins = await studio.command(deviceId, 'gpio.configure', {
      pin, mode: gpioModes.indexOf(mode),
      pull: gpioPulls.indexOf(mode === 'input' ? pull : 'floating'),
      level: gpioLevels.indexOf(mode === 'output' ? level : 'low')
    });
    return { pins: pins.map(gpioState) };
  });

  tool('hub_set_bulk_power', 'Switch all USB-A ports, all magnetic channels, or all seven outputs. For shutdown, check each outputResults status.', {
    deviceId, scope: z.enum(['usb', 'magnetic', 'all']), enabled: z.boolean()
  }, async ({ deviceId, scope, enabled }) => {
    const group = { usb: 'ports', magnetic: 'magnetic', all: 'outputs' }[scope];
    const result = await studio.command(deviceId, `${group}.${enabled ? 'allOn' : 'allOff'}`);
    if (enabled && scope === 'usb') return { ports: physicalPorts(result) };
    if (enabled && scope === 'magnetic') return { magnetic: physicalMagnetic(result) };
    const { ports, magnetic, dcdc, outputResults } = result;
    return {
      ports: physicalPorts(ports), magnetic: physicalMagnetic(magnetic), dcdc,
      ...(outputResults && { outputResults: outputResults.map(({ kind, index, ...output }) => ({
        kind,
        ...(kind === 'ports' && { port: index + 2 }),
        ...(kind === 'magnetic' && { channel: index + 1 }),
        ...output
      })) })
    };
  });

  tool('hub_set_magnetic_power', 'Switch power on one physical magnetic channel.', {
    deviceId, channel: magneticChannel, enabled: z.boolean()
  }, async ({ deviceId, channel, enabled }) => ({
    magnetic: physicalMagnetic(await studio.command(deviceId, 'magnetic.set', { channel: channel - 1, enabled }))
  }));

  tool('hub_clear_port_fault', 'Clear the overcurrent lock on one physical downstream USB-A port.', {
    deviceId, port: usbPort
  }, async ({ deviceId, port }) => ({
    ports: physicalPorts(await studio.command(deviceId, 'ports.clearFault', { port: port - 2 }))
  }));

  tool('hub_calibrate_usb_power', 'Calibrate current readings with all loads physically unplugged from P2, P3 and P4. Calibration briefly powers all three ports.', {
    deviceId, confirmNoLoad: z.literal(true).describe('Confirm that all loads have been physically unplugged from P2, P3 and P4')
  }, async ({ deviceId }) => ({ ports: physicalPorts(await studio.command(deviceId, 'ports.calibrate')) }));

  tool('hub_set_adjustable_power', 'Set adjustable output voltage, current limit and enabled state. Use hub_status to look up any settings to preserve.', {
    deviceId,
    targetMv: z.number().int().min(1300).max(4400).multipleOf(50).describe('Target voltage in mV'),
    maxCurrentMa: z.number().int().min(100).max(2000).multipleOf(100).describe('Current limit in mA'),
    enabled: z.boolean()
  }, async ({ deviceId, ...settings }) => ({ dcdc: await studio.command(deviceId, 'dcdc.set', settings) }));

  tool('hub_clear_adjustable_power_fault', 'Clear the adjustable output fault lock.', { deviceId },
    async ({ deviceId }) => ({ dcdc: await studio.command(deviceId, 'dcdc.clearFault') }));

  const i2c = { deviceId, bus };
  tool('i2c_scan', 'Probe an inclusive range of 7-bit addresses as an I²C master. The default is 0x08–0x77.', {
    ...i2c, startAddress: address.default(8), endAddress: address.default(119)
  }, async ({ deviceId, ...request }) => studio.command(deviceId, 'i2c.scan', request));

  tool('i2c_set_speed', 'Set the master clock on the selected I²C bus.', {
    ...i2c, frequencyHz: z.literal([100_000, 400_000, 1_000_000])
  }, async ({ deviceId, ...request }) => studio.command(deviceId, 'i2c.setSpeed', request));

  tool('i2c_transfer', 'Perform a raw or register I²C read, write, or write-then-read. Omit register for a raw transfer.', {
    ...i2c, address,
    register: z.object({ address: registerAddress, width: z.literal([1, 2, 3, 4]).describe('Register-address width in bytes') }).optional(),
    operation: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('read'), readLength: byteLength }),
      z.object({ kind: z.literal('write'), writeData }),
      z.object({ kind: z.literal('write_read'), writeData, readLength: byteLength })
    ])
  }, async ({ deviceId, bus, address, register, operation }) => studio.command(deviceId, 'i2c.transfer', {
    bus, address,
    mode: register ? 'register' : 'raw',
    registerAddress: register?.address,
    registerAddressWidth: register?.width,
    ...operation,
    kind: operation.kind === 'write_read' ? 'both' : operation.kind
  }));

  tool('i2c_batch', 'Execute up to 16 I²C operations on one address and report the device status and bytes per operation. The encoded request must fit the device packet.', {
    ...i2c, address, registerAddressWidth,
    operations: z.array(z.object({
      direction: z.enum(['read', 'write', 'write_read']),
      address: registerAddress.describe('Register address; use 0 when registerAddressWidth is 0'),
      dataType: z.enum(i2cDataTypes),
      length: byteLength.describe('1, 2 or 4 for fixed data types; byte count for default or custom'),
      writeData: bytes.default([]).describe('Required for write and write_read; omit for read')
    })).min(1).max(16)
  }, async ({ deviceId, operations, ...request }) => studio.command(deviceId, 'i2c.batch', {
    ...request,
    operations: operations.map(operation => ({
      ...operation,
      direction: operation.direction === 'write_read' ? 'both' : operation.direction,
      dataType: i2cDataTypes.indexOf(operation.dataType)
    }))
  }));

  const slave = (deviceId, bus, command, payload) => studio.command(deviceId, 'i2c.slave', { bus, command, ...payload });

  tool('i2c_slave_status', 'Read the state of the selected I²C slave emulator.', i2c,
    async ({ deviceId, bus }) => slave(deviceId, bus, 0), true);

  tool('i2c_slave_start', 'Start I²C slave emulation with the current register mappings.', {
    ...i2c, address: address.min(8).max(119), registerAddressWidth
  }, async ({ deviceId, bus, ...request }) => slave(deviceId, bus, 1, request));

  tool('i2c_slave_stop', 'Stop I²C slave emulation and release the bus for master operations.', i2c,
    async ({ deviceId, bus }) => slave(deviceId, bus, 2));

  tool('i2c_slave_read_events', 'Drain the queued I²C slave events and report the dropped-event count.', i2c,
    async ({ deviceId, bus }) => {
      const { events, droppedEvents } = await slave(deviceId, bus, 5);
      return { events, droppedEvents };
    });

  tool('i2c_slave_get_mappings', 'Read the I²C slave register mappings and their current data.', i2c,
    async ({ deviceId, bus }) => {
      const { data, directoryAddressBytes } = await slave(deviceId, bus, 10);
      const directory = Buffer.from(data);
      const stride = directoryAddressBytes + 2;
      if (directory.length % stride) throw new Error('Invalid I²C slave register directory');
      const mappings = [];
      for (let position = 0; position < directory.length; position += stride) {
        const address = directory.readUIntLE(position, directoryAddressBytes);
        const length = directory.readUInt16LE(position + directoryAddressBytes);
        const { data } = await slave(deviceId, bus, 4, { offset: address, length });
        mappings.push({ address, length, data });
      }
      return { mappings };
    }, true);

  tool('i2c_slave_set_mappings', 'Replace all I²C slave register mappings while emulation is stopped. Use the same address width when starting.', {
    ...i2c, registerAddressWidth,
    mappings: z.array(z.object({
      address: registerAddress, length: byteLength,
      data: bytes.default([]).describe('Initial byte prefix; remaining bytes are initialized to 255')
    })).max(32).describe('Unique register addresses; at most 1024 bytes in total; [] clears all mappings')
  }, async ({ deviceId, bus, registerAddressWidth, mappings }) => {
    const maximum = 2 ** (registerAddressWidth * 8) - 1;
    const addresses = new Set();
    let totalLength = 0;
    for (const { address, length, data } of mappings) {
      if (address > maximum) throw new Error('A mapping address exceeds registerAddressWidth');
      if (addresses.has(address)) throw new Error('Mapping addresses must be unique');
      if (data.length > length) throw new Error('Mapping data exceeds its declared length');
      addresses.add(address);
      totalLength += length;
    }
    if (totalLength > 1024) throw new Error('I²C slave mappings must fit in 1024 bytes');
    const { active } = await slave(deviceId, bus, 0);
    if (active) throw new Error('Stop I²C slave emulation before replacing mappings');
    if (mappings.some(({ address, length }) => address + length > 1024)) {
      const { directoryAddressBytes } = await slave(deviceId, bus, 10);
      if (directoryAddressBytes !== 4) throw new Error('Wide I²C slave mappings require newer device firmware');
    }
    await slave(deviceId, bus, 6);
    for (const { address, length, data } of mappings) {
      await slave(deviceId, bus, 8, { offset: address, length });
      if (data.length) await slave(deviceId, bus, 3, { offset: address, data });
    }
    return { mappingsWritten: mappings.length };
  });
}
