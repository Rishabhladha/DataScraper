import axios from 'axios';
import { DEFAULT_HEADERS } from '../config/constants.js';
import UserAgentManager from '../evasion/UserAgentManager.js';
import RequestPacer from '../evasion/RequestPacer.js';
import ProxyRotator from '../evasion/ProxyRotator.js';
import SessionManager from '../evasion/SessionManager.js';
import CircuitBreaker from '../resilience/CircuitBreaker.js';
import RetryManager from '../resilience/RetryManager.js';
import MarkupMonitor from '../resilience/MarkupMonitor.js';
import DataValidator from '../resilience/DataValidator.js';
import Job from '../models/Job.js';
import ScrapeSession from '../models/ScrapeSession.js';
import HealthLog from '../models/HealthLog.js';

/**
 * BaseScraper — Abstract base class for all source-specific scrapers.
 * 
 * This implements the Template Method pattern: the scraping workflow
 * is defined here, but each source overrides the parsing logic.
 * 
 * Workflow for every scrape:
 * 1. Check circuit breaker → should we even try?
 * 2. Create a session log
 * 3. Pace the request (human-like delay)
 * 4. Make the request (with evasion headers)
 * 5. Check for markup changes
 * 6. Parse the response (source-specific)
 * 7. Validate the data
 * 8. Store valid records (upsert to handle duplicates)
 * 9. Update circuit breaker (success/failure)
 * 10. Log the session results
 */
class BaseScraper {
  /**
   * @param {string} sourceKey — Key in the SOURCES registry (e.g., "remotive")
   * @param {object} config — Source configuration from constants.js
   */
  constructor(sourceKey, config) {
    this.sourceKey = sourceKey;
    this.config = config;
    this.name = config.name;
    this.strategy = config.strategy;
  }

  /**
   * Run a full scrape cycle for this source.
   * This is the main entry point — call this from the orchestrator.
   * 
   * @returns {{ session: object, jobs: object[] }} — The session log and scraped jobs
   */
  async scrape() {
    // 1. Check circuit breaker
    const cbCheck = CircuitBreaker.canRequest(this.sourceKey);
    if (!cbCheck.allowed) {
      console.log(`[${this.name}] Circuit breaker is OPEN — skipping scrape. ${cbCheck.message}`);
      return { session: null, jobs: [], skipped: true, reason: cbCheck.message };
    }

    // 2. Create a session log
    const session = await ScrapeSession.create({
      source: this.sourceKey,
      strategy: this.strategy,
      status: 'running',
      circuitBreakerState: cbCheck.state,
    });

    console.log(`[${this.name}] Starting scrape (session: ${session._id}, strategy: ${this.strategy})`);

    try {
      // 3. Pace the request
      const domain = new URL(this.config.baseUrl).hostname;
      const delay = await RequestPacer.pace(domain, {
        minDelay: this.config.rateLimit || 2000,
        maxDelay: (this.config.rateLimit || 2000) * 2,
      });
      console.log(`[${this.name}] Paced for ${delay}ms`);

      // 4. Fetch data (with retry)
      const rawData = await RetryManager.execute(
        () => this._fetchData(),
        { context: this.name, maxRetries: 3 }
      );

      // 5. Check for structural changes
      const markupCheck = await MarkupMonitor.checkForChanges(
        this.sourceKey,
        rawData,
        this.strategy === 'api' ? 'json' : 'html'
      );
      if (markupCheck.changed) {
        console.warn(`[${this.name}] ${markupCheck.details}`);
      }

      // 6. Parse the response (subclass-specific)
      const parsedJobs = await this._parseResponse(rawData);
      console.log(`[${this.name}] Parsed ${parsedJobs.length} job listings`);

      // 7. Validate
      const { valid, invalid, report } = DataValidator.validateBatch(parsedJobs);
      console.log(`[${this.name}] Validation: ${report.message}`);

      if (!report.batchHealthy) {
        // Batch is unhealthy — record as partial failure
        session.errors.push({
          message: report.message,
          code: 'VALIDATION_ANOMALY',
          recoverable: true,
        });

        await HealthLog.create({
          source: this.sourceKey,
          event: 'validation_anomaly',
          severity: 'warning',
          message: report.message,
          metadata: { report },
        });
      }

      // 8. Store valid records (upsert)
      const { newCount, updatedCount } = await this._storeJobs(valid);

      // 9. Record success on circuit breaker
      CircuitBreaker.recordSuccess(this.sourceKey);

      // 10. Update session log
      session.status = report.batchHealthy ? 'success' : 'partial';
      session.jobsFound = parsedJobs.length;
      session.jobsNew = newCount;
      session.jobsUpdated = updatedCount;
      session.jobsInvalid = invalid.length;
      session.completedAt = new Date();
      session.durationMs = Date.now() - session.startedAt.getTime();
      session.circuitBreakerState = CircuitBreaker.canRequest(this.sourceKey).state;
      await session.save();

      // Log success
      await HealthLog.create({
        source: this.sourceKey,
        event: 'scrape_success',
        severity: 'info',
        message: `Scrape complete: ${parsedJobs.length} found, ${newCount} new, ${updatedCount} updated`,
      });

      console.log(
        `[${this.name}] ✅ Scrape complete: ` +
        `${parsedJobs.length} found, ${newCount} new, ${updatedCount} updated, ` +
        `${invalid.length} invalid, ${session.durationMs}ms`
      );

      return { session: session.toObject(), jobs: valid, skipped: false };

    } catch (error) {
      // Record failure
      CircuitBreaker.recordFailure(this.sourceKey, error.message);

      session.status = 'failed';
      session.completedAt = new Date();
      session.durationMs = Date.now() - session.startedAt.getTime();
      session.circuitBreakerState = CircuitBreaker.canRequest(this.sourceKey).state;
      session.errors.push({
        message: error.message,
        code: error.response?.status?.toString() || error.code || 'UNKNOWN',
        recoverable: error.response?.status !== 403,
      });
      await session.save();

      await HealthLog.create({
        source: this.sourceKey,
        event: 'scrape_failure',
        severity: 'error',
        message: `Scrape failed: ${error.message}`,
      });

      console.error(`[${this.name}] ❌ Scrape failed: ${error.message}`);

      return { session: session.toObject(), jobs: [], skipped: false, error: error.message };
    }
  }

