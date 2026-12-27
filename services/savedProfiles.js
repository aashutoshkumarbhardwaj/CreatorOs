const BioProfile = require('../model/bioProfile');
const ResourcePage = require('../model/resourcePage');
const Creator = require('../model/creator');
const DmConnectedAccount = require('../model/dmConnectedAccount');
const { isHttpUrl } = require('../utils/smartBioValidation');

function normalizeProfile(value) {
  if (typeof value !== 'string' || value.length > 500 || !isHttpUrl(value)) return '';
  const url = new URL(value);
  return url.protocol === 'https:' ? url.href : '';
}

// Saved links are private suggestions. Public pages still use their published snapshots.
async function savedProfiles(userId) {
  const [bios, pages, creator, accounts] = await Promise.all([
    BioProfile.find({ userId }).sort({ updatedAt: -1 }).limit(20)
      .select('draftContent.profile.socials.url draftContent.blocks.type draftContent.blocks.enabled draftContent.blocks.content.url publishedContent.profile.socials.url socials.url').lean(),
    ResourcePage.find({ userId }).sort({ updatedAt: -1 }).limit(30)
      .select('creator.socials creator.website').lean(),
    Creator.findOne({ userId }).select('profileUrl username platform links.url').lean(),
    DmConnectedAccount.find({ ownerId: userId, provider: 'instagram', status: 'connected' }).select('username').limit(20).lean(),
  ]);
  const links = [];
  for (const bio of bios) {
    const profile = bio.draftContent?.profile?.socials ?? bio.publishedContent?.profile?.socials ?? bio.socials ?? [];
    links.push(...profile.map(item => item.url));
    for (const block of bio.draftContent?.blocks || []) {
      if (block.enabled && ['portfolio', 'link'].includes(block.type)) links.push(block.content?.url);
    }
  }
  for (const page of pages) links.push(...(page.creator?.socials || []), page.creator?.website);
  if (creator?.profileUrl) links.push(creator.profileUrl);
  links.push(...(creator?.links || []).map(link => link.url));
  for (const account of accounts) {
    if (/^[\w.]{1,30}$/.test(account.username || '')) links.push('https://instagram.com/' + account.username);
  }
  if (creator?.username && /^[\w.@-]+$/.test(creator.username)) {
    const prefix = { instagram:'instagram.com/', youtube:'youtube.com/@', twitter:'x.com/', tiktok:'tiktok.com/@' }[creator.platform];
    if (prefix) links.push('https://' + prefix + creator.username.replace(/^@/, ''));
  }
  return [...new Set(links.map(normalizeProfile).filter(Boolean))].slice(0, 60);
}
module.exports = { savedProfiles, normalizeProfile };
