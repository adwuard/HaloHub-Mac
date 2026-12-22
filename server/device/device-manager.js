import { EventEmitter } from 'node:events';
import { usb } from 'usb';
import { USB_PRODUCT_IDS, USB_VENDOR_ID } from '../config.js';
import { enumerateHubSerialPorts } from './serial-associations.js';
import { HubDevice } from './hub-device.js';

const FIRMWARE_RECONNECT_DELAY_MS = 1000;
const FIRMWARE_RECONNECT_TIMEOUT_MS = 90000;
const COMMUNICATION_RECONNECT_TIMEOUT_MS = 30000;
const USB_DISCONNECTED = /\bDisconnected\b|LIBUSB_ERROR_NO_DEVICE|No such device/i;

export class DeviceManager extends EventEmitter {
  constructor({ usbApi = usb, serialEnumerator = enumerateHubSerialPorts, nameStore = null } = {}) {
    super();
    this.usbApi = usbApi;
    this.serialEnumerator = serialEnumerator;
    this.nameStore = nameStore;
    this.devices = new Map();
    this.availableDevices = new Map();
    this.firmwareReconnects = new Map();
    this.communicationReconnects = new Map();
    this.refreshing = false;
    this.timer = null;
    this.serialPorts = [];
    this.lastSerialRefresh = 0;
  }

  async start() {
    await this.nameStore?.load();
    await this.refresh();
    this.timer = setInterval(() => this.refresh().catch((error) => this.emit('error', error)), 1500);
  }

