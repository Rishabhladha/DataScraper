import {
  JOB_TITLE_MIN_LENGTH,
  JOB_TITLE_MAX_LENGTH,
  BATCH_INVALID_THRESHOLD,
} from '../config/constants.js';

/**
 * DataValidator — Validates scraped job listings before storage.
 * 
 * WHY THIS MATTERS:
 * When a scraper breaks silently (markup changed, empty response, CAPTCHA page
 * returned instead of data), you don't get errors — you get garbage data.
 * Without validation, your database fills up with entries like:
 *   { title: "Please verify you are human", company: null, url: "" }
 * 
 * This validator:
 * 1. Checks each individual record against a schema
 * 2. Checks the batch as a whole for anomalies (too many invalids = something broke)
 * 3. Returns both valid records and a detailed report of what was rejected and why
 */
class DataValidator {
  /**
   * Validate a single job listing.
   * 
   * @param {object} job — The raw scraped job data
   * @returns {{ valid: boolean, errors: string[], cleaned: object }}
   */
  validateJob(job) {
    const errors = [];

    // --- Required fields ---
    if (!job.title || typeof job.title !== 'string') {
      errors.push('Missing or invalid title');
    } else if (job.title.trim().length < JOB_TITLE_MIN_LENGTH) {
      errors.push(`Title too short (${job.title.trim().length} chars, min ${JOB_TITLE_MIN_LENGTH})`);
    } else if (job.title.trim().length > JOB_TITLE_MAX_LENGTH) {
      errors.push(`Title too long (${job.title.trim().length} chars, max ${JOB_TITLE_MAX_LENGTH})`);
    }

    if (!job.company || typeof job.company !== 'string') {
      errors.push('Missing or invalid company');
    }

    if (!job.url || typeof job.url !== 'string') {
      errors.push('Missing or invalid URL');
    } else if (!this._isValidUrl(job.url)) {
      errors.push(`Invalid URL format: ${job.url}`);
    }

    if (!job.source || typeof job.source !== 'string') {
      errors.push('Missing source identifier');
    }

    if (!job.sourceId) {
      errors.push('Missing sourceId (needed for deduplication)');
    }

    // --- Content quality checks ---
    // Detect CAPTCHA/block pages that got parsed as job data
    const suspiciousPatterns = [
      /captcha/i,
      /verify.*human/i,
      /access.*denied/i,
      /blocked/i,
      /rate.*limit/i,
      /cloudflare/i,
      /please.*wait/i,
    ];

    const titleAndDesc = `${job.title || ''} ${job.description || ''}`;
    for (const pattern of suspiciousPatterns) {
      if (pattern.test(titleAndDesc)) {
        errors.push(`Suspicious content detected (possible block page): matched ${pattern}`);
        break;
      }
    }

    // --- Clean the valid data ---
    const cleaned = errors.length === 0
      ? {
          title: job.title.trim(),
          company: (job.company || '').trim(),
          location: (job.location || 'Not specified').trim(),
          url: job.url.trim(),
          description: (job.description || '').substring(0, 5000).trim(),
          salary: job.salary ? job.salary.trim() : null,
          tags: Array.isArray(job.tags) ? job.tags.filter(Boolean) : [],
          category: (job.category || 'Other').trim(),
          jobType: this._normalizeJobType(job.jobType),
          source: job.source,
          sourceId: String(job.sourceId),
          postedAt: job.postedAt ? new Date(job.postedAt) : null,
          scrapedAt: new Date(),
          lastSeenAt: new Date(),
          isActive: true,
        }
      : null;

    return { valid: errors.length === 0, errors, cleaned };
  }

  /**
   * Validate a batch of job listings.
   * Returns valid records and a batch-level health report.
   * 
   * @param {object[]} jobs — Array of raw scraped jobs
   * @returns {{ valid: object[], invalid: object[], report: object }}
   */
  validateBatch(jobs) {
    if (!Array.isArray(jobs) || jobs.length === 0) {
      return {
        valid: [],
        invalid: [],
        report: {
          total: 0,
          validCount: 0,
          invalidCount: 0,
          invalidRate: 0,
          batchHealthy: false,
          message: 'Empty batch — no data to validate',
        },
      };
    }

    const valid = [];
    const invalid = [];

    for (const job of jobs) {
      const result = this.validateJob(job);
      if (result.valid) {
        valid.push(result.cleaned);
      } else {
        invalid.push({ original: job, errors: result.errors });
      }
    }

    const invalidRate = invalid.length / jobs.length;
    const batchHealthy = invalidRate < BATCH_INVALID_THRESHOLD;

    const report = {
      total: jobs.length,
      validCount: valid.length,
      invalidCount: invalid.length,
      invalidRate: Math.round(invalidRate * 100),
      batchHealthy,
      message: batchHealthy
        ? `Batch OK: ${valid.length}/${jobs.length} valid (${Math.round(invalidRate * 100)}% invalid)`
        : `⚠️ Batch UNHEALTHY: ${invalid.length}/${jobs.length} invalid (${Math.round(invalidRate * 100)}%) — possible source issue`,
      topErrors: this._summarizeErrors(invalid),
    };

    if (!batchHealthy) {
      console.warn(`[DataValidator] ${report.message}`);
    }

    return { valid, invalid, report };
  }

  /**
   * Summarize the most common validation errors in a batch.
   */
  _summarizeErrors(invalid) {
    const errorCounts = {};
    for (const item of invalid) {
      for (const error of item.errors) {
        errorCounts[error] = (errorCounts[error] || 0) + 1;
      }
    }

    return Object.entries(errorCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([error, count]) => ({ error, count }));
  }

  /**
   * Normalize job type strings into our enum values.
   */
  _normalizeJobType(type) {
    if (!type) return 'other';

    const normalized = type.toLowerCase().trim();
    const map = {
      'full-time': 'full-time', 'full_time': 'full-time', 'fulltime': 'full-time',
      'part-time': 'part-time', 'part_time': 'part-time', 'parttime': 'part-time',
      'contract': 'contract', 'contractor': 'contract',
      'internship': 'internship', 'intern': 'internship',
      'freelance': 'freelance', 'freelancer': 'freelance',
    };

    return map[normalized] || 'other';
  }

  /**
   * Basic URL validation.
   */
  _isValidUrl(string) {
    try {
      const url = new URL(string);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }
}

export default new DataValidator();
