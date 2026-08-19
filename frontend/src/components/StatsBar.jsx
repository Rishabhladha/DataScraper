/**
 * StatsBar — Compact inline stats with mono values.
 * Replaces the old 4-card grid with a quiet horizontal strip.
 */
export default function StatsBar({ stats }) {
  if (!stats) return null;

  const sourceCount = stats.bySource ? Object.keys(stats.bySource).length : 0;
  const sourceBreakdown = stats.bySource
    ? Object.entries(stats.bySource)
        .map(([k, v]) => `${capitalize(k)} ${v}`)
        .join(' · ')
    : null;

  return (
    <div className="stats-inline animate-in">
      <div className="stat-item">
        <span className="stat-item-value">{stats.totalJobs?.toLocaleString() || 0}</span>
        <span className="stat-item-label">listings</span>
      </div>

      <div className="stat-item">
        <span className="stat-item-value">{sourceCount}</span>
        <span className="stat-item-label">sources {sourceBreakdown ? `(${sourceBreakdown})` : ''}</span>
      </div>

      <div className="stat-item">
        <span className="stat-item-value">+{stats.recentActivity || 0}</span>
        <span className="stat-item-label">last 24h</span>
      </div>

      {stats.byCategory?.[0] && (
        <div className="stat-item">
          <span className="stat-item-value" style={{ fontSize: 'var(--text-base)' }}>
            {stats.byCategory[0].category}
          </span>
          <span className="stat-item-label">top category ({stats.byCategory[0].count})</span>
        </div>
      )}
    </div>
  );
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
