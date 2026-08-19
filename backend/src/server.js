import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDatabase } from './config/database.js';
import jobsRouter from './routes/jobs.js';
import scraperRouter from './routes/scraper.js';
import healthRouter from './routes/health.js';
import CronManager from './scheduler/CronManager.js';
import ScraperOrchestrator from './scrapers/ScraperOrchestrator.js';

const app = express();
const PORT = process.env.PORT || 5000;

// --- Middleware ---
app.use(cors({
  origin: process.env.FRONTEND_URL || '*',
  methods: ['GET', 'POST'],
}));
app.use(express.json());

// Request logging (lightweight, no dependencies)
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (!req.path.startsWith('/api/health') || duration > 1000) {
      // Don't log health check pings unless they're slow
      console.log(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`);
    }
  });
  next();
});

// --- Routes ---
app.use('/api/jobs', jobsRouter);
app.use('/api/scraper', scraperRouter);
app.use('/api/health', healthRouter);

// Root endpoint — useful for health checks and deploy verification
app.get('/', (req, res) => {
  res.json({
    name: 'Acdyon Job Scraper API',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      jobs: '/api/jobs',
      scraper: '/api/scraper/status',
      health: '/api/health',
    },
    documentation: 'See DESIGN.md for architecture details',
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found', path: req.path });
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error(`[Server] Unhandled error: ${err.message}`);
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

// --- Startup ---
async function startServer() {
  try {
    // Connect to MongoDB
    await connectDatabase();

    // Start Express server
    app.listen(PORT, () => {
      console.log(`\n🚀 Acdyon Job Scraper API running on port ${PORT}`);
      console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`   API: http://localhost:${PORT}/api/jobs`);
      console.log(`   Health: http://localhost:${PORT}/api/health`);
    });

    // Start the cron scheduler
    CronManager.start();

    // Run an initial scrape on startup (in the background)
    // This ensures the demo has data immediately after deployment.
    console.log('\n[Startup] Running initial scrape in background...');
    ScraperOrchestrator.scrapeAll().catch((err) => {
      console.error('[Startup] Initial scrape failed:', err.message);
    });

  } catch (error) {
    console.error('[Server] Fatal startup error:', error.message);
    process.exit(1);
  }
}

startServer();

export default app;
