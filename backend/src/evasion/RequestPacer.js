import {
  REQUEST_DELAY_MIN_MS,
  REQUEST_DELAY_MAX_MS,
  BURST_THRESHOLD,
  BURST_WINDOW_MS,
  BURST_COOLDOWN_MIN_MS,
  BURST_COOLDOWN_MAX_MS,
} from '../config/constants.js';

/**
 * RequestPacer — Enforces human-like timing between requests.
 * 
 * WHY THIS MATTERS:
 * Even with perfect headers and a real browser, making requests every 200ms
 * screams "bot." Humans browse with irregular intervals: they click a link,
 * read for 5-30 seconds, click another, go get coffee, come back.
 * 
 * This pacer simulates that pattern:
 * 1. Base delay between requests: 2-5 seconds (configurable)
 * 2. Random jitter: ±30% so the timing isn't perfectly uniform
 * 3. Burst detection: after N rapid requests, force a long "reading" pause
 * 
 * The timestamps of all recent requests are tracked per-domain,
 * so burst detection works correctly even with concurrent scrapers.
 */
class RequestPacer {
  constructor() {
    // Track request timestamps per domain for burst detection
    this.requestLog = new Map(); // domain → [timestamps]
  }

  /**
   * Wait an appropriate amount of time before making the next request.
   * Call this BEFORE each HTTP request.
   * 
   * @param {string} domain — The target domain (e.g., "remotive.com")
   * @param {object} options — Override default timing
   * @returns {Promise<number>} — The actual delay in ms (for logging)
   */
  async pace(domain, options = {}) {
    const minDelay = options.minDelay || REQUEST_DELAY_MIN_MS;
    const maxDelay = options.maxDelay || REQUEST_DELAY_MAX_MS;

    // Check for burst condition
    const burstDelay = this._checkBurst(domain);
    if (burstDelay > 0) {
      console.log(`[Pacer] Burst detected for ${domain}, cooling down for ${burstDelay}ms`);
      await this._sleep(burstDelay);
      return burstDelay;
    }

    // Calculate delay with jitter
    const baseDelay = this._randomBetween(minDelay, maxDelay);
    const jitter = baseDelay * 0.3 * (Math.random() * 2 - 1); // ±30%
    const finalDelay = Math.max(500, Math.round(baseDelay + jitter)); // Floor of 500ms

    await this._sleep(finalDelay);
    this._logRequest(domain);

    return finalDelay;
  }

  /**
   * Force a longer "reading time" pause.
   * Use this between paginated pages or after loading a detailed listing.
   * Simulates a human actually reading the content.
   */
  async readingPause() {
    const delay = this._randomBetween(8000, 25000); // 8-25 seconds
    console.log(`[Pacer] Simulating reading time: ${delay}ms`);
    await this._sleep(delay);
    return delay;
  }

  /**
   * Check if we've been making too many requests too quickly.
   * Returns a cooldown delay if we're bursting, 0 otherwise.
   */
  _checkBurst(domain) {
    const now = Date.now();
    const log = this.requestLog.get(domain) || [];

    // Count requests within the burst window
    const recentRequests = log.filter((t) => now - t < BURST_WINDOW_MS);

    if (recentRequests.length >= BURST_THRESHOLD) {
      // We've hit the burst threshold — force a cooldown
      return this._randomBetween(BURST_COOLDOWN_MIN_MS, BURST_COOLDOWN_MAX_MS);
    }

    return 0;
  }

  /**
   * Log a request timestamp for burst detection.
   */
  _logRequest(domain) {
    if (!this.requestLog.has(domain)) {
      this.requestLog.set(domain, []);
    }

    const log = this.requestLog.get(domain);
    log.push(Date.now());

    // Keep only recent timestamps to prevent memory leak
    const cutoff = Date.now() - BURST_WINDOW_MS * 2;
    this.requestLog.set(
      domain,
      log.filter((t) => t > cutoff)
    );
  }

  /**
   * Random integer between min and max (inclusive).
   */
  _randomBetween(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Promisified sleep.
   */
  _sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Reset all tracking for a domain (useful for testing).
   */
  reset(domain) {
    if (domain) {
      this.requestLog.delete(domain);
    } else {
      this.requestLog.clear();
    }
  }
}

export default new RequestPacer();
