import { VIEWPORTS } from '../config/constants.js';

/**
 * FingerprintManager — Configures browser fingerprints for headless scraping.
 * 
 * WHY THIS MATTERS:
 * Headless Chrome leaks dozens of signals that detection scripts check:
 * - navigator.webdriver === true
 * - Missing chrome.runtime
 * - navigator.plugins is empty
 * - Canvas/WebGL fingerprints are uniform across instances
 * - Screen dimensions don't match viewport
 * 
 * In a production scraper using Puppeteer, you'd apply puppeteer-extra-plugin-stealth
 * which patches these automatically. This manager generates the additional
 * configuration that stealth doesn't cover.
 * 
 * For our API-based demo scrapers, this module documents the pattern
 * but isn't actively used. It becomes critical when scraping JS-heavy
 * sites like LinkedIn that run detection scripts.
 */
class FingerprintManager {
  constructor() {
    this.currentFingerprint = null;
  }

  /**
   * Generate a consistent fingerprint profile.
   * All properties should be internally consistent — a MacOS viewport
   * with Windows navigator.platform is an obvious tell.
   */
  generateFingerprint() {
    const os = this._pickOS();
    const viewport = this._pickViewport();

    this.currentFingerprint = {
      os,
      viewport,
      screen: {
        width: viewport.width,
        height: viewport.height,
        // Screen is always >= viewport (browser chrome takes space)
        availWidth: viewport.width,
        availHeight: viewport.height - 40, // Taskbar
        colorDepth: 24,
        pixelDepth: 24,
      },
      navigator: {
        platform: os.platform,
        languages: os.languages,
        hardwareConcurrency: this._pick([4, 8, 12, 16]),
        deviceMemory: this._pick([4, 8, 16]),
        maxTouchPoints: 0, // Desktop — no touch
      },
      webgl: {
        vendor: os.webglVendor,
        renderer: os.webglRenderer,
      },
      timezone: this._pickTimezone(),
    };

    return this.currentFingerprint;
  }

  /**
   * Pick a consistent OS profile.
   * All the navigator/WebGL values must match the OS.
   */
  _pickOS() {
    const profiles = [
      {
        name: 'Windows',
        platform: 'Win32',
        languages: ['en-US', 'en'],
        webglVendor: 'Google Inc. (NVIDIA)',
        webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0)',
      },
      {
        name: 'macOS',
        platform: 'MacIntel',
        languages: ['en-US', 'en'],
        webglVendor: 'Google Inc. (Apple)',
        webglRenderer: 'ANGLE (Apple, Apple M1 Pro, OpenGL 4.1)',
      },
      {
        name: 'Linux',
        platform: 'Linux x86_64',
        languages: ['en-US', 'en'],
        webglVendor: 'Google Inc. (Mesa)',
        webglRenderer: 'ANGLE (Mesa, Intel UHD Graphics 630, OpenGL 4.6)',
      },
    ];

    // Weight toward Windows (highest real-world market share)
    const weights = [6, 3, 1];
    return this._weightedPick(profiles, weights);
  }

  /**
   * Pick a viewport from the weighted list in constants.
   */
  _pickViewport() {
    const weights = VIEWPORTS.map((v) => v.weight);
    return this._weightedPick(VIEWPORTS, weights);
  }

  /**
   * Pick a timezone that matches the Accept-Language header.
   * For en-US, we use US timezones weighted by population.
   */
  _pickTimezone() {
    const timezones = [
      'America/New_York',
      'America/Chicago',
      'America/Denver',
      'America/Los_Angeles',
    ];
    return this._pick(timezones);
  }

  /**
   * Get Puppeteer launch args for the current fingerprint.
   * These would be passed to puppeteer.launch({ args: [...] }).
   */
  getPuppeteerArgs() {
    const fp = this.currentFingerprint || this.generateFingerprint();
    return [
      `--window-size=${fp.viewport.width},${fp.viewport.height}`,
      '--disable-blink-features=AutomationControlled',
      '--disable-features=IsolateOrigins,site-per-process',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-infobars',
      '--disable-dev-shm-usage',
    ];
  }

  // --- Utility helpers ---

  _pick(array) {
    return array[Math.floor(Math.random() * array.length)];
  }

  _weightedPick(items, weights) {
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let random = Math.random() * totalWeight;
    for (let i = 0; i < items.length; i++) {
      random -= weights[i];
      if (random <= 0) return items[i];
    }
    return items[items.length - 1];
  }
}

export default new FingerprintManager();
