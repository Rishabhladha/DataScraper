/**
 * JobCard — Single job listing card.
 * Left ember border on hover, no emoji, clean hierarchy.
 */
export default function JobCard({ job, index }) {
  const handleClick = () => {
    if (job.url) {
      window.open(job.url, '_blank', 'noopener,noreferrer');
    }
  };

  const timeAgo = formatTimeAgo(job.postedAt || job.scrapedAt);

  return (
    <div
      className={`job-card animate-in animate-delay-${(index % 4) + 1}`}
      onClick={handleClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && handleClick()}
    >
      <div className="job-card-header">
        <div>
          <div className="job-title">{job.title}</div>
          <div className="job-company">{job.company}</div>
        </div>
        <span className="job-source">{job.source}</span>
      </div>

      <div className="job-meta">
        <span className="job-meta-item">{job.location || 'Remote'}</span>
        {job.jobType && job.jobType !== 'other' && (
          <span className="job-meta-item">{formatJobType(job.jobType)}</span>
        )}
        <span className="job-meta-item">{timeAgo}</span>
      </div>

      {job.salary && <div className="job-salary">{job.salary}</div>}

      {job.description && (
        <p style={{
          fontSize: 'var(--text-xs)',
          color: 'var(--zinc-600)',
          lineHeight: 1.6,
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}>
          {job.description}
        </p>
      )}

      {job.tags?.length > 0 && (
        <div className="job-tags">
          {job.tags.slice(0, 5).map((tag, i) => (
            <span key={i} className="job-tag">{tag}</span>
          ))}
          {job.tags.length > 5 && (
            <span className="job-tag">+{job.tags.length - 5}</span>
          )}
        </div>
      )}
    </div>
  );
}

function formatJobType(type) {
  return type
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('-');
}

function formatTimeAgo(dateStr) {
  if (!dateStr) return 'Unknown';

  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}
