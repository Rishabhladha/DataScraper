# JobPulse — Acdyon Job Scraper

A job listing scraper with anti-detection evasion and resilience patterns. Built for the Acdyon Technologies Frontend Challenge (Part 1).

## What This Does

Pulls real job listings from public job board APIs (Remotive, RemoteOK, Arbeitnow) using a layered scraping engine with:

- **Evasion layer** — User-agent rotation, request pacing with human-like jitter, session management, proxy rotation support
- **Resilience layer** — Circuit breaker pattern, exponential backoff retry, markup change detection, data validation with CAPTCHA/block-page detection
- **React dashboard** — Browse scraped listings, monitor pipeline health, trigger scrapes manually

## Quick Start

### Prerequisites

- Node.js 18+
- MongoDB Atlas account (free tier works) or local MongoDB

### Backend

```bash
cd backend
cp .env.example .env
# Edit .env with your MongoDB URI
npm install
npm run dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on `http://localhost:5173` and proxies API requests to `http://localhost:5000`.

### Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `MONGODB_URI` | Yes | — | MongoDB connection string |
| `PORT` | No | 5000 | Backend server port |
| `FRONTEND_URL` | No | * | CORS allowed origin |
| `SCRAPE_INTERVAL_HOURS` | No | 6 | Auto-scrape interval |
| `REQUEST_DELAY_MIN_MS` | No | 2000 | Min delay between requests |
| `REQUEST_DELAY_MAX_MS` | No | 5000 | Max delay between requests |

## Architecture

See [DESIGN.md](docs/DESIGN.md) for the full design document covering:
1. Detection surface analysis
2. Ingestion strategy
3. Resilience patterns
4. Ethical boundaries

## Tech Stack

- **Backend**: Node.js, Express, Mongoose, Axios, Cheerio
- **Frontend**: React, Vite, React Router
- **Database**: MongoDB Atlas
- **Deployment**: Render (free tier)

## Project Structure

```
├── backend/
│   └── src/
│       ├── scrapers/      # Source-specific scrapers + orchestrator
│       ├── evasion/        # UA rotation, pacing, proxy, session, fingerprint
│       ├── resilience/     # Circuit breaker, retry, markup monitor, validator
│       ├── models/         # MongoDB schemas
│       ├── routes/         # Express API endpoints
│       └── scheduler/      # Cron job management
├── frontend/
│   └── src/
│       ├── pages/          # JobsPage, DashboardPage
│       ├── components/     # Navbar, JobCard, HealthPanel, StatsBar
│       └── hooks/          # useJobs, useHealth
├── docs/
│   └── DESIGN.md           # Full design document
├── DECISIONS.md             # Required 1-page decisions doc
└── README.md
```
