import { SerialPort } from 'serialport';
import { decodePacket, encodePacket } from '../protocol.js';
import { MAX_PACKET_SIZE, POLL_INTERVAL_MS, PORT_SAMPLE_COUNT, USB_POLL_TIMEOUT_MS, USB_TIMEOUT_MS } from '../config.js';
import { UsbTransport } from './usb-transport.js';
import { UPDATE_CHUNK_SIZE, validateFirmwarePackage } from '../firmware-package.js';

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const MAX_DCDC_CURRENT_MA = 2000;

function integer(value, name, minimum, maximum) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer from ${minimum} to ${maximum}`);
  }
  return value;
}

function bool(value, name) {
  if (typeof value !== 'boolean') throw new Error(`${name} must be boolean`);
  return value;
}

function bytes(value, name = 'bytes', maximum = 240) {
  if (!Array.isArray(value) || value.length > maximum || value.some((item) => !Number.isInteger(item) || item < 0 || item > 255)) {
    throw new Error(`${name} must contain at most ${maximum} byte values`);
  }
  return value;
}

export class HubDevice {
  #reportedErrors = new Map();

  constructor({ id, serial, index = 1, onChanged, onEvent, onTelemetry, onPortUnresponsive = async () => {}, serialPortFactory = (options) => new SerialPort(options) }) {
    this.id = id;
    this.serial = serial;
    this.onChanged = onChanged;
    this.onEvent = onEvent;
    this.onPortUnresponsive = onPortUnresponsive;
    // Samples arrive tens of times per second. They are published through this
    // callback instead of onChanged so the full device snapshot is only broadcast
    // when something structural actually moves (a switch, a latched fault, a
    // connect/disconnect) rather than on every ADC reading.
    this.onTelemetry = onTelemetry || (() => {});
    this.transport = null;
    this.connecting = false;
    this.sequence = 0;
    this.protocolVersion = null;
    this.generation = 0;
    this.interactiveDepth = 0;
    this.firmwareBusy = false;
    this.portPollFailures = 0;
    this.recoveryRequested = false;
    this.serialPorts = {};
    this.openSerial = new Map();
    this.serialPortFactory = serialPortFactory;
    this.state = {
      id,
      serial,
      index,
      // Devices are numbered in discovery order ("HUB 01", "HUB 02", ...) so the
      // list stays readable; the raw serial stays available in `serial` and in
      // the row tooltip for anyone who needs to tell two units apart.
      name: `HUB ${String(index).padStart(2, '0')}`,
      productName: 'HUB',
      available: false,
      connected: false,
      protocolVersion: null,
      firmwareVersion: null,
      lastError: null,
      lastSeenAt: null,
      measurementUpdatedAt: { ports: 0, dcdc: 0 },
      ports: [0, 1, 2].map((port) => ({ port, enabled: false, overcurrent: false, voltageMv: 0, currentMa: 0, powerMw: 0, timestampMs: 0 })),
      magnetic: [0, 1, 2].map((channel) => ({ channel, enabled: false })),
      dcdc: { enabled: false, targetMv: 1300, voltageMv: 0, currentMa: 0, powerMw: 0, timestampMs: 0, shortCircuit: false, maxCurrentMa: 1000 },
      gpio: Array.from({ length: 8 }, (_, pin) => ({ pin, mode: 0, level: 0, pull: 0 })),
      serialPorts: {},
      serialOpenRoutes: []
    };
  }

  snapshot() {
    return structuredClone(this.state);
  }

  setAvailable(available) {
    const next = Boolean(available);
    if (this.state.available === next) return;
    this.state.available = next;
    if (!next) this.state.lastError = null;
    this.onChanged();
  }

  setSerialPorts(ports) {
    const next = Object.fromEntries(ports.map((port) => [port.route, { path: port.path, friendlyName: port.friendlyName }]));
    if (JSON.stringify(next) !== JSON.stringify(this.serialPorts)) {
      this.serialPorts = next;
      this.state.serialPorts = structuredClone(next);
      this.onChanged();
    }
  }

  async attach(device) {
    if (this.state.connected || this.connecting) return;
    this.connecting = true;
    this.transport = new UsbTransport(device);
    let firmwareVersion = null;
    try {
      await this.transport.open();
      const sequence = this.nextSequence();
      const request = encodePacket(sequence, 'versionRequest', {});
      const response = decodePacket(await this.transport.transact('misc', request), sequence, 'versionResponse');
      this.protocolVersion = response.protocolVersion || null;
      firmwareVersion = response.firmwareVersion || null;
    } catch (error) {
      await this.transport.close();
      this.transport = null;
      this.connecting = false;
      throw error;
    }
    this.state.protocolVersion = this.protocolVersion;
    this.state.firmwareVersion = firmwareVersion;
    this.state.productName = device.productName || 'HUB';
    try {
      await this.refreshPorts(USB_TIMEOUT_MS);
    } catch (error) {
      await this.detach();
      throw error;
    }
    this.connecting = false;
    this.state.connected = true;
    this.state.lastError = null;
    this.state.lastSeenAt = new Date().toISOString();
    this.generation += 1;
    const generation = this.generation;
    this.onChanged();
    await Promise.allSettled([this.refreshDcdc(), this.refreshMagnetic(), this.refreshGpio()]);
    this.#pollLoop(generation, () => this.refreshPorts(), POLL_INTERVAL_MS.ports, 'ports');
    this.#pollLoop(generation, () => this.refreshDcdc(), POLL_INTERVAL_MS.dcdc, 'dcdc');
    this.#pollLoop(generation, () => this.refreshMagnetic(), POLL_INTERVAL_MS.magnetic, 'magnetic');
    this.#pollLoop(generation, () => this.refreshGpio(), POLL_INTERVAL_MS.gpio, 'gpio');
  }

  async detach({ resetUsb = false } = {}) {
    this.generation += 1;
    this.connecting = false;
    this.state.connected = false;
    this.recoveryRequested = false;
    this.portPollFailures = 0;
    this.#reportedErrors.clear();
    await this.closeSerial();
    let closeError = null;
    if (this.transport) {
      try { await this.transport.close({ resetUsb }); } catch (error) { closeError = error; }
    }
    this.transport = null;
    this.protocolVersion = null;
    this.state.protocolVersion = null;
    this.state.firmwareVersion = null;
    this.state.lastSeenAt = new Date().toISOString();
    this.onChanged();
    if (closeError) throw closeError;
  }

  async #pollLoop(generation, operation, interval, channel) {
    let nextDelay = interval;
    while (this.state.connected && generation === this.generation) {
      await delay(nextDelay);
      if (!this.state.connected || generation !== this.generation) break;
      if (this.interactiveDepth > 0) continue;
      try {
        await operation();
        if (!this.state.connected || generation !== this.generation) break;
        nextDelay = interval;
        if (channel === 'ports') this.portPollFailures = 0;
        // A polled channel failing is otherwise invisible on the host: the page
        // keeps showing the last reading and only the curve stops moving, so the
        // transition is reported once to make a wedged endpoint obvious.
        if (this.#reportedErrors.has(channel)) {
          this.#reportedErrors.delete(channel);
          console.error(`[hub] ${this.id} ${channel} channel recovered`);
        }
        const lastError = this.#reportedErrors.values().next().value || null;
        if (this.state.lastError !== lastError) {
          this.state.lastError = lastError;
          this.onChanged();
        }
      } catch (error) {
        if (!this.state.connected || generation !== this.generation) break;
        nextDelay = Math.max(interval, 1000);
        if (this.#reportedErrors.get(channel) !== error.message) {
          this.#reportedErrors.set(channel, error.message);
          console.error(`[hub] ${this.id} ${channel} channel failed: ${error.message}`);
        }
        if (this.state.lastError !== error.message) {
          this.state.lastError = error.message;
          this.onChanged();
        }
        if (channel === 'ports' && ++this.portPollFailures >= 3 && !this.recoveryRequested) {
          this.recoveryRequested = true;
          try {
            await this.onPortUnresponsive(this, error);
          } catch (recoveryError) {
            this.recoveryRequested = false;
            console.error(`[hub] ${this.id} recovery failed: ${recoveryError.message}`);
          }
        }
      }
    }
  }

  nextSequence() {
    this.sequence = (this.sequence + 1) >>> 0;
    if (this.sequence === 0) this.sequence = 1;
    return this.sequence;
  }

  async transact(channel, requestBody, request, responseBody, timeoutMs = USB_TIMEOUT_MS) {
    if ((!this.state.connected && !this.connecting) || !this.transport) throw new Error('HUB is disconnected');
    const sequence = this.nextSequence();
    const encoded = encodePacket(sequence, requestBody, request);
    if (encoded.byteLength > MAX_PACKET_SIZE) throw new Error(`Protobuf request exceeds ${MAX_PACKET_SIZE} bytes`);
    const transport = this.transport;
    const rawResponse = await transport.transact(channel, encoded, timeoutMs);
    if (this.transport !== transport || (!this.state.connected && !this.connecting)) throw new Error('HUB is disconnected');
    this.state.lastSeenAt = new Date().toISOString();
    return decodePacket(rawResponse, sequence, responseBody);
  }

  // Only `enabled` and `overcurrent` are structural: they change how the UI must be
  // drawn (switch position, fault banner) and they can move without a user command,
  // because a port latches its own fault on overcurrent. Voltage/current/power are
  // telemetry and go out through onTelemetry instead.
  async refreshPorts(timeoutMs = USB_POLL_TIMEOUT_MS) {
    const response = await this.transact('ports', 'portRequest', { command: 0, port: 0, enabled: false, sampleCount: PORT_SAMPLE_COUNT }, 'portResponse', timeoutMs);
    const previous = this.state.ports;
    this.state.ports = response.ports;
    this.state.measurementUpdatedAt.ports = Date.now();
    this.onTelemetry({ deviceId: this.id, ports: response.ports, receivedAt: this.state.measurementUpdatedAt.ports });
    if (response.ports.some((port, index) => port.overcurrent !== previous[index]?.overcurrent || port.enabled !== previous[index]?.enabled)) {
      this.onChanged();
    }
    return response.ports;
  }

  async refreshDcdc() {
    const response = await this.transact('dcdc', 'dcdcRequest', { command: 0, targetMv: 0, enabled: false, sampleCount: PORT_SAMPLE_COUNT, maxCurrentMa: 0 }, 'dcdcResponse', USB_POLL_TIMEOUT_MS);
    const previous = this.state.dcdc;
    this.state.dcdc = response;
    this.state.measurementUpdatedAt.dcdc = Date.now();
    this.onTelemetry({ deviceId: this.id, dcdc: response, receivedAt: this.state.measurementUpdatedAt.dcdc });
    if (response.enabled !== previous.enabled || response.shortCircuit !== previous.shortCircuit ||
        response.targetMv !== previous.targetMv || response.maxCurrentMa !== previous.maxCurrentMa) {
      this.onChanged();
    }
    return response;
  }

  async refreshMagnetic() {
    const response = await this.transact('magnetic', 'magRequest', { command: 0, channel: 0, enabled: false }, 'magResponse', USB_POLL_TIMEOUT_MS);
    const previous = this.state.magnetic;
    this.state.magnetic = response.channels;
    // The poll runs every 1.2 s whether or not anything moved. Only the switch
    // position is structural; broadcasting a full snapshot for a steady state made
    // every connected page re-render on a cadence unrelated to anything the user
    // sees, which is what broke the once-a-second pacing of the card readouts.
    if (response.channels.some((channel, index) => channel.enabled !== previous[index]?.enabled)) {
      this.onChanged();
    }
    return response.channels;
  }

  async refreshGpio(timeoutMs = USB_POLL_TIMEOUT_MS) {
    const response = await this.transact('gpio', 'gpioRequest', { readAll: true, pins: [] }, 'gpioResponse', timeoutMs);
    const previous = new Map(this.state.gpio.map((pin) => [pin.pin, pin]));
    this.state.gpio = response.pins;
    if (response.pins.some((pin) => pin.mode !== previous.get(pin.pin)?.mode ||
        pin.level !== previous.get(pin.pin)?.level || pin.pull !== previous.get(pin.pin)?.pull)) {
      this.onChanged();
    }
    return response.pins;
  }

  async command(action, payload = {}) {
    if (this.firmwareBusy) throw new Error('Firmware upload is in progress');
    this.interactiveDepth += 1;
    try {
      return await this.#executeCommand(action, payload);
    } finally {
      this.interactiveDepth = Math.max(0, this.interactiveDepth - 1);
    }
  }

  async uploadFirmware(bytes) {
    if (!this.state.connected || this.firmwareBusy) throw new Error('HUB is disconnected or busy');
    const { size, crc32 } = validateFirmwarePackage(bytes);
    this.firmwareBusy = true;
    this.interactiveDepth += 1;
    let begun = false;
    const progress = (phase, transferred) => this.onEvent({ type: 'firmware.progress', deviceId: this.id, phase, transferred, size });
    try {
      progress('preparing', 0);
      try {
        await this.transact('misc', 'miscRequest', { command: 1, size, crc32 }, 'miscResponse', 120000);
      } catch (error) {
        if (error.message === 'Unsupported') throw new Error('Device firmware does not support direct upload; install the updated app and boot once');
        throw error;
      }
      begun = true;
      for (let offset = 0; offset < size; offset += UPDATE_CHUNK_SIZE) {
        const data = bytes.subarray(offset, Math.min(offset + UPDATE_CHUNK_SIZE, size));
        const response = await this.transact('misc', 'miscRequest', { command: 2, offset, data }, 'miscResponse');
        if (response.nextOffset !== offset + data.length) throw new Error(`Firmware offset mismatch at ${offset}`);
        progress('transferring', response.nextOffset);
      }
      progress('verifying', size);
      await this.transact('misc', 'miscRequest', { command: 3 }, 'miscResponse', 30000);
      progress('rebooting', size);
      return { accepted: true };
    } catch (error) {
      if (begun && this.state.connected) {
        try { await this.transact('misc', 'miscRequest', { command: 4 }, 'miscResponse'); } catch {}
      }
      progress('failed', 0);
      throw error;
    } finally {
      this.interactiveDepth = Math.max(0, this.interactiveDepth - 1);
      this.firmwareBusy = false;
    }
  }

  async #executeCommand(action, payload = {}) {
    switch (action) {
      case 'refresh':
        await Promise.all([this.refreshPorts(), this.refreshDcdc(), this.refreshMagnetic(), this.refreshGpio()]);
        return this.snapshot();
      case 'ports.set': {
        const port = integer(payload.port, 'port', 0, 2);
        const enabled = bool(payload.enabled, 'enabled');
        const response = await this.transact('ports', 'portRequest', { command: 1, port, enabled, sampleCount: 1 }, 'portResponse');
        return this.#commitPorts(response);
      }
      case 'ports.allOff':
        return this.#disableOutputs('ports');
      case 'ports.allOn': {
        const enabled = action === 'ports.allOn';
        let response;
        for (let port = 0; port < 3; port += 1) {
          response = await this.transact('ports', 'portRequest', { command: 1, port, enabled, sampleCount: 1 }, 'portResponse');
        }
        return this.#commitPorts(response);
      }
      case 'ports.clearFault': {
        const port = integer(payload.port, 'port', 0, 2);
        const response = await this.transact('ports', 'portRequest', { command: 2, port, enabled: false, sampleCount: 1 }, 'portResponse');
        return this.#commitPorts(response);
      }
      case 'ports.calibrate': {
        const response = await this.transact('ports', 'portRequest', { command: 4, port: 0, enabled: false, sampleCount: 1 }, 'portResponse');
        return this.#commitPorts(response);
      }
      case 'firmware.enterUpdate':
        await this.transact('misc', 'miscRequest', { command: 0 }, 'miscResponse');
        return { accepted: true };
      case 'magnetic.set': {
        const channel = integer(payload.channel, 'channel', 0, 2);
        const enabled = bool(payload.enabled, 'enabled');
        const response = await this.transact('magnetic', 'magRequest', { command: 1, channel, enabled }, 'magResponse');
        return this.#commitMagnetic(response);
      }
      case 'magnetic.allOff':
        return this.#disableOutputs('magnetic');
      case 'magnetic.allOn': {
        const enabled = action === 'magnetic.allOn';
        let response;
        for (let channel = 0; channel < 3; channel += 1) {
          response = await this.transact('magnetic', 'magRequest', { command: 1, channel, enabled }, 'magResponse');
        }
        return this.#commitMagnetic(response);
      }
      case 'dcdc.set': {
        const targetMv = integer(payload.targetMv, 'targetMv', 1300, 4400);
        const maxCurrentMa = integer(payload.maxCurrentMa, 'maxCurrentMa', 100, MAX_DCDC_CURRENT_MA);
        if (maxCurrentMa % 100 !== 0) throw new Error('maxCurrentMa must use 100 mA steps');
        const enabled = bool(payload.enabled, 'enabled');
        const response = await this.transact('dcdc', 'dcdcRequest', { command: 1, targetMv, enabled, sampleCount: 1, maxCurrentMa }, 'dcdcResponse');
        return this.#commitDcdc(response);
      }
      case 'dcdc.clearFault': {
        const response = await this.transact('dcdc', 'dcdcRequest', { command: 2, targetMv: 0, enabled: false, sampleCount: 1, maxCurrentMa: 0 }, 'dcdcResponse');
        return this.#commitDcdc(response);
      }
      case 'gpio.read':
        return this.refreshGpio(USB_TIMEOUT_MS);
      case 'gpio.configure': {
        const pin = integer(payload.pin, 'pin', 0, 7);
        const mode = integer(payload.mode, 'mode', 0, 1);
        const level = integer(payload.level, 'level', 0, 1);
        const pull = integer(payload.pull, 'pull', 0, 2);
        const response = await this.transact('gpio', 'gpioRequest', { readAll: false, pins: [{ pin, mode, level, pull }] }, 'gpioResponse');
        const configured = response.pins?.find((item) => item.pin === pin);
        if (!configured) throw new Error(`GPIO ${pin} response is missing`);
        this.state.gpio = this.state.gpio.map((item) => item.pin === pin ? configured : item);
        return this.state.gpio;
      }
      case 'i2c.scan': {
        const channel = payload.bus === 'I2C1' ? 'i2c1' : 'i2c0';
        const startAddress = integer(payload.startAddress, 'startAddress', 0, 127);
        const endAddress = integer(payload.endAddress, 'endAddress', startAddress, 127);
        const response = await this.transact(channel, 'i2cScanRequest', { bus: 0, startAddress, endAddress }, 'i2cScanResponse');
        return { addresses: response.addresses };
      }
      case 'i2c.setSpeed': {
        const channel = payload.bus === 'I2C1' ? 'i2c1' : 'i2c0';
        const frequencyHz = integer(payload.frequencyHz, 'frequencyHz', 10000, 1000000);
        await this.transact(channel, 'i2cSetSpeedRequest', { bus: 0, frequencyHz }, 'i2cSetSpeedResponse');
        return { frequencyHz };
      }
      case 'i2c.transfer':
        return this.#i2cTransfer(payload);
      case 'i2c.batch':
        return this.#i2cBatch(payload);
      case 'i2c.slave': {
        if (!['I2C0', 'I2C1'].includes(payload.bus)) throw new Error('bus must be I2C0 or I2C1');
        const command = integer(payload.command, 'command', 0, 10);
        const address = command === 1 ? integer(payload.address, 'address', 8, 119) : 0;
        const registerAddressWidth = command === 1
          ? integer(payload.registerAddressWidth, 'registerAddressWidth', 0, 4) : 0;
        // Logical register addresses are independent of the firmware's 1 KiB
        // packed data pool. Command 10 returns the full uint32 directory.
        const offset = [3, 4, 8, 9].includes(command) ? integer(payload.offset, 'offset', 0, 0xffffffff) : 0;
        const data = command === 3 ? bytes(payload.data, 'data') : [];
        const length = [4, 8].includes(command) ? integer(payload.length, 'length', 1, 240) : 0;
        if (command === 3 && data.length === 0) throw new Error('data must not be empty');
        const channel = payload.bus === 'I2C1' ? 'i2c1' : 'i2c0';
        const request = { command, address, registerAddressWidth, offset, data, length };
        if (command === 10) {
          try {
            const result = await this.transact(channel, 'i2cSlaveRequest', request, 'i2cSlaveResponse');
            return { ...result, directoryAddressBytes: 4 };
          } catch (error) {
            // Older firmware rejects the new directory command explicitly.
            // Transport, disconnect and protocol failures must not hide behind a retry.
            if (error.code !== 'DEVICE_STATUS' || ![1, 4].includes(error.deviceStatus)) throw error;
            const result = await this.transact(channel, 'i2cSlaveRequest', { ...request, command: 7 }, 'i2cSlaveResponse');
            return { ...result, directoryAddressBytes: 2 };
          }
        }
        return this.transact(channel, 'i2cSlaveRequest', request, 'i2cSlaveResponse');
      }
      case 'serial.open':
        return this.openSerialPort(payload);
      case 'serial.close':
        await this.closeSerial(String(payload.route || ''));
        return { open: false };
      case 'serial.write':
        return this.writeSerial(payload);
      case 'outputs.allOn':
        await this.#executeCommand('ports.allOn');
        await this.#executeCommand('magnetic.allOn');
        await this.#executeCommand('dcdc.set', { targetMv: this.state.dcdc.targetMv || 1300, maxCurrentMa: Math.min(this.state.dcdc.maxCurrentMa || 1000, MAX_DCDC_CURRENT_MA), enabled: true });
        return this.snapshot();
      case 'outputs.allOff':
        return this.#disableOutputs('outputs');
      default:
        throw new Error(`Unsupported action: ${action}`);
    }
  }

  async #disableOutputs(scope) {
    const operations = [];
    if (scope !== 'magnetic') {
      for (let port = 0; port < 3; port += 1) operations.push({ kind: 'ports', index: port, action: 'ports.set', payload: { port, enabled: false } });
    }
    if (scope !== 'ports') {
      for (let channel = 0; channel < 3; channel += 1) operations.push({ kind: 'magnetic', index: channel, action: 'magnetic.set', payload: { channel, enabled: false } });
    }
    if (scope === 'outputs') operations.push({ kind: 'dcdc', index: 0, action: 'dcdc.set', payload: {
      targetMv: this.state.dcdc.targetMv || 1300,
      maxCurrentMa: Math.min(this.state.dcdc.maxCurrentMa || 1000, MAX_DCDC_CURRENT_MA), enabled: false
    } });

    const outputResults = [];
    for (const { kind, index, action, payload } of operations) {
      try {
        // Commit each successful reply immediately, even if a later output fails.
        const response = await this.#executeCommand(action, payload);
        const output = kind === 'dcdc' ? response : response?.find(item => item[kind === 'ports' ? 'port' : 'channel'] === index);
        const status = output?.enabled === false ? 'confirmed_off' : output?.enabled === true ? 'failed' : 'unknown';
        outputResults.push({ kind, index, status, reason: status === 'failed' ? 'still_enabled' : status === 'unknown' ? 'missing_state' : null });
      } catch (error) {
        // A lost response (including a device-reported timeout) cannot prove the
        // write did not happen. Only an explicit rejection is a known failure.
        const rejected = error.code === 'DEVICE_STATUS' && [1, 4].includes(error.deviceStatus);
        outputResults.push({ kind, index, status: rejected ? 'failed' : 'unknown', reason: rejected ? 'rejected' : 'unconfirmed', error: error.message });
      }
    }
    return { ...this.snapshot(), outputResults };
  }

  #commitPorts(response) {
    if (Array.isArray(response?.ports) && response.ports.length > 0) {
      this.state.ports = response.ports;
      this.onChanged();
      return this.state.ports;
    }
    return this.refreshPorts();
  }

  #commitDcdc(response) {
    if (response && Number.isFinite(response.targetMv)) {
      this.state.dcdc = response;
      this.onChanged();
      return this.state.dcdc;
    }
    return this.refreshDcdc();
  }

  #commitMagnetic(response) {
    if (Array.isArray(response?.channels) && response.channels.length > 0) {
      this.state.magnetic = response.channels;
      this.onChanged();
      return this.state.magnetic;
    }
    return this.refreshMagnetic();
  }

  async #i2cTransfer(payload) {
    const channel = payload.bus === 'I2C1' ? 'i2c1' : 'i2c0';
    const slaveAddress = integer(payload.address, 'address', 0, 127);
    const writeData = bytes(payload.writeData || [], 'writeData');
    const readLength = integer(payload.readLength || 0, 'readLength', 0, 240);
    const kind = payload.kind;
    if (!['read', 'write', 'both'].includes(kind)) throw new Error('kind must be read, write, or both');
    if (payload.mode === 'register') {
      const registerAddressWidth = integer(payload.registerAddressWidth, 'registerAddressWidth', 1, 4);
      const addressMaximum = (2 ** (registerAddressWidth * 8)) - 1;
      const address = integer(payload.registerAddress, 'registerAddress', 0, addressMaximum);
      const length = kind === 'write' ? writeData.length : readLength;
      if (length < 1) throw new Error('I2C transfer length must be at least 1');
      const response = await this.transact(channel, 'i2cBatchRequest', {
        bus: 0,
        slaveAddress,
        registerAddressWidth,
        operations: [{ read: kind !== 'write', address, dataType: 4, length, writeData: kind === 'read' ? [] : writeData }]
      }, 'i2cBatchResponse');
      const item = response.items[0];
      if (!item || item.status !== 0) throw new Error(`I2C operation failed with status ${item?.status ?? 'missing'}`);
      return { readData: item.data || [] };
    }

    if (kind === 'read' && readLength === 0) throw new Error('readLength must be at least 1');
    if (kind === 'write' && writeData.length === 0) throw new Error('writeData must not be empty');
    const response = await this.transact(channel, 'i2cRawRequest', {
      bus: 0,
      slaveAddress,
      writeData: kind === 'read' ? [] : writeData,
      readLength: kind === 'write' ? 0 : readLength
    }, 'i2cRawResponse');
    return { readData: response.readData || [] };
  }

  async #i2cBatch(payload) {
    const channel = payload.bus === 'I2C1' ? 'i2c1' : 'i2c0';
    const slaveAddress = integer(payload.address, 'address', 0, 127);
    const registerAddressWidth = integer(payload.registerAddressWidth, 'registerAddressWidth', 0, 4);
    if (!Array.isArray(payload.operations) || payload.operations.length < 1 || payload.operations.length > 16) {
      throw new Error('operations must contain 1-16 items');
    }
    const addressMaximum = registerAddressWidth === 4 ? 0xffffffff : registerAddressWidth === 0 ? 0 : (2 ** (registerAddressWidth * 8)) - 1;
    const operations = payload.operations.map((source, index) => {
      const direction = String(source.direction || '');
      if (!['read', 'write', 'both'].includes(direction)) throw new Error(`operations[${index}].direction is invalid`);
      const address = integer(source.address, `operations[${index}].address`, 0, addressMaximum);
      const dataType = integer(source.dataType, `operations[${index}].dataType`, 0, 4);
      const length = integer(source.length, `operations[${index}].length`, 1, 240);
      const fixedLength = ({ 1: 1, 2: 2, 3: 4 })[dataType];
      if (fixedLength && length !== fixedLength) throw new Error(`operations[${index}].length must be ${fixedLength} for dataType ${dataType}`);
      const writeData = bytes(source.writeData || [], `operations[${index}].writeData`);
      if (direction === 'write' && writeData.length !== length) throw new Error(`operations[${index}].writeData must contain ${length} bytes`);
      if (direction === 'both' && writeData.length === 0) throw new Error(`operations[${index}].writeData must not be empty`);
      return { read: direction !== 'write', address, dataType, length, writeData: direction === 'read' ? [] : writeData };
    });
    const response = await this.transact(channel, 'i2cBatchRequest', {
      bus: 0,
      slaveAddress,
      registerAddressWidth,
      operations
    }, 'i2cBatchResponse');
    return { items: (response.items || []).map((item) => ({ status: item.status, data: item.data || [] })) };
  }

  async openSerialPort(payload) {
    const route = String(payload.route || '');
    const portInfo = this.serialPorts[route];
    if (!portInfo) throw new Error(`${route} is not available`);
    const baudRate = integer(payload.baudRate, 'baudRate', 300, 3000000);
    const dataBits = integer(payload.dataBits === undefined ? 8 : payload.dataBits, 'dataBits', 5, 8);
    const stopBits = integer(payload.stopBits === undefined ? 1 : payload.stopBits, 'stopBits', 1, 2);
    const parity = payload.parity === undefined ? 'none' : payload.parity;
    if (!['none', 'odd', 'even'].includes(parity)) throw new Error('parity must be none, odd, or even');
    const existing = this.openSerial.get(route);
    if (existing?.port?.isOpen) {
      return { open: true, route, path: portInfo.path, ...existing.settings };
    }
    const settings = { baudRate, dataBits, stopBits, parity };
    const port = this.serialPortFactory({ path: portInfo.path, ...settings, autoOpen: false });
    await new Promise((resolve, reject) => port.open((error) => error ? reject(error) : resolve()));
    port.on('data', (data) => this.onEvent({ type: 'serial.data', deviceId: this.id, route, data: [...data] }));
    port.on('error', (error) => this.onEvent({ type: 'serial.error', deviceId: this.id, route, message: error.message }));
    port.on('close', () => {
      if (this.openSerial.get(route)?.port === port) {
        this.openSerial.delete(route);
        this.state.serialOpenRoutes = [...this.openSerial.keys()];
        this.onChanged();
      }
      this.onEvent({ type: 'serial.closed', deviceId: this.id, route });
    });
    this.openSerial.set(route, { port, baudRate, settings });
    this.state.serialOpenRoutes = [...this.openSerial.keys()];
    this.onChanged();
    return { open: true, route, path: portInfo.path, ...settings };
  }

  async closeSerial(route) {
    if (route === undefined) {
      await Promise.all([...this.openSerial.keys()].map((openRoute) => this.closeSerial(openRoute)));
      return;
    }
    const active = this.openSerial.get(route);
    if (!active) return;
    this.openSerial.delete(route);
    this.state.serialOpenRoutes = [...this.openSerial.keys()];
    this.onChanged();
    if (active?.port?.isOpen) {
      await new Promise((resolve) => active.port.close(() => resolve()));
    }
  }

  async writeSerial(payload) {
    const active = this.openSerial.get(String(payload.route || ''));
    if (!active?.port?.isOpen) throw new Error('Serial port is not open');
    const data = Buffer.from(bytes(payload.data || [], 'data', 4096));
    if (data.byteLength === 0 || data.byteLength > 4096) throw new Error('Serial payload must contain 1-4096 bytes');
    await new Promise((resolve, reject) => active.port.write(data, (error) => error ? reject(error) : resolve()));
    await new Promise((resolve, reject) => active.port.drain((error) => error ? reject(error) : resolve()));
    return { written: data.byteLength };
  }
}
