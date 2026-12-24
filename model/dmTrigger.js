const mongoose = require("mongoose");

const dmTriggerSchema = new mongoose.Schema({
    studio: { type: require('./dmStudioOptions'), default: undefined },
    activatedAt: Date,
    creatorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true,
    },
    accountId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'DmConnectedAccount',
        default: null,
        index: true,
    },
    keyword: {
        type: String,
        required: true,
        lowercase: true,
    },
    keywords: {
        type: [String],
        default: [],
        set: (items) => Array.isArray(items) ? items.map((item) => String(item).trim().toLowerCase()).filter(Boolean) : [],
    },
    matchType: {
        type: String,
        enum: ['exact', 'contains'],
        default: 'contains',
    },
    responseUrl: {
        type: String,
        required: true,
    },
    responseText: {
        type: String,
        default: '',
        maxlength: 1000,
    },
    isActive: {
        type: Boolean,
        default: true,
    }
}, { timestamps: true });

dmTriggerSchema.index({ creatorId: 1, accountId: 1, isActive: 1 });

module.exports = mongoose.models.DmTrigger || mongoose.model("DmTrigger", dmTriggerSchema);
