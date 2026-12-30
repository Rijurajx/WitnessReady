/** Counts attempts per key in fixed time windows. Held in memory, so it resets when the server restarts. */
export class RateLimit {
  #max;
  #windowMs;
  #hits = new Map();

  constructor(max, windowMs) {
    this.#max = max;
    this.#windowMs = windowMs;
  }

  /** Counts one attempt. Returns false once the key is over its limit. */
  allow(key) {
    const now = Date.now();
    if (this.#hits.size > 5_000) {
      for (const [k, entry] of this.#hits) if (entry.resetsAt <= now) this.#hits.delete(k);
    }
    let entry = this.#hits.get(key);
    if (!entry || entry.resetsAt <= now) this.#hits.set(key, (entry = { count: 0, resetsAt: now + this.#windowMs }));
    entry.count += 1;
    return entry.count <= this.#max;
  }
}

/** The visitor's address. Proxy headers count only when we run behind a proxy we trust. */
export function clientAddress(req, trustProxy) {
  const forwarded = trustProxy && req.headers['x-forwarded-for'];
  return forwarded ? forwarded.split(',').at(-1).trim() : req.socket.remoteAddress ?? 'unknown';
}
