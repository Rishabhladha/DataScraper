import CircuitBreaker from './CircuitBreaker.js';
import MarkupMonitor from './MarkupMonitor.js';
import ScrapeSession from '../models/ScrapeSession.js';
import HealthLog from '../models/HealthLog.js';
import { SOURCES } from '../config/constants.js';

/**
 * HealthChecker — Aggregates health metrics across the scraping pipeline.
 * 
 * Provides a single endpoint for the dashboard to understand:
 * - Which sources are up/down?
 * - What's the success rate trend?
 * - Are circuit breakers tripped?
 * - When was the last successful scrape?
 */
class HealthChecker {
  /**
   * Get the overall pipeline health status.
   */
  async getOverallHealth() {
    const circuitBreakerStatus = CircuitBreaker.getStatus();
    const markupStatus = MarkupMonitor.getStatus();

    // Get recent session data for each source
    const sourceHealth = {};
    for (const [key, config] of Object.entries(SOURCES)) {
      if (!config.enabled) continue;

      const recentSessions = await ScrapeSession.find({ source: key })
        .sort({ startedAt: -1 })
        .limit(10)
        .lean();

      const lastSuccess = recentSessions.find((s) => s.status === 'success');
      const successRate = recentSessions.length > 0
        ? recentSessions.filter((s) => s.status === 'success').length / recentSessions.length
        : null;

      sourceHealth[key] = {
        name: config.name,
        enabled: config.enabled,
        strategy: config.strategy,
        circuitBreaker: circuitBreakerStatus[key] || { state: 'closed', failureCount: 0 },
        markup: markupStatus[key] || { hasBaseline: false },
        lastSuccess: lastSuccess
          ? {
              at: lastSuccess.completedAt || lastSuccess.startedAt,
              jobsFound: lastSuccess.jobsFound,
              durationMs: lastSuccess.durationMs,
            }
          : null,
        successRate: successRate !== null ? Math.round(successRate * 100) : null,
        recentSessionCount: recentSessions.length,
      };
    }

    // Determine overall status
    const allStates = Object.values(sourceHealth).map(
      (s) => s.circuitBreaker?.state || 'closed'
    );
    const overallStatus = allStates.every((s) => s === 'closed')
      ? 'healthy'
      : allStates.every((s) => s === 'open')
        ? 'critical'
        : 'degraded';

    return {
      status: overallStatus,
      timestamp: new Date(),
      sources: sourceHealth,
    };
  }

  /**
   * Get recent health events for the dashboard timeline.
   */
  async getRecentEvents(limit = 50) {
    return HealthLog.find()
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();
  }

  /**
   * Get scrape session history for a specific source or all sources.
   */
  async getSessionHistory(source = null, limit = 20) {
    const query = source ? { source } : {};
    return ScrapeSession.find(query)
      .sort({ startedAt: -1 })
      .limit(limit)
      .lean();
  }
}

export default new HealthChecker();
