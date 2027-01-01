const InboxMessage = require("../model/inboxMessage");
const services = require("../services.config");

exports.getInbox = async (req, res) => {
    const rawLimit = Number.parseInt(req.query?.limit, 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 100) : 50;
    const rawPage = Number.parseInt(req.query?.page, 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const skip = (page - 1) * limit;

    const rows = await InboxMessage.find({ userId: req.user.id, $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }] })
        .select("+encryptedBody")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit + 1)
        .lean();

    for (const row of rows) {
        if (row.encryptedBody) row.body = require("../services/instagramInbox").textOf(row);
        delete row.encryptedBody;
    }
    const hasMore = rows.length > limit;
    const messages = hasMore ? rows.slice(0, limit) : rows;

    res.render("inbox", {
        messages,
        services,
        user: req.user,
        activeNav: "inbox",
        pagination: { page, limit, hasMore },
    });
};

exports.updateMessage = async (req, res) => {
    const allowed = { read: req.body.read, important: req.body.important, archived: req.body.archived };
    const updates = Object.fromEntries(Object.entries(allowed)
        .filter(([key, value]) => ["read", "important", "archived"].includes(key) && typeof value === "boolean"));
    if (!Object.keys(updates).length) return res.status(400).json({ success: false, message: "Choose a valid message status." });
    const message = await InboxMessage.findOneAndUpdate(
        { _id: req.params.id, userId: req.user.id }, { $set: updates }, { new: true }
    ).lean();
    if (!message) return res.status(404).json({ success: false, message: "Message not found." });
    return res.json({ success: true, message });
};
