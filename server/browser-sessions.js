export function isValidClientId(clientId) {
  return typeof clientId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(clientId);
}

// A missing socket cannot distinguish a frozen page from a closed one. Keep an
// authenticated page until it explicitly leaves, including across long sleeps.
export class BrowserSessions {
  #pages = new Set();
  #closed = new Set();

  get size() { return this.#pages.size; }

  touch(clientId) {
    if (!isValidClientId(clientId) || this.#closed.has(clientId)) return false;
    this.#pages.add(clientId);
    return true;
  }

  close(clientId) {
    if (!isValidClientId(clientId)) return false;
    const removed = this.#pages.delete(clientId);
    // Ignore HTTP heartbeats and handshakes that were in flight during pagehide.
    this.#closed.add(clientId);
    if (this.#closed.size > 256) this.#closed.delete(this.#closed.values().next().value);
    return removed;
  }
}
