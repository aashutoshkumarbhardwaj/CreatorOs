const mongoose = require("mongoose");

const dmOAuthStateSchema = new mongoose.Schema({
  loginMode: { type: String, enum: ["legacy", "unified"], default: "legacy" },
    loginConfigId: String,
    redirectUri: String,
    browserBindingHash: String,
    stateHash: { type: String, required: true },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  expiresAt: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
});

dmOAuthStateSchema.index({ stateHash: 1 }, { unique: true });
dmOAuthStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports =
  mongoose.models.DmOAuthState || mongoose.model("DmOAuthState", dmOAuthStateSchema);
