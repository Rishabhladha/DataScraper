import { Router } from 'express';
import HealthChecker from '../resilience/HealthChecker.js';
import CircuitBreaker from '../resilience/CircuitBreaker.js';

/**
 * Health API — Pipeline health monitoring for the dashboard.
 * 
 * Endpoints:
 *   GET /api/health           — Overall pipeline health
 *   GET /api/health/events    — Recent health events timeline
 *   GET /api/health/sessions  — Scrape session history
 *   POST /api/health/reset    — Reset a circuit breaker
 */
const router = Router();

/**
 * GET /api/health
 * 
 * Returns the overall health status of the scraping pipeline.
 */
router.get('/', async (req, res) => {
  try {
    const health = await HealthChecker.getOverallHealth();
    res.json(health);
  } catch (error) {
    console.error('[Health API] Error:', error.message);
    res.status(500).json({ error: 'Failed to get health status' });
  }
});

/**
 * GET /api/health/events
 * 
 * Returns recent health events for the dashboard timeline.
 * Query: limit (default: 50)
 */
router.get('/events', async (req, res) => {
  try {
    const limit = Math.min(200, parseInt(req.query.limit) || 50);
    const events = await HealthChecker.getRecentEvents(limit);
    res.json({ events });
  } catch (error) {
    console.error('[Health API] Error fetching events:', error.message);
    res.status(500).json({ error: 'Failed to fetch health events' });
  }
});

/**
 * GET /api/health/sessions
 * 
 * Returns scrape session history.
 * Query: source (optional), limit (default: 20)
 */
router.get('/sessions', async (req, res) => {
  try {
    const { source } = req.query;
    const limit = Math.min(100, parseInt(req.query.limit) || 20);
    const sessions = await HealthChecker.getSessionHistory(source || null, limit);
    res.json({ sessions });
  } catch (error) {
    console.error('[Health API] Error fetching sessions:', error.message);
    res.status(500).json({ error: 'Failed to fetch session history' });
  }
});

/**
 * POST /api/health/reset/:source
 * 
 * Manually reset the circuit breaker for a source.
 * Used when you've fixed a known issue and want to resume scraping.
 */
router.post('/reset/:source', (req, res) => {
  const { source } = req.params;
  CircuitBreaker.reset(source);
  res.json({
    message: `Circuit breaker reset for ${source}`,
    status: CircuitBreaker.getStatus(),
  });
});

export default router;
