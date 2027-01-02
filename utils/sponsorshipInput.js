const { z } = require('zod');

const metric = z.number().min(0).max(1000000000);
const sponsorshipInput = z.object({
  estimateMode: z.enum(['auto', 'evidence', 'platform_heuristic']).default('auto'),
  market: z.enum(['IN', 'US', 'GB', 'OTHER']).default('IN'),
  currency: z.enum(['INR', 'USD', 'GBP', 'EUR']).default('INR'),
  platform: z.enum(['instagram', 'youtube', 'facebook', 'threads', 'linkedin', 'x', 'reddit', 'podcast', 'newsletter']).default('instagram'),
  contentType: z.string().trim().min(1).max(60).default('reel'),
  followers: metric.int().default(0),
  avgViews: metric.optional(),
  engagementRate: z.number().min(0).max(100).optional(),
  subredditSize: metric.optional(),
  avgShares: metric.optional(),
  avgReplies: metric.optional(),
  avgBookmarks: metric.optional(),
  avgUpvotes: metric.optional(),
  avgComments: metric.optional(),
  deliverables: z.number().int().min(1).max(100).default(1),
  campaignDuration: z.number().int().min(1).max(365).optional(),
  manualRate: metric.optional(),
  productionCost: metric.default(0),
  usageRightsFee: metric.default(0),
  exclusivityFee: metric.default(0),
  agencyCommissionPercent: z.number().min(0).max(100).default(0),
  minimumAcceptableRate: metric.optional(),
}).strict();

module.exports = { sponsorshipInput };
