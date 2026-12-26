const mongoose = require("mongoose");

const sponsorshipEstimateSchema = new mongoose.Schema({
  creatorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  inputs: { type: mongoose.Schema.Types.Mixed, required: true },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
  methodologyVersion: { type: String, required: true },
}, { timestamps: true });

sponsorshipEstimateSchema.index({ creatorId: 1, createdAt: -1 });

module.exports = mongoose.models.SponsorshipEstimate || mongoose.model("SponsorshipEstimate", sponsorshipEstimateSchema);
