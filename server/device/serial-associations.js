import { execFile } from 'node:child_process';
import { readFile, realpath } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { SerialPort } from 'serialport';
import { SERIAL_ROUTES, USB_PRODUCT_IDS, USB_VENDOR_ID } from '../config.js';

const execFileAsync = promisify(execFile);
const vid = USB_VENDOR_ID.toString(16).padStart(4, '0').toUpperCase();
const pids = USB_PRODUCT_IDS.map((id) => id.toString(16).padStart(4, '0').toUpperCase());
const vidPidPattern = `VID_${vid}&PID_(?:${pids.join('|')})\\b`;

// Reading the parent device through Get-PnpDeviceProperty costs roughly 8 seconds
// per interface on a typical machine, which delays the whole service start-up.
// Reading the Enum registry hive instead resolves every port in under a second.
const registryScript = `
$ErrorActionPreference = 'SilentlyContinue'
$rows = New-Object System.Collections.ArrayList
foreach ($device in Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\USB') {
  $vidPid = $device.PSChildName
  if ($vidPid -notmatch '^${vidPidPattern}') { continue }
  foreach ($instance in Get-ChildItem $device.PSPath) {
    $props = Get-ItemProperty -Path $instance.PSPath
    [void]$rows.Add([PSCustomObject]@{
      instanceId = 'USB\\' + $vidPid + '\\' + $instance.PSChildName
      container  = [string]$props.ContainerID
    })
  }
}
$rows | ConvertTo-Json -Compress
`;

const fallbackScript = `
$items = Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue |
  Where-Object { $_.InstanceId -match '^USB\\\\${vidPidPattern}' -and $_.Class -eq 'Ports' }
$result = foreach ($item in $items) {
  $parent = Get-PnpDeviceProperty -InstanceId $item.InstanceId -KeyName 'DEVPKEY_Device_Parent' -ErrorAction SilentlyContinue
  [PSCustomObject]@{ instanceId = $item.InstanceId; parent = $parent.Data }
}
$result | ConvertTo-Json -Compress
`;

function toRows(parsed) {
  if (!parsed) return [];
  return Array.isArray(parsed) ? parsed : [parsed];
}

/**
 * Maps every hub COM interface instance id to its parent device serial number.
 *
 * The parent serial is what ties the four CDC interfaces (VCOM/UART3/UART4/UART6)
 * of one physical HUB together, so it has to be resolved before the UI can group
 * ports by device. Two sources are tried in order:
 *
 *   1. Container ID from the USB enum registry hive — groups a composite device
 *      and all of its interfaces under one GUID, and is fast enough to run inline.
 *   2. DEVPKEY_Device_Parent — authoritative but slow, so it is only a fallback.
 */
async function getWindowsParents() {
  if (process.platform !== 'win32') return new Map();
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', registryScript],
      { windowsHide: true, maxBuffer: 1024 * 1024 }
    );
    const map = new Map();
    if (!stdout.trim()) return map;
    for (const row of toRows(JSON.parse(stdout))) {
      const instanceId = String(row.instanceId || '').toUpperCase();
      const container = String(row.container || '').toUpperCase();
      if (!instanceId || !container) continue;
      // The parent hub carries the serial in its instance id; interfaces are
      // "USB\VID_..&PID_..&MI_xx\..." and share the parent's container.
      const serialMatch = instanceId.match(/^USB\\VID_[0-9A-F]{4}&PID_[0-9A-F]{4}\\(.+)$/);
      const entry = map.get(container) || { serial: undefined, instances: new Set() };
      entry.instances.add(instanceId);
      if (serialMatch) entry.serial = serialMatch[1];
      map.set(container, entry);
    }
    if (map.size) {
      const byInstance = new Map();
      for (const entry of map.values()) {
        if (!entry.serial) continue;
        for (const instanceId of entry.instances) byInstance.set(instanceId, entry.serial);
      }
      if (byInstance.size) return byInstance;
    }
  } catch {
    /* fall through to the slower property lookup */
  }
  return getWindowsParentsFallback();
}

async function getWindowsParentsFallback() {
  try {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', fallbackScript],
      { windowsHide: true, maxBuffer: 1024 * 1024 }
    );
    if (!stdout.trim()) return new Map();
    return new Map(toRows(JSON.parse(stdout)).map((row) => [
      String(row.instanceId).toUpperCase(),
      String(row.parent)
    ]));
  } catch {
    return new Map();
  }
}

