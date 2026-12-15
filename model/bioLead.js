const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  pageId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  blockId: { type: String, required: true, maxlength: 64 },
  name: { type: String, maxlength: 100, default: '' },
  email: { type: String, required: true, maxlength: 254 },
  message: { type: String, maxlength: 2000, default: '' },
  consent: { type: Boolean, required: true },
  consentText: { type: String, required: true, maxlength: 300 },
  createdAt: { type: Date, default: Date.now },
});
schema.index({ pageId: 1, createdAt: -1 });
schema.index({ pageId: 1, _id: -1 });
schema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });
module.exports = mongoose.models.BioLead || mongoose.model('BioLead', schema);
