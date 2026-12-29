'use strict';

const { BRAND } = require('./brand');

const SPONSORSHIP_PLATFORMS = Object.freeze([
  {
    slug: 'instagram',
    name: 'Instagram',
    defaultFormat: 'reel',
    defaultMode: 'evidence',
    title: 'Instagram Sponsorship Rate Calculator (India & Global 2026)',
    description:
      'Calculate Instagram Reel, Story, and Post sponsorship rates using 2026 Indian creator benchmarks (INR) or a transparent CPM and engagement heuristic.',
    h1: 'Instagram Sponsorship Rate Calculator',
    subtitle:
      'Estimate fair asking rates for Instagram Reels, Stories, and Carousels with published India 2026 benchmarks or real-time CPM and engagement math.',
    faqs: [
      {
        q: 'How much should an Indian Instagram creator charge for a Reel in 2026?',
        a: 'Based on the Digital Berries 2026 India asking-rate snapshot, Micro creators (10k–100k followers) typically quote ₹25,000–₹55,000 (median ₹40,000) per Reel, while Mid-tier creators (100k–500k) quote ₹50,000–₹91,000 before usage rights and exclusivity.',
      },
      {
        q: 'Should usage rights and exclusivity be priced separately?',
        a: 'Yes. Base sponsorship rates cover organic posting only. Paid whitelisting/usage rights, category exclusivity, and raw production costs should always be itemized separately on top of your base deliverable rate.',
      },
      {
        q: 'How does engagement rate affect my Instagram sponsorship quote?',
        a: 'In Heuristic Mode, CreatorOS compares your engagement rate against a 3.5% Instagram baseline and applies a bounded 0.8× to 1.6× quality multiplier so high-engagement creators are priced fairly without inflated outliers.',
      },
    ],
  },
  {
    slug: 'youtube',
    name: 'YouTube',
    defaultFormat: 'youtube_integration',
    defaultMode: 'evidence',
    title: 'YouTube Sponsorship Rate Calculator — Integrations, Dedicated Videos & Shorts',
    description:
      'Price YouTube brand integrations, dedicated sponsored videos, and YouTube Shorts with clear deliverable, usage-rights, and net-earnings breakdowns.',
    h1: 'YouTube Sponsorship Rate Calculator',
    subtitle:
      'Build transparent quotes for YouTube dedicated videos, mid-roll integrations, and Shorts with itemized usage rights, agency fees, and net earnings.',
    faqs: [
      {
        q: 'How do YouTube creators calculate sponsorship rates?',
        a: 'Most YouTube creators price integrations using recent 30-day median views multiplied by a niche CPM, then add separate line items for dedicated videos, usage rights, exclusivity, and production costs.',
      },
      {
        q: 'Does CreatorOS convert currencies automatically?',
        a: 'No. CreatorOS keeps INR, USD, GBP, and EUR completely separate without hidden FX conversions so your brand quote stays exact.',
      },
    ],
  },
  {
    slug: 'facebook',
    name: 'Facebook',
    defaultFormat: 'facebook_video',
    defaultMode: 'platform_heuristic',
    title: 'Facebook Creator Sponsorship Rate Calculator — Video & Post Pricing',
    description:
      'Estimate Facebook video and post sponsorship rates from reach, engagement rate, and share velocity with transparent net-earnings math.',
    h1: 'Facebook Sponsorship Rate Calculator',
    subtitle:
      'Calculate Facebook video and feed post sponsorship quotes using reach CPM, engagement rate, and average share velocity.',
    faqs: [
      {
        q: 'What metrics matter most for Facebook sponsorships?',
        a: 'Median video/post reach, engagement rate, and average shares per post are the strongest signals for Facebook brand collaborations.',
      },
    ],
  },
  {
    slug: 'threads',
    name: 'Threads',
    defaultFormat: 'threads_post',
    defaultMode: 'platform_heuristic',
    title: 'Threads Sponsorship Rate Calculator — Posts & Branded Threads',
    description:
      'Estimate Meta Threads sponsorship rates based on post views, engagement rate, and reply conversation depth.',
    h1: 'Threads Sponsorship Rate Calculator',
    subtitle:
      'Price single Threads posts and multi-post branded threads using transparent view CPM, engagement, and reply velocity assumptions.',
    faqs: [
      {
        q: 'How are multi-post Threads priced compared to single posts?',
        a: 'In Heuristic Mode, multi-post Threads apply a 1.35× format multiplier over a single post to reflect higher writing effort and sustained conversation depth.',
      },
    ],
  },
  {
    slug: 'x',
    name: 'X (Twitter)',
    defaultFormat: 'x_thread',
    defaultMode: 'platform_heuristic',
    title: 'X (Twitter) Sponsorship Rate Calculator — Sponsored Posts & Threads',
    description:
      'Calculate X (Twitter) sponsorship rates using impressions CPM, engagement rate, and bookmarks/repost velocity.',
    h1: 'X (Twitter) Sponsorship Rate Calculator',
    subtitle:
      'Estimate asking rates for sponsored X posts and threads using real impressions, engagement rate, and bookmark/repost signals.',
    faqs: [
      {
        q: 'Why do bookmarks matter for X sponsorship pricing?',
        a: 'Bookmarks and reposts indicate high-intent reference value, especially for SaaS, tech, finance, and creator-economy sponsors.',
      },
    ],
  },
  {
    slug: 'reddit',
    name: 'Reddit',
    defaultFormat: 'reddit_post',
    defaultMode: 'platform_heuristic',
    title: 'Reddit Community Sponsorship Rate Calculator — Post Impressions & Depth',
    description:
      'Estimate Reddit community sponsorship and creator placement rates from post impressions, upvotes, comments, and subreddit reach.',
    h1: 'Reddit Sponsorship Rate Calculator',
    subtitle:
      'Price authentic Reddit community placements transparently using impressions, upvote/comment depth, and community reach.',
    faqs: [
      {
        q: 'How does the Reddit sponsorship heuristic work?',
        a: 'CreatorOS combines post impressions CPM with community reach floor, upvote/comment engagement depth, and your campaign add-ons to output a transparent asking range.',
      },
    ],
  },
]);

