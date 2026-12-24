const InboxMessage = require("../model/inboxMessage");
const services = require("../services.config");

exports.getInbox = async (req, res) => {
    const messages = await InboxMessage.find({ userId: req.user.id })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

    res.render("inbox", {
        messages,
        services,
        user: req.user,
        activeNav: "inbox",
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
