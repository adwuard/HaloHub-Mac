'use strict';

const HEARTBEAT_INTERVAL_MS = 2000;
const CONNECTION_TIMEOUT_MS = 5000;
const SOCKET_STALE_MS = 6000;
const RECONNECT_TIMEOUT_MS = 15_000;

class HubStudioClient extends EventTarget {
  constructor() {
    super();
    const fragment = new URLSearchParams(location.hash.slice(1));
    const fragmentToken = fragment.get('token');
    if (fragmentToken) {
      sessionStorage.setItem('hub-studio-token', fragmentToken);
      history.replaceState(null, '', `${location.pathname}${location.search}`);
    }
    this.token = fragmentToken || sessionStorage.getItem('hub-studio-token') || '';
    // A discarded tab reloads without pagehide but keeps sessionStorage. Reuse
    // its page session so closing the restored tab also releases the old lease.
    this.clientId = (document.wasDiscarded && sessionStorage.getItem('hub-studio-client-id')) || crypto.randomUUID();
    sessionStorage.setItem('hub-studio-client-id', this.clientId);
    this.socket = null;
    this.retryTimer = null;
    this.heartbeatTimer = null;
    this.heartbeatRequest = null;
    this.socketTimeout = null;
    this.socketActivityAt = 0;
    this.lastBeatAt = Date.now();
    this.connected = false;
    this.reconnectRequest = null;
    this.stopped = false;
    this.onResume = () => {
      this.#announceVisibility();
      this.#beat();
    };
  }