const HUB_SEO = Object.freeze({
  slug: '',
  name: 'All Platforms',
  defaultFormat: 'reel',
  defaultMode: 'evidence',
  title: 'Creator Sponsorship Rate Calculator (2026 India & Global Benchmarks)',
  description:
    'Free creator sponsorship rate calculator for Instagram, YouTube, X, Threads, Facebook, and Reddit. Uses 2026 Indian creator benchmarks and transparent CPM heuristics.',
  h1: 'Creator Sponsorship Rate Calculator',
  subtitle:
    'Calculate brand collaboration rates for Instagram, YouTube, X, Threads, Facebook, and Reddit using published 2026 benchmarks or transparent CPM & engagement math.',
  faqs: [
    {
      q: 'How does CreatorOS calculate sponsorship rates?',
      a: 'CreatorOS offers three transparent modes: (1) Published India/INR Instagram Reel benchmarks from the Digital Berries 2026 report, (2) a metric-based CPM + engagement + format heuristic for Instagram, Facebook, Threads, X, and Reddit, and (3) a custom manual-quote scenario builder.',
    },
    {
      q: 'Is the CreatorOS Sponsorship Rate Calculator free to use?',
      a: 'Yes. You can calculate unlimited sponsorship asking ranges and net-earnings breakdowns for free, and optionally sign in to CreatorOS to save snapshots or convert quotes into CRM brand deals.',
    },
    {
      q: 'What is included in the net earnings breakdown?',
      a: 'Your base deliverable quote plus one-time usage rights and exclusivity fees determine your gross asking quote. CreatorOS then deducts production costs and agency commission percentage to show your estimated take-home net earnings.',
    },
  ],
});

const BENCHMARK_SUMMARY = Object.freeze([
  { tier: 'Micro', followers: '10k – 100k', low: '₹25,000', median: '₹40,000', high: '₹55,000', sample: 237 },
  { tier: 'Mid-tier', followers: '100k – 500k', low: '₹50,000', median: '₹70,000', high: '₹91,000', sample: 378 },
  { tier: 'Macro', followers: '500k – 1M', low: '₹69,000', median: '₹1,00,000', high: '₹1,80,000', sample: 82 },
  { tier: 'Mega', followers: '1M+', low: '₹1,00,000', median: '₹2,00,000', high: '₹3,00,000', sample: 94 },
]);

function getSiteUrl(req) {
  const configured = (process.env.SITE_URL || process.env.APP_URL || BRAND.siteUrl || 'https://creatoros.com').trim();
  try {
    const parsed = new URL(configured);
    return parsed.origin;
  } catch {
    if (req && req.get && req.get('host')) {
      return `${req.protocol || 'https'}://${req.get('host')}`;
    }
    return 'https://creatoros.com';
  }
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function getPlatformSeo(slug) {
  if (!slug) return HUB_SEO;
  const normalized = String(slug).trim().toLowerCase();
  return SPONSORSHIP_PLATFORMS.find((p) => p.slug === normalized) || null;
}

function buildSponsorshipJsonLd(pageMeta, siteUrl) {
  const canonical = pageMeta.slug
    ? `${siteUrl}/sponsorship-calculator/${pageMeta.slug}`
    : `${siteUrl}/sponsorship-calculator`;

  const breadcrumbItems = [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
    { '@type': 'ListItem', position: 2, name: 'Sponsorship Rate Calculator', item: `${siteUrl}/sponsorship-calculator` },
  ];
  if (pageMeta.slug) {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: `${pageMeta.name} Calculator`,
      item: canonical,
    });
  }

  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: pageMeta.title,
      url: canonical,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      description: pageMeta.description,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
      },
      publisher: {
        '@type': 'Organization',
        name: BRAND.name,
        url: siteUrl,
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbItems,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: (pageMeta.faqs || []).map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    },
  ];
}

