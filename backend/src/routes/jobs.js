import { Router } from 'express';
import Job from '../models/Job.js';

/**
 * Jobs API — Browse and search scraped job listings.
 * 
 * Endpoints:
 *   GET /api/jobs          — List jobs (paginated, filterable)
 *   GET /api/jobs/stats    — Aggregate statistics
 *   GET /api/jobs/:id      — Get single job detail
 */
const router = Router();

/**
 * GET /api/jobs
 * 
 * Query params:
 *   page (default: 1)
 *   limit (default: 20, max: 100)
 *   source — filter by source (remotive, remoteok, arbeitnow)
 *   search — full-text search across title, company, description
 *   category — filter by category
 *   jobType — filter by job type
 *   sort — sort field (default: -scrapedAt)
 */
router.get('/', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      source,
      search,
      category,
      jobType,
      sort = '-scrapedAt',
    } = req.query;

    const pageNum = Math.max(1, parseInt(page));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
    const skip = (pageNum - 1) * limitNum;

    // Build query
    const query = { isActive: true };

    if (source) {
      query.source = source;
    }

    if (category) {
      query.category = category;
    }

    if (jobType) {
      query.jobType = jobType;
    }

    if (search) {
      // Use MongoDB text search for multi-field search
      query.$text = { $search: search };
    }

    const [jobs, totalCount] = await Promise.all([
      Job.find(query)
        .sort(search ? { score: { $meta: 'textScore' }, ...parseSortParam(sort) } : parseSortParam(sort))
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Job.countDocuments(query),
    ]);

    res.json({
      jobs,
      pagination: {
        page: pageNum,
        limit: limitNum,
        totalCount,
        totalPages: Math.ceil(totalCount / limitNum),
        hasNextPage: pageNum < Math.ceil(totalCount / limitNum),
        hasPrevPage: pageNum > 1,
      },
    });
  } catch (error) {
    console.error('[Jobs API] Error fetching jobs:', error.message);
    res.status(500).json({ error: 'Failed to fetch jobs', details: error.message });
  }
});

/**
 * GET /api/jobs/stats
 * 
 * Returns aggregate statistics for the dashboard.
 */
router.get('/stats', async (req, res) => {
  try {
    const [
      totalJobs,
      bySource,
      byCategory,
      byJobType,
      recentActivity,
    ] = await Promise.all([
      Job.countDocuments({ isActive: true }),

      Job.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: '$source', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),

      Job.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),

      Job.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: '$jobType', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),

      // Jobs added in the last 24 hours
      Job.countDocuments({
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      }),
    ]);

    res.json({
      totalJobs,
      recentActivity,
      bySource: bySource.reduce((acc, s) => ({ ...acc, [s._id]: s.count }), {}),
      byCategory: byCategory.map((c) => ({ category: c._id || 'Other', count: c.count })),
      byJobType: byJobType.reduce((acc, t) => ({ ...acc, [t._id]: t.count }), {}),
    });
  } catch (error) {
    console.error('[Jobs API] Error fetching stats:', error.message);
    res.status(500).json({ error: 'Failed to fetch stats', details: error.message });
  }
});

/**
 * GET /api/jobs/:id
 */
router.get('/:id', async (req, res) => {
  try {
    const job = await Job.findById(req.params.id).lean();
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    res.json(job);
  } catch (error) {
    console.error('[Jobs API] Error fetching job:', error.message);
    res.status(500).json({ error: 'Failed to fetch job', details: error.message });
  }
});

/**
 * Parse sort parameter string into MongoDB sort object.
 * Supports: "-scrapedAt" (descending), "title" (ascending)
 */
function parseSortParam(sort) {
  const sortObj = {};
  const parts = sort.split(',');
  for (const part of parts) {
    if (part.startsWith('-')) {
      sortObj[part.substring(1)] = -1;
    } else {
      sortObj[part] = 1;
    }
  }
  return sortObj;
}

export default router;
