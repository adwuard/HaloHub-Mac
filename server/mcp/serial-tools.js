import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { SERIAL_ROUTES } from '../config.js';

const writeLimit = 4096;
const fileLimit = 16 * 1024 * 1024;
// The interpreter needs room for the newline and closing marker.
const pikaScriptLimit = 10 * 1024 - 2;
const localPath = z.string().min(1).describe('Absolute path or path relative to the MCP process working directory');

export function registerSerialTools(tool, studio, deviceId) {
  const serial = { deviceId, route: z.enum(Object.values(SERIAL_ROUTES)) };

  tool('serial_open', 'Open the HaloHub console (VCOM) or a target UART in this session. Defaults to 115200 baud, 8N1.', {
    ...serial,
    baudRate: z.number().int().min(300).max(3_000_000).default(115200),
    dataBits: z.number().int().min(5).max(8).optional(),
    stopBits: z.literal([1, 2]).optional(),
    parity: z.enum(['none', 'odd', 'even']).optional()
  }, ({ deviceId, route, ...settings }) => studio.openSerial(deviceId, route, settings));

  tool('serial_write', 'Send UTF-8 text or a byte array. Supply exactly one of text and data. Include any required line ending in text.', {
    ...serial,
    text: z.string().min(1).refine(text => Buffer.byteLength(text) <= writeLimit, 'Send up to 4096 UTF-8 bytes').optional(),
    data: z.array(z.number().int().min(0).max(255)).min(1).max(writeLimit).optional()
  }, ({ deviceId, route, text, data }) => {
    if ((text === undefined) === (data === undefined)) throw new Error('Provide exactly one of text and data');
    return studio.writeSerial(deviceId, route, text === undefined ? Buffer.from(data) : Buffer.from(text));
  });

  tool('serial_read', 'Consume buffered serial output. Return UTF-8 text and the original bytes as base64.', {
    ...serial,
    maxBytes: z.number().int().min(1).max(writeLimit).default(writeLimit),
    waitMs: z.number().int().min(0).max(5000).default(1000)
  }, ({ deviceId, route, maxBytes, waitMs }) => studio.readSerial(deviceId, route, maxBytes, waitMs));

  tool('serial_close', 'Close the serial route opened in this MCP session.', serial,
    ({ deviceId, route }) => studio.closeSerial(deviceId, route));

  tool('serial_send_file', 'Send a local file verbatim over an open serial route. Files must be 1 byte to 16 MiB.', {
    ...serial, path: localPath
  }, async ({ deviceId, route, path }, { mcpReq: { signal } }) => {
    const { size } = await stat(path);
    if (size < 1 || size > fileLimit) throw new Error('Serial file must be between 1 byte and 16 MiB');
    let written = 0;
    for await (const bytes of createReadStream(path, { highWaterMark: writeLimit, end: size - 1, signal })) {
      signal.throwIfAborted();
      const part = await studio.writeSerial(deviceId, route, bytes);
      written += part.written;
    }
    return { written, size };
  });

  tool('serial_run_pika', 'Upload and run a local UTF-8 PikaPython script on an open VCOM. Use serial_read to check script output and completion.', {
    deviceId, path: localPath
  }, async ({ deviceId, path }, { mcpReq: { signal } }) => {
    const route = 'VCOM';
    let source = (await readFile(path, { encoding: 'utf8', signal })).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (source.startsWith('#!')) source = source.replace(/^#![^\n]*(?:\n|$)/, '');
    if (!source.length) throw new Error('PikaPython script is empty');
    if (Buffer.byteLength(source) > pikaScriptLimit) throw new Error(`PikaPython script exceeds ${pikaScriptLimit} UTF-8 bytes`);
    if (source.includes('#!')) throw new Error('PikaPython script contains the reserved #! protocol marker');
    const payload = Buffer.from(`#!\n${source}\n#!pika`);

    const previous = await studio.readSerial(deviceId, route, 64 * 1024, 0);
    if (previous.error) throw new Error(previous.error);
    const received = [Buffer.from(previous.dataBase64, 'base64')];
    let droppedBytes = previous.droppedBytes;
    const requestPrompt = async (request) => {
      signal.throwIfAborted();
      await studio.writeSerial(deviceId, route, Buffer.from(request));
      const deadline = Date.now() + 4000;
      let recent = '';
      for (let remaining = 4000; remaining > 0; remaining = deadline - Date.now()) {
        signal.throwIfAborted();
        const result = await studio.readSerial(deviceId, route, writeLimit, Math.min(remaining, 1000));
        if (result.error) throw new Error(result.error);
        received.push(Buffer.from(result.dataBase64, 'base64'));
        droppedBytes += result.droppedBytes;
        recent = (recent + result.text).slice(-writeLimit);
        const prompt = recent.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').match(/(?:>>> |vcom> )$/)?.[0];
        if (prompt) return prompt;
      }
      throw new Error('No VCOM or PikaPython prompt received');
    };

    let prompt = await requestPrompt('\r');
    if (prompt === 'vcom> ') prompt = await requestPrompt('pika\r');
    if (prompt !== '>>> ') throw new Error('Could not enter PikaPython');
    for (let offset = 0; offset < payload.length; offset += 64) {
      signal.throwIfAborted();
      await studio.writeSerial(deviceId, route, payload.subarray(offset, offset + 64));
      await delay(12, undefined, { signal });
    }
    const promptOutput = Buffer.concat(received);
    return { written: payload.length, text: promptOutput.toString('utf8'), dataBase64: promptOutput.toString('base64'), droppedBytes };
  });
}
