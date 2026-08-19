import cron from 'node-cron';
import ScraperOrchestrator from '../scrapers/ScraperOrchestrator.js';
import { SCRAPE_INTERVAL_HOURS } from '../config/constants.js';

/**
 * CronManager — Schedules periodic scrape jobs.
 * 
 * Runs a full scrape across all sources at a configurable interval
 * (default: every 6 hours). This keeps the job listings fresh without
 * manual intervention.
 * 
 * Scheduling choices:
 * - Every 6 hours is polite enough to not stress public APIs
 * - We use node-cron rather than external schedulers (Render cron, etc.)
 *   for simplicity on free tier hosting
 * - The orchestrator prevents concurrent runs, so overlapping cron
 *   triggers are harmless
 */
class CronManager {
  constructor() {
    this.task = null;
    this.isStarted = false;
  }

  /**
   * Start the scheduled scraping job.
   */
  start() {
    if (this.isStarted) {
      console.log('[Cron] Scheduler already running');
      return;
    }

    // Convert hours to cron expression (e.g., 6 hours → "0 */6 * * *")
    const cronExpression = `0 */${SCRAPE_INTERVAL_HOURS} * * *`;

    this.task = cron.schedule(cronExpression, async () => {
      console.log(`\n[Cron] === Scheduled scrape triggered at ${new Date().toISOString()} ===`);
      try {
        await ScraperOrchestrator.scrapeAll();
      } catch (error) {
        console.error('[Cron] Scheduled scrape failed:', error.message);
      }
    });

    this.isStarted = true;
    console.log(
      `[Cron] Scheduler started — scraping every ${SCRAPE_INTERVAL_HOURS} hours ` +
      `(cron: ${cronExpression})`
    );
  }

  /**
   * Stop the scheduled job.
   */
  stop() {
    if (this.task) {
      this.task.stop();
      this.isStarted = false;
      console.log('[Cron] Scheduler stopped');
    }
  }

  /**
   * Get scheduler status.
   */
  getStatus() {
    return {
      isRunning: this.isStarted,
      intervalHours: SCRAPE_INTERVAL_HOURS,
    };
  }
}

export default new CronManager();
