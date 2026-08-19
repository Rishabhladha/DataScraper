import { MAX_RETRIES, RETRY_BASE_DELAY_MS, RETRY_MAX_DELAY_MS } from '../config/constants.js';

/**
 * RetryManager — Retries failed requests with exponential backoff + jitter.
 * 
 * WHY EXPONENTIAL BACKOFF:
 * If a request fails (network error, 500, 429), retrying immediately
 * usually fails too. Exponential backoff gives the server time to recover:
 *   Attempt 1: wait 1s
 *   Attempt 2: wait 2s
 *   Attempt 3: wait 4s
 * 
 * WHY JITTER:
 * Without jitter, if 10 scrapers all hit a 429 at the same time,
 * they all retry at exactly the same time → thundering herd → 429 again.
 * Jitter randomizes the retry timing to spread out the load.
 * 
 * WHICH ERRORS ARE RETRYABLE:
 * - 429 (Too Many Requests) — always retry, the server is asking you to slow down
 * - 500, 502, 503, 504 — server errors, likely transient
 * - Network timeouts — might be a blip
 * - NOT 403 (Forbidden) — you're blocked, retrying won't help
 * - NOT 404 (Not Found) — the page doesn't exist
 */
class RetryManager {
  /**
   * Execute a function with retry logic.
   * 
   * @param {Function} fn — The async function to retry
   * @param {object} options — Configuration overrides
   * @returns {Promise<any>} — The result of the function
   * @throws {Error} — After all retries exhausted
   */
  async execute(fn, options = {}) {
    const maxRetries = options.maxRetries || MAX_RETRIES;
    const baseDelay = options.baseDelay || RETRY_BASE_DELAY_MS;
    const maxDelay = options.maxDelay || RETRY_MAX_DELAY_MS;
    const context = options.context || 'unknown';

    let lastError;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await fn(attempt);
      } catch (error) {
        lastError = error;

        // Check if this error is retryable
        if (!this._isRetryable(error)) {
          console.error(
            `[Retry] ${context}: Non-retryable error on attempt ${attempt + 1}: ${error.message}`
          );
          throw error; // Don't waste retries on non-retryable errors
        }

        if (attempt < maxRetries) {
          const delay = this._calculateDelay(attempt, baseDelay, maxDelay);
          console.warn(
            `[Retry] ${context}: Attempt ${attempt + 1}/${maxRetries + 1} failed ` +
            `(${error.message}). Retrying in ${delay}ms...`
          );
          await this._sleep(delay);
        }
      }
    }

    console.error(`[Retry] ${context}: All ${maxRetries + 1} attempts exhausted`);
    throw lastError;
  }

  /**
   * Determine if an error is worth retrying.
   */
  _isRetryable(error) {
    // Network errors (no response received)
    if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT' || error.code === 'ENOTFOUND') {
      return true;
    }

    // HTTP status-based retryability
    const status = error.response?.status;
    if (status) {
      // 429 = rate limited, always retry with backoff
      if (status === 429) return true;
      // 5xx = server error, likely transient
      if (status >= 500 && status < 600) return true;
      // 403 = forbidden/blocked — retrying won't help
      if (status === 403) return false;
      // 404 = not found — resource doesn't exist
      if (status === 404) return false;
      // 400-499 = client error — our request is wrong
      return false;
    }

    // Default: retry (benefit of the doubt for unknown errors)
    return true;
  }

  /**
   * Calculate the delay for a retry attempt.
   * Uses exponential backoff with full jitter (AWS best practice).
   * 
   * Full jitter: random(0, min(maxDelay, baseDelay * 2^attempt))
   * This provides the best spread across retrying clients.
   */
  _calculateDelay(attempt, baseDelay, maxDelay) {
    const exponentialDelay = baseDelay * Math.pow(2, attempt);
    const cappedDelay = Math.min(maxDelay, exponentialDelay);
    // Full jitter: pick a random value between 0 and the capped delay
    return Math.floor(Math.random() * cappedDelay);
  }

  _sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export default new RetryManager();
