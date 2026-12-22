import { readFile, mkdir, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { defaultLanguage, isSupportedLanguage } from '../shared/i18n-config.js';

const isSupportedTheme = theme => theme === 'light' || theme === 'dark';

function serialCommands(value) {
  const invalid = () => { throw new Error('Invalid serial commands'); };
  if (!Array.isArray(value) || value.length > 30) invalid();
  return Array.from(value, command => {
    if (!command || typeof command !== 'object' || Array.isArray(command)
      || Object.keys(command).some(key => !['name', 'content', 'format', 'ending'].includes(key))
      || typeof command.name !== 'string' || command.name.length > 40
      || typeof command.content !== 'string' || !command.content.length
      || !['text', 'hex'].includes(command.format)
      || !['LF', 'CRLF', 'CR', 'NONE'].includes(command.ending)) invalid();
    if (command.format === 'hex') {
      const tokens = command.content.trim().split(/\s+/);
      if (tokens.length > 4096 || tokens.some(token => !/^[0-9a-f]{2}$/i.test(token))) invalid();
    } else {
      const suffix = /[\r\n]$/.test(command.content) ? '' : { LF: '\n', CRLF: '\r\n', CR: '\r', NONE: '' }[command.ending];
      if (Buffer.byteLength(command.content + suffix, 'utf8') > 4096) invalid();
    }
    return { name: command.name, content: command.content, format: command.format, ending: command.ending };
  });
}

export const defaultPreferencesPath = () => process.env.HUB_STUDIO_SETTINGS_PATH
  || join(process.env.APPDATA || join(homedir(), '.config'), 'HALOHUB Studio', 'preferences.json');

export class PreferencesStore {
  constructor(path = defaultPreferencesPath()) {
    this.path = path;
    this.value = { language: defaultLanguage, theme: 'light' };
    this.pendingWrite = Promise.resolve();
  }

  async load() {
    try {
      const value = JSON.parse(await readFile(this.path, 'utf8'));
      this.value = {
        language: isSupportedLanguage(value?.language) ? value.language : defaultLanguage,
        theme: isSupportedTheme(value?.theme) ? value.theme : 'light'
      };
      if (value && Object.hasOwn(value, 'serialCommands')) {
        // A corrupt command list must not discard otherwise valid preferences.
        try { this.value.serialCommands = serialCommands(value.serialCommands); } catch {}
      }
    } catch (error) {
      if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error;
    }
  }

  get() { return structuredClone(this.value); }

  setLanguage(language) { return this.set({ language }); }

  setTheme(theme) { return this.set({ theme }); }

  async set(patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)
      || Object.keys(patch).length === 0 || Object.keys(patch).some(key => !['language', 'theme', 'serialCommands'].includes(key))) {
      throw new Error('Invalid preferences');
    }
    if ('language' in patch && !isSupportedLanguage(patch.language)) throw new Error('Unsupported language');
    if ('theme' in patch && !isSupportedTheme(patch.theme)) throw new Error('Unsupported theme');
    // Capture caller values before queueing, then merge inside the queue so a
    // language save and a theme save cannot overwrite each other's changes.
    const changes = { ...patch };
    if ('serialCommands' in patch) changes.serialCommands = serialCommands(patch.serialCommands);
    const write = async () => {
      const next = { ...this.value, ...changes };
      await mkdir(dirname(this.path), { recursive: true });
      const temporary = `${this.path}.tmp`;
      await writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
      await rename(temporary, this.path);
      this.value = next;
      return this.get();
    };
    const result = this.pendingWrite.then(write);
    this.pendingWrite = result.catch(() => {});
    return result;
  }
}
