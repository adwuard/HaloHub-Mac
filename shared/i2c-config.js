(function installI2cConfig(root) {
  'use strict';

  const MAX_FILE_BYTES = 262144;
  const MASTER = 'i2c-master-batch';
  const SLAVE = 'i2c-slave-mapping';
  const TYPES = [MASTER, SLAVE];
  const FIXED_LENGTHS = Object.freeze({ '8-bit': 1, '16-bit': 2, '32-bit': 4 });
  const DATA_TYPES = ['none', '8-bit', '16-bit', '32-bit', 'custom'];

  function fail(code, params = {}) {
    const error = new Error(code);
    error.code = code;
    error.params = params;
    throw error;
  }

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function address(value, width, row) {
    if (typeof value !== 'string' || !/^(?:0x)?[0-9a-f]{1,8}$/i.test(value.trim())) {
      fail('address', { row, field: 'address' });
    }
    const number = Number.parseInt(value.trim().replace(/^0x/i, ''), 16);
    const max = width === 0 ? 0 : 2 ** (width * 8) - 1;
    if (number > max) fail('range', { row, field: 'address', min: 0, limit: max });
    return { number, hex: number.toString(16).toUpperCase().padStart(2, '0') };
  }

  function bytes(value, row, field) {
    if (typeof value !== 'string') fail('hex', { row, field });
    const text = value.trim();
    if (!text) return { length: 0, hex: '' };
    if (!/^[0-9a-f]{2}(?:\s+[0-9a-f]{2})*$/i.test(text)) fail('hex', { row, field });
    const tokens = text.split(/\s+/);
    if (tokens.length > 240) fail('hex', { row, field, limit: 240 });
    return { length: tokens.length, hex: tokens.join(' ').toUpperCase() };
  }

  function length(value, row) {
    if (!Number.isInteger(value) || value < 1 || value > 240) {
      fail('length', { row, field: 'length', min: 1, limit: 240 });
    }
    return value;
  }

  function masterRows(rows, width) {
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 16) {
      fail('count', { field: 'operations', min: 1, limit: 16 });
    }
    return rows.map((value, index) => {
      const row = index + 1;
      if (!isObject(value)) fail('row', { row, field: 'operations' });
      if (!['read', 'write', 'both'].includes(value.direction)) fail('direction', { row, field: 'direction' });
      const normalizedAddress = address(value.address, width, row);
      if (!DATA_TYPES.includes(value.dataType)) fail('dataType', { row, field: 'dataType' });
      const size = length(value.length, row);
      const fixed = FIXED_LENGTHS[value.dataType];
      if (fixed && size !== fixed) fail('fixedLength', { row, field: 'length', length: fixed });
      const data = bytes(value.writeData, row, 'writeData');
      if (value.direction === 'read' && data.length) fail('readData', { row, field: 'writeData' });
      if (value.direction === 'write' && data.length !== size) {
        fail('writeLength', { row, field: 'writeData', length: size, actual: data.length });
      }
      if (value.direction === 'both' && !data.length) fail('writeRequired', { row, field: 'writeData' });
      return {
        direction: value.direction,
        address: normalizedAddress.hex,
        dataType: value.dataType,
        length: size,
        writeData: data.hex
      };
    });
  }

  function slaveRows(rows, width) {
    if (!Array.isArray(rows) || rows.length > 32) fail('count', { field: 'mappings', min: 0, limit: 32 });
    const starts = new Set();
    let total = 0;
    return rows.map((value, index) => {
      const row = index + 1;
      if (!isObject(value)) fail('row', { row, field: 'mappings' });
      const normalizedAddress = address(value.address, width, row);
      if (starts.has(normalizedAddress.number)) fail('duplicate', { row, field: 'address' });
      starts.add(normalizedAddress.number);
      const size = length(value.length, row);
      const data = bytes(value.data, row, 'data');
      if (data.length !== size) fail('writeLength', { row, field: 'data', length: size, actual: data.length });
      total += size;
      if (total > 1024) fail('total', { row, field: 'mappings', limit: 1024 });
      // Each logical register owns an independent byte stream in the data pool;
      // the starting address does not consume space in that pool.
      return { address: normalizedAddress.hex, length: size, data: data.hex };
    });
  }

  function validate(document, expectedType) {
    if (!isObject(document)) fail('object');
    if (document.version !== 1) fail('version', { version: 1 });
    if (!TYPES.includes(document.type) || (expectedType !== undefined && document.type !== expectedType)) {
      fail('type', { expectedType: expectedType ?? '' });
    }
    const width = document.registerAddressWidth;
    const allowedWidths = [0, 1, 2, 3, 4];
    if (!allowedWidths.includes(width)) fail('width', { field: 'registerAddressWidth' });
    const result = { version: 1, type: document.type, registerAddressWidth: width };
    if (document.type === MASTER) result.operations = masterRows(document.operations, width);
    else result.mappings = slaveRows(document.mappings, width);
    return result;
  }

  function parse(text, expectedType) {
    if (typeof text !== 'string') fail('json');
    const size = new TextEncoder().encode(text).byteLength;
    if (size > MAX_FILE_BYTES) fail('fileSize', { limit: MAX_FILE_BYTES, actual: size });
    let document;
    try { document = JSON.parse(text.replace(/^\uFEFF/, '')); }
    catch { fail('json'); }
    return validate(document, expectedType);
  }

  function template(type) {
    if (type === MASTER) {
      return validate({
        version: 1,
        type,
        registerAddressWidth: 1,
        operations: [
          { direction: 'read', address: '00', dataType: '8-bit', length: 1, writeData: '' },
          { direction: 'write', address: '01', dataType: '16-bit', length: 2, writeData: '12 34' },
          { direction: 'both', address: '02', dataType: 'custom', length: 4, writeData: 'A5' }
        ]
      }, type);
    }
    if (type === SLAVE) {
      return validate({
        version: 1,
        type,
        registerAddressWidth: 1,
        mappings: [
          { address: '00', length: 2, data: '12 34' },
          { address: '10', length: 4, data: 'FF FF FF FF' }
        ]
      }, type);
    }
    fail('type', { expectedType: '' });
  }

  root.HubI2cConfig = Object.freeze({ parse, validate, template, MAX_FILE_BYTES });
})(globalThis);
