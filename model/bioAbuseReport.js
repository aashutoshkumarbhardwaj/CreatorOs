const mongoose = require('mongoose');
const schema = new mongoose.Schema({ pageId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true }, reason: { type: String, required: true, maxlength: 1000 }, createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 180 } });
module.exports = mongoose.models.BioAbuseReport || mongoose.model('BioAbuseReport', schema);
