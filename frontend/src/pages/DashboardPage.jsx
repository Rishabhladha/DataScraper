import { useState } from 'react';
import { useHealth } from '../hooks/useHealth';
import HealthPanel from '../components/HealthPanel';

/**
 * DashboardPage — Operations view with health monitoring,
 * scraper controls, session history, and terminal-styled event log.
 */
export default function DashboardPage() {
  const {
    health, events, sessions, scraperStatus,
    loading, error, triggerScrape, resetCircuitBreaker, refetch,
  } = useHealth();

  const [scraping, setScraping] = useState(false);
  const [notification, setNotification] = useState(null);

  const handleTriggerScrape = async (source = 'all') => {
    setScraping(true);
    setNotification(null);
    const result = await triggerScrape(source);
    setScraping(false);

    if (result.success) {
      setNotification({ type: 'success', message: `Scrape started for ${source === 'all' ? 'all sources' : source}` });
    } else {
      setNotification({ type: 'error', message: result.error });
    }

    setTimeout(() => setNotification(null), 5000);
  };

  const handleReset = async (source) => {
    const result = await resetCircuitBreaker(source);
    if (result.success) {
      setNotification({ type: 'success', message: `Circuit breaker reset for ${source}` });
    } else {
      setNotification({ type: 'error', message: result.error });
    }
    setTimeout(() => setNotification(null), 5000);
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner" />
        <div className="loading-text">Loading operations data...</div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-heading animate-in">
        <h1>Operations</h1>
        <p>Pipeline health, scraper controls, and event log.</p>
      </div>

      {/* Notification */}
      {notification && (
        <div className={`toast ${notification.type}`}>
          {notification.type === 'success' ? '✓' : '✕'} {notification.message}
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="toast error">
          {error}. Make sure the backend is running and MongoDB is connected.
        </div>
      )}

      {/* Controls */}
      <div className="section-header">
        <div>
          <div className="section-title">Scraper Controls</div>
          <div className="section-description">Trigger scrapes or manage individual sources</div>
        </div>
      </div>

      <div className="controls-row">
        <button
          className="btn btn-primary"
          onClick={() => handleTriggerScrape('all')}
          disabled={scraping || scraperStatus?.isRunning}
        >
          {scraping || scraperStatus?.isRunning ? 'Scraping...' : 'Scrape all sources'}
        </button>

        {scraperStatus?.sources?.map((source) => (
          <button
            key={source.key}
            className="btn btn-secondary btn-sm"
            onClick={() => handleTriggerScrape(source.key)}
            disabled={scraping || scraperStatus?.isRunning}
          >
            {source.name}
          </button>
        ))}

        <button
          className="btn btn-secondary"
          onClick={refetch}
          style={{ marginLeft: 'auto' }}
        >
          Refresh
        </button>
      </div>

      {/* Health Panel */}
      <div className="section-header" style={{ marginTop: 'var(--sp-8)' }}>
        <div>
          <div className="section-title">Pipeline Health</div>
          <div className="section-description">Circuit breaker states and success rates</div>
        </div>
      </div>
      <HealthPanel health={health} onResetCircuitBreaker={handleReset} />

      {/* Session History */}
      <div className="section-header" style={{ marginTop: 'var(--sp-8)' }}>
        <div>
          <div className="section-title">Session History</div>
          <div className="section-description">Recent scrape runs with metrics</div>
        </div>
      </div>

      {sessions.length > 0 ? (
        <div className="card" style={{ padding: 0, overflow: 'auto' }}>
          <table className="session-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>Status</th>
                <th>Strategy</th>
                <th>Found</th>
                <th>New</th>
                <th>Invalid</th>
                <th>Duration</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session._id}>
                  <td style={{ fontWeight: 500, color: 'var(--chalk)' }}>
                    {capitalize(session.source)}
                  </td>
                  <td>
                    <span className={`badge ${
                      session.status === 'success' ? 'success' :
                        session.status === 'partial' ? 'warning' :
                          session.status === 'running' ? 'info' : 'error'
                    }`}>
                      {session.status}
                    </span>
                  </td>
                  <td className="mono">{session.strategy}</td>
                  <td className="mono">{session.jobsFound}</td>
                  <td className="mono" style={{ color: 'var(--status-ok)' }}>
                    +{session.jobsNew}
                  </td>
                  <td className="mono" style={{
                    color: session.jobsInvalid > 0 ? 'var(--status-err)' : 'var(--zinc-600)',
                  }}>
                    {session.jobsInvalid}
                  </td>
                  <td className="mono">
                    {session.durationMs ? `${(session.durationMs / 1000).toFixed(1)}s` : '—'}
                  </td>
                  <td className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--zinc-600)' }}>
                    {formatTimestamp(session.startedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-state-icon">∅</div>
          <div className="empty-state-title">No sessions yet</div>
          <div className="empty-state-description">
            Trigger a scrape above to see session data here.
          </div>
        </div>
      )}

      {/* Terminal Event Log */}
      <div className="section-header" style={{ marginTop: 'var(--sp-8)' }}>
        <div>
          <div className="section-title">Event Log</div>
          <div className="section-description">Pipeline events in real time</div>
        </div>
      </div>

      {events.length > 0 ? (
        <div className="terminal-log animate-in">
          <div className="terminal-header">
            <span className="terminal-dot red" />
            <span className="terminal-dot yellow" />
            <span className="terminal-dot green" />
            <span className="terminal-title">jobpulse — health events</span>
          </div>
          <div className="terminal-body">
            {events.map((event) => (
              <div key={event._id} className="terminal-line">
                <span className="terminal-time">{formatTimestamp(event.timestamp)}</span>
                <span className={`terminal-severity ${event.severity}`}>
                  {event.severity}
                </span>
                <span className="terminal-source">[{capitalize(event.source)}]</span>
                <span className="terminal-msg">{event.message}</span>
              </div>
            ))}
            <div className="terminal-line" style={{ color: 'var(--zinc-600)' }}>
              <span className="terminal-time">now</span>
              <span className="terminal-msg">
                waiting for events<span className="terminal-cursor" />
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="empty-state">
          <div className="empty-state-icon">▸</div>
          <div className="empty-state-title">No events yet</div>
          <div className="empty-state-description">
            Events will stream here as the scraper runs.
          </div>
        </div>
      )}
    </div>
  );
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatTimestamp(dateStr) {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
  return date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
