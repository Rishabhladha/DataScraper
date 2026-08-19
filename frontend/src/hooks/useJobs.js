import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

/**
 * Hook for fetching and managing job listings.
 * Handles pagination, search, filtering, and loading states.
 */
export function useJobs() {
  const [jobs, setJobs] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [params, setParams] = useState({
    page: 1,
    limit: 18,
    search: '',
    source: '',
    category: '',
  });

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      query.set('page', params.page);
      query.set('limit', params.limit);
      if (params.search) query.set('search', params.search);
      if (params.source) query.set('source', params.source);
      if (params.category) query.set('category', params.category);

      const res = await axios.get(`${API_BASE}/api/jobs?${query.toString()}`);
      setJobs(res.data.jobs);
      setPagination(res.data.pagination);
    } catch (err) {
      setError(err.response?.data?.error || err.message);
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, [params]);

  const fetchStats = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/jobs/stats`);
      setStats(res.data);
    } catch (err) {
      console.error('Failed to fetch stats:', err.message);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const setPage = (page) => setParams((p) => ({ ...p, page }));
  const setSearch = (search) => setParams((p) => ({ ...p, search, page: 1 }));
  const setSource = (source) => setParams((p) => ({ ...p, source, page: 1 }));
  const setCategory = (category) => setParams((p) => ({ ...p, category, page: 1 }));

  return {
    jobs,
    pagination,
    stats,
    loading,
    error,
    params,
    setPage,
    setSearch,
    setSource,
    setCategory,
    refetch: fetchJobs,
    refetchStats: fetchStats,
  };
}
