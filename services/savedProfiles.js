const BioProfile = require('../model/bioProfile');
const ResourcePage = require('../model/resourcePage');
const Creator = require('../model/creator');
const DmConnectedAccount = require('../model/dmConnectedAccount');
const User = require('../model/user');
const { isHttpUrl } = require('../utils/smartBioValidation');
function requireDatabase() {
  if (process.env.USE_MOCK_DB==='true' || BioProfile.db.readyState!==1) throw Object.assign(new Error('Saved profiles require a connected database. No changes were saved.'), {status:503});
}

function normalizeProfile(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500 || /\s/.test(trimmed)) return '';
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed.replace(/^http:\/\//i, 'https://')
    : `https://${trimmed.replace(/^\/+/, '')}`;
  if (!isHttpUrl(candidate)) return '';
  try {
    const url = new URL(candidate);
    if (!url.hostname.includes('.') || url.username || url.password) return '';
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function bioDestinations(content = {}) {
  content=content || {};
  const urls=(content.profile?.socials || []).map(item=>typeof item === 'string' ? item : item?.url);
  for(const block of content.blocks || []) {
    if(block.content?.url)urls.push(block.content.url);
    if(block.type==='social')urls.push(...(block.content?.items || []).map(item=>typeof item === 'string' ? item : item?.url));
  }
  return [...new Set(urls.map(normalizeProfile).filter(Boolean))];
}
function recordDestinations(source,record) {
  if(source==='bio')return [...new Set([
    ...bioDestinations(record.draftContent),...bioDestinations(record.publishedContent),
    ...(record.socials || []).map(item=>item.url),...(record.links || []).map(item=>item.url),
  ].map(normalizeProfile).filter(Boolean))];
  if(source==='pages')return [...new Set([...pageDestinations(record),...pageDestinations(record.publishedContent)])];
  return [normalizeProfile(record.redirectUrl)].filter(Boolean);
}
function pageDestinations(page = {}) {
  page=page || {};
  const urls=[...(page.creator?.socials || []),page.creator?.website,...(page.socialOptions || [])];
  const pending=[page.content];
  while(pending.length){const node=pending.pop();if(!node)continue;
    for(const mark of node.marks || [])if(mark.type==='link')urls.push(mark.attrs?.href);
    if(Array.isArray(node.content))pending.push(...node.content);
  }
  return [...new Set(urls.map(normalizeProfile).filter(Boolean))];
}

// Explicit, private import only. Never merge discovered links into a configured
// library on read: doing so would resurrect links deliberately removed in Settings.
async function discoverProfiles(userId,input={}) {
  requireDatabase();
  const source=input.source || 'bio',before=input.before;
  if(!['bio','pages','links'].includes(source) || (before && (typeof before!=='string' || !/^[a-f0-9]{24}$/i.test(before))))throw Object.assign(new Error('Choose a valid link source and cursor.'),{status:400});
  const Model=source==='bio'?BioProfile:source==='pages'?ResourcePage:require('../model/url');
  const selection=source==='bio'?'handle draftContent.profile.socials.url draftContent.blocks.type draftContent.blocks.content.url draftContent.blocks.content.items.url publishedContent.profile.socials.url publishedContent.blocks.type publishedContent.blocks.content.url publishedContent.blocks.content.items.url socials.url links.url':source==='pages'?'title creator.socials creator.website socialOptions content publishedContent.content publishedContent.creator.socials publishedContent.creator.website':'title shortId redirectUrl';
  const records=await Model.find({userId,...(before?{_id:{$lt:before}}:{})}).sort({_id:-1}).limit(6).select(selection).maxTimeMS(2500).lean();
  const page=records.slice(0,5),seen=new Set(),candidates=[];
  for(const record of page)for(const url of recordDestinations(source,record))if(!seen.has(url)){
    seen.add(url);candidates.push({url,source,label:String(record.handle || record.title || record.shortId || 'Saved link').slice(0,120)});
  }
  return {candidates,next:records.length>5?String(page.at(-1)._id):null,source};
}

// Saved links are private suggestions. Public pages still use their published snapshots.
async function discoveredProfiles(userId) {
  const [bios, pages, creator, accounts] = await Promise.all([
    BioProfile.find({ userId }).sort({ updatedAt: -1 }).limit(20)
      .select('draftContent.profile draftContent.blocks publishedContent.profile publishedContent.blocks socials links').lean(),
    ResourcePage.find({ userId }).sort({ updatedAt: -1 }).limit(30)
      .select('creator.socials creator.website').lean(),
    Creator.findOne({ userId }).select('profileUrl username platform links.url').lean(),
    DmConnectedAccount.find({ ownerId: userId, provider: 'instagram', status: 'connected' }).select('username').limit(20).lean(),
  ]);
  const links = [];
  for (const bio of bios) {
    links.push(...recordDestinations('bio',bio));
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

async function profileState(userId) {
  requireDatabase();
  const user = await User.findById(userId).select('socialProfiles socialProfilesConfigured socialProfilesRevision').lean();
  if (!user) throw Object.assign(new Error('Account not found.'), { status:404 });
  const profiles = user.socialProfilesConfigured
    ? (user.socialProfiles || []).map(normalizeProfile).filter(Boolean)
    : (await discoveredProfiles(userId)).slice(0, 60);
  return {
    profiles,
    revision: user.socialProfilesRevision || 0,
    configured: user.socialProfilesConfigured === true,
  };
}
async function savedProfiles(userId) { return (await profileState(userId)).profiles; }

async function writeProfiles(userId, revision, profiles) {
  requireDatabase();
  if (!Number.isSafeInteger(revision) || revision < 0 || !Array.isArray(profiles) || profiles.length > 60 || profiles.some(url => !normalizeProfile(url))) {
    throw Object.assign(new Error('Choose up to 60 public HTTPS profiles and a valid revision.'), { status:400 });
  }
  const normalized = [...new Set(profiles.map(normalizeProfile))];
  const user = await User.findOneAndUpdate({ _id:userId, socialProfilesRevision: revision === 0 ? { $in:[0,null] } : revision },
    { $set:{ socialProfiles:normalized, socialProfilesConfigured:true }, $inc:{ socialProfilesRevision:1 } },
    { new:true, runValidators:true }).select('socialProfiles socialProfilesRevision').lean();
  if (!user) throw Object.assign(new Error('Saved profiles changed. Reload before saving again.'), { status:409 });
  return { profiles:user.socialProfiles, revision:user.socialProfilesRevision, configured:true };
}

// Only newly added editor accounts are remembered. Unrelated draft saves must not
// resurrect an account explicitly removed in Settings or remove a hidden account.
async function rememberProfiles(userId, added) {
  const incoming = [...new Set(added.map(normalizeProfile).filter(Boolean))];
  if (!incoming.length) return;
  for (let attempt=0; attempt<3; attempt++) {
    const state = await profileState(userId);
    const profiles = [...new Set([...incoming,...state.profiles])];
    if (profiles.length>60) throw Object.assign(new Error('Your saved profile list is full. Manage it in Settings.'), {status:400});
    if (state.configured && JSON.stringify(profiles) === JSON.stringify(state.profiles)) return;
    try { return await writeProfiles(userId,state.revision,profiles); }
    catch (error) { if (error.status !== 409 || attempt === 2) throw error; }
  }
}
async function rememberForDraft(userId, added) {
  try { await rememberProfiles(userId,added); return null; }
  catch { return 'Draft saved. Shared profiles could not be synced. Add the missing account in Settings before reusing it elsewhere.'; }
}
module.exports = { savedProfiles, profileState, writeProfiles, rememberProfiles, rememberForDraft, normalizeProfile, bioDestinations, pageDestinations, discoverProfiles };
