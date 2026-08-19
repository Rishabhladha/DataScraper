import { USER_AGENTS } from '../config/constants.js';

/**
 * UserAgentManager — Rotates User-Agent strings with weighted randomization.
 * 
 * WHY THIS MATTERS:
 * Using a single UA string (or worse, the default axios UA "axios/1.7.0")
 * is the #1 easiest way to get flagged. Real traffic has a distribution
 * of browsers — Chrome dominates at ~70%, then Firefox, Safari, Edge.
 * 
 * This manager replicates that real-world distribution by using weighted
 * random selection. It also pairs each UA with matching Sec-CH-UA headers
 * (Client Hints), which modern Chrome sends and bots usually forget.
 */
class UserAgentManager {
  constructor() {
    // Build a weighted pool: an entry with weight 5 appears 5 times
    this.pool = [];
    for (const entry of USER_AGENTS) {
      for (let i = 0; i < entry.weight; i++) {
        this.pool.push(entry.ua);
      }
    }

    this.lastUsed = null;
  }

  /**
   * Get a random UA string from the weighted pool.
   * Avoids returning the same UA twice in a row — consecutive
   * identical UAs from "different sessions" is suspicious.
   */
  getRandomUA() {
    let ua;
    let attempts = 0;

    do {
      ua = this.pool[Math.floor(Math.random() * this.pool.length)];
      attempts++;
      // Safety valve: if the pool is tiny, don't loop forever
    } while (ua === this.lastUsed && attempts < 5);

    this.lastUsed = ua;
    return ua;
  }

  /**
   * Get a full set of browser-specific headers for the given UA.
   * This is critical: sending a Chrome UA with Firefox-style headers
   * is a fingerprint mismatch that detection systems catch.
   */
  getHeadersForUA(ua) {
    const headers = { 'User-Agent': ua };

    if (ua.includes('Chrome') && !ua.includes('Edg/')) {
      // Chrome sends Client Hints headers — bots almost never include these
      const version = ua.match(/Chrome\/([\d]+)/)?.[1] || '126';
      headers['Sec-CH-UA'] = `"Chromium";v="${version}", "Not/A)Brand";v="8", "Google Chrome";v="${version}"`;
      headers['Sec-CH-UA-Mobile'] = '?0';
      headers['Sec-CH-UA-Platform'] = ua.includes('Windows') ? '"Windows"' :
        ua.includes('Mac') ? '"macOS"' : '"Linux"';
    } else if (ua.includes('Edg/')) {
      const version = ua.match(/Edg\/([\d]+)/)?.[1] || '126';
      headers['Sec-CH-UA'] = `"Chromium";v="${version}", "Not/A)Brand";v="8", "Microsoft Edge";v="${version}"`;
      headers['Sec-CH-UA-Mobile'] = '?0';
      headers['Sec-CH-UA-Platform'] = '"Windows"';
    }
    // Firefox and Safari don't send Client Hints — correct to omit them

    return headers;
  }

  /**
   * Convenience: get a random UA and its matching headers in one call.
   */
  getRandomIdentity() {
    const ua = this.getRandomUA();
    return this.getHeadersForUA(ua);
  }
}

// Singleton — all scrapers share one manager for consistent behavior
export default new UserAgentManager();
