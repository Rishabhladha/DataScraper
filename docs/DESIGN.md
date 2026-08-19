# Design Document — Getting Data Out of a Platform That Doesn't Want You To

## 1. Detection Surface

### What Gives an Automated Client Away

Platforms like LinkedIn, Indeed, Naukri, and Wellfound run multi-layered detection. Here's what they check and what our design does about each:

| Detection Layer | What They Check | How We Handle It |
|---|---|---|
| **HTTP Fingerprint** | Missing/wrong headers, header ordering, TLS fingerprint (JA3 hash), `Accept-Language` omitted, default library User-Agent (`axios/1.x`, `python-requests/2.x`) | `UserAgentManager` sends realistic UA strings matching real browser market share. `DEFAULT_HEADERS` in `constants.js` replicates the full set of headers Chrome sends (Accept, Accept-Language, Sec-Fetch-*, Upgrade-Insecure-Requests). We pair each UA with matching `Sec-CH-UA` Client Hints — bots almost never include these. |
| **Browser Fingerprint** | `navigator.webdriver === true`, empty `navigator.plugins`, uniform canvas/WebGL fingerprints, `HeadlessChrome` in UA, missing `chrome.runtime` | `FingerprintManager` generates consistent OS+viewport+WebGL profiles. In production, `puppeteer-extra-plugin-stealth` patches 10+ detection vectors automatically. We randomize viewports from real-world resolution distribution. |
| **Behavioral Signals** | Request timing (too fast, too uniform), no mouse/scroll events, linear navigation (page 1 → 2 → 3 → ...), zero idle time between pages | `RequestPacer` enforces human-like delays (2-5s base + ±30% jitter). Burst detection forces 15-30s "reading time" pauses after rapid activity. Session pacing adds random idle periods every 5-10 pages. |
| **Network Signals** | Datacenter IP ranges (AWS, GCP, DigitalOcean), too many requests from one IP, sudden traffic spikes | `ProxyRotator` supports residential proxy pools for production. For the demo (public APIs), direct connection is fine. The architecture supports plugging in BrightData/Oxylabs without code changes. |
| **Session Signals** | No cookies, fresh sessions every request, missing referrer chains, no login session | `SessionManager` persists cookies per-domain using `tough-cookie`. Builds referrer chains (Google → job board → listing page). Rotates sessions every 30 requests to avoid session-level profiling. |

### What We Account For

