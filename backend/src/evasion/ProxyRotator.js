/**
 * ProxyRotator — Manages a pool of proxy addresses and rotates them.
 * 
 * WHY THIS MATTERS:
 * Making all requests from a single IP is the easiest way to get rate-limited.
 * Proxy rotation spreads requests across multiple IPs, making the traffic
 * look like it's coming from different users in different locations.
 * 
 * DETECTION HIERARCHY OF PROXY TYPES:
 * 1. Datacenter proxies (AWS, GCP IPs) → easily detected, often pre-blocked
 * 2. ISP proxies → harder to detect, but more expensive
 * 3. Residential proxies → nearly undetectable, most expensive
 * 4. Mobile proxies → highest trust, shared by real users, very expensive
 * 
 * For our demo (public APIs), we don't need proxies.
 * This module exists to show the pattern — in production, you'd plug in
 * a residential proxy provider like BrightData or Oxylabs.
 */
class ProxyRotator {
  constructor() {
    this.proxies = [];
    this.burnedProxies = new Set(); // Proxies that got blocked
    this.currentIndex = 0;
    this.proxyStats = new Map(); // proxy → { requests, failures, lastUsed }

    // Load from environment if available
    const proxyList = process.env.PROXY_LIST;
    if (proxyList) {
      this.proxies = proxyList.split(',').map((p) => p.trim()).filter(Boolean);
      console.log(`[ProxyRotator] Loaded ${this.proxies.length} proxies`);
    }
  }

  /**
   * Get the next available proxy from the pool.
   * Returns null if no proxies are configured (direct connection).
   * Skips burned proxies.
   */
  getNext() {
    if (this.proxies.length === 0) return null;

    const available = this.proxies.filter((p) => !this.burnedProxies.has(p));
    if (available.length === 0) {
      console.warn('[ProxyRotator] All proxies are burned! Falling back to direct connection.');
      return null;
    }

    // Round-robin through available proxies
    const proxy = available[this.currentIndex % available.length];
    this.currentIndex++;

    // Track usage
    const stats = this.proxyStats.get(proxy) || { requests: 0, failures: 0, lastUsed: null };
    stats.requests++;
    stats.lastUsed = new Date();
    this.proxyStats.set(proxy, stats);

    return proxy;
  }

  /**
   * Get a random proxy (preferred over round-robin for unpredictability).
   */
  getRandom() {
    const available = this.proxies.filter((p) => !this.burnedProxies.has(p));
    if (available.length === 0) return null;
    return available[Math.floor(Math.random() * available.length)];
  }

  /**
   * Mark a proxy as burned (got a 403, 429, or CAPTCHA response).
   * Burned proxies are excluded from rotation.
   * 
   * @param {string} proxy — The proxy URL to mark as burned
   * @param {string} reason — Why it was burned (for logging)
   */
  markBurned(proxy, reason = 'unknown') {
    this.burnedProxies.add(proxy);
    const stats = this.proxyStats.get(proxy) || { requests: 0, failures: 0 };
    stats.failures++;
    this.proxyStats.set(proxy, stats);
    console.warn(`[ProxyRotator] Proxy burned: ${proxy} — reason: ${reason}`);
  }

  /**
   * Unburn a proxy (e.g., after a cooldown period).
   */
  recover(proxy) {
    this.burnedProxies.delete(proxy);
    console.log(`[ProxyRotator] Proxy recovered: ${proxy}`);
  }

  /**
   * Get the current status of the proxy pool.
   */
  getStatus() {
    return {
      total: this.proxies.length,
      available: this.proxies.length - this.burnedProxies.size,
      burned: this.burnedProxies.size,
      burnedList: Array.from(this.burnedProxies),
      usingDirect: this.proxies.length === 0,
    };
  }

  /**
   * Format a proxy for use with axios.
   * Handles both http://host:port and authenticated http://user:pass@host:port formats.
   */
  formatForAxios(proxyUrl) {
    if (!proxyUrl) return undefined;

    try {
      const url = new URL(proxyUrl);
      return {
        host: url.hostname,
        port: parseInt(url.port),
        auth: url.username
          ? { username: url.username, password: url.password }
          : undefined,
        protocol: url.protocol.replace(':', ''),
      };
    } catch {
      console.error(`[ProxyRotator] Invalid proxy URL: ${proxyUrl}`);
      return undefined;
    }
  }
}

export default new ProxyRotator();
