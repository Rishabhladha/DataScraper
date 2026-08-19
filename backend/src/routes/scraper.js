import { Router } from 'express';
import ScraperOrchestrator from '../scrapers/ScraperOrchestrator.js';

/**
 * Scraper API — Trigger and monitor scrape operations.
 * 
 * Endpoints:
 *   POST /api/scraper/run       — Trigger a scrape (single source or all)
 *   GET  /api/scraper/status    — Get current scraper status
 *   GET  /api/scraper/sources   — List available sources
 */
const router = Router();

/**
 * POST /api/scraper/run
 * 
 * Triggers a scrape operation. Can scrape a single source or all sources.
 * 
 * Body:
 *   { "source": "remotive" }   — Scrape a specific source
 *   { "source": "all" }        — Scrape all enabled sources
 *   {} (empty)                  — Scrape all enabled sources
 */
router.post('/run', async (req, res) => {
  const { source } = req.body;

  try {
    // Check if already running
    const { isRunning } = ScraperOrchestrator.getRunningStatus();
    if (isRunning) {
      return res.status(409).json({
        error: 'Scrape already in progress',
        message: 'Wait for the current scrape to complete before starting a new one',
      });
    }

    if (source && source !== 'all') {
      // Scrape a specific source
      console.log(`[Scraper API] Manual scrape triggered for source: ${source}`);
      
      // Don't await — let it run in the background and respond immediately
      const resultPromise = ScraperOrchestrator.scrapeSource(source);
      
      // Respond immediately so the UI isn't blocking
      res.json({
        status: 'started',
        message: `Scrape started for ${source}`,
        source,
      });

      // Let the scrape run in the background
      resultPromise.catch((err) => {
        console.error(`[Scraper API] Background scrape failed for ${source}:`, err.message);
      });
    } else {
      // Scrape all sources
      console.log('[Scraper API] Manual scrape triggered for all sources');

      const resultPromise = ScraperOrchestrator.scrapeAll();

      res.json({
        status: 'started',
        message: 'Scrape started for all sources',
        sources: ScraperOrchestrator.getAvailableSources().map((s) => s.key),
      });

      resultPromise.catch((err) => {
        console.error('[Scraper API] Background scrape failed:', err.message);
      });
    }
  } catch (error) {
    console.error('[Scraper API] Error triggering scrape:', error.message);
    res.status(500).json({ error: 'Failed to trigger scrape', details: error.message });
  }
});

/**
 * GET /api/scraper/status
 * 
 * Returns the current state of the scraper.
 */
router.get('/status', (req, res) => {
  const { isRunning } = ScraperOrchestrator.getRunningStatus();
  const sources = ScraperOrchestrator.getAvailableSources();

  res.json({
    isRunning,
    sources,
    timestamp: new Date(),
  });
});

/**
 * GET /api/scraper/sources
 * 
 * List all available scraping sources.
 */
router.get('/sources', (req, res) => {
  const sources = ScraperOrchestrator.getAvailableSources();
  res.json({ sources });
});

export default router;
