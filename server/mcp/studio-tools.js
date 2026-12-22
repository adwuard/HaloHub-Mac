import { readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { z } from 'zod';
import { languages } from '../../shared/i18n-config.js';

const firmwareId = z.string().min(1).describe('Firmware library ID returned by firmware_list or firmware_inspect');
const firmwareFile = id => `/api/firmware/library/file?id=${encodeURIComponent(id)}`;
const serialCommand = z.object({
  name: z.string().max(40),
  content: z.string().min(1).describe('Text or whitespace-separated two-digit HEX bytes, up to 4096 bytes when sent'),
  format: z.enum(['text', 'hex']),
  ending: z.enum(['LF', 'CRLF', 'CR', 'NONE'])
});

export function registerStudioTools(tool, studio, deviceId) {
  tool('studio_info', 'Get the Studio version and Git revision.', {},
    () => studio.request('/api/app-info'), true);

  tool('studio_get_preferences', 'Get the saved Studio language, theme and serial command presets.', {},
    () => studio.request('/api/preferences'), true);

  tool('studio_set_preferences', 'Change one or more Studio preferences. Providing serialCommands replaces the entire list.', {
    language: z.enum(languages.map(language => language.code)).optional(),
    theme: z.enum(['light', 'dark']).optional(),
    serialCommands: z.array(serialCommand).max(30).optional()
  }, preferences => studio.request('/api/preferences', {
    method: 'PUT', body: preferences
  }));

  tool('firmware_list', 'List validated RBL packages in the local Studio firmware library.', {},
    () => studio.request('/api/firmware/library'), true);

  tool('firmware_open_folder', 'Open the local Studio firmware library in the system file manager.', {},
    () => studio.request('/api/firmware/library/open', { method: 'POST' }));

  tool('firmware_inspect', 'Validate a local .rbl package, save it to the Studio firmware library and return its ID and version.', {
    path: z.string().regex(/\.rbl$/i).describe('Absolute path or path relative to the MCP process working directory')
  }, async ({ path }, { mcpReq: { signal } }) => {
    const bytes = await readFile(path, { signal });
    const result = await studio.request('/api/firmware/inspect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Firmware-Filename': encodeURIComponent(basename(path)),
        'X-Firmware-Reuse-Existing': '1'
      },
      body: bytes,
      signal
    });
    return { ...result, firmwareId: result.filename };
  });

  tool('firmware_update', 'Update the connected HaloHub with a validated firmware library package. The device reboots during this operation.', {
    deviceId, firmwareId
  }, async ({ deviceId, firmwareId }, { mcpReq: { signal } }) => {
    const bytes = await studio.request(firmwareFile(firmwareId), { signal });
    return studio.uploadFirmware(deviceId, bytes, firmwareId, signal);
  });

  tool('firmware_progress', 'Get the latest firmware transfer and reconnect events observed by this MCP session.', {
    deviceId
  }, ({ deviceId }) => studio.firmwareProgress(deviceId), true);

  tool('firmware_export', 'Copy a validated firmware library package to a new file on this machine. Existing files are preserved.', {
    firmwareId,
    path: z.string().min(1).describe('Absolute output file path or path relative to the MCP process working directory')
  }, async ({ firmwareId, path }, { mcpReq: { signal } }) => {
    const bytes = await studio.request(firmwareFile(firmwareId), { signal });
    const outputPath = resolve(path);
    await writeFile(outputPath, bytes, { flag: 'wx', signal });
    return { firmwareId, path: outputPath, size: bytes.length };
  });
}
