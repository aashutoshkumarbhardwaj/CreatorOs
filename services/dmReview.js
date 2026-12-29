const { Review } = require('../model/dmConversation');
const { encryptToken } = require('../utils/dmTokenCrypto');

// Local, transparent heuristics. Incoming messages never go to an AI vendor.
function classify(settings, text, mediaId) {
  const lower = text.toLowerCase();
  if (mediaId) {
    if (!settings.comments || settings.except?.includes(mediaId)) return;
    if (settings.terms?.some((term) => lower.includes(term))) return 'Flagged term';
    if (/https?:\/\/|www\./i.test(text)) return 'Link';
    if (/promote (?:it|on)|dm (?:me|us) for|guaranteed followers|buy followers/i.test(text))
      return 'Promotion';
    return;
  }
  if (
    /\b(collab(?:orate|oration)?|sponsor(?:ed|ship)?|campaign|partnership|brand deal|paid promotion)\b/i.test(
      text,
    )
  ) {
    if (!settings.brands) return;
    const budget = /₹|\$\d|\b(?:inr|usd|rs|budget|paid)\b/i.test(text);
    const deliverable = /\b(?:reels?|videos?|posts?|stories|story|deliverables?)\b/i.test(text);
    return budget && deliverable
      ? 'Brand · budget and brief'
      : budget
        ? 'Brand · check brief'
        : 'Brand · check budget';
  }
  if (!settings.leads) return;
  if (/\b(buy|book|pay|order|purchase|enrol|enroll)\b/i.test(text)) return 'Hot';
  if (/\b(price|pricing|cost|fee|fees|quote|availab(?:le|ility)|kitna|rate)\b/i.test(text)) return 'Warm';
  if (/\b(service|interested|details|course|product|enquiry)\b/i.test(text)) return 'Cold';
}

async function capture(account, data) {
  const settings = account.triage;
  if (!data.eventId || !settings?.since || !(data.timestamp >= +settings.since)) return;
  const text = String(data.message || '')
    .trim()
    .slice(0, 1000);
  if (!text || /^email\b/i.test(text)) return;
  const category = classify(settings, text, data.mediaId);
  if (!category) return;
  const id = { ownerId: account.ownerId, accountId: account._id, eventId: data.eventId };
  await Review.updateOne(
    id,
    {
      $setOnInsert: {
        category,
        family: data.mediaId ? 'comments' : category.startsWith('Brand') ? 'brands' : 'leads',
        ciphertext: encryptToken(JSON.stringify({ text, senderId: String(data.senderId) })),
        commentId: data.commentId,
        mediaId: data.mediaId,
        hidden: false,
        received: new Date(data.timestamp),
        expiresAt: new Date(Date.now() + 30 * 86400000),
      },
    },
    { upsert: true },
  );
  return category;
}

module.exports = { capture, classify };
