import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/**
 * Hook for fetching scraper health data.
 * Polls periodically to keep the dashboard live.
 */
export function useHealth() {
  const [health, setHealth] = useState(null);
  const [events, setEvents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [scraperStatus, setScraperStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchHealth = useCallback(async () => {
    try {
      const [healthRes, eventsRes, sessionsRes, statusRes] = await Promise.all([
        axios.get(`${API_BASE}/api/health`),
        axios.get(`${API_BASE}/api/health/events?limit=30`),
        axios.get(`${API_BASE}/api/health/sessions?limit=20`),
        axios.get(`${API_BASE}/api/scraper/status`),
      ]);

      setHealth(healthRes.data);
      setEvents(eventsRes.data.events);
      setSessions(sessionsRes.data.sessions);
      setScraperStatus(statusRes.data);
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    // Poll every 15 seconds for live dashboard feel
    const interval = setInterval(fetchHealth, 15000);
    return () => clearInterval(interval);
  }, [fetchHealth]);

  /**
   * Trigger a scrape from the dashboard.
   */
  const triggerScrape = useCallback(async (source = 'all') => {
    try {
      await axios.post(`${API_BASE}/api/scraper/run`, { source });
      // Refetch after a short delay to show the running status
      setTimeout(fetchHealth, 2000);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.response?.data?.error || err.message };
    }
  }, [fetchHealth]);

  /**
   * Reset a circuit breaker from the dashboard.
   */
  const resetCircuitBreaker = useCallback(async (source) => {
    try {
      await axios.post(`${API_BASE}/api/health/reset/${source}`);
      await fetchHealth();
      return { success: true };
    } catch (err) {
      return { success: false, error: err.response?.data?.error || err.message };
    }
  }, [fetchHealth]);

  return {
    health,
    events,
    sessions,
    scraperStatus,
    loading,
    error,
    triggerScrape,
    resetCircuitBreaker,
    refetch: fetchHealth,
  };
}
