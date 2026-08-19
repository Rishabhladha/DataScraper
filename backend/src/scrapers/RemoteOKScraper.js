import BaseScraper from './BaseScraper.js';
import { SOURCES } from '../config/constants.js';

/**
 * RemoteOKScraper — Scrapes job listings from RemoteOK.com's public JSON API.
 * 
 * RemoteOK provides a public endpoint at /api that returns a JSON array.
 * The first element is a "legal notice" object, not a job listing — skip it.
 * 
 * NOTE: RemoteOK requires a valid User-Agent header (they block default
 * library UAs like "axios/1.x"). Our UserAgentManager handles this,
 * but it's a good example of why evasion matters even for "public" APIs.
 */
class RemoteOKScraper extends BaseScraper {
  constructor() {
    super('remoteok', SOURCES.remoteok);
  }

  /**
   * Parse RemoteOK API response.
   * 
   * RemoteOK returns an array where:
   * - Index 0: Legal notice / metadata object (skip)
   * - Index 1+: Job listings
   * 
   * Each job:
   * {
   *   "slug": "remote-senior-react-developer-12345",
   *   "id": "12345",
   *   "epoch": "1705334400",
   *   "date": "2024-01-15T00:00:00",
   *   "company": "Acme Corp",
   *   "company_logo": "https://...",
   *   "position": "Senior React Developer",
   *   "tags": ["react", "javascript", "typescript"],
   *   "logo": "https://...",
   *   "description": "HTML description",
   *   "location": "Worldwide",
   *   "salary_min": 120000,
   *   "salary_max": 150000,
   *   "url": "https://remoteok.com/remote-jobs/..."
   * }
   */
  async _parseResponse(data) {
    if (!Array.isArray(data)) {
      console.warn(`[RemoteOK] Unexpected response — expected array, got ${typeof data}`);
      return [];
    }

    // Skip the first element (legal notice) and filter out non-job entries
    const jobs = data.filter((item, index) => {
      // Skip index 0 (legal notice) and any items without an 'id' field
      return index > 0 && item.id;
    });

    console.log(`[RemoteOK] API returned ${jobs.length} listings`);

    return jobs.map((job) => ({
      title: job.position || '',
      company: job.company || '',
      location: job.location || 'Remote',
      url: job.url || `https://remoteok.com/remote-jobs/${job.slug || job.id}`,
      description: this._stripHtml(job.description || ''),
      salary: this._formatSalary(job.salary_min, job.salary_max),
      tags: Array.isArray(job.tags) ? job.tags : [],
      category: this._inferCategory(job.tags || []),
      jobType: 'full-time', // RemoteOK doesn't specify type; defaults to full-time
      source: 'remoteok',
      sourceId: String(job.id),
      postedAt: job.date ? new Date(job.date) : (job.epoch ? new Date(parseInt(job.epoch) * 1000) : null),
      companyLogo: job.company_logo || job.logo || null,
    }));
  }

  /**
   * Format salary range from min/max values.
   */
  _formatSalary(min, max) {
    if (!min && !max) return null;
    if (min && max) return `$${min.toLocaleString()} - $${max.toLocaleString()}`;
    if (min) return `$${min.toLocaleString()}+`;
    return `Up to $${max.toLocaleString()}`;
  }

  /**
   * Infer a category from tags (RemoteOK doesn't have explicit categories).
   */
  _inferCategory(tags) {
    const lowerTags = tags.map((t) => t.toLowerCase());

    const categoryMap = {
      'Software Development': ['javascript', 'python', 'react', 'node', 'java', 'golang', 'ruby', 'php', 'engineering', 'developer', 'frontend', 'backend', 'fullstack'],
      'Design': ['design', 'ui', 'ux', 'figma', 'sketch', 'graphic'],
      'Marketing': ['marketing', 'seo', 'content', 'social', 'growth'],
      'Sales': ['sales', 'account', 'business development'],
      'DevOps': ['devops', 'aws', 'docker', 'kubernetes', 'infrastructure', 'sre'],
      'Data': ['data', 'analytics', 'machine learning', 'ai', 'ml'],
      'Product': ['product', 'manager', 'agile', 'scrum'],
      'Customer Support': ['support', 'customer', 'service', 'help desk'],
    };

    for (const [category, keywords] of Object.entries(categoryMap)) {
      if (lowerTags.some((tag) => keywords.some((kw) => tag.includes(kw)))) {
        return category;
      }
    }

    return 'Other';
  }

  /**
   * Strip HTML tags.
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

export default RemoteOKScraper;