  async stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.firmwareReconnects.clear();
    this.communicationReconnects.clear();
    await Promise.allSettled([...this.devices.values()].map((device) => device.detach()));
  }

  snapshot() {
    return { devices: [...this.devices.values()].map((device) => {
      const snapshot = device.snapshot();
      if (this.firmwareReconnects.has(device.id) || this.communicationReconnects.has(device.id)) {
        snapshot.connected = false;
        snapshot.reconnecting = true;
      }
      return snapshot;
    }) };
  }

  // Only the structural fields participate in the refresh() change check. The live
  // measurements (mV / mA / firmware timestamps) move on every poll by design, so
  // diffing the full snapshot made refresh() broadcast every 1.5 s even in a steady
  // state — and each broadcast made the page repaint its numeric readouts off the
  // 1 s pacing it tries to keep.
  structuralPrint() {
    return JSON.stringify([...this.devices.values()].map((device) => {
      const state = device.state;
      return {
        available: state.available,
        connected: state.connected,
        name: state.name,
        serial: state.serial,
        lastError: state.lastError,
        serialPorts: state.serialPorts,
        ports: state.ports.map((port) => [port.enabled, port.overcurrent]),
        magnetic: state.magnetic.map((channel) => channel.enabled),
        dcdc: [state.dcdc.enabled, state.dcdc.shortCircuit, state.dcdc.targetMv, state.dcdc.maxCurrentMa],
        gpio: state.gpio.map((pin) => [pin.mode, pin.level, pin.pull])
      };
    }));
  }

  async refresh() {
    if (this.refreshing) return;
    this.refreshing = true;
    try {
      // This runs every 1.5 s for the whole life of the service. A steady state
      // must not look like a change: the 'changed' event is a full snapshot
      // broadcast, and emitting it unconditionally here made every connected page
      // re-render (and redraw its numeric readouts) a couple of times per second
      // at an irregular rhythm — on top of the 1 s readout pacing the page tries
      // to keep. Granular emitters (setAvailable, setSerialPorts, the per-device
      // poll callbacks) already fire when something actually moves.
      const before = this.structuralPrint();
      const usbDevices = await this.usbApi.getDevices();
      if (Date.now() - this.lastSerialRefresh >= 5000) {
        this.serialPorts = await this.serialEnumerator();
        this.lastSerialRefresh = Date.now();
      }
      const matches = usbDevices.filter((device) => device.vendorId === USB_VENDOR_ID && USB_PRODUCT_IDS.includes(device.productId));
      const observed = new Set();
      const availableDevices = new Map();
      const duplicateCounts = new Map();
      // Number devices by discovery order so the list reads "HUB 01", "HUB 02".
      // A physically removed device leaves the registry; an attached device keeps
      // its number for as long as it remains present.
      let nextIndex = 1;
      for (const hub of this.devices.values()) {
        if (Number.isInteger(hub.state.index)) nextIndex = Math.max(nextIndex, hub.state.index + 1);
      }
      for (const device of matches) {
        const base = device.serialNumber || `${device.bus}:${device.ports.join('.')}`;
        const count = duplicateCounts.get(base) || 0;
        duplicateCounts.set(base, count + 1);
        const id = count === 0 ? base : `${base}@${device.bus}:${device.ports.join('.')}`;
        observed.add(id);
        availableDevices.set(id, device);
        let hub = this.devices.get(id);
        if (!hub) {
          hub = new HubDevice({
            id,
            serial: device.serialNumber || id,
            index: nextIndex,
            onChanged: () => this.emit('changed'),
            onTelemetry: (telemetry) => this.emit('telemetry', telemetry),
            onEvent: (event) => this.emit('event', event),
            onPortUnresponsive: (failedHub, error) => this.#reconnectAfterCommunicationFailure(failedHub, error)
          });
          hub.state.name = this.nameStore?.get(id) || hub.state.name;
          nextIndex += 1;
          this.devices.set(id, hub);
        }
        const associated = this.serialPorts.filter((port) => port.serial === hub.serial || (matches.length === 1 && !port.serial));
        hub.setSerialPorts(associated);
        hub.setAvailable(true);
      }
      for (const [id, hub] of this.devices) {
        if (!observed.has(id)) {
          // USB enumeration is the source of truth for physical presence. Remove
          // missing entries before detach() emits so every resulting snapshot has
          // already dropped the unplugged device from the sidebar registry.
          this.devices.delete(id);
          if (hub.state.connected) await hub.detach();
        }
      }
      this.availableDevices = availableDevices;
      // The USB reboot can finish between discovery passes, so keep the reconnect
      // request even when the old device entry disappears from the registry.
      for (const [id, recovery] of this.firmwareReconnects) {
        if (Date.now() >= recovery.deadlineAt) {
          this.firmwareReconnects.delete(id);
          this.emit('event', { type: 'firmware.reconnect', deviceId: id, status: 'timeout' });
          continue;
        }
        if (Date.now() < recovery.notBeforeAt) continue;
        const hub = this.devices.get(id);
        const usbDevice = availableDevices.get(id);
        if (!hub || !usbDevice) continue;
        try {
          await hub.attach(usbDevice);
          await hub.refreshPorts();
          this.firmwareReconnects.delete(id);
          this.emit('event', { type: 'firmware.reconnect', deviceId: id, status: 'connected' });
        } catch (error) {
          if (hub.state.connected) await hub.detach();
          hub.state.lastError = error.message;
        }
      }
      for (const [id, recovery] of this.communicationReconnects) {
        if (Date.now() >= recovery.deadlineAt) {
          this.communicationReconnects.delete(id);
          const hub = this.devices.get(id);
          if (hub) hub.state.lastError = `USB port recovery timed out: ${recovery.error}`;
          this.emit('event', { type: 'device.reconnect', deviceId: id, status: 'timeout' });
          continue;
        }
        if (Date.now() < recovery.notBeforeAt) continue;
        const hub = this.devices.get(id);
        const usbDevice = availableDevices.get(id);
        if (!hub || !usbDevice) continue;
        try {
          await hub.attach(usbDevice);
          this.communicationReconnects.delete(id);
          this.emit('event', { type: 'device.reconnect', deviceId: id, status: 'connected' });
        } catch (error) {
          if (hub.state.connected) await hub.detach();
          hub.state.lastError = `USB port recovery failed: ${error.message}`;
        }
      }
      if (this.structuralPrint() !== before) this.emit('changed');
    } finally {
      this.refreshing = false;
    }
  }

  async renameDevice(deviceId, name) {
    const hub = this.devices.get(deviceId);
    if (!hub) throw new Error('HUB was not found');
    if (!this.nameStore) throw new Error('Device name storage is unavailable');
    if (name !== null && (typeof name !== 'string' || !name.trim() || [...name.trim()].length > 40 || /[\u0000-\u001f\u007f]/u.test(name))) {
      throw Object.assign(new Error('设备名称必须为 1-40 个字符，且不能包含控制字符'), { code: 'DEVICE_NAME_INVALID' });
    }
    const savedName = name === null ? null : name.trim();
    await this.nameStore.set(deviceId, savedName);
    const current = this.devices.get(deviceId);
    const displayName = savedName || `HUB ${String(current?.state.index ?? hub.state.index).padStart(2, '0')}`;
    if (current) {
      current.state.name = displayName;
      this.emit('changed');
    }
    return { name: displayName };
  }

  async command(deviceId, action, payload) {
    const device = this.devices.get(deviceId);
    if (!device) throw new Error('HUB was not found');
    if (action === 'device.connect') {
      if (this.firmwareReconnects.has(deviceId) || this.communicationReconnects.has(deviceId)) throw new Error('HUB is reconnecting');
      const usbDevice = this.availableDevices.get(deviceId);
      if (!usbDevice || !device.state.available) throw new Error('HUB is not available');
      try {
        await device.attach(usbDevice);
      } catch (error) {
        device.state.lastError = error.message;
        this.emit('changed');
        throw error;
      }
      this.firmwareReconnects.delete(deviceId);
      this.emit('changed');
      return device.snapshot();
    }
    if (action === 'device.disconnect') {
      this.firmwareReconnects.delete(deviceId);
      this.communicationReconnects.delete(deviceId);
      await device.detach();
      this.emit('changed');
      return device.snapshot();
    }
    if (this.firmwareReconnects.has(deviceId) || this.communicationReconnects.has(deviceId)) throw new Error('HUB is reconnecting');
    if (!device.state.connected) throw new Error('HUB is disconnected');
    const result = await device.command(action, payload);
    this.emit('changed');
    return result;
  }

  async uploadFirmware(deviceId, bytes) {
    const device = this.devices.get(deviceId);
    if (!device || !device.state.connected) throw new Error('HUB is disconnected');
    let result;
    try {
      result = await device.uploadFirmware(bytes);
    } catch (error) {
      if (USB_DISCONNECTED.test(error.message)) await this.#reconnectAfterFirmware(deviceId, device);
      throw error;
    }
    await this.#reconnectAfterFirmware(deviceId, device);
    return result;
  }

  async #reconnectAfterFirmware(deviceId, device) {
    this.firmwareReconnects.set(deviceId, {
      notBeforeAt: Date.now() + FIRMWARE_RECONNECT_DELAY_MS,
      deadlineAt: Date.now() + FIRMWARE_RECONNECT_TIMEOUT_MS
    });
    try {
      await device.detach();
    } finally {
      this.emit('changed');
    }
  }

  async #reconnectAfterCommunicationFailure(device, error) {
    if (this.devices.get(device.id) !== device || !device.state.connected || this.communicationReconnects.has(device.id)) return;
    const recovery = {
      notBeforeAt: Infinity,
      deadlineAt: Date.now() + COMMUNICATION_RECONNECT_TIMEOUT_MS,
      error: error.message
    };
    this.communicationReconnects.set(device.id, recovery);
    this.emit('event', { type: 'device.reconnect', deviceId: device.id, status: 'started' });
    this.emit('changed');
    try {
      await device.detach({ resetUsb: true });
    } catch (resetError) {
      device.state.lastError = resetError.message;
      console.error(`[hub] ${device.id} USB reset failed: ${resetError.message}`);
    } finally {
      if (this.communicationReconnects.get(device.id) === recovery) {
        recovery.notBeforeAt = Date.now() + FIRMWARE_RECONNECT_DELAY_MS;
        this.emit('changed');
      }
    }
  }
}
