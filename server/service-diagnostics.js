import { appendFileSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { format } from 'node:util';

const MAX_LOG_BYTES = 2 * 1024 * 1024;
const MAX_LOG_FILES = 10;

export function redactSessionToken(message) {
  return String(message).replace(/(#token=|Bearer\s+)[^\s"&]+/gi, '$1[redacted]');
}

// Logging must not stop hardware control if the directory is unavailable. Each
// process owns its files so an independent dev service does not rotate EXE logs.
export function createDiagnosticWriter(directory, { maxBytes = MAX_LOG_BYTES } = {}) {
  const path = join(directory, `service-${process.pid}.log`);
  let size = 0;
  let available = false;
  try {
    mkdirSync(directory, { recursive: true });
    const logs = readdirSync(directory)
      .filter((name) => /^service-\d+\.log(?:\.1)?$/.test(name))
      .map((name) => ({ path: join(directory, name), at: statSync(join(directory, name)).mtimeMs }))
      .sort((a, b) => b.at - a.at);
    for (const log of logs.slice(MAX_LOG_FILES - 2)) unlinkSync(log.path);
    try { size = statSync(path).size; } catch { /* first start */ }
    available = true;
  } catch { /* an unwritable log path must not block startup */ }

  const write = (level, message) => {
    if (!available) return;
    try {
      const line = `${new Date().toISOString()} [${process.pid}] ${level} ${redactSessionToken(message).slice(0, 32_768)}\n`;
      const bytes = Buffer.byteLength(line);
      if (size + bytes > maxBytes && size > 0) {
        try { unlinkSync(`${path}.1`); } catch (error) { if (error.code !== 'ENOENT') throw error; }
        renameSync(path, `${path}.1`);
        size = 0;
      }
      appendFileSync(path, line, 'utf8');
      size += bytes;
    } catch { available = false; }
  };
  return { path, write };
}

export function installServiceDiagnostics() {
  const directory = process.env.HUB_STUDIO_LOG_DIR || join(
    process.env.LOCALAPPDATA || process.env.APPDATA || tmpdir(), 'HALOHUB Studio', 'logs'
  );
  const logger = createDiagnosticWriter(directory);
  for (const level of ['log', 'warn', 'error']) {
    const original = console[level].bind(console);
    console[level] = (...args) => {
      logger.write(level.toUpperCase(), format(...args));
      original(...args);
    };
  }
  // Observe fatal errors without swallowing them or continuing in a damaged state.
  process.on('uncaughtExceptionMonitor', (error, origin) => {
    logger.write('FATAL', `${origin}: ${error.stack || error}`);
  });
  process.on('exit', (code) => logger.write('EXIT', `code=${code} uptime=${Math.round(process.uptime())}s`));
  console.log(`[hub-studio] diagnostic log: ${logger.path}`);
  return logger;
}
