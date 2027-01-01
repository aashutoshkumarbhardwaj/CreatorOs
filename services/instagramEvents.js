const Event = require('../model/instagramEvent');
async function received(account, data, kind) {
  if (!data.eventId) return;
  await Event.init();
  await Event.updateOne({ accountId: account._id, eventId: data.eventId }, { $setOnInsert: {
    ownerId: account.ownerId, kind, signatureVerified: data.signatureVerified === true,
    observedAt: new Date(), expiresAt: new Date(Date.now() + 30 * 86400000),
  } }, { upsert: true });
}
async function matched(account, eventId, ruleId) {
  if (eventId) await Event.updateOne({ accountId: account._id, eventId }, { $set: { workflowId: ruleId, matchedAt: new Date() } });
}
async function attempt(account, eventId) {
  if (eventId) await Event.updateOne({ accountId: account._id, eventId }, { $inc: { attempts: 1 } });
}
async function outcome(account, eventId, value, code) {
  if (eventId) await Event.updateOne({ accountId: account._id, eventId }, { $set: { outcome: value, failureCode: String(code || '').slice(0, 100) } });
}
module.exports = { received, matched, attempt, outcome };