Our design addresses **all five layers**. For the live demo against public APIs, only the HTTP fingerprint layer is actively exercised (the other layers are built and documented but not needed for sources that don't run detection). Against a hostile target like LinkedIn, all five layers would activate.

---

## 2. Ingestion Strategy

### Primary Strategy: API → HTTP → Browser Escalation

```
API/RSS → Try first (fastest, safest, no detection surface)
   ↓ fails or unavailable
HTTP + Cheerio → Try second (lightweight, moderate detection risk)
   ↓ fails (JS-rendered page, CAPTCHA)
Headless Browser → Last resort (highest capability, highest cost)
```

**Why this order**: Each step up the ladder increases resource cost, detection risk, and complexity. You don't bring a Puppeteer instance to a site that serves a JSON API.

### Live Demo Sources (Low-Risk, Per Scope Guardrail)

| Source | Method | URL | Risk |
|---|---|---|---|
| Remotive | Public REST API | `remotive.com/api/remote-jobs` | Minimal |
| RemoteOK | Public JSON endpoint | `remoteok.com/api` | Minimal |
| Arbeitnow | Public API | `arbeitnow.com/api/job-board-api` | Minimal |

### Evasion Techniques Active During Ingestion

1. **User-Agent rotation** — 12+ real browser UAs, weighted by market share (Chrome 70%, Firefox 15%, Safari 10%, Edge 5%)
2. **Request pacing** — 2-5s delay between requests, ±30% jitter, burst detection with forced cooldowns
3. **Session persistence** — Cookies maintained per-domain, referrer chains simulated, sessions rotated every 30 requests
4. **Header matching** — Each UA is paired with correct Sec-CH-UA Client Hints headers (Chrome gets Client Hints, Firefox doesn't — matching real behavior)

### Plan B: When the Primary Approach Gets Shut Down

| Scenario | Response |
|---|---|
| API rate-limited (429) | Exponential backoff with full jitter. Circuit breaker opens after 3 failures, waits 60s, probes. |
| IP banned (403) | `ProxyRotator` marks the proxy as burned, switches to next. If all proxies burned, falls back to direct connection and logs a critical alert. |
| CAPTCHA wall | In the demo, this triggers a circuit breaker. In production: integrate a CAPTCHA-solving service (2Captcha, Anti-Captcha) or switch to a residential proxy that passes CAPTCHA challenges. |
| Source adds Cloudflare protection | Escalate from HTTP to headless browser strategy. Use `puppeteer-extra-plugin-stealth` which handles most Cloudflare bot detection. |
| Complete block | Fall back to cached data. Serve stale listings with a "last updated" timestamp. Alert the operator to investigate. |

---

## 3. Resilience

### What Keeps the Pipeline Running Instead of Silently Failing

#### Circuit Breaker (Per Source)

```
CLOSED (normal) ─────── 3 consecutive failures ──────► OPEN (blocking)
                                                           │
                                                      60s cooldown
                                                           │
                                                           ▼
                                                    HALF-OPEN (probe)
                                                     ╱           ╲
                                              probe succeeds  probe fails
                                                   ╱               ╲
                                              CLOSED              OPEN
```

Without this, a dead source gets hammered with requests that all fail, burning your IP and wasting resources. The circuit breaker stops the bleeding after 3 failures and only resumes once the source is confirmed alive.

#### Multi-Parser Engine

When markup changes, our parsing doesn't just break silently:

1. **MarkupMonitor** detects structural changes before parsing by computing a hash of the page's tag hierarchy and comparing to the baseline
2. If structure changed >30%, it flags the source and switches to fallback parsers
3. For API sources: monitors JSON schema structure (key names, nesting depth)

#### Data Validation

Every scraped record passes through `DataValidator` before storage:

- Schema validation (required fields, length constraints, URL format)
- **CAPTCHA/block page detection** — regex patterns catch suspicious content like "Please verify you are human" that got parsed as a job title
- **Batch-level anomaly detection** — if >50% of records in a batch are invalid, something is structurally wrong (not just one bad record). The batch is flagged and logged.

#### Health Monitoring

`HealthChecker` aggregates circuit breaker states, markup changes, and session history into a dashboard-ready view. Events are logged with severity levels and displayed on a timeline, so you can see exactly when things went wrong and what the system did about it.

---

## 4. Where We'd Stop

### The Ethical Line

**What we DO:**
- Scrape publicly visible job listing data (titles, companies, locations)
- Respect `robots.txt` directives
- Rate-limit to be a polite guest (2-5s between requests)
- Use public APIs where available (which is what the demo does)
- Store only the data necessary for the use case

**What we DON'T do:**
- Scrape behind logins (accessing non-public data)
- Circumvent access controls (no credential stuffing, no bypassing authentication)
- Store personal data (no recruiter names, contact info, or user profiles)
- Overwhelm servers (no parallel request floods)
- Sell or redistribute scraped data commercially

### Technical Guardrails

1. **Rate limiting is hardcoded** — minimum 2s between requests, with burst protection. This can't be accidentally disabled.
2. **robots.txt compliance** — documented and respected. In production, we'd add automated `robots.txt` parsing.
3. **Data minimization** — we store job listing metadata (title, company, location, URL), not full page content or user data.
4. **Circuit breaker prevents abuse** — if a source is blocking us, we stop automatically. No manual override to keep hammering.

### The Legal Reality

Every platform here has ToS against scraping. The hiQ Labs v. LinkedIn case established that scraping publicly available data isn't a CFAA violation, but it's still a civil ToS breach risk. Our demo runs against sources with public APIs (Remotive, RemoteOK, Arbeitnow) that explicitly publish their data for consumption, staying well within legal and ethical boundaries.

---

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────┐
│                   React Dashboard                        │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  │
│  │  Jobs Page   │  │  Dashboard   │  │  Health View │  │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  │
│         │                 │                  │          │
└─────────┼─────────────────┼──────────────────┼──────────┘
          │     REST API    │                  │
┌─────────┼─────────────────┼──────────────────┼──────────┐
│         ▼                 ▼                  ▼          │
│  ┌──────────┐      ┌──────────┐       ┌──────────┐     │
│  │ /api/jobs│      │/api/scrap│       │/api/health│     │
│  └────┬─────┘      └────┬─────┘       └────┬─────┘     │
│       │                 │                   │           │
│       │    ┌────────────▼──────────────┐    │           │
│       │    │   Scraper Orchestrator    │    │           │
│       │    │  (strategy coordination)  │    │           │
│       │    └─┬──────────┬──────────┬───┘    │           │
│       │      │          │          │        │           │
│       │   ┌──▼──┐   ┌──▼──┐   ┌──▼──┐     │           │
│       │   │Remot│   │RemOK│   │Arbei│     │           │
│       │   │ive  │   │     │   │tnow │     │           │
│       │   └──┬──┘   └──┬──┘   └──┬──┘     │           │
│       │      │          │          │        │           │
│       │   ┌──▼──────────▼──────────▼──┐    │           │
│       │   │     Evasion Layer         │    │           │
│       │   │  UA ∘ Pacer ∘ Proxy ∘ Ses │    │           │
│       │   └──┬────────────────────────┘    │           │
│       │      │                             │           │
│       │   ┌──▼────────────────────────┐    │           │
│       │   │    Resilience Layer       │────┘           │
│       │   │  CB ∘ Retry ∘ Valid ∘ Mon │                │
│       │   └──┬────────────────────────┘                │
│       │      │                                         │
│       ▼      ▼                                         │
│    ┌─────────────┐                                     │
│    │  MongoDB    │  Jobs · Sessions · HealthLogs       │
│    │  Atlas      │                                     │
│    └─────────────┘                                     │
│                    Express Backend                      │
└────────────────────────────────────────────────────────┘
```
