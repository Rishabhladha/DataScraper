import mongoose from 'mongoose';

/**
 * Connects to MongoDB with retry logic.
 * Uses exponential backoff if the initial connection fails —
 * important for deployment environments where the DB might
 * not be immediately reachable on cold start.
 */
export async function connectDatabase() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    console.error('[DB] MONGODB_URI is not set in environment variables');
    process.exit(1);
  }

  const MAX_RETRIES = 5;
  let attempt = 0;

  while (attempt < MAX_RETRIES) {
    try {
      await mongoose.connect(uri, {
        // These are the sensible defaults for a scraper workload:
        // - serverSelectionTimeoutMS: fail fast if Atlas is unreachable
        // - socketTimeoutMS: don't hang forever on a slow query
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
      });

      console.log('[DB] Connected to MongoDB successfully');

      // Log disconnection events so we know if the pipeline goes down
      mongoose.connection.on('disconnected', () => {
        console.warn('[DB] MongoDB disconnected — will attempt reconnect');
      });

      mongoose.connection.on('error', (err) => {
        console.error('[DB] MongoDB connection error:', err.message);
      });

      return;
    } catch (err) {
      attempt++;
      const delayMs = Math.min(1000 * Math.pow(2, attempt), 30000);
      console.error(
        `[DB] Connection attempt ${attempt}/${MAX_RETRIES} failed: ${err.message}. Retrying in ${delayMs}ms...`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  console.error('[DB] All connection attempts exhausted. Exiting.');
  process.exit(1);
}
