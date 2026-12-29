'use strict';

const { BRAND } = require('../utils/brand');

function cleanText(value, maxLen = 400) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function clampSentence(value, maxLen) {
  const clean = cleanText(value, maxLen + 40);
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > maxLen * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\-–—]+$/, '').trim() + '…';
}

function extractPlainTextFromDoc(node, budget = 600) {
  if (!node || typeof node !== 'object' || budget <= 0) return '';
  let out = '';
  if (node.type === 'text' && typeof node.text === 'string') {
    out += node.text + ' ';
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      if (out.length >= budget) break;
      out += extractPlainTextFromDoc(child, budget - out.length);
    }
  }
  return out;
}

function buildDeterministicBioSeo(data = {}) {
  const profile = data.profile || {};
  const name = cleanText(profile.name || data.username || 'Creator', 40);
  const profession = cleanText(profile.profession || '', 32);
  const location = cleanText(profile.location || '', 24);
  const bio = cleanText(profile.bio || '', 150);
  const handle = cleanText(data.username || '', 30);

  const titleParts = [name];
  if (profession) titleParts.push(profession);
  else if (handle) titleParts.push(`@${handle}`);
  const title = clampSentence(`${titleParts.join(' — ')} | ${BRAND.name}`, 70);

  const descLead = bio || `Explore ${name}'s official links, social profiles, and creator resources${location ? ` from ${location}` : ''}.`;
  const description = clampSentence(descLead, 160);

  const keywords = [
    name,
    handle ? `@${handle}` : '',
    profession,
    location,
    'creator links',
    'smart bio',
  ]
    .map((k) => cleanText(k, 40))
    .filter(Boolean)
    .slice(0, 8);

  return {
    title,
    description,
    keywords,
    indexable: true,
    aiGenerated: true,
    provider: 'deterministic',
  };
}

function buildDeterministicPageSeo(data = {}) {
  const rawTitle = cleanText(data.title || 'Creator Resource', 70);
  const creatorName = cleanText(data.creator?.name || data.creator?.username || '', 35);
  const rawDesc = cleanText(data.description || '', 180);
  const bodySnippet = cleanText(extractPlainTextFromDoc(data.content, 400), 180);

  const title = clampSentence(
    creatorName ? `${rawTitle} by ${creatorName} | ${BRAND.name}` : `${rawTitle} | ${BRAND.name}`,
    70
  );
  const description = clampSentence(
    rawDesc || bodySnippet || `${rawTitle} — curated creator resource page${creatorName ? ` by ${creatorName}` : ''} on ${BRAND.name}.`,
    160
  );

  const keywords = [
    rawTitle,
    creatorName,
    'creator resource',
    'guide',
    BRAND.name,
  ]
    .map((k) => cleanText(k, 40))
    .filter(Boolean)
    .slice(0, 8);

  return {
    title,
    description,
    keywords,
    indexable: true,
    aiGenerated: true,
    provider: 'deterministic',
  };
}

async function tryOpenAiSeo(kind, summaryContext, fallback) {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!apiKey || process.env.NODE_ENV === 'test') return null;

  try {
    const OpenAI = require('openai');
    const client = new OpenAI({ apiKey, timeout: 6000 });
    const response = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a technical SEO specialist. Generate Google-optimized SEO metadata strictly grounded in the provided creator profile or page content. Never invent facts, awards, or credentials. Return strict JSON: {"title": string (max 65 chars), "description": string (110-155 chars), "keywords": string[] (max 8 short terms)}.',
        },
        {
          role: 'user',
          content: `Page type: ${kind}\nContext:\n${summaryContext}`,
        },
      ],
    });
    const parsed = JSON.parse(response.choices?.[0]?.message?.content || '{}');
    const title = clampSentence(parsed.title || fallback.title, 70);
    const description = clampSentence(parsed.description || fallback.description, 160);
    const keywords = Array.isArray(parsed.keywords)
      ? parsed.keywords.map((k) => cleanText(k, 40)).filter(Boolean).slice(0, 8)
      : fallback.keywords;
    if (!title || !description) return null;
    return {
      title,
      description,
      keywords,
      indexable: true,
      aiGenerated: true,
      provider: 'openai',
    };
  } catch {
    return null;
  }
}

/**
 * Generates Google-ready SEO metadata for a Smart Bio profile or Creator Resource Page.
 * Uses OpenAI when OPENAI_API_KEY is configured, and falls back deterministically so
 * publishing never fails or blocks.
 */
async function generateSmartSeo({ kind, data = {} }) {
  const isBio = kind === 'smart_bio';
  const fallback = isBio ? buildDeterministicBioSeo(data) : buildDeterministicPageSeo(data);

  const summaryContext = isBio
    ? [
        `Name: ${cleanText(data.profile?.name, 80)}`,
        `Username: ${cleanText(data.username, 40)}`,
        `Profession: ${cleanText(data.profile?.profession, 80)}`,
        `Location: ${cleanText(data.profile?.location, 80)}`,
        `Bio: ${cleanText(data.profile?.bio, 300)}`,
        `Links: ${(data.blocks || []).filter((b) => b.enabled && b.content?.title).slice(0, 8).map((b) => b.content.title).join(', ')}`,
      ].join('\n')
    : [
        `Title: ${cleanText(data.title, 120)}`,
        `Creator: ${cleanText(data.creator?.name || data.creator?.username, 80)}`,
        `Description: ${cleanText(data.description, 300)}`,
        `Content excerpt: ${cleanText(extractPlainTextFromDoc(data.content, 500), 500)}`,
      ].join('\n');

  const aiResult = await tryOpenAiSeo(kind, summaryContext, fallback);
  return aiResult || fallback;
}

module.exports = {
  generateSmartSeo,
  buildDeterministicBioSeo,
  buildDeterministicPageSeo,
};