// Linux exposes the CDC control interface in sysfs. ttyACM numbering depends on
// discovery order and cannot identify a route, especially with multiple HUBs.
// udev's by-id name is a fallback if the device disappears during the sysfs walk.
export async function readLinuxPortMetadata(port, {
  sysfsRoot = '/sys/class/tty',
  resolvePath = realpath,
  readAttribute = (path) => readFile(path, 'utf8')
} = {}) {
  let interfaceNumber = String(port.pnpId || '').match(/-if([0-9a-f]{2})(?:-port\d+)?$/i)?.[1]?.toUpperCase();
  let serial = port.serialNumber || undefined;
  const attribute = async (directory, name) => {
    try { return String(await readAttribute(join(directory, name))).trim(); }
    catch { return undefined; } // sysfs entries can vanish on unplug
  };
  try {
    let directory = await resolvePath(join(sysfsRoot, basename(port.path), 'device'));
    // Limit the walk even if a custom sysfs mount has an unusual parent layout.
    for (let depth = 0; depth < 16; depth += 1) {
      const value = await attribute(directory, 'bInterfaceNumber');
      if (value && /^[0-9a-f]{2}$/i.test(value)) interfaceNumber = value.toUpperCase();
      const [vendor, product] = await Promise.all([
        attribute(directory, 'idVendor'), attribute(directory, 'idProduct')
      ]);
      if (vendor?.toUpperCase() === vid && pids.includes(product?.toUpperCase())) {
        serial = await attribute(directory, 'serial') || serial;
        break;
      }
      const parent = dirname(directory);
      if (parent === directory) break;
      directory = parent;
    }
  } catch { /* retain udev metadata when sysfs is unavailable */ }
  return { interfaceNumber, serial };
}

// macOS exposes no pnpId through SerialPort.list(), and the /dev/cu.usbmodem*
// node hangs off the CDC data interface (odd number) whose communication
// interface (data - 1) is what SERIAL_ROUTES names. The ioreg interface subtree
// yields both the interface number and the callout device to open.
export async function readDarwinSerialInterfaces({
  ioreg = () => execFileAsync('ioreg', ['-r', '-c', 'IOUSBHostInterface', '-l', '-w', '0'], { maxBuffer: 4 * 1024 * 1024 })
} = {}) {
  const { stdout } = await ioreg();
  const byCallout = new Map();
  let current = null;
  const flush = () => {
    if (!current || current.interfaceNumber === undefined) return;
    const routeInterface = current.interfaceNumber % 2 === 1 ? current.interfaceNumber - 1 : current.interfaceNumber;
    const route = String(routeInterface).padStart(2, '0');
    for (const callout of current.callouts) byCallout.set(callout, route);
  };
  for (const line of String(stdout).split(/\r?\n/)) {
    if (line.startsWith('+-o ')) {
      flush();
      current = { interfaceNumber: undefined, callouts: [] };
      continue;
    }
    if (!current) continue;
    if (current.interfaceNumber === undefined) {
      const iface = line.match(/"bInterfaceNumber" = (\d+)/);
      if (iface) current.interfaceNumber = Number(iface[1]);
    }
    const callout = line.match(/"IOCalloutDevice" = "([^"]+)"/);
    if (callout) current.callouts.push(callout[1]);
  }
  flush();
  return byCallout;
}

export async function enumerateHubSerialPorts({
  platform = process.platform,
  listPorts = () => SerialPort.list(),
  windowsParents = getWindowsParents,
  linuxMetadata = readLinuxPortMetadata,
  darwinInterfaces = readDarwinSerialInterfaces
} = {}) {
  const [ports, parents] = await Promise.all([
    listPorts(), platform === 'win32' ? windowsParents() : new Map()
  ]);
  const hubPorts = ports
    .filter((port) => String(port.vendorId).toUpperCase() === vid && pids.includes(String(port.productId).toUpperCase()));
  const darwinRoutes = platform === 'darwin' && hubPorts.length
    ? await darwinInterfaces().catch(() => new Map())
    : new Map();
  const mapped = await Promise.all(hubPorts
    .map(async (port) => {
      const pnpId = String(port.pnpId || '').toUpperCase();
      const interfaceMatch = pnpId.match(/&MI_([0-9A-F]{2})/);
      const parent = parents.get(pnpId) || '';
      // The registry source yields a bare serial; the fallback yields a full
      // device path, so strip it down to the final path segment either way.
      const serialMatch = parent.match(/\\([^\\]+)$/) || parent.match(/^([^\\]+)$/);
      let metadata;
      let path = port.path;
      if (platform === 'linux') metadata = await linuxMetadata(port);
      else if (platform === 'darwin') {
        const callout = String(port.path || '').replace(/^\/dev\/tty\./, '/dev/cu.');
        const route = darwinRoutes.get(callout);
        if (route) path = callout;
        metadata = { interfaceNumber: route, serial: port.serialNumber };
      } else metadata = { interfaceNumber: interfaceMatch?.[1], serial: serialMatch?.[1] };
      return {
        path,
        friendlyName: port.friendlyName || path,
        route: SERIAL_ROUTES[metadata.interfaceNumber],
        serial: metadata.serial,
        locationId: port.locationId,
        pnpId: port.pnpId
      };
    }));
  return mapped.filter((port) => port.route);
}
