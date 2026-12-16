const mongoose = require("mongoose");

const dmConnectedAccountSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ["instagram"],
      required: true,
      default: "instagram",
    },
    providerUserId: { type: String, required: true, trim: true },
    appScopedUserId: { type: String, required: true, trim: true },
    username: { type: String, required: true, trim: true },
    accountType: {
      type: String,
      enum: ["Business", "Media_Creator"],
      required: true,
    },
    profilePictureUrl: { type: String, default: "" },
    permissions: { type: [String], default: [] },
    accessTokenCiphertext: { type: String, required: true, select: false },
    tokenIssuedAt: { type: Date, required: true },
    tokenExpiresAt: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ["connected", "reconnect_required", "disconnected"],
      default: "connected",
      index: true,
    },
    webhook: {
      subscribed: { type: Boolean, default: false },
      subscribedFields: { type: [String], default: [] },
      lastAttemptAt: { type: Date, default: null },
      errorCode: { type: String, default: "" },
    },
    healthCheckedAt: { type: Date, default: null },
    healthErrorCode: { type: String, default: "" },
    disconnectedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

dmConnectedAccountSchema.index(
  { provider: 1, providerUserId: 1 },
  { unique: true },
);
dmConnectedAccountSchema.index({ ownerId: 1, provider: 1, status: 1, createdAt: -1 });

module.exports =
  mongoose.models.DmConnectedAccount ||
  mongoose.model("DmConnectedAccount", dmConnectedAccountSchema);
