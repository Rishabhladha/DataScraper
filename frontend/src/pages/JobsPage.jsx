import { useState, useCallback, useRef } from 'react';
import { useJobs } from '../hooks/useJobs';
import JobCard from '../components/JobCard';
import StatsBar from '../components/StatsBar';

/**
 * JobsPage — Browse scraped job listings with search and filters.
 * Hero stat up top, then compact inline stats, then cards grid.
 */
export default function JobsPage() {
  const {
    jobs, pagination, stats, loading, error,
    params, setPage, setSearch, setSource, setCategory,
  } = useJobs();

  const [searchInput, setSearchInput] = useState('');
  const searchTimeout = useRef(null);

  const handleSearchChange = useCallback((e) => {
    const value = e.target.value;
    setSearchInput(value);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => setSearch(value), 400);
  }, [setSearch]);

  return (
    <div>
      {/* Hero stat */}
      <div className="hero-stat animate-in">
        <span className="hero-number">
          {stats ? stats.totalJobs?.toLocaleString() : '—'}
        </span>
        <span className="hero-label">
          listings pulled from{' '}
          <strong>
            {stats?.bySource ? Object.keys(stats.bySource).length : '—'} sources
          </strong>
        </span>
      </div>

      <StatsBar stats={stats} />

      {/* Search & Filters */}
      <div className="search-bar">
        <input
          type="text"
          className="search-input"
          placeholder="Search by title, company, or keyword..."
          value={searchInput}
          onChange={handleSearchChange}
          id="job-search-input"
        />
        <select
          className="filter-select"
          value={params.source}
          onChange={(e) => setSource(e.target.value)}
          id="source-filter"
        >
          <option value="">All Sources</option>
          <option value="remotive">Remotive</option>
          <option value="remoteok">RemoteOK</option>
          <option value="arbeitnow">Arbeitnow</option>
        </select>
        <select
          className="filter-select"
          value={params.category}
          onChange={(e) => setCategory(e.target.value)}
          id="category-filter"
        >
          <option value="">All Categories</option>
          <option value="Software Development">Software Dev</option>
          <option value="Design">Design</option>
          <option value="Marketing">Marketing</option>
          <option value="DevOps">DevOps</option>
          <option value="Data">Data</option>
          <option value="Product">Product</option>
        </select>
      </div>

      {/* Error */}
      {error && (
        <div className="toast error" style={{ marginBottom: 'var(--sp-6)' }}>
          Failed to load jobs: {error}. Make sure the backend is running.
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="loading-container">
          <div className="loading-spinner" />
          <div className="loading-text">Fetching listings...</div>
        </div>
      )}

      {/* Empty */}
      {!loading && !error && jobs.length === 0 && (
        <div className="empty-state">
          <div className="empty-state-icon">∅</div>
          <div className="empty-state-title">No listings found</div>
          <div className="empty-state-description">
            {params.search || params.source || params.category
              ? 'Try adjusting your filters or search term.'
              : 'The scraper hasn\'t run yet. Head to Operations to trigger a scrape.'}
          </div>
        </div>
      )}

      {/* Job Cards */}
      {!loading && jobs.length > 0 && (
        <>
          <div className="jobs-grid">
            {jobs.map((job, i) => (
              <JobCard key={job._id} job={job} index={i} />
            ))}
          </div>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="pagination">
              <button
                className="page-btn"
                onClick={() => setPage(pagination.page - 1)}
                disabled={!pagination.hasPrevPage}
              >
                ← Prev
              </button>

              {generatePageNumbers(pagination.page, pagination.totalPages).map((pageNum, i) => (
                pageNum === '...' ? (
                  <span key={`dots-${i}`} className="page-info">...</span>
                ) : (
                  <button
                    key={pageNum}
                    className={`page-btn ${pageNum === pagination.page ? 'active' : ''}`}
                    onClick={() => setPage(pageNum)}
                  >
                    {pageNum}
                  </button>
                )
              ))}

              <button
                className="page-btn"
                onClick={() => setPage(pagination.page + 1)}
                disabled={!pagination.hasNextPage}
              >
                Next →
              </button>

              <span className="page-info">
                {pagination.totalCount.toLocaleString()} total
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Smart page numbers with ellipsis.
 */
function generatePageNumbers(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages = new Set([1, total, current]);
  for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) {
    pages.add(i);
  }

  const sorted = Array.from(pages).sort((a, b) => a - b);
  const result = [];

  for (let i = 0; i < sorted.length; i++) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push('...');
    }
    result.push(sorted[i]);
  }

  return result;
}
