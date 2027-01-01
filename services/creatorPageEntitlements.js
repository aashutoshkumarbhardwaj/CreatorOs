const User = require('../model/user');

function pageWordLimit(subscription, now = Date.now()) {
  const sub = subscription || {};
  const stripePaid = Boolean(process.env.STRIPE_PRO_PRICE_ID && sub.priceId === process.env.STRIPE_PRO_PRICE_ID && sub.stripeSubscriptionId);
  const paidPlan = ['creator_pro', 'agency_scale'].includes(sub.planId) || stripePaid;
  const active = ['active', 'trialing'].includes(sub.status);
  const expiry = sub.currentPeriodEnd || sub.nextInvoiceDate;
  const unexpired = !expiry || (Number.isFinite(new Date(expiry).getTime()) && new Date(expiry).getTime() > now);
  return paidPlan && active && unexpired ? 500 : 100;
}
async function ownerPageWordLimit(ownerId) {
  const owner = await User.findById(ownerId).select('subscription').lean();
  return pageWordLimit(owner?.subscription);
}
module.exports = { pageWordLimit, ownerPageWordLimit };
