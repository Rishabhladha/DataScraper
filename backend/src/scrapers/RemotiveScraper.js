import BaseScraper from './BaseScraper.js';
import { SOURCES } from '../config/constants.js';

/**
 * RemotiveScraper — Scrapes job listings from Remotive.com's public API.
 * 
 * Remotive provides a public REST API at /api/remote-jobs that returns
 * a JSON object with a `jobs` array. No authentication required.
 * 
 * API docs: https://remotive.com/api/remote-jobs
 * 
 * This is our primary demo source because:
 * 1. Public API — no ToS risk
 * 2. Returns rich job data (title, company, description, tags, salary)
 * 3. Reliable and consistently available
 * 4. Demonstrates the full pipeline end-to-end
 */
class RemotiveScraper extends BaseScraper {
  constructor() {
    super('remotive', SOURCES.remotive);
  }

  /**
   * Parse Remotive API response into our standard job format.
   * 
   * Remotive returns:
   * {
   *   "0-legal-notice": "...",
   *   "job-count": 500,
   *   "jobs": [
   *     {
   *       "id": 12345,
   *       "url": "https://remotive.com/remote-jobs/...",
   *       "title": "Senior Frontend Engineer",
   *       "company_name": "Acme Corp",
   *       "company_logo": "https://...",
   *       "category": "Software Development",
   *       "tags": ["react", "typescript"],
   *       "job_type": "full_time",
   *       "publication_date": "2024-01-15T00:00:00",
   *       "candidate_required_location": "Worldwide",
   *       "salary": "$120,000 - $150,000",
   *       "description": "<p>HTML description...</p>"
   *     },
   *     ...
   *   ]
   * }
   */
  async _parseResponse(data) {
    // Defensive: handle unexpected response shapes
    if (!data || !data.jobs || !Array.isArray(data.jobs)) {
      console.warn(`[Remotive] Unexpected response shape — no 'jobs' array found`);
      return [];
    }

    console.log(`[Remotive] API returned ${data.jobs.length} listings (reported: ${data['job-count'] || 'N/A'})`);

    return data.jobs.map((job) => ({
      title: job.title || '',
      company: job.company_name || '',
      location: job.candidate_required_location || 'Remote',
      url: job.url || '',
      description: this._stripHtml(job.description || ''),
      salary: job.salary || null,
      tags: Array.isArray(job.tags) ? job.tags : [],
      category: job.category || 'Other',
      jobType: this._mapJobType(job.job_type),
      source: 'remotive',
      sourceId: String(job.id),
      postedAt: job.publication_date ? new Date(job.publication_date) : null,
      companyLogo: job.company_logo || null,
    }));
  }

  /**
   * Strip HTML tags from description to get plain text.
   * Remotive returns HTML descriptions — we store clean text.
   */
  _stripHtml(html) {
    return html
      .replace(/<[^>]*>/g, ' ')       // Remove tags
      .replace(/&nbsp;/g, ' ')         // Replace HTML entities
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')            // Collapse whitespace
      .trim()
      .substring(0, 5000);             // Truncate to 5K chars
  }

  /**
   * Map Remotive's job type values to our enum.
   */
  _mapJobType(type) {
    if (!type) return 'other';
    const map = {
      'full_time': 'full-time',
      'part_time': 'part-time',
      'contract': 'contract',
      'internship': 'internship',
      'freelance': 'freelance',
    };
    return map[type] || 'other';
  }
}

export default RemotiveScraper;
