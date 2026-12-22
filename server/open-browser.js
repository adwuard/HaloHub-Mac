import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

export function openBrowser(url, {
  platform = process.platform,
  env = process.env,
  exists = existsSync,
  spawnProcess = spawn,
  warn = (message) => console.warn(message)
} = {}) {
  let command;
  let args;
  if (platform === 'win32') {
    const candidates = [
      join(env['ProgramFiles(x86)'] || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(env.ProgramFiles || '', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(env.ProgramFiles || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
    ];
    const browser = candidates.find((candidate) => candidate && exists(candidate));
    command = browser || 'explorer.exe';
    args = browser ? ['--new-window', url] : [url];
  } else if (platform === 'linux') {
    if (!env.DISPLAY && !env.WAYLAND_DISPLAY) {
      warn('[hub-studio] No desktop display detected. Open the printed local URL in a browser.');
      return null;
    }
    command = 'xdg-open';
    args = [url];
  } else if (platform === 'darwin') {
    command = 'open';
    args = [url];
  } else return null;

  try {
    const child = spawnProcess(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.once('error', (error) => warn(`[hub-studio] Cannot open browser: ${error.message}. Open the printed local URL manually.`));
    child.once('exit', (code) => {
      if (code) warn(`[hub-studio] Browser opener exited with code ${code}. Open the printed local URL manually.`);
    });
    child.unref();
    return child;
  } catch (error) {
    warn(`[hub-studio] Cannot open browser: ${error.message}. Open the printed local URL manually.`);
    return null;
  }
}
