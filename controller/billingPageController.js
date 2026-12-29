'use strict';

const crypto = require('crypto');
const PDFDocument = require('pdfkit');
const asyncHandler = require('../utils/asyncHandler');
const User = require('../model/user');
const Url = require('../model/url');
const ResourcePage = require('../model/resourcePage');
const VaultFile = require('../model/vaultFile');

const RAZORPAY_LINK = 'https://razorpay.me/@aashutoshkumarbhardwaj';

const PLANS = Object.freeze({
  starter: {
    id: 'starter',
    name: 'Starter',
    badge: 'Free',
    monthlyInr: 0,
    annualMonthlyInr: 0,
    annualTotalInr: 0,
    description: 'For solo creators testing short links and smart bio pages.',
    limits: { links: 250, pages: 3, storageMb: 200 },
    features: [
      '250 Titli short links',
      '3 Pages & Files resources',
      '500 Auto-DM triggers / mo',
      'Smart Bio + InstaTools + Sponsorship Calculator',
    ],
  },
  creator_pro: {
    id: 'creator_pro',
    name: 'Creator Pro',
    badge: 'Popular',
    monthlyInr: 199,
    annualMonthlyInr: 159,
    annualTotalInr: 1908,
    description: 'Complete studio for full-time creators monetizing content and deals.',
    limits: { links: 5000, pages: 100, storageMb: 10240 },
    features: [
      '5,000 Titli links + custom aliases',
      'Unlimited Pages & 10 GB file storage',
      '50,000 Auto-DM triggers + AI Smart SEO',
      'Priority InstaTools & Smart Bio analytics',
    ],
  },
  agency_scale: {
    id: 'agency_scale',
    name: 'Agency Scale',
    badge: 'Teams',
    monthlyInr: 999,
    annualMonthlyInr: 799,
    annualTotalInr: 9588,
    description: 'For talent managers and multi-brand creator teams.',
    limits: { links: 50000, pages: 1000, storageMb: 51200 },
    features: [
      'Unlimited links, domains & workspaces',
      '5 team seats + shared Creator CRM',
      'Priority API & webhook support',
      'Dedicated GST billing & onboarding',
    ],
  },
});

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