  async start() {
    if (!this.token) {
      this.#emit('service.error', { message: tr("hubclient.localServiceSessionTokenMissingReopenThisPageUsing") });
      return;
    }
    if (this.stopped) {
      this.clientId = crypto.randomUUID();
      sessionStorage.setItem('hub-studio-client-id', this.clientId);
    }
    this.stopped = false;
    this.lastBeatAt = Date.now();
    this.#connectSocket();
    this.#startHeartbeat();
    try {
      await Promise.all([this.loadAppInfo(), this.loadPreferences()]);
    } catch (error) {
      console.warn('Unable to load application version:', error);
    }
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    clearTimeout(this.retryTimer);
    clearInterval(this.heartbeatTimer);
    clearTimeout(this.socketTimeout);
    this.retryTimer = null;
    this.heartbeatTimer = null;
    this.#cancelHeartbeat();
    this.#finishReconnect(new Error(tr('hubclient.reconnectCancelled')));
    document.removeEventListener('visibilitychange', this.onResume);
    for (const type of ['focus', 'pageshow', 'online']) window.removeEventListener(type, this.onResume);
    this.#setConnected(false);
    this.socket?.close(1000, 'Page closed');
    this.socket = null;
    // This also closes a session whose WebSocket was lost while the page slept.
    if (this.token) this.#request('/api/page-close', {
      method: 'POST', body: JSON.stringify({ clientId: this.clientId }), keepalive: true
    }).catch(() => {});
  }

  reconnect() {
    if (this.reconnectRequest) return this.reconnectRequest.promise;
    if (!this.token || this.stopped) return Promise.reject(new Error(tr('hubclient.localServiceSessionTokenMissingReopenThisPageUsing')));
    const request = {};
    request.promise = new Promise((resolve, reject) => { request.resolve = resolve; request.reject = reject; });
    request.timer = setTimeout(() => this.#finishReconnect(new Error(tr('hubclient.reconnectFailed'))), RECONNECT_TIMEOUT_MS);
    this.reconnectRequest = request;
    this.#cancelHeartbeat();
    this.lastBeatAt = Date.now();
    this.#replaceSocket();
    this.#beat();
    return request.promise;
  }

  #finishReconnect(error) {
    const request = this.reconnectRequest;
    if (!request) return;
    this.reconnectRequest = null;
    clearTimeout(request.timer);
    if (error) request.reject(error);
    else request.resolve();
  }

  #startHeartbeat() {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => this.#beat(), HEARTBEAT_INTERVAL_MS);
    document.addEventListener('visibilitychange', this.onResume);
    for (const type of ['focus', 'pageshow', 'online']) window.addEventListener(type, this.onResume);
    this.#beat();
  }

  #beat() {
    if (this.stopped) return;
    const now = Date.now();
    const elapsed = now - this.lastBeatAt;
    this.lastBeatAt = now;
    // A resumed browser may still report OPEN on a dead socket and may leave a
    // pre-sleep fetch pending. Replace both without waiting for a close event.
    if (elapsed > CONNECTION_TIMEOUT_MS || elapsed < 0) {
      this.#cancelHeartbeat();
      this.#replaceSocket();
    } else if (this.socket && now - this.socketActivityAt >= SOCKET_STALE_MS) {
      this.#replaceSocket();
    } else if (!this.socket) {
      this.#connectSocket();
    }
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type: 'ping' }));
    }
    if (this.heartbeatRequest) return;
    const controller = new AbortController();
    const request = { controller, timer: setTimeout(() => controller.abort(), CONNECTION_TIMEOUT_MS) };
    this.heartbeatRequest = request;
    this.#request('/api/heartbeat', { method: 'POST', body: JSON.stringify({ clientId: this.clientId }), signal: controller.signal }).catch(() => {
      if (this.heartbeatRequest === request && !this.stopped) this.#replaceSocket();
    }).finally(() => {
      clearTimeout(request.timer);
      if (this.heartbeatRequest === request) this.heartbeatRequest = null;
    });
  }

  #cancelHeartbeat() {
    const request = this.heartbeatRequest;
    this.heartbeatRequest = null;
    if (!request) return;
    clearTimeout(request.timer);
    request.controller.abort();
  }

  #replaceSocket() {
    const socket = this.socket;
    this.socket = null;
    clearTimeout(this.socketTimeout);
    clearTimeout(this.retryTimer);
    this.#setConnected(false);
    // This close requests a replacement connection, not service shutdown.
    socket?.close(4000, 'Reconnecting');
    this.#connectSocket();
  }

  #setConnected(connected) {
    if (this.connected === connected) return;
    this.connected = connected;
    this.#emit('service.connection', { connected });
    if (connected) this.#finishReconnect();
  }

  #announceVisibility() {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify({ type: 'visibility', hidden: document.visibilityState === 'hidden' }));
  }

  async refresh() {
    const snapshot = await this.#request('/api/devices');
    this.#emit('devices.snapshot', snapshot);
    return snapshot;
  }

  async loadAppInfo() {
    const info = await this.#request('/api/app-info', { signal: AbortSignal.timeout(CONNECTION_TIMEOUT_MS) });
    this.#emit('app.info', info);
    return info;
  }

  async loadPreferences() {
    const preferences = await this.#request('/api/preferences', { signal: AbortSignal.timeout(CONNECTION_TIMEOUT_MS) });
    this.#emit('preferences', preferences);
    return preferences;
  }

  saveLanguage(language) {
    return this.savePreferences({ language });
  }

  saveTheme(theme) {
    return this.savePreferences({ theme });
  }

  savePreferences(preferences) {
    return this.#request('/api/preferences', { method: 'PUT', body: JSON.stringify(preferences), signal: AbortSignal.timeout(CONNECTION_TIMEOUT_MS) });
  }

  async listFirmwareLibrary() {
    return (await this.#request('/api/firmware/library')).files;
  }

  openFirmwareFolder() {
    if (!this.connected) throw new Error(tr("hubclient.localServiceDisconnectedReconnectingTryAgainShortly"));
    return this.#request('/api/firmware/library/open', { method: 'POST', signal: AbortSignal.timeout(15_000) });
  }

  async readFirmwareLibraryFile(id) {
    const response = await fetch(`/api/firmware/library/file?id=${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${this.token}` }
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw this.#responseError(body, response.status);
    }
    return new File([await response.blob()], id.split('/').at(-1), { type: 'application/octet-stream' });
  }

  async command(deviceId, action, payload = {}) {
    if (!this.connected) throw new Error(tr("hubclient.localServiceDisconnectedReconnectingTryAgainShortly"));
    return this.#request(`/api/devices/${encodeURIComponent(deviceId)}/commands`, {
      method: 'POST',
      body: JSON.stringify({ action, payload })
    });
  }

  async renameDevice(deviceId, name) {
    return this.#request(`/api/devices/${encodeURIComponent(deviceId)}/name`, {
      method: 'PUT',
      body: JSON.stringify({ name })
    });
  }

  async uploadFirmware(deviceId, file) {
    return this.#request(`/api/devices/${encodeURIComponent(deviceId)}/firmware`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Firmware-Filename': encodeURIComponent(file.name) },
      body: file
    });
  }

  async inspectFirmware(file, { reuseExisting = false } = {}) {
    return this.#request('/api/firmware/inspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream', 'X-Firmware-Filename': encodeURIComponent(file.name), 'X-Firmware-Reuse-Existing': reuseExisting ? '1' : '0' },
      body: file
    });
  }

  async #request(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw this.#responseError(body, response.status);
    return body;
  }

  #responseError(body, status) {
    const key = { DEVICE_NAME_INVALID: 'errors.deviceNameInvalid', FIRMWARE_FOLDER_OPEN_FAILED: 'errors.firmwareFolderOpenFailed', FIRMWARE_FOLDER_NOT_VISIBLE: 'errors.firmwareFolderNotVisible', FIRMWARE_FOLDER_NOT_FOREGROUND: 'errors.firmwareFolderNotForeground' }[body.code];
    const message = key ? msg(key, body.details) : body.error || msg('hubclient.requestFailedValue', { value1: status });
    const error = new Error(String(message));
    error.localizedMessage = message;
    Object.defineProperty(error, 'message', { get: () => String(message), configurable: true });
    return error;
  }

  #connectSocket() {
    if (this.stopped || !this.token || this.socket) return;
    clearTimeout(this.retryTimer);
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(`${protocol}//${location.host}/ws`);
    this.socket = socket;
    this.socketActivityAt = Date.now();
    this.socketTimeout = setTimeout(() => {
      if (this.socket === socket) this.#replaceSocket();
    }, CONNECTION_TIMEOUT_MS);
    socket.addEventListener('open', () => {
      if (this.socket !== socket || this.stopped) return;
      socket.send(JSON.stringify({ type: 'auth', token: this.token, clientId: this.clientId }));
      // Restate visibility after every (re)connect: the service needs to know this
      // page is only hidden rather than gone, and a reconnect may follow a restart.
      this.#announceVisibility();
    });
    socket.addEventListener('message', (event) => {
      if (this.socket !== socket || this.stopped) return;
      try {
        const message = JSON.parse(event.data);
        this.socketActivityAt = Date.now();
        if (message.type === 'devices.snapshot') {
          clearTimeout(this.socketTimeout);
          this.#setConnected(true);
        }
        this.#emit(message.type, message);
      } catch {
        this.#emit('service.error', { message: tr("hubclient.theLocalServiceReturnedDataThatCouldNotBe") });
      }
    });
    socket.addEventListener('close', () => {
      if (this.socket !== socket) return;
      this.socket = null;
      clearTimeout(this.socketTimeout);
      this.#setConnected(false);
      if (!this.stopped) {
        clearTimeout(this.retryTimer);
        this.retryTimer = setTimeout(() => this.#connectSocket(), 1200);
      }
    });
    socket.addEventListener('error', () => {
      if (this.socket === socket) socket.close();
    });
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}

window.hubClient = new HubStudioClient();