  /**
   * Fetch data from the source.
   * Override this in subclasses for custom fetch logic.
   * Default implementation makes an HTTP GET with evasion headers.
   */
  async _fetchData() {
    const url = this.config.apiUrl || this.config.baseUrl;
    const identity = UserAgentManager.getRandomIdentity();
    const proxy = ProxyRotator.getRandom();
    const domain = new URL(url).hostname;
    const referrer = SessionManager.getReferrer(domain, url);
    const cookies = await SessionManager.getCookieString(domain, url);

    const response = await axios.get(url, {
      headers: {
        ...DEFAULT_HEADERS,
        ...identity,
        'Referer': referrer,
        ...(cookies ? { 'Cookie': cookies } : {}),
      },
      proxy: ProxyRotator.formatForAxios(proxy),
      timeout: 30000,
      // Don't follow too many redirects — could be a detection trap
      maxRedirects: 3,
    });

    // Update session tracking
    SessionManager.recordRequest(domain, url);

    // Store any cookies from the response
    if (response.headers['set-cookie']) {
      await SessionManager.setCookies(domain, url, response.headers['set-cookie']);
    }

    return response.data;
  }

  /**
   * Parse the raw response into an array of job objects.
   * MUST be implemented by each subclass.
   * 
   * @param {any} data — The raw response data (JSON object or HTML string)
   * @returns {object[]} — Array of job objects matching the Job schema shape
   */
  async _parseResponse(data) {
    throw new Error(`_parseResponse() must be implemented by ${this.name} scraper`);
  }

  /**
   * Store validated jobs in MongoDB using upsert.
   * Upsert = update if exists (by sourceId+source), insert if new.
   * This prevents duplicates across scrape runs.
   */
  async _storeJobs(jobs) {
    let newCount = 0;
    let updatedCount = 0;

    for (const job of jobs) {
      try {
        const result = await Job.findOneAndUpdate(
          { source: job.source, sourceId: job.sourceId },
          {
            $set: {
              ...job,
              lastSeenAt: new Date(),
              isActive: true,
            },
          },
          {
            upsert: true,
            new: true,
            rawResult: true,
          }
        );

        if (result.lastErrorObject?.updatedExisting) {
          updatedCount++;
        } else {
          newCount++;
        }
      } catch (err) {
        // Log but don't crash — one bad record shouldn't kill the batch
        console.error(`[${this.name}] Failed to store job "${job.title}": ${err.message}`);
      }
    }

    return { newCount, updatedCount };
  }
}

export default BaseScraper;
