const mongoose = require("mongoose");

const crmMediaKitSchema = new mongoose.Schema(
  {
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      unique: true,
      index: true,
    },
    displayName: {
      type: String,
      trim: true,
      default: "",
    },
    bio: {
      type: String,
      default: "",
    },
    stats: {
      followers: { type: Number, min: 0 },
      engagementRate: { type: String, default: "" },
      avgViews: { type: Number, min: 0 },
    },
    packages: [
      {
        name: { type: String, required: true },
        price: { type: Number, required: true, min: [0, 'Package price cannot be negative'] },
        description: { type: String, default: "" },
      },
    ],
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.CrmMediaKit || mongoose.model("CrmMediaKit", crmMediaKitSchema);
