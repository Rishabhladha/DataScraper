import BaseScraper from './BaseScraper.js';
import { SOURCES } from '../config/constants.js';

/**
 * ArbeitnowScraper — Scrapes job listings from Arbeitnow's public API.
 * 
 * Arbeitnow provides a free, public job board API.
 * API docs: https://www.arbeitnow.com/api/job-board-api
 * 
 * Response is paginated with `data`, `links`, and `meta` fields.
 * We scrape the first page for the demo (typically 100+ listings).
 */
class ArbeitnowScraper extends BaseScraper {
  constructor() {
    super('arbeitnow', SOURCES.arbeitnow);
  }

  /**
   * Parse Arbeitnow API response.
   * 
   * Response shape:
   * {
   *   "data": [
   *     {
   *       "slug": "senior-frontend-dev-acme",
   *       "company_name": "Acme Corp",
   *       "title": "Senior Frontend Developer",
   *       "description": "HTML description...",
   *       "remote": true,
   *       "url": "https://www.arbeitnow.com/view/...",
   *       "tags": ["react", "typescript"],
   *       "job_types": ["full-time"],
   *       "location": "Berlin, Germany",
   *       "created_at": 1705334400
   *     }
   *   ],
   *   "links": { "first": "...", "last": "...", "prev": null, "next": "..." },
   *   "meta": { "current_page": 1, "total": 500, ... }
   * }
   */
  async _parseResponse(data) {
    // Handle both paginated and flat response formats
    const jobs = data.data || data;
    
    if (!Array.isArray(jobs)) {
      console.warn(`[Arbeitnow] Unexpected response shape — expected array in 'data' field`);
      return [];
    }

    console.log(`[Arbeitnow] API returned ${jobs.length} listings (total: ${data.meta?.total || 'N/A'})`);

    return jobs.map((job) => ({
      title: job.title || '',
      company: job.company_name || '',
      location: job.location || (job.remote ? 'Remote' : 'Not specified'),
      url: job.url || `https://www.arbeitnow.com/view/${job.slug}`,
      description: this._stripHtml(job.description || ''),
      salary: null, // Arbeitnow doesn't typically include salary
      tags: Array.isArray(job.tags) ? job.tags : [],
      category: this._inferCategory(job.tags || [], job.title || ''),
      jobType: this._mapJobType(job.job_types),
      source: 'arbeitnow',
      sourceId: job.slug || String(Date.now() + Math.random()),
      postedAt: job.created_at ? new Date(job.created_at * 1000) : null,
    }));
  }

  /**
   * Map Arbeitnow's job_types array to our enum.
   */
  _mapJobType(types) {
    if (!Array.isArray(types) || types.length === 0) return 'other';
    const primary = types[0].toLowerCase();
    const map = {
      'full-time': 'full-time', 'full time': 'full-time',
      'part-time': 'part-time', 'part time': 'part-time',
      'contract': 'contract',
      'internship': 'internship',
      'freelance': 'freelance',
    };
    return map[primary] || 'other';
  }

  /**
   * Infer category from tags and title.
   */
  _inferCategory(tags, title) {
    const combined = [...tags, ...title.split(/\s+/)].map((t) => t.toLowerCase());

    const categories = {
      'Software Development': ['developer', 'engineer', 'react', 'javascript', 'python', 'java', 'fullstack', 'frontend', 'backend'],
      'Design': ['designer', 'ui', 'ux', 'figma', 'graphic'],
      'Marketing': ['marketing', 'seo', 'content', 'growth'],
      'DevOps': ['devops', 'sre', 'infrastructure', 'cloud', 'aws'],
      'Data': ['data', 'analyst', 'ml', 'ai', 'machine learning'],
      'Product': ['product', 'manager', 'owner'],
    };

    for (const [category, keywords] of Object.entries(categories)) {
      if (combined.some((w) => keywords.includes(w))) {
        return category;
      }
    }

    return 'Other';
  }

  /**
   * Strip HTML tags from description.
   */
  _stripHtml(html) {
    return html
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 5000);
  }
}

export default ArbeitnowScraper;
