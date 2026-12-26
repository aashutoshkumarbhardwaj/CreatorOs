const mongoose = require("mongoose");

const sponsorshipBenchmarkSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, trim: true },
  version: { type: String, required: true, trim: true },
  status: { type: String, enum: ["active", "superseded", "withdrawn"], default: "active", index: true },
  source: { type: String, required: true, trim: true },
  sourceUrl: { type: String, required: true, trim: true },
  license: { type: String, default: "" },
  publicationDate: { type: Date, default: null },
  observedPeriod: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
  market: { type: String, required: true, uppercase: true, index: true },
  currency: { type: String, required: true, uppercase: true },
  platform: { type: String, required: true, lowercase: true, index: true },
  format: { type: String, required: true, lowercase: true, index: true },
  creatorTier: { type: String, required: true, trim: true },
  followerMin: { type: Number, min: 0, required: true },
  followerMax: { type: Number, min: 0, default: null },
  sampleSize: { type: Number, min: 1, required: true },
  statistic: { type: String, enum: ["asking_rate_median"], default: "asking_rate_median" },
  low: { type: Number, min: 0, required: true },
  median: { type: Number, min: 0, required: true },
  high: { type: Number, min: 0, required: true },
  methodology: { type: String, required: true },
  limitations: [{ type: String, trim: true }],
}, { timestamps: true });

sponsorshipBenchmarkSchema.index({ status: 1, market: 1, platform: 1, format: 1, followerMin: 1, followerMax: 1, createdAt: -1 });

module.exports = mongoose.models.SponsorshipBenchmark || mongoose.model("SponsorshipBenchmark", sponsorshipBenchmarkSchema);
