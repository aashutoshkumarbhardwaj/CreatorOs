const crypto = require('crypto');
const mongoose = require('mongoose');
const Event = require('../model/bioAnalyticsEvent');
const { fail } = require('./smartBioService');

const BOT = /bot|crawler|spider|headless|preview|facebookexternalhit|slackbot|whatsapp|telegrambot|curl|wget/i;
function record(req, res, pageId, type, blockId = '') {
  if (req.method === 'HEAD' || BOT.test(req.get('user-agent') || '') || req.get('purpose') === 'prefetch' || req.get('sec-purpose')?.includes('prefetch')) return Promise.resolve();
  let visitor = req.cookies?.bio_visitor;
  if (typeof visitor !== 'string' || !/^[a-f0-9]{32}$/.test(visitor)) {
    visitor = crypto.randomBytes(16).toString('hex');
    res.cookie('bio_visitor', visitor, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 30 * 86400000, path: '/' });
  }
  const secret = process.env.BIO_ANALYTICS_SECRET || process.env.JWT_SECRET;
  if (!secret) return Promise.resolve();
  const visitorId = crypto.createHmac('sha256', secret).update(`${pageId}:${visitor}`).digest('hex');
  const ua = req.get('user-agent') || '';
  const device = /ipad|tablet/i.test(ua) ? 'Tablet' : /mobile|android|iphone/i.test(ua) ? 'Mobile' : 'Desktop';
  const browser = /edg\//i.test(ua) ? 'Edge' : /firefox/i.test(ua) ? 'Firefox' : /chrome|crios/i.test(ua) ? 'Chrome' : /safari/i.test(ua) ? 'Safari' : 'Other';
  let source = 'Direct';
  try { source = new URL(req.get('referer')).hostname.toLowerCase().slice(0, 120); } catch { /* No referrer is normal. */ }
  // Attach a rejection handler immediately. A database outage cannot break navigation.
  return new Promise(resolve => {
    const timer = setTimeout(resolve, 150);
    Event.create({ pageId, type, blockId, visitorId, source, device, browser }).catch(() => undefined).finally(() => { clearTimeout(timer); resolve(); });
  });
}
function range(query) {
  const days = { today: 1, '7': 7, '30': 30, '90': 90 };
  let start, end;
  if (query.range === 'custom') {
    if (typeof query.start !== 'string' || typeof query.end !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(query.start) || !/^\d{4}-\d{2}-\d{2}$/.test(query.end)) fail(400, 'INVALID_RANGE', 'Choose valid start and end dates.');
    start = new Date(`${query.start}T00:00:00Z`); end = new Date(`${query.end}T00:00:00Z`); end.setUTCDate(end.getUTCDate() + 1);
    if (Number.isFinite(+start) && start.toISOString().slice(0, 10) !== query.start) fail(400, 'INVALID_RANGE', 'Invalid calendar date.');
    const endDate = new Date(`${query.end}T00:00:00Z`);
    if (Number.isFinite(+endDate) && endDate.toISOString().slice(0, 10) !== query.end) fail(400, 'INVALID_RANGE', 'Invalid calendar date.');
  } else {
    if (query.range !== undefined && !days[query.range]) fail(400, 'INVALID_RANGE', 'Choose today, 7, 30, 90, or a custom date range.');
    end = new Date(); end.setUTCHours(0, 0, 0, 0); end.setUTCDate(end.getUTCDate() + 1);
    start = new Date(end); start.setUTCDate(start.getUTCDate() - (days[query.range] || 30));
  }
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start || end - start > 90 * 86400000 || end > new Date(Date.now() + 86400000)) fail(400, 'INVALID_RANGE', 'Date ranges must be valid and cover at most 90 days.');
  return { start, end };
}
async function summary(pageId, query) {
  const { start, end } = range(query);
  const [data] = await Event.aggregate([
    { $match: { pageId: new mongoose.Types.ObjectId(pageId), timestamp: { $gte: start, $lt: end } } },
    { $facet: {
      totals: [{ $group: { _id: '$type', count: { $sum: 1 } } }],
      visitors: [{ $match: { type: 'view' } }, { $group: { _id: '$visitorId' } }, { $count: 'count' }],
      daily: [{ $group: { _id: { date: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp', timezone: 'UTC' } }, type: '$type' }, count: { $sum: 1 } } }, { $sort: { '_id.date': 1 } }],
      links: [{ $match: { type: 'click' } }, { $group: { _id: '$blockId', count: { $sum: 1 } } }, { $sort: { count: -1 } }],
      sources: [{ $match: { type: 'view' } }, { $group: { _id: '$source', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 20 }],
      devices: [{ $match: { type: 'view' } }, { $group: { _id: '$device', count: { $sum: 1 } } }],
      browsers: [{ $match: { type: 'view' } }, { $group: { _id: '$browser', count: { $sum: 1 } } }],
    } },
  ]).option({ maxTimeMS: 10000 });
  const views = data.totals.find(t => t._id === 'view')?.count || 0;
  const clicks = data.totals.find(t => t._id === 'click')?.count || 0;
  const daily = [];
  for (let date = new Date(start); date < end; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.toISOString().slice(0, 10);
    daily.push({ date: day, views: data.daily.find(d => d._id.date === day && d._id.type === 'view')?.count || 0, clicks: data.daily.find(d => d._id.date === day && d._id.type === 'click')?.count || 0 });
  }
  return { start, end, views, clicks, visitors: data.visitors[0]?.count || 0, ctr: views ? Math.round(clicks / views * 10000) / 100 : 0, daily, links: data.links, sources: data.sources, devices: data.devices, browsers: data.browsers };
}
function csvCell(value) { const text = String(value ?? ''); return `"${(/^[=+@\-\t\r]/.test(text) ? "'" : '') + text.replace(/"/g, '""')}"`; }
module.exports = { record, range, summary, csvCell };
