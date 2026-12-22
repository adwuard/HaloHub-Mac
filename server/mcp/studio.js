import { fork } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const studioEntry = fileURLToPath(new URL('../index.js', import.meta.url));
const serialBufferLimit = 64 * 1024;
const serialKey = (deviceId, route) => JSON.stringify([deviceId, route]);

export class StudioSession {
  #endpoint;
  #service;
  #socket;
  #socketReady;
  #serial = new Map();
  #firmware = new Map();
  #closing = false;

  constructor(url = process.env.HALOHUB_STUDIO_URL) {
    if (url) this.#endpoint = Promise.resolve(this.#parseUrl(url));
  }

  #parseUrl(value) {
    const url = new URL(value);
    const token = new URLSearchParams(url.hash.slice(1)).get('token');
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port || url.username || url.password || !/^[\da-f]{48}$/.test(token ?? '')) {
      throw new Error('HALOHUB_STUDIO_URL must be the loopback URL with token printed by Studio');
    }
    return { origin: url.origin, token };
  }

  #address() {
    this.#endpoint ??= new Promise((resolve, reject) => {
      const service = this.#service = fork(studioEntry, ['--no-browser'], {
        env: { ...process.env, HUB_STUDIO_PORT: '0' },
        stdio: ['ignore', 'pipe', 'inherit', 'ipc'],
        windowsHide: true
      });
      const lines = createInterface({ input: service.stdout });
      const timeout = setTimeout(() => {
        if (service.connected) service.disconnect();
        reject(new Error('Studio service did not start within 15 seconds'));
      }, 15_000);
      service.on('error', error => { clearTimeout(timeout); reject(error); });
      service.once('exit', () => {
        clearTimeout(timeout);
        reject(new Error('Studio service exited before it was ready'));
      });
      lines.on('line', line => {
        const match = line.match(/^HALOHUB Studio ready: (http:\/\/127\.0\.0\.1:\d+\/#token=[\da-f]{48})$/);
        if (match) {
          clearTimeout(timeout);
          resolve(this.#parseUrl(match[1]));
        }
      });
    });
    return this.#endpoint;
  }

  async request(path, { method = 'GET', headers, body, signal = AbortSignal.timeout(15_000) } = {}) {
    const { origin, token } = await this.#address();
    const response = await fetch(origin + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers, Authorization: `Bearer ${token}` },
      body: body === undefined || Buffer.isBuffer(body) ? body : JSON.stringify(body),
      redirect: 'error',
      signal
    });
    if (response.ok && response.headers.get('content-type') === 'application/octet-stream') {
      return Buffer.from(await response.arrayBuffer());
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Studio returned HTTP ${response.status}`);
    return result;
  }

  async browserUrl() {
    const { origin, token } = await this.#address();
    return `${origin}/#token=${token}`;
  }

  list() {
    return this.request('/api/devices');
  }

  async status(deviceId) {
    const { devices } = await this.list();
    const device = devices.find(candidate => candidate.id === deviceId);
    if (!device) throw new Error('Hub not found. Use hub_list to find its deviceId.');
    return device;
  }

  async command(deviceId, action, payload = {}) {
    const { result } = await this.request(`/api/devices/${encodeURIComponent(deviceId)}/commands`, {
      method: 'POST', body: { action, payload }
    });
    return result;
  }

  async disconnect(deviceId) {
    const result = await this.command(deviceId, 'device.disconnect');
    for (const [key, stream] of this.#serial) {
      if (stream.deviceId === deviceId) {
        stream.error = 'Hub disconnected';
        stream.events.emit('ready');
        this.#serial.delete(key);
      }
    }
    return result;
  }

  firmwareProgress(deviceId) {
    return this.#firmware.get(deviceId) ?? { phase: 'idle', reconnect: null };
  }

  async uploadFirmware(deviceId, bytes, filename, signal) {
    await this.#listen();
    const progress = { phase: 'preparing', transferred: 0, size: bytes.length, reconnect: null, filename };
    this.#firmware.set(deviceId, progress);
    try {
      const timeout = AbortSignal.timeout(300_000);
      const { result } = await this.request(`/api/devices/${encodeURIComponent(deviceId)}/firmware`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'X-Firmware-Filename': encodeURIComponent(filename) },
        body: bytes,
        signal: signal ? AbortSignal.any([timeout, signal]) : timeout
      });
      return { ...result, ...progress };
    } catch (error) {
      progress.error = error.message;
      throw error;
    }
  }

  async #listen() {
    const { origin, token } = await this.#address();
    if (this.#closing) throw new Error('MCP session is closing');
    this.#socketReady ??= new Promise((resolve, reject) => {
      const socket = this.#socket = new WebSocket(origin.replace('http:', 'ws:') + '/ws', { origin, handshakeTimeout: 5000 });
      const timeout = setTimeout(() => {
        reject(new Error('Studio did not authenticate the event stream'));
        socket.terminate();
      }, 6000);
      socket.once('open', () => socket.send(JSON.stringify({ type: 'auth', token })));
      socket.on('error', reject);
      socket.once('close', () => {
        clearTimeout(timeout);
        this.#socketReady = undefined;
        for (const stream of this.#serial.values()) {
          stream.error = 'Studio serial stream disconnected. Close and reopen the serial route to resume.';
          stream.events.emit('ready');
        }
        reject(new Error('Studio event stream closed'));
      });
      socket.on('message', raw => {
        const event = JSON.parse(raw);
        if (event.type === 'devices.snapshot') {
          clearTimeout(timeout);
          resolve();
        }
        const firmware = this.#firmware.get(event.deviceId);
        if (firmware && event.type === 'firmware.progress') {
          Object.assign(firmware, { phase: event.phase, transferred: event.transferred, size: event.size });
        }
        if (firmware && event.type === 'firmware.reconnect') firmware.reconnect = event.status;
        const stream = this.#serial.get(serialKey(event.deviceId, event.route));
        if (!stream) return;
        if (event.type === 'serial.data') {
          const data = Buffer.concat([stream.buffer, Buffer.from(event.data)]);
          const dropped = Math.max(0, data.length - serialBufferLimit);
          stream.droppedBytes += dropped;
          stream.buffer = data.subarray(dropped);
          stream.events.emit('ready');
        }
        if (event.type === 'serial.closed' || event.type === 'serial.error') {
          stream.error = event.message || `${event.route} closed in Studio`;
          stream.events.emit('ready');
        }
      });
    });
    return this.#socketReady;
  }

  async openSerial(deviceId, route, settings) {
    const key = serialKey(deviceId, route);
    const device = await this.status(deviceId);
    if (device.serialOpenRoutes.includes(route)) {
      throw new Error(`${route} is already open in Studio. Close it before starting an MCP serial session.`);
    }
    const stream = { deviceId, route, buffer: Buffer.alloc(0), droppedBytes: 0, events: new EventEmitter() };
    this.#serial.set(key, stream);
    try {
      await this.#listen();
      return await this.command(deviceId, 'serial.open', { route, ...settings });
    } catch (error) {
      this.#serial.delete(key);
      throw error;
    }
  }

  #stream(deviceId, route) {
    const stream = this.#serial.get(serialKey(deviceId, route));
    if (!stream) throw new Error(`${route} is not open in this MCP session. Use serial_open first.`);
    return stream;
  }

  async readSerial(deviceId, route, maxBytes, waitMs) {
    const stream = this.#stream(deviceId, route);
    if (!stream.buffer.length && !stream.error && waitMs) {
      try {
        await once(stream.events, 'ready', { signal: AbortSignal.timeout(waitMs) });
      } catch (error) {
        if (error.name !== 'AbortError') throw error;
      }
    }
    const data = stream.buffer.subarray(0, maxBytes);
    stream.buffer = stream.buffer.subarray(data.length);
    const { droppedBytes } = stream;
    stream.droppedBytes = 0;
    return { text: data.toString('utf8'), dataBase64: data.toString('base64'), bytesRead: data.length, droppedBytes, error: stream.error ?? null };
  }

  async writeSerial(deviceId, route, data) {
    const stream = this.#stream(deviceId, route);
    if (stream.error) throw new Error(stream.error);
    return this.command(deviceId, 'serial.write', { route, data: Array.from(data) });
  }

  async closeSerial(deviceId, route) {
    this.#stream(deviceId, route);
    const result = await this.command(deviceId, 'serial.close', { route });
    this.#serial.delete(serialKey(deviceId, route));
    return result;
  }

  async close() {
    if (this.#closing) return;
    this.#closing = true;
    this.#socket?.terminate();
    if (this.#service?.connected) this.#service.disconnect();
    if (!this.#service) {
      await Promise.allSettled([...this.#serial.values()].map(({ deviceId, route }) => this.closeSerial(deviceId, route)));
    }
  }
}
