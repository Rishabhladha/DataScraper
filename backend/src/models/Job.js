import mongoose from 'mongoose';

/**
 * Job listing schema.
 * 
 * Design decisions:
 * - `sourceId` is a compound unique key with `source` to prevent duplicates
 *   across scrape runs. Without this, every run would insert duplicates.
 * - `description` is truncated to 5000 chars — we don't need the full posting,
 *   and MongoDB has a 16MB document limit.
 * - `tags` are lowercase and trimmed for consistent querying.
 * - `isActive` tracks whether the listing is still live. Stale listings get
 *   marked inactive rather than deleted — deletion loses historical data.
 */
const jobSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    company: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    location: {
      type: String,
      trim: true,
      default: 'Not specified',
    },
    url: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      maxlength: 5000,
      default: '',
    },
    salary: {
      type: String,
      default: null,
    },
    tags: {
      type: [String],
      default: [],
      set: (tags) => tags.map((t) => t.toLowerCase().trim()),
    },
    category: {
      type: String,
      default: 'Other',
    },
    jobType: {
      type: String,
      enum: ['full-time', 'part-time', 'contract', 'internship', 'freelance', 'other'],
      default: 'other',
    },

    // --- Source tracking ---
    source: {
      type: String,
      required: true,
      enum: ['remotive', 'remoteok', 'arbeitnow'],
      index: true,
    },
    sourceId: {
      type: String,
      required: true,
    },

    // --- Timestamps ---
    postedAt: {
      type: Date,
      default: null,
    },
    scrapedAt: {
      type: Date,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },

    // --- Status ---
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true, // adds createdAt, updatedAt automatically
  }
);

// Compound unique index: same job from same source = one document
jobSchema.index({ source: 1, sourceId: 1 }, { unique: true });

// Text index for full-text search across title, company, description
jobSchema.index({ title: 'text', company: 'text', description: 'text' });

const Job = mongoose.model('Job', jobSchema);
export default Job;
