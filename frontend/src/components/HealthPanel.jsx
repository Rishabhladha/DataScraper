/**
 * HealthPanel — Per-source health cards with pulsing status dots.
 * Uses status colors only (green/amber/red), no decorative color.
 */
export default function HealthPanel({ health, onResetCircuitBreaker }) {
  if (!health || !health.sources) {
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
        <div className="loading-text">Loading health data...</div>
      </div>
    );
  }

  const statusMap = {
    healthy: { text: 'All systems operational', className: 'healthy' },
    degraded: { text: 'Partial degradation detected', className: 'degraded' },
    critical: { text: 'All sources down', className: 'critical' },
  };

  const overall = statusMap[health.status] || statusMap.healthy;
  const dotClass = health.status === 'healthy' ? 'ok' : health.status === 'degraded' ? 'warn' : 'err';

  return (
    <div>
      <div className={`status-banner ${overall.className}`}>
        <span className={`status-dot ${dotClass}`} />
        {overall.text}
      </div>

      <div className="health-grid">
        {Object.entries(health.sources).map(([key, source]) => (
          <SourceCard
            key={key}
            sourceKey={key}
            source={source}
            onReset={onResetCircuitBreaker}
          />
        ))}
      </div>
    </div>
  );
}

function SourceCard({ sourceKey, source, onReset }) {
  const cbState = source.circuitBreaker?.state || 'closed';
  const dotClass = cbState === 'closed' ? 'ok' : cbState === 'open' ? 'err' : 'warn';
  const badgeClass = cbState === 'closed' ? 'success' : cbState === 'open' ? 'error' : 'warning';

  return (
    <div className="health-source-card animate-in">
      <div className="health-source-header">
        <div className="health-source-name">
          <span className={`status-dot ${dotClass}`} />
          {source.name}
        </div>
        <span className={`badge ${badgeClass}`}>
          {cbState}
        </span>
      </div>

      <div className="health-source-stats">
        <div className="health-stat">
          <div className="health-stat-label">Strategy</div>
          <div className="health-stat-value">
            {source.strategy?.toUpperCase()}
          </div>
        </div>

        <div className="health-stat">
          <div className="health-stat-label">Success</div>
          <div className="health-stat-value" style={{
            color: source.successRate >= 80
              ? 'var(--status-ok)'
              : source.successRate >= 50
                ? 'var(--status-warn)'
                : 'var(--status-err)',
          }}>
            {source.successRate !== null ? `${source.successRate}%` : '—'}
          </div>
        </div>

        <div className="health-stat">
          <div className="health-stat-label">Last OK</div>
          <div className="health-stat-value" style={{ fontSize: 'var(--text-xs)' }}>
            {source.lastSuccess
              ? formatTimestamp(source.lastSuccess.at)
              : 'Never'}
          </div>
        </div>

        <div className="health-stat">
          <div className="health-stat-label">Jobs</div>
          <div className="health-stat-value" style={{ color: 'var(--ember)' }}>
            {source.lastSuccess?.jobsFound || 0}
          </div>
        </div>
      </div>

      {cbState === 'open' && (
        <button
          className="btn btn-danger btn-sm"
          style={{ marginTop: 'var(--sp-4)', width: '100%' }}
          onClick={() => onReset(sourceKey)}
        >
          Reset circuit breaker
        </button>
      )}
    </div>
  );
}

function formatTimestamp(dateStr) {
  if (!dateStr) return 'Never';
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
  return date.toLocaleDateString();
}