function buildUrlSetXml(entries) {
  const today = new Date().toISOString().slice(0, 10);
  const rows = entries
    .map(
      ({ loc, changefreq = 'weekly', priority = '0.7', lastmod = today }) => `  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>${escapeXml(changefreq)}</changefreq>
    <priority>${escapeXml(priority)}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows}
</urlset>`;
}

function buildSponsorshipSitemapXml(siteUrl) {
  const entries = [
    { loc: `${siteUrl}/sponsorship-calculator`, changefreq: 'weekly', priority: '0.95' },
    ...SPONSORSHIP_PLATFORMS.map((p) => ({
      loc: `${siteUrl}/sponsorship-calculator/${p.slug}`,
      changefreq: 'weekly',
      priority: '0.85',
    })),
  ];
  return buildUrlSetXml(entries);
}

function buildMainSitemapXml(siteUrl) {
  const entries = [
    { loc: `${siteUrl}/`, changefreq: 'weekly', priority: '1.0' },
    { loc: `${siteUrl}/smart-bio`, changefreq: 'weekly', priority: '0.95' },
    { loc: `${siteUrl}/smart-bio/templates`, changefreq: 'weekly', priority: '0.9' },
    { loc: `${siteUrl}/smart-bio/for-instagram`, changefreq: 'weekly', priority: '0.85' },
    { loc: `${siteUrl}/smart-bio/for-youtube`, changefreq: 'weekly', priority: '0.85' },
    { loc: `${siteUrl}/smart-bio/for-freelancers`, changefreq: 'weekly', priority: '0.85' },
    { loc: `${siteUrl}/smart-bio/vs-linktree`, changefreq: 'weekly', priority: '0.9' },
    { loc: `${siteUrl}/instatools`, changefreq: 'weekly', priority: '0.95' },
    { loc: `${siteUrl}/instatools/comment-generator`, changefreq: 'weekly', priority: '0.85' },
    { loc: `${siteUrl}/instatools/question-box`, changefreq: 'weekly', priority: '0.85' },
    { loc: `${siteUrl}/instatools/poll-generator`, changefreq: 'weekly', priority: '0.85' },
    { loc: `${siteUrl}/sponsorship-calculator`, changefreq: 'weekly', priority: '0.95' },
    ...SPONSORSHIP_PLATFORMS.map((p) => ({
      loc: `${siteUrl}/sponsorship-calculator/${p.slug}`,
      changefreq: 'weekly',
      priority: '0.85',
    })),
    { loc: `${siteUrl}/about`, changefreq: 'monthly', priority: '0.6' },
    { loc: `${siteUrl}/changelog`, changefreq: 'weekly', priority: '0.6' },
    { loc: `${siteUrl}/privacy`, changefreq: 'yearly', priority: '0.3' },
    { loc: `${siteUrl}/terms`, changefreq: 'yearly', priority: '0.3' },
  ];
  return buildUrlSetXml(entries);
}

function buildRobotsTxt(siteUrl) {
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /smart-bio',
    'Allow: /b/',
    'Allow: /instatools',
    'Allow: /sponsorship-calculator',
    'Allow: /resources/',
    'Allow: /llms.txt',
    'Allow: /llms-full.txt',
    'Disallow: /api/',
    'Disallow: /bio/api/',
    'Disallow: /dashboard',
    'Disallow: /settings',
    'Disallow: /profile',
    'Disallow: /my-links',
    'Disallow: /services/',
    'Disallow: /inbox',
    'Disallow: /vault',
    'Disallow: /file-upload',
    'Disallow: /login',
    'Disallow: /signup',
    '',
    '# AI Search & Assistant Crawlers explicitly welcomed on public pages',
    'User-agent: GPTBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /services/',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /services/',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /services/',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /services/',
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
    `Sitemap: ${siteUrl}/sitemap-smart-bio.xml`,
    `Sitemap: ${siteUrl}/sitemap-pages.xml`,
    `Sitemap: ${siteUrl}/sitemap-instatools.xml`,
    `Sitemap: ${siteUrl}/sitemap-sponsorship.xml`,
    '',
  ].join('\n');
}

module.exports = {
  SPONSORSHIP_PLATFORMS,
  HUB_SEO,
  BENCHMARK_SUMMARY,
  getSiteUrl,
  escapeXml,
  getPlatformSeo,
  buildSponsorshipJsonLd,
  buildSponsorshipSitemapXml,
  buildMainSitemapXml,
  buildRobotsTxt,
};
