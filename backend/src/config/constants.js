/**
 * Central configuration for the scraper.
 * All magic numbers live here — no hardcoded values scattered across files.
 * 
 * Each constant is documented with WHY it has that value,
 * because "3" means nothing without context.
 */

// --- Request Pacing ---
// Humans don't click links every 200ms. These delays simulate
// a real person browsing job listings on their lunch break.
export const REQUEST_DELAY_MIN_MS = parseInt(process.env.REQUEST_DELAY_MIN_MS) || 2000;
export const REQUEST_DELAY_MAX_MS = parseInt(process.env.REQUEST_DELAY_MAX_MS) || 5000;

// After N rapid requests, force a longer pause to mimic "reading" time.
// Without this, even random delays look suspicious in aggregate.
export const BURST_THRESHOLD = 5;           // requests before cooldown
export const BURST_WINDOW_MS = 30000;       // 30 seconds
export const BURST_COOLDOWN_MIN_MS = 15000; // 15s
export const BURST_COOLDOWN_MAX_MS = 30000; // 30s

// --- Circuit Breaker ---
// How many consecutive failures before we stop hitting a source.
// 3 is the sweet spot: enough to survive a flaky response,
// low enough to not burn our IP with 50 failed requests.
export const CIRCUIT_BREAKER_FAILURE_THRESHOLD =
  parseInt(process.env.CIRCUIT_BREAKER_THRESHOLD) || 3;

// How long to wait before probing a failed source again.
// 60s is enough for a transient rate-limit to expire.
export const CIRCUIT_BREAKER_COOLDOWN_MS =
  parseInt(process.env.CIRCUIT_BREAKER_COOLDOWN_MS) || 60000;

// --- Retry ---
export const MAX_RETRIES = parseInt(process.env.MAX_RETRIES) || 3;
export const RETRY_BASE_DELAY_MS = 1000;  // 1s base, doubles each attempt
export const RETRY_MAX_DELAY_MS = 30000;  // Cap at 30s to avoid absurd waits

// --- Data Validation ---
export const JOB_TITLE_MIN_LENGTH = 3;
export const JOB_TITLE_MAX_LENGTH = 300;
export const BATCH_INVALID_THRESHOLD = 0.5; // If >50% of a batch is invalid, flag it

// --- Scheduler ---
export const SCRAPE_INTERVAL_HOURS = parseInt(process.env.SCRAPE_INTERVAL_HOURS) || 6;

// --- Markup Monitor ---
// If the structural hash of a page changes by more than this fraction,
// we flag it as a layout change and switch to fallback parsers.
export const MARKUP_CHANGE_THRESHOLD = 0.3; // 30%

// --- User Agent Pool ---
// Weighted toward Chrome because that's what 70% of real users run.
// Using outdated UAs is a red flag — these are kept current.
export const USER_AGENTS = [
  // Chrome (70% weight — 14 entries)
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', weight: 5 },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36', weight: 5 },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', weight: 4 },
  { ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36', weight: 2 },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36', weight: 3 },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36', weight: 3 },

  // Firefox (15% weight)
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0', weight: 3 },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:128.0) Gecko/20100101 Firefox/128.0', weight: 2 },
  { ua: 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0', weight: 1 },

  // Safari (10% weight)
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15', weight: 3 },
  { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', weight: 2 },

  // Edge (5% weight)
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0', weight: 2 },
];

// --- HTTP Headers ---
// A bare axios request sends minimal headers. Real browsers send a LOT more.
// Missing headers are one of the easiest detection signals.
export const DEFAULT_HEADERS = {
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Upgrade-Insecure-Requests': '1',
};

// Viewports for headless browser strategy — weighted by real-world usage.
export const VIEWPORTS = [
  { width: 1920, height: 1080, weight: 5 },  // Most common desktop
  { width: 1366, height: 768, weight: 4 },   // Second most common
  { width: 1536, height: 864, weight: 3 },
  { width: 1440, height: 900, weight: 2 },
  { width: 1280, height: 720, weight: 2 },
];

// --- Source Registry ---
// Central registry of all scraping sources and their configurations.
export const SOURCES = {
  remotive: {
    name: 'Remotive',
    baseUrl: 'https://remotive.com',
    apiUrl: 'https://remotive.com/api/remote-jobs',
    strategy: 'api',           // Safest: uses their public API
    rateLimit: 2000,           // ms between requests
    enabled: true,
  },
  remoteok: {
    name: 'RemoteOK',
    baseUrl: 'https://remoteok.com',
    apiUrl: 'https://remoteok.com/api',
    strategy: 'api',
    rateLimit: 3000,
    enabled: true,
  },
  arbeitnow: {
    name: 'Arbeitnow',
    baseUrl: 'https://www.arbeitnow.com',
    apiUrl: 'https://www.arbeitnow.com/api/job-board-api',
    strategy: 'api',
    rateLimit: 2000,
    enabled: true,
  },
};
