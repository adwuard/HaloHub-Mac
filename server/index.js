import { createReadStream, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { DeviceManager } from './device/device-manager.js';
import { DeviceNameStore } from './device/device-name-store.js';
import { readAppInfo } from './app-info.js';
import { DOWNLOAD_SIZE } from './firmware-package.js';
import { ensureFirmwareLibraryDirectory, listFirmwareLibrary, readFirmwareLibraryFile, saveFirmwareBackup } from './firmware-library.js';
import { openDirectory } from './open-directory.js';
import { createPauseGuard } from './idle-watchdog-clock.js';
import { installServiceDiagnostics } from './service-diagnostics.js';
import { PreferencesStore } from './preferences-store.js';
import { BrowserSessions, isValidClientId } from './browser-sessions.js';
import { openBrowser } from './open-browser.js';

installServiceDiagnostics();
const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const token = randomBytes(24).toString('hex');
// --no-browser: never auto-open a browser AND never idle-exit (a hand-managed
//               service that keeps serving until it is stopped).
// --no-auto-open: skip auto-open only, keeping the idle-exit contract intact.
//               This is what headless tests use so the service's own browser
//               window cannot masquerade as the page under test.
const noBrowser = process.argv.includes('--no-browser');
const noAutoOpen = noBrowser || process.argv.includes('--no-auto-open');
const configuredPort = Number.parseInt(process.env.HUB_STUDIO_PORT || '0', 10);
const manager = new DeviceManager({ nameStore: new DeviceNameStore() });
const appInfo = await readAppInfo(projectRoot);
const preferences = new PreferencesStore();
await preferences.load().catch(error => console.warn('Unable to load preferences:', error.message));
const sockets = new Set();
const browserSessions = new BrowserSessions();
let activeFirmwareUploads = 0;

const staticFiles = new Set([
  'index.html',
  'studio.css',
  'i18n.css',
  'apple.css',
  'appearance-init.js',
  'app.js',
  'i18n.js',
  'shared/i2c-config.js',
  'chart.js',
  'hub-client.js',
  'node_modules/@xterm/xterm/lib/xterm.js',
  'node_modules/@xterm/xterm/css/xterm.css',
  'node_modules/@xterm/addon-fit/lib/addon-fit.js',
  'assets/halohub-flat.glb',
  'assets/halohub-logo.svg',
  'assets/halohub-mark.svg',
  'cad-ports.js',
  'viewer3d.js',
  'pin-map.js'
]);

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.svg': 'image/svg+xml'
};

function sendJson(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(body);
}

function isAuthorized(request) {
  const authorization = request.headers.authorization || '';
  const supplied = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (supplied.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(token));
}

