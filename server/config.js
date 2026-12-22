export const USB_VENDOR_ID = 0x34b7;
export const USB_PRODUCT_ID = 0xa000;
// Devices running earlier firmware must remain discoverable for upgrades.
export const USB_PRODUCT_IDS = Object.freeze([USB_PRODUCT_ID, 0xffff]);
export const MAX_PACKET_SIZE = 512;
export const USB_TIMEOUT_MS = 3000;
export const USB_POLL_TIMEOUT_MS = 250;

// Telemetry polling cadence per USB channel, in milliseconds. All channels share
// one device-level transfer queue (see UsbTransport), so the intervals are a
// budget for the whole device rather than per-channel concurrency.
//
// `ports` feeds the USB curves and is the reason this file has a comment at all:
// on Windows a Node timer is quantised to the system tick, which measures 15.6 ms
// on this machine, so `setTimeout(20)` actually sleeps 31.2 ms and `setTimeout(14)`
// sleeps 15.6 ms. Asking for anything above ~15 ms halves the achievable rate —
// hence 14, which lands on the first tick bucket and yields ~59 Hz including the
// round trip. (Measured: tests/rate-probe.mjs, and the quantisation itself with
// the timer probe documented in README.)
export const POLL_INTERVAL_MS = Object.freeze({
  ports: 14,
  dcdc: 100,
  gpio: 100,
  magnetic: 1500
});

// ADC reads averaged into one reported sample, per poll. The firmware reads each
// channel sequentially with a 1 ms gap, so this costs (sampleCount - 1) ms of
// blocking time inside the request handler on top of the USB round trip. Two
// reads already cancel most of the ADC noise and keep the round trip near 1 ms,
// which is what makes the ~60 Hz port cadence possible (one read would be 0.4 ms,
// but four is 3 ms and caps the rate at ~300 Hz before anything else runs).
export const PORT_SAMPLE_COUNT = 2;

export const USB_CHANNELS = Object.freeze({
  i2c1: { interfaceNumber: 8, endpointNumber: 9 },
  i2c0: { interfaceNumber: 9, endpointNumber: 10 },
  gpio: { interfaceNumber: 10, endpointNumber: 11 },
  ports: { interfaceNumber: 11, endpointNumber: 12 },
  dcdc: { interfaceNumber: 12, endpointNumber: 13 },
  magnetic: { interfaceNumber: 13, endpointNumber: 14 },
  misc: { interfaceNumber: 14, endpointNumber: 15 }
});

export const SERIAL_ROUTES = Object.freeze({
  '00': 'VCOM',
  '02': 'UART3',
  '04': 'UART4',
  '06': 'UART6'
});

