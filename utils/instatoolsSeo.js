'use strict';

const { BRAND } = require('./brand');
const { escapeXml } = require('./sponsorshipSeo');

const INSTATOOLS_PAGES = Object.freeze([
  {
    slug: 'comment-generator',
    mode: 'comment',
    name: 'Comment Generator',
    title: 'Instagram Comment Sticker Generator — Free Transparent Reel Overlay PNG',
    description:
      'Create crisp, transparent Instagram comment reply stickers for Reels, Shorts, and TikTok hooks. Add custom avatar, verified badge, dark/light mode, and export ultra-low-size PNGs in Low, SD, 2x HD, or Full HD.',
    h1: 'Instagram Comment Sticker Generator',
    subtitle:
      'Build high-resolution, transparent Instagram Reel comment reply stickers with custom avatars, verified badges, and instant 1-click PNG downloads.',
    howToSteps: [
      'Upload a profile photo (auto-cropped 1:1) and toggle the blue Verified badge if needed.',
      'Enter the commenter username, optional "Replying to" handle, and your hook comment text.',
      'Switch between Light or Dark sticker mode and preview inside the Story Frame or Transparent Cutout.',
      'Download a crisp, ultra-low-size transparent PNG in Low, SD, 2x HD, or Full HD ready for CapCut or Premiere.',
    ],
    faqs: [
      {
        q: 'Are the downloaded Instagram comment stickers truly transparent?',
        a: 'Yes. Every export is a real alpha-transparent PNG with soft drop shadows preserved, ready to drop directly onto Reels in CapCut, Premiere Pro, DaVinci Resolve, or VN.',
      },
      {
        q: 'Why are InstaTools PNGs so small in file size?',
        a: 'InstaTools optimizes exported PNGs using lossless/palette quantization and max zlib compression on the server, shrinking files by up to 75% while keeping text and badges razor-sharp.',
      },
      {
        q: 'Can I use this Instagram Comment Generator on my phone?',
        a: 'Yes. InstaTools is fully responsive for mobile screens and desktop full-screen editing with zero app install required.',
      },
    ],
  },
  {
    slug: 'question-box',
    mode: 'question',
    name: 'Question Box',
    title: 'Instagram Question Box Sticker Generator — Free Story Q&A PNG Maker',
    description:
      'Design authentic Instagram Story Question Box ("Ask me a question") stickers with full-card IG gradients, overlapping avatar, and frosted input box. Export transparent PNGs in seconds.',
    h1: 'Instagram Question Box Sticker Generator',
    subtitle:
      'Create authentic Instagram Story Q&A stickers with full-card IG gradients, floating avatars, and translucent answer boxes — ready for Reels and Stories.',
    howToSteps: [
      'Upload your profile photo or toggle the floating top-center avatar on or off.',
      'Type your Q&A prompt and customize the answer box placeholder text.',
      'Pick an authentic full-card Instagram color theme: Classic, IG Gradient, Sunset, Blue, or Emerald.',
      'Download an optimized transparent PNG in Low, SD, 2x HD, or Full HD.',
    ],
    faqs: [
      {
        q: 'Does the Question Box match the real Instagram Story sticker?',
        a: 'Yes. InstaTools renders the iconic overlapping circular avatar, compact card proportions, full-card Instagram gradient themes, and translucent frosted input field.',
      },
      {
        q: 'Can I copy the Question Box sticker straight to my clipboard?',
        a: 'Yes. Click Copy Sticker to copy the transparent PNG directly to your clipboard and paste it into your editor or Instagram Story.',
      },
    ],
  },
  {
    slug: 'poll-generator',
    mode: 'poll',
    name: 'Poll Generator',
    title: 'Instagram Poll Sticker Generator — Free Story Poll Overlay PNG Maker',
    description:
      'Generate crisp Instagram Story Poll stickers with 2–4 custom options, optional live vote-split percentages, and light/dark themes. Download tiny, sharp transparent PNGs.',
    h1: 'Instagram Poll Sticker Generator',
    subtitle:
      'Design interactive-looking Instagram Story Poll overlays with 2 to 4 custom options, vote-split percentage bars, and instant transparent PNG export.',
    howToSteps: [
      'Enter your poll question and customize 2 to 4 answer options.',
      'Optionally enable "Show vote split" to display balanced percentage bars totaling 100%.',
      'Choose Light or Dark sticker appearance and inspect the Transparent Cutout preview.',
      'Download in Low, SD, 2x HD, or Full HD transparent PNG.',
    ],
    faqs: [
      {
        q: 'How many options can I add to the Instagram Poll sticker?',
        a: 'You can add between 2 and 4 poll options, just like Instagram Stories, and optionally show realistic vote-split percentages.',
      },
      {
        q: 'Which resolution should I choose for Reels and Shorts?',
        a: 'Use 2x HD for the best balance of sharpness and tiny file size (~10–20 KB), or Full HD (3x) for 4K/1080p video timelines.',
      },
    ],
  },
]);

