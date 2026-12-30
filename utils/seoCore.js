'use strict';

const { BRAND } = require('./brand');

function getSiteUrl() {
  // Canonicals must never trust Host or forwarded headers supplied by a visitor.
  for (const raw of [process.env.SITE_URL, process.env.BIO_PUBLIC_ORIGIN, process.env.APP_URL, process.env.BASE_URL, BRAND.siteUrl]) {
    try {
      const url = new URL(String(raw || '').trim());
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.origin;
    } catch { /* Try the next trusted configuration value. */ }
  }
  return 'https://officialcreatoros.vercel.app';
}

function escapeXml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
}

function publishedDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
}

function buildUrlSetXml(entries) {
  const seen = new Set();
  const rows = entries.filter(entry => entry?.loc && !seen.has(entry.loc) && seen.add(entry.loc)).map(entry => {
    const date = publishedDate(entry.lastmod);
    return `  <url><loc>${escapeXml(entry.loc)}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join('\n')}\n</urlset>`;
}

function buildSitemapIndexXml(locations) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${locations.map(loc => `  <sitemap><loc>${escapeXml(loc)}</loc></sitemap>`).join('\n')}\n</sitemapindex>`;
}

const serializeJsonLd = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

function buildPageSeo({title, description, canonical, robots, image, type}, context = {}) {
  const origin = context.origin || getSiteUrl();
  let path = context.path || '/';
  try { path = new URL(canonical || path, origin).pathname; } catch { /* Safe current path. */ }
  path=('/'+path.replace(/^\/+/, '')).replace(/\/+$/, '') || '/';
  const url = new URL(path, origin).href;
  const pageTitle = title && title.includes(BRAND.name) ? title : `${title || BRAND.name} | ${BRAND.name}`;
  let shareImage = new URL('/assets/creatoros-logo.jpeg?v=studio-key', origin).href;
  try { const candidate = new URL(image || shareImage, origin); if (['https:', 'http:'].includes(candidate.protocol)) shareImage = candidate.href; } catch { /* Default branded share image. */ }
  return { title:pageTitle, description:description || BRAND.description, canonical:url,
    robots:robots || context.robots || 'noindex, nofollow', image:shareImage, type:type || 'website' };
}

module.exports = { getSiteUrl, escapeXml, publishedDate, buildUrlSetXml, buildSitemapIndexXml, serializeJsonLd, buildPageSeo };
