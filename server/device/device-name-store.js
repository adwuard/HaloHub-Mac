import { readFile, mkdir, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const defaultDeviceNamesPath = () => join(process.env.APPDATA || join(homedir(), '.config'), 'HALOHUB Studio', 'device-names.json');

export class DeviceNameStore {
  constructor(path = defaultDeviceNamesPath()) {
    this.path = path;
    this.names = Object.create(null);
    this.pendingWrite = Promise.resolve();
  }

  async load() {
    let raw;
    try {
      raw = await readFile(this.path, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') return;
      throw error;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('Invalid device names file');
    this.names = Object.assign(Object.create(null), Object.fromEntries(
      Object.entries(parsed).filter(([, name]) => typeof name === 'string' && name.length > 0)
    ));
  }

  get(deviceId) {
    return this.names[deviceId] || null;
  }

  async set(deviceId, name) {
    const write = async () => {
      const next = Object.assign(Object.create(null), this.names);
      if (name === null) delete next[deviceId];
      else next[deviceId] = name;
      await mkdir(dirname(this.path), { recursive: true });
      const temporary = `${this.path}.tmp`;
      await writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
      await rename(temporary, this.path);
      this.names = next;
    };
    const result = this.pendingWrite.then(write);
    this.pendingWrite = result.catch(() => {});
    return result;
  }
}
