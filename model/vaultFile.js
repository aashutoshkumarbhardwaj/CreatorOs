const mongoose = require("mongoose");
/**
 * @schema vaultFileSchema
 * @description Tracks metadata for files persisted by the Vault (file-upload) service.
 * The actual file bytes live on disk under the configured Vault storage root;
 * this collection is the source of truth for ownership, display name, and size.
 */
const vaultFileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    originalName: {
      type: String,
      required: true,
    },
    description: { type: String, default: "", maxlength: 20000, validate: { validator: require("../src/creator-pages/limits").validDescription, message: "Description must be 500 words or fewer." } },
    storedFilename: {
      type: String,
      required: true,
      unique: true,
    },
    size: {
      type: Number,
      required: true,
    },
    mimetype: {
      type: String,
      required: true,
    },
    shareToken: { type: String },
    visibility: { type: String, enum: ["private", "public"], default: "private" },
    downloads: { type: Number, default: 0 },
  },
  { timestamps: true },
);

vaultFileSchema.index({ userId: 1, createdAt: -1 });
vaultFileSchema.index({ shareToken: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("VaultFile", vaultFileSchema);
