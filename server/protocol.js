import protobuf from 'protobufjs';
import { PROTO_DESCRIPTOR_BASE64 } from '../shared/board-control-schema.js';

// shared/board_control.proto is the source of truth for the wire format, but the
// packaged application must not ship the .proto file itself: scripts/embed-proto.mjs
// compiles it into the generated module imported above.
const descriptor = JSON.parse(Buffer.from(PROTO_DESCRIPTOR_BASE64, 'base64').toString('utf8'));
const root = protobuf.Root.fromJSON(descriptor);
const Packet = root.lookupType('boardlink.Packet');

const statusNames = [
  'OK',
  'Invalid request',
  'Transfer failed',
  'Timeout',
  'Unsupported'
];

export function encodePacket(sequence, bodyName, body) {
  const value = Packet.create({
    sequence,
    [bodyName]: body
  });
  const validationError = Packet.verify(value);
  if (validationError) {
    throw new Error(`Invalid ${bodyName}: ${validationError}`);
  }
  return Packet.encode(value).finish();
}

export function decodePacket(bytes, expectedSequence, expectedBodyName) {
  let decoded;
  try {
    decoded = Packet.toObject(Packet.decode(bytes), {
      arrays: true,
      bytes: Array,
      defaults: true,
      enums: Number,
      longs: Number,
      oneofs: true
    });
  } catch (error) {
    throw new Error(`Invalid protobuf response: ${error.message}`);
  }

  if (decoded.sequence !== expectedSequence) {
    throw new Error(`Response sequence mismatch: ${decoded.sequence} != ${expectedSequence}`);
  }
  if (decoded.status !== 0) {
    throw Object.assign(new Error(statusNames[decoded.status] || `Device status ${decoded.status}`), {
      code: 'DEVICE_STATUS', deviceStatus: decoded.status
    });
  }
  if (!decoded[expectedBodyName]) {
    throw new Error(`Response body ${expectedBodyName} is missing`);
  }
  return decoded[expectedBodyName];
}

