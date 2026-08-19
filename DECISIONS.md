# DECISIONS.md

## 1. Why this ingestion strategy over the obvious alternative I rejected?

**Chosen**: API-first with HTTP fallback and headless browser as last resort (3-tier escalation).

**Rejected**: Going straight to Puppeteer/Playwright for everything.

Headless browsers are the brute-force answer to scraping — they render JavaScript, handle SPAs, and can simulate human behavior. But they're the wrong default for three reasons:

1. **Detection surface**: A headless browser leaks dozens of fingerprints (navigator.webdriver, empty plugins, uniform canvas hashes). Even with stealth plugins, you're fighting an arms race. An HTTP request with proper headers has *zero* browser fingerprint to detect.
2. **Resource cost**: Puppeteer + Chromium uses ~300MB of memory per instance. On Render's free tier (512MB), that's one browser tab. HTTP requests use ~5MB total.
3. **Speed**: An API call returns in 200ms. A Puppeteer page load takes 3-5 seconds with rendering, and you have to add artificial delays on top of that.

The tier system means we only escalate complexity when the simpler approach fails. For our demo sources (public APIs), we never leave tier 1.

## 2. One trade-off I made under the time limit, and what I'd do with a real week

**Trade-off**: The headless browser strategy (tier 3) is architected and documented but not fully implemented in the deployed demo. `FingerprintManager` generates configuration profiles, but there's no actual Puppeteer scraper wired up to a hostile target.

**With a real week**: I'd implement a full Puppeteer-based scraper for a source like Naukri or Indeed's public listings, with:
- `puppeteer-extra-plugin-stealth` for headless detection evasion
- Mouse movement and scroll behavior simulation
- A residential proxy integration (BrightData trial)
- `robots.txt` parser for automated compliance
- A proper test suite with mocked responses
- Docker containerization for consistent deployment

## 3. Where did I use AI tools, and what did I personally verified or changed afterward?

I used AI for:
- **Boilerplate scaffolding** — generating the initial file structure and Express/React setup. I verified every import path, checked dependency versions for compatibility (caught a Vite 8 + plugin-react v4 mismatch), and adjusted the MongoDB connection retry logic to use proper exponential backoff.
- **Design system CSS** — generated the base token system. I manually tuned the color palette, verified responsive breakpoints at 768px and 480px, and adjusted the typography scale for readability.
- **User-Agent list** — the UA strings were generated, but I verified they match current Chrome/Firefox/Safari versions and paired each with correct Sec-CH-UA Client Hints headers (which most AI-generated scrapers get wrong or omit entirely).

What I personally designed and would defend in the call:
- The circuit breaker state machine and why 3 failures / 60s cooldown is the right threshold
- The 3-tier scraping strategy and why API-first beats browser-first
- The data validation layer, specifically the CAPTCHA/block-page detection regex patterns
- The evasion layer architecture — why UA rotation alone isn't enough without matching Client Hints
