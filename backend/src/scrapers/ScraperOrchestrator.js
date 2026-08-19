import RemotiveScraper from './RemotiveScraper.js';
import RemoteOKScraper from './RemoteOKScraper.js';
import ArbeitnowScraper from './ArbeitnowScraper.js';
import { SOURCES } from '../config/constants.js';

/**
 * ScraperOrchestrator — Coordinates scraping across all sources.
 * 
 * Responsibilities:
 * 1. Manages the registry of available scrapers
 * 2. Runs scrapes for individual sources or all sources
 * 3. Handles the strategy escalation (API → HTTP → Browser)
 *    though for the demo we only use API strategy
 * 4. Returns aggregated results
 * 
 * In a production system, this would also:
 * - Distribute scrapes across worker processes
 * - Implement priority queuing (scrape failing sources less often)
 * - Coordinate proxy allocation across scrapers
 */
class ScraperOrchestrator {
  constructor() {
    // Registry of all available scrapers
    this.scrapers = new Map();

    // Register scrapers for enabled sources
    if (SOURCES.remotive?.enabled) {
      this.scrapers.set('remotive', new RemotiveScraper());
    }
    if (SOURCES.remoteok?.enabled) {
      this.scrapers.set('remoteok', new RemoteOKScraper());
    }
    if (SOURCES.arbeitnow?.enabled) {
      this.scrapers.set('arbeitnow', new ArbeitnowScraper());
    }

    console.log(
      `[Orchestrator] Initialized with ${this.scrapers.size} scrapers: ` +
      Array.from(this.scrapers.keys()).join(', ')
    );

    // Track if a scrape is currently running (prevent concurrent runs)
    this.isRunning = false;
  }

  /**
   * Run a scrape for a specific source.
   * 
   * @param {string} sourceKey — The source to scrape (e.g., "remotive")
   * @returns {object} — Scrape result { session, jobs, skipped, error }
   */
  async scrapeSource(sourceKey) {
    const scraper = this.scrapers.get(sourceKey);
    if (!scraper) {
      throw new Error(`Unknown source: ${sourceKey}. Available: ${Array.from(this.scrapers.keys()).join(', ')}`);
    }

    return scraper.scrape();
  }

  /**
   * Run a scrape for all enabled sources.
   * Sources are scraped sequentially (not in parallel) to avoid
   * overwhelming our network and to respect rate limits.
   * 
   * @returns {object} — Aggregated results
   */
  async scrapeAll() {
    if (this.isRunning) {
      console.warn('[Orchestrator] Scrape already in progress — skipping');
      return {
        status: 'skipped',
        reason: 'Another scrape is already running',
        results: [],
      };
    }

    this.isRunning = true;
    const startTime = Date.now();
    const results = [];

    console.log(`[Orchestrator] Starting full scrape across ${this.scrapers.size} sources`);

    try {
      for (const [key, scraper] of this.scrapers.entries()) {
        console.log(`\n[Orchestrator] --- Scraping ${key} ---`);
        try {
          const result = await scraper.scrape();
          results.push({ source: key, ...result });
        } catch (error) {
          console.error(`[Orchestrator] Fatal error scraping ${key}: ${error.message}`);
          results.push({
            source: key,
            session: null,
            jobs: [],
            error: error.message,
          });
        }
      }
    } finally {
      this.isRunning = false;
    }

    const totalDuration = Date.now() - startTime;
    const totalJobs = results.reduce((sum, r) => sum + (r.jobs?.length || 0), 0);
    const successCount = results.filter(
      (r) => r.session?.status === 'success' || r.session?.status === 'partial'
    ).length;

    console.log(
      `\n[Orchestrator] ✅ Full scrape complete: ` +
      `${successCount}/${results.length} sources succeeded, ` +
      `${totalJobs} total jobs, ${totalDuration}ms`
    );

    return {
      status: 'complete',
      totalDuration,
      totalJobs,
      successCount,
      totalSources: results.length,
      results,
    };
  }

  /**
   * Get the list of available sources and their status.
   */
  getAvailableSources() {
    const sources = [];
    for (const [key, scraper] of this.scrapers.entries()) {
      sources.push({
        key,
        name: scraper.name,
        strategy: scraper.strategy,
        enabled: true,
      });
    }
    return sources;
  }

  /**
   * Check if a scrape is currently running.
   */
  getRunningStatus() {
    return { isRunning: this.isRunning };
  }
}

// Singleton
export default new ScraperOrchestrator();
