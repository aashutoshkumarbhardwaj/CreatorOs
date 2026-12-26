const dotenv = require('dotenv');
if (process.env.NODE_ENV !== 'test') dotenv.config();
if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') dotenv.config({ path: '.env.local', override: true });
const mongoose = require('mongoose');
const BioProfile = require('../model/bioProfile');
const { migrateLegacy } = require('../services/smartBioService');

async function main() {
  if (!process.env.MONGODB_URI || process.env.USE_MOCK_DB === 'true') throw new Error('A real MONGODB_URI is required. Mock mode is not supported.');
  const apply = process.argv.includes('--apply');
  // Disable automatic index creation until existing case collisions have been checked.
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 5000 });
  const seen = new Map(), conflicts = [], legacy = [], warnings = [];
  for await (const doc of BioProfile.find({}).lean().cursor()) {
    const key = String(doc.handle).toLowerCase();
    if (seen.has(key)) conflicts.push({ username: key, pageIds: [seen.get(key), String(doc._id)] });
    seen.set(key, String(doc._id));
    if (doc.schemaVersion !== 2) {
      legacy.push(doc);
      if (doc.avatarUrl?.startsWith('data:')) warnings.push({ pageId: String(doc._id), issue: 'Legacy embedded avatar retained and served through the image compatibility endpoint. Upload a new persistent image to retire the embedded copy.' });
    }
  }
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', pages: seen.size, legacyPages: legacy.length, conflicts, warnings }, null, 2));
  if (conflicts.length) throw new Error('Resolve conflicting usernames from a database backup before applying. No pages have been changed.');
  if (!apply) { console.log('Dry run only. Back up the collection, then rerun with --apply.'); return; }
  for (const doc of legacy) {
    await migrateLegacy(doc);
    if (doc.handle !== doc.handle.toLowerCase()) await BioProfile.updateOne({ _id: doc._id }, { $set: { handle: doc.handle.toLowerCase() } });
  }
  await BioProfile.createIndexes();
  await Promise.all([require('../model/bioAnalyticsEvent').createIndexes(), require('../model/bioLead').createIndexes(), require('../model/bioAbuseReport').createIndexes(), require('../model/bioRateBucket').createIndexes()]);
  console.log(`Migrated ${legacy.length} profiles. Legacy fields and URLs are retained. New profiles start as drafts; legacy profiles stay published.`);
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
module.exports = { main };
