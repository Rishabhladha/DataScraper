import crypto from 'crypto';
import { MARKUP_CHANGE_THRESHOLD } from '../config/constants.js';
import HealthLog from '../models/HealthLog.js';

/**
 * MarkupMonitor — Detects when a source changes its page structure.
 * 
 * WHY THIS MATTERS:
 * Web scrapers are notoriously brittle. A site changes one CSS class name
 * and your selectors break silently — you get empty arrays instead of errors,
 * and you don't realize until someone notices the data is stale.
 * 
 * This monitor catches structural changes BEFORE they cause bad data:
 * 1. Before each scrape, it computes a "structural hash" of the page
 *    (the HTML tag hierarchy, ignoring actual content)
 * 2. Compares it to the last known hash
 * 3. If the structure changed significantly (>30%), it flags the source
 *    and the scraper switches to fallback parsing strategies
 * 
 * For API-based scrapers, this monitors the JSON schema structure instead.
 */
class MarkupMonitor {
  constructor() {
    // source → { hash, lastChecked, structure }
    this.knownStructures = new Map();
  }

  /**
   * Compute a structural hash from HTML content.
   * Strips out text content, attributes, and dynamic values.
   * Only keeps the tag hierarchy — the "skeleton" of the page.
   * 
   * Example:
   *   <div class="abc"><h2>Title</h2><p>Text</p></div>
   *   → "div>h2,p" → hash
   */
  computeStructuralHash(html) {
    // Extract just the tag names and their nesting structure
    const tagPattern = /<\/?([a-zA-Z][a-zA-Z0-9]*)[^>]*>/g;
    const tags = [];
    let match;

    while ((match = tagPattern.exec(html)) !== null) {
      tags.push(match[1].toLowerCase());
    }

    // Create a string of all tag names in order and hash it
    const structure = tags.join(',');
    const hash = crypto.createHash('md5').update(structure).digest('hex');

    return { hash, tagCount: tags.length, structure };
  }

  /**
   * Compute a structural hash from a JSON API response.
   * Extracts the key structure (object keys, array patterns).
   */
  computeJsonStructureHash(data) {
    const structure = this._extractJsonStructure(data);
    const structureStr = JSON.stringify(structure);
    const hash = crypto.createHash('md5').update(structureStr).digest('hex');

    return { hash, structure: structureStr };
  }

  /**
   * Extract the "shape" of a JSON response:
   * - Object → sorted list of keys
   * - Array → structure of first element (assumes homogeneous)
   * - Primitive → type name
   */
  _extractJsonStructure(data, depth = 0) {
    if (depth > 5) return 'deep'; // Safety limit

    if (Array.isArray(data)) {
      if (data.length === 0) return ['empty_array'];
      return ['array', this._extractJsonStructure(data[0], depth + 1)];
    }

    if (data !== null && typeof data === 'object') {
      const shape = {};
      for (const key of Object.keys(data).sort()) {
        shape[key] = this._extractJsonStructure(data[key], depth + 1);
      }
      return shape;
    }

    return typeof data; // 'string', 'number', 'boolean', 'null'
  }

  /**
   * Check if the structure of a source has changed.
   * 
   * @param {string} source — Source identifier
   * @param {string|object} content — HTML string or parsed JSON
   * @param {string} type — 'html' or 'json'
   * @returns {{ changed: boolean, similarity: number, details: string }}
   */
  async checkForChanges(source, content, type = 'json') {
    const current =
      type === 'html'
        ? this.computeStructuralHash(content)
        : this.computeJsonStructureHash(content);

    const known = this.knownStructures.get(source);

    if (!known) {
      // First time seeing this source — store as baseline
      this.knownStructures.set(source, {
        hash: current.hash,
        lastChecked: new Date(),
        structure: current.structure || current.tagCount,
      });

      return {
        changed: false,
        isFirstRun: true,
        details: `Baseline structure recorded for ${source}`,
      };
    }

    // Compare hashes
    if (current.hash === known.hash) {
      // Structure unchanged
      known.lastChecked = new Date();
      return {
        changed: false,
        isFirstRun: false,
        details: `Structure unchanged for ${source}`,
      };
    }

    // Structure changed — calculate how much
    const similarity = this._calculateSimilarity(
      known.structure?.toString() || '',
      (current.structure || '').toString()
    );

    const significantChange = 1 - similarity > MARKUP_CHANGE_THRESHOLD;

    if (significantChange) {
      // Major structural change — alert
      await this._logChange(source, similarity);
    }

    // Update stored structure
    this.knownStructures.set(source, {
      hash: current.hash,
      lastChecked: new Date(),
      structure: current.structure || current.tagCount,
      previousHash: known.hash,
    });

    return {
      changed: true,
      significantChange,
      similarity: Math.round(similarity * 100),
      details: significantChange
        ? `⚠️ Major structural change detected for ${source} (${Math.round(similarity * 100)}% similar)`
        : `Minor structural change for ${source} (${Math.round(similarity * 100)}% similar)`,
    };
  }

  /**
   * Simple similarity metric between two structure strings.
   * Uses character-level comparison (good enough for structural comparison).
   */
  _calculateSimilarity(a, b) {
    if (a === b) return 1;
    if (!a || !b) return 0;

    const longer = a.length > b.length ? a : b;
    const shorter = a.length > b.length ? b : a;

    if (longer.length === 0) return 1;

    // Count matching characters at the same position
    let matches = 0;
    const minLen = Math.min(shorter.length, longer.length);
    for (let i = 0; i < minLen; i++) {
      if (shorter[i] === longer[i]) matches++;
    }

    return matches / longer.length;
  }

  /**
   * Log a structural change to the health log.
   */
  async _logChange(source, similarity) {
    console.warn(
      `[MarkupMonitor] ⚠️ Significant structural change detected for ${source} ` +
      `(similarity: ${Math.round(similarity * 100)}%)`
    );

    try {
      await HealthLog.create({
        source,
        event: 'markup_change_detected',
        severity: 'warning',
        message: `Page/API structure changed significantly (${Math.round(similarity * 100)}% similar to baseline)`,
        metadata: { similarity },
      });
    } catch (err) {
      console.error(`[MarkupMonitor] Failed to log change: ${err.message}`);
    }
  }

  /**
   * Get monitoring status for all tracked sources.
   */
  getStatus() {
    const status = {};
    for (const [source, data] of this.knownStructures.entries()) {
      status[source] = {
        lastChecked: data.lastChecked,
        hasBaseline: true,
        hash: data.hash?.substring(0, 8) + '...',
      };
    }
    return status;
  }
}

export default new MarkupMonitor();