const INSTATOOLS_HUB = Object.freeze({
  slug: '',
  mode: 'comment',
  name: 'InstaTools',
  title: 'InstaTools — Free Instagram Comment, Question Box & Poll Sticker Studio',
  description:
    'All-in-one Instagram Sticker Studio for creators. Generate transparent Comment Reply overlays, authentic Story Question Boxes, and Story Polls in ultra-low-size Low, SD, 2x HD, and Full HD PNG.',
  h1: 'InstaTools — Story & Hook Sticker Studio',
  subtitle:
    'Create authentic, transparent Instagram comment overlays, question boxes, and story polls in seconds — optimized for razor-sharp quality and tiny file sizes.',
  howToSteps: [
    'Choose Comment Generator, Question Box, or Poll Generator.',
    'Customize your handle, avatar, text, and Light or Dark sticker appearance with instant live sync.',
    'Preview inside a 9:16 Story Frame or Transparent Cutout.',
    'Download an ultra-low-size transparent PNG in Low, SD, 2x HD, or Full HD.',
  ],
  faqs: [
    {
      q: 'What is InstaTools by CreatorOS?',
      a: 'InstaTools is a free 3-in-1 Instagram sticker generator for creating transparent Comment Reply overlays, authentic Story Question Boxes, and Story Polls for Reels, Shorts, and TikTok hooks.',
    },
    {
      q: 'Do I need an account to download stickers?',
      a: 'No. You can build and download transparent PNG stickers right away for free on the public InstaTools pages, or sign in to CreatorOS to access your full creator workspace.',
    },
    {
      q: 'What download qualities are available?',
      a: 'All 3 tools export in Low (ultra-tiny file size), SD (1x), 2x HD, and Full HD (3x) — all alpha-transparent and compressed for fast mobile and desktop workflows.',
    },
  ],
});

function getInstaToolsSeo(slug) {
  if (!slug) return INSTATOOLS_HUB;
  const normalized = String(slug).trim().toLowerCase();
  return INSTATOOLS_PAGES.find((p) => p.slug === normalized) || null;
}

function buildInstaToolsJsonLd(pageMeta, siteUrl) {
  const canonical = pageMeta.slug
    ? `${siteUrl}/instatools/${pageMeta.slug}`
    : `${siteUrl}/instatools`;

  const breadcrumbs = [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
    { '@type': 'ListItem', position: 2, name: 'InstaTools', item: `${siteUrl}/instatools` },
  ];
  if (pageMeta.slug) {
    breadcrumbs.push({ '@type': 'ListItem', position: 3, name: pageMeta.name, item: canonical });
  }

  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: pageMeta.title,
      url: canonical,
      applicationCategory: 'DesignApplication',
      operatingSystem: 'Any',
      description: pageMeta.description,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
      publisher: { '@type': 'Organization', name: BRAND.name, url: siteUrl },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: `How to use ${pageMeta.h1}`,
      description: pageMeta.subtitle,
      step: (pageMeta.howToSteps || []).map((text, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        text,
      })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: breadcrumbs,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: (pageMeta.faqs || []).map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: { '@type': 'Answer', text: item.a },
      })),
    },
  ];
}

function buildInstaToolsSitemapXml(siteUrl) {
  const today = new Date().toISOString().slice(0, 10);
  const entries = [
    { loc: `${siteUrl}/instatools`, priority: '0.95' },
    ...INSTATOOLS_PAGES.map((p) => ({ loc: `${siteUrl}/instatools/${p.slug}`, priority: '0.85' })),
  ];
  const rows = entries
    .map(
      ({ loc, priority }) => `  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows}
</urlset>`;
}

module.exports = {
  INSTATOOLS_PAGES,
  INSTATOOLS_HUB,
  getInstaToolsSeo,
  buildInstaToolsJsonLd,
  buildInstaToolsSitemapXml,
};
