import { spawn } from 'node:child_process';

export function openDirectory(directory, { platform = process.platform, spawnProcess = spawn, windowsLauncher } = {}) {
  if (platform === 'win32' && windowsLauncher) {
    return new Promise((resolveOpen, reject) => {
      // This is a GUI executable without a console. Do not pass SW_HIDE to it:
      // the folder window it creates must be shown to the interactive user.
      const child = spawnProcess(windowsLauncher, ['--open-firmware-folder'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: false });
      let output = '';
      child.stdout.on('data', chunk => { output = (output + chunk).slice(-4096); });
      const timeout = setTimeout(() => {
        child.kill();
        reject(Object.assign(new Error('Windows did not display the firmware folder within 10 seconds'), { code: 'FIRMWARE_FOLDER_NOT_VISIBLE' }));
      }, 10_000);
      child.once('error', error => { clearTimeout(timeout); reject(error); });
      child.once('close', (code, signal) => {
        clearTimeout(timeout);
        let result;
        try { result = JSON.parse(output.trim()); } catch {}
        if (code === 0 && result?.windowVisible === true && result.windowForeground === true && result.windowHandle) resolveOpen(result);
        else if (result?.windowVisible === true && result.windowHandle) reject(Object.assign(new Error('Windows opened the firmware folder but did not bring it to the foreground'), { code: 'FIRMWARE_FOLDER_NOT_FOREGROUND' }));
        else if (code === 0 || code === 1460) reject(Object.assign(new Error('Windows did not confirm a visible firmware folder window'), { code: 'FIRMWARE_FOLDER_NOT_VISIBLE' }));
        else reject(new Error(`Windows could not open the firmware folder (${signal || code})`));
      });
    });
  }
  const command = platform === 'win32' ? 'explorer.exe' : platform === 'darwin' ? 'open' : 'xdg-open';
  return new Promise((resolveOpen, reject) => {
    // Pass the fixed directory as one argument, including when it contains spaces.
    const child = spawnProcess(command, [directory], { detached: true, stdio: 'ignore', windowsHide: platform !== 'win32' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolveOpen();
    });
  });
}