async function buildBillingViewData(userId) {
  const [userDoc, linkCount, pageCount, storageAgg] = await Promise.all([
    User.findById(userId)
      .select('name email alias subscription')
      .lean(),
    Url.countDocuments({ createdBy: userId }).catch(() => 0),
    ResourcePage.countDocuments({ userId }).catch(() => 0),
    VaultFile.aggregate([
      { $match: { userId: require('mongoose').Types.ObjectId.isValid(userId) ? new (require('mongoose').Types.ObjectId)(userId) : userId } },
      { $group: { _id: null, bytes: { $sum: '$size' } } },
    ]).catch(() => []),
  ]);

  const sub = userDoc?.subscription || {};
  const planId = PLANS[sub.planId] ? sub.planId : sub.priceMonthly >= 999 ? 'agency_scale' : sub.priceMonthly >= 199 ? 'creator_pro' : 'starter';
  const plan = PLANS[planId];
  const billingCycle = sub.billingCycle === 'annual' ? 'annual' : 'monthly';
  const storageMb = Math.round(((storageAgg[0]?.bytes || 0) / (1024 * 1024)) * 10) / 10;

  return {
    razorpayLink: RAZORPAY_LINK,
    plans: Object.values(PLANS),
    currentPlan: plan,
    billingCycle,
    status: plan.id === 'starter' ? 'free' : sub.status || 'active',
    nextInvoiceDate: sub.nextInvoiceDate
      ? new Date(sub.nextInvoiceDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : null,
    billingEmail: sub.billingEmail || userDoc?.email || '',
    billingName: sub.billingName || userDoc?.name || '',
    gstin: sub.gstin || '',
    usage: {
      links: { used: linkCount, limit: plan.limits.links },
      pages: { used: pageCount, limit: plan.limits.pages },
      storageMb: { used: storageMb, limit: plan.limits.storageMb },
    },
    invoices: Array.isArray(sub.invoices) ? sub.invoices.slice().reverse() : [],
  };
}

const getBillingSummary = asyncHandler(async (req, res) => {
  const data = await buildBillingViewData(req.user.id);
  res.set('Cache-Control', 'private, no-store');
  return res.status(200).json({ success: true, data });
});

const updateTaxInfo = asyncHandler(async (req, res) => {
  const billingEmail = String(req.body?.billingEmail || '').trim().toLowerCase().slice(0, 120);
  const billingName = String(req.body?.billingName || '').trim().slice(0, 100);
  const gstin = String(req.body?.gstin || '').trim().toUpperCase().slice(0, 20);

  if (billingEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(billingEmail)) {
    return res.status(400).json({ success: false, message: 'Enter a valid billing email address.' });
  }
  if (gstin && !GSTIN_REGEX.test(gstin)) {
    return res.status(400).json({ success: false, message: 'Enter a valid 15-character Indian GSTIN (e.g. 27AABCU9603R1ZM) or leave blank.' });
  }

  await User.findByIdAndUpdate(req.user.id, {
    $set: {
      'subscription.billingEmail': billingEmail,
      'subscription.billingName': billingName,
      'subscription.gstin': gstin,
    },
  });

  return res.status(200).json({
    success: true,
    data: { billingEmail, billingName, gstin },
  });
});

const selectPlanOrRecordPayment = asyncHandler(async (req, res) => {
  const planId = String(req.body?.planId || '').trim().toLowerCase();
  const billingCycle = req.body?.billingCycle === 'annual' ? 'annual' : 'monthly';
  const paymentRef = String(req.body?.paymentRef || '').trim().slice(0, 80);

  const plan = PLANS[planId];
  if (!plan) {
    return res.status(400).json({ success: false, message: 'Invalid plan selected.' });
  }

  // Free Starter downgrade takes effect immediately
  if (plan.id === 'starter') {
    await User.findByIdAndUpdate(req.user.id, {
      $set: {
        'subscription.planId': 'starter',
        'subscription.planName': 'Starter',
        'subscription.status': 'free',
        'subscription.billingCycle': 'monthly',
        'subscription.priceMonthly': 0,
        'subscription.nextInvoiceDate': null,
      },
    });
    return res.status(200).json({
      success: true,
      message: 'Switched to the free Starter plan.',
      data: await buildBillingViewData(req.user.id),
    });
  }

  // Paid plan via Razorpay.me link: requires a payment reference / UTR to log an invoice
  if (!paymentRef || !/^[a-zA-Z0-9_-]{4,80}$/.test(paymentRef)) {
    return res.status(400).json({
      success: false,
      message: 'Complete payment on Razorpay first, then enter your Razorpay Payment ID / UTR (4+ characters).',
      razorpayLink: RAZORPAY_LINK,
    });
  }

  const amountInr = billingCycle === 'annual' ? plan.annualTotalInr : plan.monthlyInr;
  const now = new Date();
  const nextDate = new Date(now);
  nextDate.setMonth(nextDate.getMonth() + (billingCycle === 'annual' ? 12 : 1));

  const invoiceId = `INV-${now.getFullYear()}-${crypto.randomInt(1000, 9999)}`;
  const invoice = {
    id: invoiceId,
    date: now.toISOString(),
    planId: plan.id,
    planLabel: `${plan.name} · ${billingCycle === 'annual' ? 'Annual' : 'Monthly'}`,
    amountInr,
    currency: 'INR',
    status: 'Pending Verification',
    provider: 'Razorpay',
    paymentRef,
  };

  await User.findByIdAndUpdate(req.user.id, {
    $set: {
      'subscription.planId': plan.id,
      'subscription.planName': plan.name,
      'subscription.billingCycle': billingCycle,
      'subscription.priceMonthly': billingCycle === 'annual' ? plan.annualMonthlyInr : plan.monthlyInr,
      'subscription.status': 'active',
      'subscription.nextInvoiceDate': nextDate,
    },
    $push: {
      'subscription.invoices': { $each: [invoice], $slice: -50 },
    },
  });

  return res.status(200).json({
    success: true,
    message: `Payment reference ${paymentRef} recorded for ${plan.name}. Invoice ${invoiceId} is ready to download.`,
    invoice,
    data: await buildBillingViewData(req.user.id),
  });
});

const downloadInvoicePdf = asyncHandler(async (req, res) => {
  const invoiceId = String(req.params.invoiceId || '').trim();
  const userDoc = await User.findById(req.user.id).select('name email subscription').lean();
  const invoices = userDoc?.subscription?.invoices || [];
  const invoice = invoices.find((inv) => inv && inv.id === invoiceId);
  if (!invoice) {
    return res.status(404).json({ success: false, message: 'Invoice not found.' });
  }

  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${invoiceId.replace(/[^a-zA-Z0-9-_]/g, '')}.pdf"`,
    'Cache-Control': 'private, no-store',
  });
  doc.pipe(res);

  doc.fontSize(22).text('CreatorOS — Tax Invoice', { align: 'left' });
  doc.moveDown(0.5);
  doc.fontSize(11).fillColor('#555555').text(`Invoice Number: ${invoice.id}`);
  doc.text(`Date: ${new Date(invoice.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`);
  doc.text(`Payment Provider: ${invoice.provider || 'Razorpay'} (${RAZORPAY_LINK})`);
  if (invoice.paymentRef) doc.text(`Payment Reference / UTR: ${invoice.paymentRef}`);
  doc.moveDown(1);

  doc.fillColor('#111111').fontSize(13).text('Billed To');
  doc.fontSize(11).fillColor('#444444');
  doc.text(userDoc.subscription?.billingName || userDoc.name || 'Creator');
  doc.text(userDoc.subscription?.billingEmail || userDoc.email || '');
  if (userDoc.subscription?.gstin) doc.text(`GSTIN: ${userDoc.subscription.gstin}`);
  doc.moveDown(1.5);

  doc.fillColor('#111111').fontSize(13).text('Summary');
  doc.moveDown(0.4);
  doc.fontSize(11).text(`Plan: ${invoice.planLabel || 'CreatorOS Subscription'}`);
  doc.text(`Amount Paid: INR ${Number(invoice.amountInr || 0).toLocaleString('en-IN')}.00`);
  doc.text(`Status: ${invoice.status || 'Paid'}`);
  doc.moveDown(2);
  doc.fontSize(9).fillColor('#777777').text('Generated by CreatorOS Billing. For billing support, contact support@creatoros.app.');
  doc.end();
});

module.exports = {
  RAZORPAY_LINK,
  PLANS,
  buildBillingViewData,
  getBillingSummary,
  updateTaxInfo,
  selectPlanOrRecordPayment,
  downloadInvoicePdf,
};
