import { lstat, mkdir, readdir, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { DOWNLOAD_SIZE, validateFirmwarePackage } from './firmware-package.js';

const migrationPromises = new Map();

function libraryFilePath(projectRoot, id) {
  if (typeof id !== 'string') throw new Error('Invalid firmware library file');
  if (!id || id === '.' || id === '..' ||
      !/\.rbl$/i.test(id) || Buffer.byteLength(id, 'utf8') > 255 ||
      /[/\\:<>"|?*\x00-\x1f]/.test(id) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])\./i.test(id)) {
    throw new Error('Invalid firmware library file');
  }
  return join(projectRoot, 'firmware', id);
}

async function regularDirectory(path) {
  try {
    const entry = await lstat(path);
    return entry.isDirectory() && !entry.isSymbolicLink();
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function numberedFilename(filename, number) {
  if (!number) return filename;
  const extension = extname(filename);
  const suffix = `_(${number})${extension}`;
  const stem = [...filename.slice(0, -extension.length)];
  // Keep numbered names within the same UTF-8 filename limit as uploads.
  while (Buffer.byteLength(stem.join('') + suffix, 'utf8') > 255) stem.pop();
  return stem.join('') + suffix;
}

async function writeBackup(projectRoot, bytes, filename, reuseExisting) {
  for (let number = 0; ; number += 1) {
    const savedName = numberedFilename(filename, number);
    const path = libraryFilePath(projectRoot, savedName);
    try {
      // Exclusive creation also prevents simultaneous uploads from overwriting.
      await writeFile(path, bytes, { flag: 'wx' });
      return savedName;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (!reuseExisting) continue;
      try {
        const existing = await lstat(path);
        if (existing.isFile() && !existing.isSymbolicLink() && existing.size === bytes.length && (await readFile(path)).equals(bytes)) {
          return savedName;
        }
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        number -= 1; // Retry this name if it disappeared after exclusive creation.
      }
    }
  }
}

export async function ensureFirmwareLibraryDirectory(projectRoot) {
  const directory = join(projectRoot, 'firmware');
  await mkdir(directory, { recursive: true });
  if (!await regularDirectory(directory)) throw new Error('Firmware library directory is unavailable');
  await migrateLegacyFirmwareBackups(projectRoot);
  return directory;
}

export function migrateLegacyFirmwareBackups(projectRoot) {
  if (migrationPromises.has(projectRoot)) return migrationPromises.get(projectRoot);
  const migration = moveLegacyFirmwareBackups(projectRoot).finally(() => migrationPromises.delete(projectRoot));
  migrationPromises.set(projectRoot, migration);
  return migration;
}

async function moveLegacyFirmwareBackups(projectRoot) {
  const root = join(projectRoot, 'firmware');
  const legacy = join(root, 'uploads');
  if (!await regularDirectory(legacy)) return;
  for (const entry of await readdir(legacy, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.rbl$/i.test(entry.name)) continue;
    const source = join(legacy, entry.name);
    let sourceEntry;
    try {
      sourceEntry = await lstat(source);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    if (!sourceEntry.isFile()) continue;
    try {
      await writeBackup(projectRoot, await readFile(source), entry.name, true);
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    try {
      await unlink(source);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  try {
    await rmdir(legacy);
  } catch (error) {
    if (error.code !== 'ENOTEMPTY' && error.code !== 'EEXIST' && error.code !== 'ENOENT') throw error;
  }
}

export async function readFirmwareLibraryFile(projectRoot, id) {
  const path = libraryFilePath(projectRoot, id);
  const root = join(projectRoot, 'firmware');
  if (!await regularDirectory(root)) {
    throw new Error('Firmware library directory is unavailable');
  }
  const entry = await lstat(path);
  if (!entry.isFile() || entry.isSymbolicLink() || entry.size > DOWNLOAD_SIZE) {
    throw new Error('Firmware library file is unavailable');
  }
  const bytes = await readFile(path);
  validateFirmwarePackage(bytes);
  return bytes;
}

export async function listFirmwareLibrary(projectRoot) {
  await migrateLegacyFirmwareBackups(projectRoot);
  const root = join(projectRoot, 'firmware');
  const files = [];
  if (await regularDirectory(root)) {
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.rbl$/i.test(entry.name)) continue;
      const id = entry.name;
      const path = join(root, entry.name);
      let bytes;
      try {
        const stat = await lstat(path);
        if (!stat.isFile() || stat.size > DOWNLOAD_SIZE) continue;
        bytes = await readFile(path);
      } catch (error) {
        if (error.code === 'ENOENT') continue;
        throw error;
      }
      try {
        const firmware = validateFirmwarePackage(bytes);
        files.push({ id, name: entry.name, version: firmware.version, protocolVersion: firmware.protocolVersion, size: firmware.size });
      } catch { /* Invalid packages are not offered for upgrade. */ }
    }
  }
  return files.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }) || a.id.localeCompare(b.id));
}

export async function saveFirmwareBackup(projectRoot, bytes, filename, { reuseExisting = false } = {}) {
  const firmware = validateFirmwarePackage(bytes);
  libraryFilePath(projectRoot, filename);
  await ensureFirmwareLibraryDirectory(projectRoot);
  const savedName = await writeBackup(projectRoot, bytes, filename, reuseExisting);
  return { ...firmware, filename: savedName, backupPath: `firmware/${savedName}` };
}
