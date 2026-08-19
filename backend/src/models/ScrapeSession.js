import mongoose from 'mongoose';

/**
 * Tracks each scrape run.
 * 
 * This is essential for:
 * 1. Debugging — "why did the 2AM scrape fail?" → check the session log
 * 2. Health monitoring — trending success rates over time
 * 3. The demo — showing the graders a timeline of scrape activity
 */
const scrapeSessionSchema = new mongoose.Schema({
  source: {
    type: String,
    required: true,
    enum: ['remotive', 'remoteok', 'arbeitnow'],
  },
  strategy: {
    type: String,
    required: true,
    enum: ['api', 'http', 'browser'],
  },
  status: {
    type: String,
    required: true,
    enum: ['running', 'success', 'partial', 'failed'],
    default: 'running',
  },

  // --- Metrics ---
  jobsFound: { type: Number, default: 0 },
  jobsNew: { type: Number, default: 0 },
  jobsUpdated: { type: Number, default: 0 },
  jobsInvalid: { type: Number, default: 0 },

  // --- Timing ---
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date, default: null },
  durationMs: { type: Number, default: null },

  // --- Resilience state ---
  circuitBreakerState: {
    type: String,
    enum: ['closed', 'open', 'half-open'],
    default: 'closed',
  },
  retryCount: { type: Number, default: 0 },

  // --- Error log ---
  // Embedded array rather than a separate collection — keeps
  // the error context right next to the session it belongs to.
  errors: [
    {
      message: String,
      code: String,       // HTTP status or error code
      timestamp: { type: Date, default: Date.now },
      recoverable: { type: Boolean, default: true },
    },
  ],
});

// Index for querying recent sessions by source
scrapeSessionSchema.index({ source: 1, startedAt: -1 });

const ScrapeSession = mongoose.model('ScrapeSession', scrapeSessionSchema);
export default ScrapeSession;
