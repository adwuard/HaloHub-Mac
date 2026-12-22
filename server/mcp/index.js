import { readFile } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import app from '../../package.json' with { type: 'json' };
import { registerBrowserTools, StudioBrowser } from './browser-tools.js';
import { physicalDevice, physicalPorts, registerHardwareTools, usbPort } from './hardware-tools.js';
import { registerSerialTools } from './serial-tools.js';
import { registerStudioTools } from './studio-tools.js';
import { StudioSession } from './studio.js';

const studio = new StudioSession();
const browser = new StudioBrowser(studio);
const deviceId = z.string().min(1).describe('Device id returned by hub_list');
const skillDirectory = new URL('../../.dsh/skills/halohub-embedded-debug/', import.meta.url);
const skillOverview = await readFile(new URL('SKILL.md', skillDirectory), 'utf8');

const session = serveStdio(() => {
  const server = new McpServer({ name: 'halohub-studio', version: app.version }, {
    instructions: `Use the following HaloHub skill for device debugging. For a linked references/<section>.md file, call hub_read_skill with that section.\n\n${skillOverview}`
  });
  const tool = (name, description, schema, run, readOnlyHint = false) => {
    server.registerTool(name, { description, inputSchema: z.object(schema), annotations: { readOnlyHint } }, async (args, context) => {
      const { image, ...data } = await run(args, context);
      const content = [{ type: 'text', text: JSON.stringify(data) }];
      if (image) content.push(image);
      return { content, structuredContent: data };
    });
  };

  tool('hub_read_skill', 'Read the HaloHub embedded debugging skill or one of its hardware and Studio reference guides. No device connection is needed.', {
    section: z.enum(['overview', 'power-gpio', 'i2c', 'serial-firmware', 'browser']).default('overview')
  }, async ({ section }) => ({
    section,
    markdown: section === 'overview' ? skillOverview : await readFile(new URL(`references/${section}.md`, skillDirectory), 'utf8')
  }), true);

  tool('hub_list', 'List HaloHub devices and their connection states. Use hub_read_skill for the device debugging workflow.', {}, async () => {
    const { devices } = await studio.list();
    return { devices: devices.map(physicalDevice) };
  }, true);
  tool('hub_status', 'Get the latest Studio snapshot for a HaloHub device.', { deviceId },
    async args => physicalDevice(await studio.status(args.deviceId)), true);
  tool('hub_connect', 'Connect Studio to a discovered HaloHub before controlling it.', { deviceId },
    async args => physicalDevice(await studio.command(args.deviceId, 'device.connect')));
  tool('hub_disconnect', 'Disconnect Studio from the HaloHub and close its open serial routes.', { deviceId },
    async ({ deviceId }) => physicalDevice(await studio.disconnect(deviceId)));
  tool('hub_refresh', 'Read power and GPIO state from the connected HaloHub and return the refreshed snapshot.', { deviceId },
    async ({ deviceId }) => physicalDevice(await studio.command(deviceId, 'refresh')), true);
  tool('hub_rename', 'Save a device alias. Use null to restore its default name.', {
    deviceId, name: z.string().nullable().describe('1–40 characters, or null to clear the alias')
  }, ({ deviceId, name }) => studio.request(`/api/devices/${encodeURIComponent(deviceId)}/name`, {
    method: 'PUT', body: { name }
  }));
  tool('hub_set_port_power', 'Switch power on one physical downstream USB-A port.', {
    deviceId, port: usbPort, enabled: z.boolean()
  }, async ({ deviceId, port, enabled }) => {
    const ports = await studio.command(deviceId, 'ports.set', { port: port - 2, enabled });
    return { ports: physicalPorts(ports) };
  });

  registerHardwareTools(tool, studio, deviceId);
  registerSerialTools(tool, studio, deviceId);
  registerStudioTools(tool, studio, deviceId);
  registerBrowserTools(tool, browser);

  return server;
}, { onerror: error => console.error(`[studio-mcp] ${error.message}`) });

async function close() {
  await session.close();
  await browser.close();
  await studio.close();
}

process.stdin.once('end', close);
process.once('SIGINT', close);
process.once('SIGTERM', close);
