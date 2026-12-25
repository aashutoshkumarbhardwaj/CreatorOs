const mongoose = require("mongoose");

const idempotencyKeySchema = new mongoose.Schema(
  {
    scope: { type: String, required: true, index: true },
    key: { type: String, required: true },
    requestHash: { type: String, default: null },
    status: {
      type: String,
      enum: ["processing", "completed", "failed"],
      default: "processing",
    },
    statusCode: { type: Number, default: null },
    responseBody: { type: mongoose.Schema.Types.Mixed, default: null },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true },
);

idempotencyKeySchema.index({ scope: 1, key: 1 }, { unique: true });
idempotencyKeySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports =
  mongoose.models.IdempotencyKey ||
  mongoose.model("IdempotencyKey", idempotencyKeySchema);
