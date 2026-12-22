import { join } from 'node:path';
import { resolveExecutable } from './resolve-executable.mjs';

/** Find an installed Chromium browser without assuming a drive or user folder. */
export function resolveBrowserExecutable(options = {}) {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const executableOptions = {
    platform,
    path: env.PATH ?? env.Path ?? '',
    pathExt: env.PATHEXT,
    cwd: options.cwd
  };

  if (env.HUB_STUDIO_EDGE_PATH) {
    const explicit = resolveExecutable(env.HUB_STUDIO_EDGE_PATH, executableOptions);
    if (!explicit) {
      throw new Error(`HUB_STUDIO_EDGE_PATH does not name an available browser: ${env.HUB_STUDIO_EDGE_PATH}`);
    }
    return explicit;
  }

  const candidates = [];
  if (platform === 'win32') {
    const directories = [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean);
    for (const directory of directories) {
      candidates.push(join(directory, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    }
    for (const directory of directories) {
      candidates.push(join(directory, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    }
  } else if (platform === 'darwin') {
    const directories = ['/Applications', ...(env.HOME ? [join(env.HOME, 'Applications')] : [])];
    for (const directory of directories) {
      candidates.push(
        join(directory, 'Microsoft Edge.app', 'Contents', 'MacOS', 'Microsoft Edge'),
        join(directory, 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
        join(directory, 'Chromium.app', 'Contents', 'MacOS', 'Chromium')
      );
    }
  }

  candidates.push('msedge', 'microsoft-edge', 'microsoft-edge-stable', 'chrome', 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser');
  for (const candidate of candidates) {
    const executable = resolveExecutable(candidate, executableOptions);
    if (executable) return executable;
  }
  throw new Error('No Chromium browser was found; install Edge/Chrome/Chromium or set HUB_STUDIO_EDGE_PATH to its executable');
}
