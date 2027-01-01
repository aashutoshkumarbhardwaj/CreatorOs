const mongoose = require("mongoose");

const inboxMessageSchema = new mongoose.Schema(
{
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true
    },
    channel: {
        type: String,
        enum: ["Email", "Instagram", "SMS", "X"],
        required: true
    },

    sender: {
        type: String,
        required: true
    },

    subject: String,

    body: String,
    encryptedBody: { type: String, select: false },
    accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'DmConnectedAccount' },
    threadId: { type: mongoose.Schema.Types.ObjectId, ref: 'InstagramThread' },
    eventKey: String,
    providerMessageId: String,
    direction: { type: String, enum: ['incoming', 'outgoing'] },
    source: { type: String, enum: ['instagram', 'automation', 'manual'] },
    deliveryStatus: { type: String, enum: ['received', 'pending', 'accepted', 'unknown', 'failed', 'read'] },
    occurredAt: Date,
    reaction: { emoji: String, action: String },
    expiresAt: { type: Date, expires: 0 },

    priority: {
        type: String,
        default: "Normal"
    },

    read: {
        type: Boolean,
        default: false
    },

    important: {
        type: Boolean,
        default: false
    },

    archived: {
        type: Boolean,
        default: false
    }

},
{
    timestamps: true
});

inboxMessageSchema.index({ userId: 1, createdAt: -1 });
inboxMessageSchema.index({ accountId: 1, eventKey: 1 }, { unique: true, partialFilterExpression: { accountId: { $type: 'objectId' }, eventKey: { $type: 'string' } } });
inboxMessageSchema.index({ userId: 1, threadId: 1, occurredAt: -1 });
inboxMessageSchema.index({ accountId: 1, providerMessageId: 1 });

module.exports = mongoose.model("InboxMessage", inboxMessageSchema);
