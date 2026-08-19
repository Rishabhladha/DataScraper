import { CookieJar } from 'tough-cookie';

/**
 * SessionManager — Manages browser sessions with cookie persistence.
 * 
 * WHY THIS MATTERS:
 * Real browsers maintain cookies, build up referrer chains, and keep
 * sessions warm. A bot that starts fresh on every request — no cookies,
 * no referrer, no session — looks like a new visitor every single time.
 * That's a massive red flag.
 * 
 * This manager:
 * 1. Maintains cookie jars per domain (cookies persist across requests)
 * 2. Tracks referrer chains (Google → job board → listing page)
 * 3. Rotates sessions periodically (new identity every N requests)
 * 
 * For API-based scrapers this is less critical (APIs don't typically
 * check cookies), but for HTTP/browser scrapers it's essential.
 */
class SessionManager {
  constructor() {
    // One cookie jar per domain — keeps cookies isolated between sources
    this.cookieJars = new Map();
    this.requestCounts = new Map(); // domain → count
    this.lastReferrers = new Map(); // domain → last page URL

    // How many requests before rotating to a new session
    this.sessionRotationThreshold = 30;
  }

  /**
   * Get or create a cookie jar for a domain.
   */
  getCookieJar(domain) {
    if (!this.cookieJars.has(domain)) {
      this.cookieJars.set(domain, new CookieJar());
      this.requestCounts.set(domain, 0);
    }

    // Check if we should rotate the session
    const count = this.requestCounts.get(domain) || 0;
    if (count >= this.sessionRotationThreshold) {
      console.log(`[SessionManager] Rotating session for ${domain} after ${count} requests`);
      this.cookieJars.set(domain, new CookieJar());
      this.requestCounts.set(domain, 0);
      this.lastReferrers.delete(domain);
    }

    return this.cookieJars.get(domain);
  }

  /**
   * Record a request and update the referrer chain.
   * Call this AFTER each successful request.
   * 
   * @param {string} domain — The target domain
   * @param {string} url — The URL that was just visited
   */
  recordRequest(domain, url) {
    const count = (this.requestCounts.get(domain) || 0) + 1;
    this.requestCounts.set(domain, count);
    this.lastReferrers.set(domain, url);
  }

  /**
   * Get the Referer header for the next request to this domain.
   * Builds a realistic referrer chain:
   * - First request: Google search (looks like the user found the page via search)
   * - Subsequent requests: the previous page on the same domain
   */
  getReferrer(domain, targetUrl) {
    const lastRef = this.lastReferrers.get(domain);

    if (!lastRef) {
      // First request to this domain — pretend we came from Google
      return `https://www.google.com/search?q=remote+jobs+${domain}`;
    }

    return lastRef;
  }

  /**
   * Manually store cookies from a response.
   * tough-cookie handles Set-Cookie parsing and expiry.
   */
  async setCookies(domain, url, setCookieHeaders) {
    const jar = this.getCookieJar(domain);

    if (!setCookieHeaders) return;

    const cookies = Array.isArray(setCookieHeaders)
      ? setCookieHeaders
      : [setCookieHeaders];

    for (const cookie of cookies) {
      try {
        await jar.setCookie(cookie, url);
      } catch (err) {
        // Some cookies are malformed — ignore rather than crash
        console.debug(`[SessionManager] Failed to set cookie: ${err.message}`);
      }
    }
  }

  /**
   * Get the Cookie header value for a request to this URL.
   */
  async getCookieString(domain, url) {
    const jar = this.getCookieJar(domain);
    try {
      return await jar.getCookieString(url);
    } catch {
      return '';
    }
  }

  /**
   * Force-reset a session for a domain (e.g., after getting blocked).
   */
  resetSession(domain) {
    this.cookieJars.delete(domain);
    this.requestCounts.delete(domain);
    this.lastReferrers.delete(domain);
    console.log(`[SessionManager] Session reset for ${domain}`);
  }

  /**
   * Get session status across all domains.
   */
  getStatus() {
    const status = {};
    for (const [domain, count] of this.requestCounts.entries()) {
      status[domain] = {
        requestCount: count,
        hasSession: this.cookieJars.has(domain),
        nextRotationIn: this.sessionRotationThreshold - count,
      };
    }
    return status;
  }
}

export default new SessionManager();
