export const DOWNLOAD_SIZE = 0x60000;
export const UPDATE_CHUNK_SIZE = 224;
const RBL_HEADER_SIZE = 96;

export function firmwareCrc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function validateFirmwarePackage(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length <= UPDATE_CHUNK_SIZE || bytes.length > DOWNLOAD_SIZE) {
    throw new Error(`RBL file must be between ${UPDATE_CHUNK_SIZE + 1} and ${DOWNLOAD_SIZE} bytes`);
  }
  if (bytes.toString('ascii', 0, 4) !== 'RBL\0') {
    throw new Error('File is not an RBL firmware package');
  }
  const target = bytes.toString('ascii', 12, 28).split('\0', 1)[0];
  if (target !== 'app') throw new Error(`RBL target must be app (received ${target || 'empty'})`);
  const packageSize = bytes.readUInt32LE(88);
  const rawSize = bytes.readUInt32LE(84);
  const algorithm = bytes.readUInt32LE(4);
  if (packageSize !== bytes.length - RBL_HEADER_SIZE || rawSize === 0 || rawSize > DOWNLOAD_SIZE - RBL_HEADER_SIZE) {
    throw new Error('RBL firmware size does not match the partition layout');
  }
  if ((algorithm & ~0x102) !== 0) throw new Error('RBL uses an unsupported OTA algorithm');
  if (firmwareCrc32(bytes.subarray(0, 92)) !== bytes.readUInt32LE(92) ||
      firmwareCrc32(bytes.subarray(RBL_HEADER_SIZE)) !== bytes.readUInt32LE(76)) {
    throw new Error('RBL checksum is invalid');
  }
  const versionBytes = bytes.subarray(28, 52);
  const terminator = versionBytes.indexOf(0);
  if (terminator < 1 || versionBytes.subarray(terminator + 1).some((byte) => byte !== 0)) {
    throw new Error('RBL firmware version is invalid');
  }
  const version = versionBytes.toString('ascii', 0, terminator);
  if (!/^[0-9A-Za-z.+-]+$/.test(version)) throw new Error('RBL firmware version is invalid');
  const protocolBytes = bytes.subarray(52, 76);
  let protocolVersion = null;
  if (protocolBytes.toString('ascii', 0, 3) === 'PV:') {
    const end = protocolBytes.indexOf(0);
    if (end < 4 || protocolBytes.subarray(end + 1).some((byte) => byte !== 0)) {
      throw new Error('RBL protocol version is invalid');
    }
    protocolVersion = protocolBytes.toString('ascii', 3, end);
    if (!/^[0-9A-Za-z.+-]+$/.test(protocolVersion)) throw new Error('RBL protocol version is invalid');
  }
  return { size: bytes.length, crc32: firmwareCrc32(bytes), version, protocolVersion };
}