async function readJson(request, limit = 64 * 1024) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > limit) throw new Error('Request body is too large');
    chunks.push(chunk);
  }
  if (length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function readFirmware(request) {
  if (request.headers['content-type'] !== 'application/octet-stream') throw new Error('Expected binary firmware upload');
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > DOWNLOAD_SIZE) throw new Error('Firmware file exceeds the download partition');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

function serveStatic(request, response, pathname) {
  const filename = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
  if (!staticFiles.has(filename)) {
    sendJson(response, 404, { error: 'Not found' });
    return;
  }
  noteClientAlive();
  const filePath = resolve(projectRoot, filename);
  if (!existsSync(filePath)) {
    sendJson(response, 404, { error: 'Not found' });
    return;
  }
  response.writeHead(200, {
    'Content-Type': mimeTypes[extname(filePath)] || 'application/octet-stream',
    'Cache-Control': filename === 'index.html' ? 'no-store' : 'public, max-age=3600',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY'
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(filePath);
  stream.on('error', (error) => {
    console.error(`[hub-studio] static file read failed: ${filename}: ${error.message}`);
    response.destroy(error);
  });
  response.on('close', () => stream.destroy());
  stream.pipe(response);
}

const server = createServer(async (request, response) => {
  try {
    const expectedHost = `127.0.0.1:${server.address()?.port}`;
    if (request.headers.host !== expectedHost) {
      sendJson(response, 400, { error: 'Invalid host' });
      return;
    }
    const url = new URL(request.url, `http://${expectedHost}`);
    if (request.method === 'GET' && url.pathname === '/api/health') {
      sendJson(response, 200, { ok: true, service: 'hub-studio', deviceCount: manager.snapshot().devices.filter((device) => device.connected).length });
      return;
    }
    if (url.pathname.startsWith('/api/') && !isAuthorized(request)) {
      sendJson(response, 401, { error: 'Unauthorized' });
      return;
    }
    if (request.method === 'POST' && url.pathname === '/api/heartbeat') {
      const { clientId } = await readJson(request);
      if (clientId !== undefined && !browserSessions.touch(clientId)) {
        sendJson(response, 400, { error: 'Invalid or closed page session' });
        return;
      }
      noteClientAlive();
      sendJson(response, 200, { ok: true });
      return;
    }
    if (request.method === 'POST' && url.pathname === '/api/page-close') {
      const { clientId } = await readJson(request);
      if (!isValidClientId(clientId)) {
        sendJson(response, 400, { error: 'Invalid page session' });
        return;
      }
      const removed = browserSessions.close(clientId);
      for (const socket of sockets) {
        if (socket.clientId !== clientId) continue;
        socket.pageClosed = true;
        socket.terminate();
      }
      // The page can close while its socket is already gone. The keepalive HTTP
      // request still ends that page's recovery without closing another page.
      if (removed && browserSessions.size === 0 && ![...sockets].some(socket => socket.readyState === 1)) {
        lastSocketClosedAt = Date.now();
        lastSocketCloseWasRecoverable = false;
      }
      sendJson(response, 200, { ok: true });
      return;
    }
    if (request.method === 'GET' && url.pathname === '/api/app-info') {
      sendJson(response, 200, appInfo);
      return;
    }
    if (request.method === 'GET' && url.pathname === '/api/preferences') {
      sendJson(response, 200, preferences.get());
      return;
    }
    if (request.method === 'PUT' && url.pathname === '/api/preferences') {
      // Thirty full HEX commands or escaped text commands can exceed 64 KiB.
      const saved = await preferences.set(await readJson(request, 1024 * 1024));
      broadcast({ type: 'preferences', preferences: saved });
      sendJson(response, 200, saved);
      return;
    }
    if (request.method === 'GET' && url.pathname === '/api/devices') {
      sendJson(response, 200, manager.snapshot());
      return;
    }
    if (request.method === 'GET' && url.pathname === '/api/firmware/library') {
      noteClientAlive();
      sendJson(response, 200, { files: await listFirmwareLibrary(projectRoot) });
      return;
    }
    if (request.method === 'POST' && url.pathname === '/api/firmware/library/open') {
      noteClientAlive();
      try {
        const directory = await ensureFirmwareLibraryDirectory(projectRoot);
        const launcher = join(projectRoot, 'HALOHUB Studio.exe');
        const result = await openDirectory(directory, { windowsLauncher: existsSync(launcher) ? launcher : undefined });
        sendJson(response, 200, { ok: true, ...(result?.windowVisible ? { windowVisible: true, windowForeground: result.windowForeground, method: result.method } : {}) });
      } catch (error) {
        throw Object.assign(new Error(error.message), { code: ['FIRMWARE_FOLDER_NOT_VISIBLE', 'FIRMWARE_FOLDER_NOT_FOREGROUND'].includes(error.code) ? error.code : 'FIRMWARE_FOLDER_OPEN_FAILED', details: { reason: error.message } });
      }
      return;
    }
    if (request.method === 'GET' && url.pathname === '/api/firmware/library/file') {
      noteClientAlive();
      const bytes = await readFirmwareLibraryFile(projectRoot, url.searchParams.get('id') || '');
      response.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': bytes.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      response.end(bytes);
      return;
    }
    if (request.method === 'POST' && url.pathname === '/api/firmware/inspect') {
      noteClientAlive();
      const firmware = await readFirmware(request);
      const filename = decodeURIComponent(request.headers['x-firmware-filename'] || '');
      const reuseExisting = request.headers['x-firmware-reuse-existing'] === '1';
      const result = await saveFirmwareBackup(projectRoot, firmware, filename, { reuseExisting });
      sendJson(response, 200, { ok: true, version: result.version, protocolVersion: result.protocolVersion, size: result.size, filename: result.filename, backupPath: result.backupPath });
      return;
    }
    const commandMatch = url.pathname.match(/^\/api\/devices\/([^/]+)\/commands$/);
    const nameMatch = url.pathname.match(/^\/api\/devices\/([^/]+)\/name$/);
    const firmwareMatch = url.pathname.match(/^\/api\/devices\/([^/]+)\/firmware$/);
    if (request.method === 'PUT' && nameMatch) {
      noteClientAlive();
      const body = await readJson(request);
      if (!Object.hasOwn(body, 'name')) throw new Error('name is required');
      const result = await manager.renameDevice(decodeURIComponent(nameMatch[1]), body.name);
      sendJson(response, 200, { ok: true, ...result });
      return;
    }
    if (request.method === 'POST' && firmwareMatch) {
      noteClientAlive();
      const firmware = await readFirmware(request);
      const filename = decodeURIComponent(request.headers['x-firmware-filename'] || '');
      activeFirmwareUploads += 1;
      try {
        await saveFirmwareBackup(projectRoot, firmware, filename, { reuseExisting: true });
        const result = await manager.uploadFirmware(decodeURIComponent(firmwareMatch[1]), firmware);
        sendJson(response, 200, { ok: true, result });
      } finally {
        activeFirmwareUploads -= 1;
      }
      return;
    }
    if (request.method === 'POST' && commandMatch) {
      noteClientAlive();
      const body = await readJson(request);
      if (typeof body.action !== 'string') throw new Error('action is required');
      const result = await manager.command(decodeURIComponent(commandMatch[1]), body.action, body.payload || {});
      sendJson(response, 200, { ok: true, result });
      return;
    }
    if (request.method === 'GET' || request.method === 'HEAD') {
      serveStatic(request, response, url.pathname);
      return;
    }
    sendJson(response, 404, { error: 'Not found' });
  } catch (error) {
    sendJson(response, 400, { error: error.message || 'Request failed', code: error.code, details: error.details });
  }
});

const webSocketServer = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
webSocketServer.on('error', (error) => console.error(`[hub-studio] WebSocket server error: ${error.stack || error}`));

server.on('upgrade', (request, socket, head) => {
  const port = server.address()?.port;
  const expectedHost = `127.0.0.1:${port}`;
  if (request.headers.host !== expectedHost || request.headers.origin !== `http://${expectedHost}` || request.url !== '/ws') {
    socket.destroy();
    return;
  }
  webSocketServer.handleUpgrade(request, socket, head, (webSocket) => webSocketServer.emit('connection', webSocket));
});

webSocketServer.on('connection', (socket) => {
  let authenticated = false;
  const authenticationTimeout = setTimeout(() => socket.close(4001, 'Authentication required'), 5000);
  // A receiver/network failure belongs to one browser, not the whole service.
  socket.on('error', (error) => {
    socket.recoverableDisconnect = true;
    console.warn(`[hub-studio] browser socket error: ${error.code || ''} ${error.message}`);
    socket.terminate();
  });
  // Every socket carries its own last-traffic stamp. A socket that stops
  // producing messages *and* stops answering pings is half-open (frozen tab,
  // suspended laptop, dropped Wi-Fi) and must not be able to pin the service
  // up: only a socket that is demonstrably still talking counts as a live page.
  socket.lastTrafficAt = Date.now();
  socket.on('pong', () => {
    socket.lastTrafficAt = Date.now();
  });
  socket.on('message', (raw) => {
    socket.lastTrafficAt = Date.now();
    if (authenticated) {
      // Background browsers can throttle JavaScript timers independently of the
      // protocol pongs, so visibility and heartbeats are not closure signals.
      try {
        const message = JSON.parse(raw.toString());
        if (message.type === 'visibility') socket.declaresHidden = Boolean(message.hidden);
        if (message.type === 'ping') sendToBrowser(socket, JSON.stringify({ type: 'service.pong' }));
      } catch {
        /* ignore malformed messages from an authenticated page */
      }
      return;
    }
    try {
      const message = JSON.parse(raw.toString());
      const supplied = String(message.token || '');
      if (message.type !== 'auth' || supplied.length !== token.length || !timingSafeEqual(Buffer.from(supplied), Buffer.from(token))) {
        socket.close(4003, 'Unauthorized');
        return;
      }
      if (message.clientId !== undefined && !browserSessions.touch(message.clientId)) {
        socket.close(4002, 'Invalid or closed page session');
        return;
      }
      socket.clientId = message.clientId;
      authenticated = true;
      clearTimeout(authenticationTimeout);
      socket.declaresHidden = false;
      everAuthenticated = true;
      everAuthenticatedAt = everAuthenticatedAt || Date.now();
      noteClientAlive();
      sockets.add(socket);
      console.log(`[hub-studio] browser authenticated: clients=${sockets.size}`);
      sendToBrowser(socket, JSON.stringify({ type: 'devices.snapshot', ...manager.snapshot() }));
    } catch {
      socket.close(4002, 'Invalid message');
    }
  });
  socket.on('close', (code, reason) => {
    clearTimeout(authenticationTimeout);
    if (!authenticated) return;
    sockets.delete(socket);
    const now = Date.now();
    const pageClosed = socket.pageClosed || (code === 1000 && reason.toString() === 'Page closed');
    if (pageClosed && socket.clientId) browserSessions.close(socket.clientId);
    const recovering = !pageClosed && (socket.recoverableDisconnect || ![1000, 1001, 1005].includes(code));
    if (sockets.size === 0) {
      lastSocketClosedAt = now;
      lastSocketCloseWasRecoverable = recovering;
    }
    console.log(`[hub-studio] browser disconnected: code=${code} recoverable=${Boolean(recovering)} hidden=${Boolean(socket.declaresHidden)} clients=${sockets.size}`);
  });
});

const MAX_SOCKET_BUFFER_BYTES = 1024 * 1024;
function sendToBrowser(socket, body, { telemetry = false } = {}) {
  if (socket.readyState !== 1) return;
  // A paused browser must not cause an unbounded telemetry queue in Node.
  if (socket.bufferedAmount + Buffer.byteLength(body) > MAX_SOCKET_BUFFER_BYTES) {
    if (telemetry) return;
    socket.recoverableDisconnect = true;
    console.warn('[hub-studio] browser socket send queue exceeded 1 MiB; reconnecting');
    socket.terminate();
    return;
  }
  socket.send(body, (error) => {
    if (!error) return;
    socket.recoverableDisconnect = true;
    console.warn(`[hub-studio] browser socket send failed: ${error.message}`);
    socket.terminate();
  });
}

let broadcastPending = false;
function broadcast(message, options) {
  const body = JSON.stringify(message);
  for (const socket of sockets) {
    sendToBrowser(socket, body, options);
  }
}

manager.on('changed', () => {
  if (broadcastPending) return;
  broadcastPending = true;
  setTimeout(() => {
    broadcastPending = false;
    broadcast({ type: 'devices.snapshot', ...manager.snapshot() });
  }, 500);
});
// Samples arrive tens of times per second, so they travel as their own small
// message instead of a full snapshot: the page can plot them straight into its
// sample buffers, and the snapshot stays reserved for structural changes.
manager.on('telemetry', (telemetry) => broadcast({ type: 'telemetry', ...telemetry }, { telemetry: true }));
manager.on('event', (event) => broadcast(event));
manager.on('error', (error) => broadcast({ type: 'service.error', message: error.message }));

// Listen before device discovery: the page only needs static assets plus the
// /api/health probe to paint, and /api/devices returns an empty snapshot until
// the first refresh lands. Starting the listener first cuts the visible
// "double-click to page" latency to the cost of binding a loopback socket.
await new Promise((resolveListen, reject) => {
  server.once('error', reject);
  server.listen(Number.isFinite(configuredPort) ? configuredPort : 0, '127.0.0.1', resolveListen);
});

const port = server.address().port;
const url = `http://127.0.0.1:${port}/#token=${token}`;
console.log(`HALOHUB Studio ready: ${url}`);
if (!noAutoOpen) openBrowser(url);

// Device discovery (USB enumeration + COM port association) continues after the
// listener is up. Until the first refresh completes, /api/devices reports an
// empty list and the UI shows "等待 HUB"; the WebSocket snapshot broadcast that
// follows startup fills it in without the page needing to reload.
let deviceStartPromise = null;
function startDevices() {
  if (!deviceStartPromise) {
    deviceStartPromise = manager.start().catch((error) => {
      broadcast({ type: 'service.error', message: error.message });
    });
  }
  return deviceStartPromise;
}
startDevices();

let everAuthenticated = false;
let everAuthenticatedAt = 0;
let clientHeartbeat = 0;
let lastPresenceAt = 0;
let lastSocketClosedAt = 0;
let lastSocketCloseWasRecoverable = false;
let idleWatchdog = null;
const inResumeGrace = createPauseGuard();

// The launcher is blocked on this process exiting, so closing the page has to
// release the port quickly. These windows are measured from the last moment we
// had proof a page was open, not from the last heartbeat, so a page whose socket
// has just closed still gets the grace it needs to reconnect.
const CLIENT_LIVENESS_MS = 10_000;     // tolerate several delayed HTTP heartbeats
const SOCKET_LIVENESS_MS = 30_000;    // allow browser/network pauses
const CLIENT_GRACE_MS = 1_000;         // extra slack after that, absorbing one late beat
// A closed socket is a much stronger signal than a missing heartbeat, but the page
// reconnects its socket after 1.2s, so give it enough room to do that.
const SOCKET_CLOSE_GRACE_MS = 2_000;

function noteClientAlive() {
  // A heartbeat (or a command) is itself proof that a page is open, so it may
  // arrive before the WebSocket upgrade and still has to arm the idle exit.
  everAuthenticated = true;
  everAuthenticatedAt = everAuthenticatedAt || Date.now();
  clientHeartbeat = Date.now();
  // A short session may open and close between watchdog ticks. Its authentication
  // or heartbeat already proves presence and must also arm the close countdown.
  lastPresenceAt = clientHeartbeat;
  lastSocketCloseWasRecoverable = false;
}

function startIdleWatchdog() {
  if (idleWatchdog) return;
  idleWatchdog = setInterval(() => {
    const now = Date.now();
    const recoveringFromPause = inResumeGrace(now);
    if (noBrowser || !everAuthenticated || activeFirmwareUploads > 0) return;

    // Sleep pauses both the browser and this interval. Give the browser time to
    // resume its heartbeat before treating the stale timestamps as a closed page.
    if (recoveringFromPause) {
      lastPresenceAt = now;
      for (const socket of sockets) {
        if (socket.readyState === 1) socket.ping();
      }
      return;
    }

    // Release half-open sockets and their send queues. A frozen page still keeps
    // its authenticated session so it can reconnect after an arbitrarily long nap.
    for (const socket of sockets) {
      if (socket.readyState !== 1) continue;
      if (now - socket.lastTrafficAt > SOCKET_LIVENESS_MS) {
        socket.recoverableDisconnect = true;
        console.warn(`[hub-studio] browser socket stopped responding for ${now - socket.lastTrafficAt}ms`);
        socket.terminate();
      } else socket.ping();
    }

    // Browser JavaScript may be suspended independently of this process. A pong
    // from an authenticated socket still proves the page has not closed, even if
    // its heartbeat timer or visibility notification has not resumed yet.
    const pageSocketOpen = [...sockets].some((socket) => socket.readyState === 1);
    const heartbeatFresh = clientHeartbeat > lastSocketClosedAt && now - clientHeartbeat <= CLIENT_LIVENESS_MS;
    if (pageSocketOpen || heartbeatFresh) {
      lastPresenceAt = now;
      return;
    }

    if (!lastPresenceAt) return;   // nobody ever opened the page: keep serving
    // Socket/heartbeat silence is not evidence that a page closed. In particular,
    // Windows and the browser need not pause or resume at the same time.
    if (browserSessions.size > 0 || lastSocketCloseWasRecoverable) return;
    const socketJustClosed = lastSocketClosedAt >= lastPresenceAt;
    const grace = socketJustClosed ? SOCKET_CLOSE_GRACE_MS : CLIENT_GRACE_MS;
    const absentSince = socketJustClosed ? lastSocketClosedAt : lastPresenceAt;
    if (now - absentSince >= grace) shutdown(socketJustClosed ? 'the page closed' : 'the page stopped heartbeating');
  }, 500);
  idleWatchdog.unref?.();
}

let shuttingDown = false;
async function shutdown(reason = 'requested') {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[hub-studio] shutting down: ${reason}`);
  clearInterval(idleWatchdog);
  for (const socket of sockets) {
    try {
      socket.terminate();
    } catch {
      /* ignore */
    }
  }
  sockets.clear();
  await new Promise((resolveClose) => {
    server.close(() => resolveClose());
    server.closeIdleConnections?.();
    setTimeout(resolveClose, 1000).unref?.();
  });
  webSocketServer.close();
  // Let an in-flight discovery finish so manager.stop() cannot race the poll timer.
  await deviceStartPromise;
  await manager.stop();
  process.exit(0);
}

startIdleWatchdog();

const diagnosticTimer = setInterval(() => {
  const memory = process.memoryUsage();
  const maxBuffered = Math.max(0, ...[...sockets].map((socket) => socket.bufferedAmount));
  console.log(`[hub-studio] runtime: uptime=${Math.round(process.uptime())}s clients=${sockets.size} rss=${Math.round(memory.rss / 1024 / 1024)}MiB heap=${Math.round(memory.heapUsed / 1024 / 1024)}MiB maxSocketBuffer=${maxBuffered}B`);
}, 60_000);
diagnosticTimer.unref();

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
if (process.send) {
  if (process.connected) process.once('disconnect', () => shutdown('MCP session closed'));
  else await shutdown('MCP session closed');
}
