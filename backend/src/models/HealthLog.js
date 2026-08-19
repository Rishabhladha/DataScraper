import mongoose from 'mongoose';

/**
 * Health events log.
 * 
 * Captures significant pipeline events: circuit breaker trips,
 * markup changes detected, validation anomalies, etc.
 * Displayed on the dashboard timeline so you can see at a glance
 * when things went wrong and what the system did about it.
 */
const healthLogSchema = new mongoose.Schema({
  source: {
    type: String,
    required: true,
  },
  event: {
    type: String,
    required: true,
    enum: [
      'circuit_breaker_opened',
      'circuit_breaker_closed',
      'circuit_breaker_half_open',
      'markup_change_detected',
      'validation_anomaly',
      'rate_limit_detected',
      'scrape_success',
      'scrape_failure',
      'proxy_burned',
      'source_recovered',
    ],
  },
  severity: {
    type: String,
    enum: ['info', 'warning', 'error', 'critical'],
    default: 'info',
  },
  message: {
    type: String,
    required: true,
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true,
  },
});

// TTL index: auto-delete logs older than 30 days to prevent unbounded growth
healthLogSchema.index({ timestamp: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

const HealthLog = mongoose.model('HealthLog', healthLogSchema);
export default HealthLog;
