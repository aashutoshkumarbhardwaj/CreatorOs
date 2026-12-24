const mongoose = require("mongoose");

/**
 * @schema scheduledContentSchema
 * @description Content a creator has written ahead of time and scheduled to
 * auto-publish at a future date/time.
 */
const scheduledContentSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        contentOsId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ContentOs",
            default: null,
        },
        caption: {
            type: String,
            required: true,
            trim: true,
        },
        mediaUrl: {
            type: String,
        },
        platform: {
            type: String,
            enum: ["instagram", "youtube", "twitter", "tiktok", "general"],
            default: "instagram",
        },
        // A calendar placement alone never authorizes external delivery.
        calendarOnly: { type: Boolean, default: false },
        platformPostId: {
            type: String,
            default: null,
        },
        errorMessage: {
            type: String,
            default: null,
        },
        timezone: {
            type: String,
            required: true,
        },
        scheduledAt: {
            type: Date,
            required: true,
        },
        status: {
            type: String,
            enum: ["scheduled", "publishing", "published", "failed", "cancelled"],
            default: "scheduled",
        },
        accountId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Creator",
        },
        publishedAt: {
            type: Date,
        },
        publishedBy: {
            type: String,
        },
        publishingStartedAt: {
            type: Date,
            default: null,
        },
        publishAttempts: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { timestamps: true }
);

scheduledContentSchema.index({ status: 1, scheduledAt: 1 });
scheduledContentSchema.index({ status: 1, publishingStartedAt: 1 });
scheduledContentSchema.index(
    { userId: 1, contentOsId: 1 },
    { unique: true, partialFilterExpression: { contentOsId: { $type: "objectId" } } }
);

// Concurrent calendar-only approvals must not reserve the same platform slot twice.
scheduledContentSchema.index(
    { userId: 1, platform: 1, scheduledAt: 1 },
    { unique: true, partialFilterExpression: { calendarOnly: true, status: "scheduled" } }
);

const ScheduledContentModel =
    mongoose.models.ScheduledContent || mongoose.model("ScheduledContent", scheduledContentSchema);
module.exports = ScheduledContentModel;
