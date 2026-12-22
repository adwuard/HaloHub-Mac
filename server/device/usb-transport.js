import { MAX_PACKET_SIZE, USB_CHANNELS, USB_TIMEOUT_MS } from '../config.js';

export class UsbTransport {
  constructor(device) {
    this.device = device;
    this.claimedInterfaces = [];
    // node-usb's native layer holds one mutable borrow of the device for the whole
    // duration of a transfer, so two transfers must never overlap — not even on
    // different interfaces. Everything therefore shares a single queue: the six
    // channels are logically independent, but they all speak through this one device.
    // Letting two overlap surfaces as
    //   "The same native value cannot be borrowed mutably while another borrow is active"
    // and could leave the affected endpoint wedged until the HUB was re-plugged.
    this.queueTail = Promise.resolve();
    this.opened = false;
    this.closing = false;
    this.lastTransferFailure = null;
  }

  async open() {
    if (this.opened) return;
    await this.device.open();
    try {
      if (!this.device.configuration) {
        await this.device.selectConfiguration(1);
      }
      const hasMisc = this.device.configuration?.interfaces?.some(
        (iface) => iface.interfaceNumber === USB_CHANNELS.misc.interfaceNumber
      ) ?? false;
      if (!hasMisc) throw new Error('Misc WinUSB interface is required');
      for (const channel of Object.values(USB_CHANNELS)) {
        await this.device.claimInterface(channel.interfaceNumber);
        this.claimedInterfaces.push(channel.interfaceNumber);
      }
      this.opened = true;
      this.closing = false;
    } catch (error) {
      await this.close();
      throw error;
    }
  }

  async close({ resetUsb = false } = {}) {
    this.closing = true;
    await this.queueTail;
    let resetError = null;
    if (resetUsb && this.device.opened) {
      try {
        await this.device.reset();
      } catch (error) {
        resetError = error;
      }
    }
    const claimed = this.claimedInterfaces.splice(0).reverse();
    for (const interfaceNumber of claimed) {
      try {
        await this.device.releaseInterface(interfaceNumber);
      } catch {
        // The device may already be physically detached.
      }
    }
    if (this.device.opened) {
      try {
        await this.device.close();
      } catch {
        // Closing an unplugged device is best effort.
      }
    }
    this.opened = false;
    this.queueTail = Promise.resolve();
    this.lastTransferFailure = null;
    if (resetError) throw new Error(`USB reset failed: ${resetError.message}`, { cause: resetError });
  }

  transact(channelName, request, timeoutMs = USB_TIMEOUT_MS) {
    const channel = USB_CHANNELS[channelName];
    if (!channel) throw new Error(`Unknown USB channel: ${channelName}`);
    if (!(request instanceof Uint8Array) || request.byteLength === 0 || request.byteLength > MAX_PACKET_SIZE) {
      throw new Error('USB request must contain 1-512 bytes');
    }
    if (this.closing) throw new Error('USB device is closing');

    const operation = this.queueTail.then(() => this.#transactNow(channelName, channel, request, timeoutMs));
    this.queueTail = operation.catch(() => {});
    return operation;
  }

  async #transfer(channelName, channel, direction, timeoutMs, operation) {
    try {
      return await operation();
    } catch (error) {
      const previous = this.lastTransferFailure;
      const detail = `${channelName} ${direction} EP${channel.endpointNumber} timeout=${timeoutMs}ms`;
      this.lastTransferFailure = detail;
      throw new Error(`USB ${detail}${previous ? ` (previous failure: ${previous})` : ''}: ${error.message}`, { cause: error });
    }
  }

  async #transactNow(channelName, channel, request, timeoutMs) {
    if (!this.opened || this.closing) throw new Error('USB device is not open');
    const written = await this.#transfer(channelName, channel, 'OUT', timeoutMs, () =>
      this.device.nativeTransferOut(channel.endpointNumber, timeoutMs, request));
    if (written !== request.byteLength) {
      throw new Error(`USB short write: ${written}/${request.byteLength}`);
    }

    const response = await this.#transfer(channelName, channel, 'IN', timeoutMs, () =>
      this.device.nativeTransferIn(channel.endpointNumber, timeoutMs, MAX_PACKET_SIZE));
    if (!response || response.byteLength === 0) {
      throw new Error('USB response is empty');
    }
    this.lastTransferFailure = null;
    return response;
  }
}

