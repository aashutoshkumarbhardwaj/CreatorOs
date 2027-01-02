// Isolated real MongoDB + the real Express app. Never uses a developer database.
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const bcrypt = require('bcryptjs');
let stopInstagram;
async function main() {
  process.env.NODE_ENV = 'test';
  process.env.USE_MOCK_DB = 'false';
  process.env.JWT_SECRET = 'isolated-smart-bio-browser-test-secret';
  process.env.BIO_PUBLIC_ORIGIN = 'http://127.0.0.1:3087';
  process.env.BIO_MEDIA_DRIVER = 'local';
  process.env.VAULT_STORAGE_PATH = path.join(os.tmpdir(), 'creatoros-isolated-e2e-vault');
  await fsp.rm(process.env.VAULT_STORAGE_PATH, { recursive: true, force: true });
  delete process.env.HF_TOKEN; delete process.env.HF_DATASET_REPO;
  for (const key of ['REDIS_URI', 'REDIS_URL', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'OPENAI_API_KEY']) delete process.env[key];
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || (fs.existsSync('/opt/homebrew/bin/mongod') ? '/opt/homebrew/bin/mongod' : undefined);
  if (!systemBinary) throw new Error('Set MONGOMS_SYSTEM_BINARY to an installed mongod binary. This test server does not download MongoDB.');
  const mongo = await MongoMemoryServer.create({ binary: { systemBinary }, instance: { dbName: 'creatoros_bio_test' } });
  process.env.MONGODB_URI = mongo.getUri();
  await mongoose.connect(process.env.MONGODB_URI);
  // Performance probes only: model a remote database round trip without using
  // an external database. This hook is confined to the disposable test server.
  const queryDelay = Number(process.env.TEST_DB_QUERY_DELAY_MS || 0);
  if (Number.isFinite(queryDelay) && queryDelay > 0 && queryDelay <= 500) {
    mongoose.plugin(schema => {
      const wait = () => new Promise(resolve => setTimeout(resolve, queryDelay));
      schema.pre(/^find/, wait);
      schema.pre('aggregate', wait);
    });
  }
  stopInstagram = process.env.TEST_INSTAGRAM_UNIFIED === '1' ? await require('./instagram-unified-fixture').start() : null;
  if (process.env.TEST_INSTAGRAM_READINESS === '1') {
    Object.assign(process.env, { INSTAGRAM_LOGIN_MODE: 'unified', INSTAGRAM_APP_ID: '12345', INSTAGRAM_APP_SECRET: 'synthetic-readiness-secret', INSTAGRAM_OAUTH_REDIRECT_URI: 'https://creatorstool.in/api/instagram/oauth/callback' });
    delete process.env.INSTAGRAM_LOGIN_CONFIG_ID; delete process.env.DM_TOKEN_ENCRYPTION_KEY;
  }
  const User = require('../../model/user');
  if (stopInstagram) await User.create({name:'Unified Test Creator',email:'unified-creator@bio.test',password:await bcrypt.hash('BioBrowserTest123!',10),isVerified:true});
  await User.create({ name: 'Taylor Reed', email: 'creator@bio.test', password: await bcrypt.hash('BioBrowserTest123!', 10), isVerified: true });
  await User.create({ name:'Premium Reader',email:'page-premium@bio.test',password:await bcrypt.hash('BioBrowserTest123!',10),isVerified:true,subscription:{planId:'creator_pro',status:'active'} });
  const legacyOwner=await User.create({name:'Legacy Page Creator',email:'page-legacy@bio.test',password:await bcrypt.hash('BioBrowserTest123!',10),isVerified:true,socialProfilesConfigured:true});
  await require('../../model/resourcePage').create({userId:legacyOwner._id,title:'Legacy eight-icon selection',slug:'legacy-eight-icon-fixture',useSavedProfiles:false,creator:{name:'Legacy Creator',username:'legacycreator',socials:Array.from({length:8},(_,i)=>'https://github.com/legacy-page-'+i)}});
  await User.create({ name:'Taylor Reed',email:'caption-studio@bio.test',password:await bcrypt.hash('BioBrowserTest123!',10),isVerified:true });
  await require('../../scripts/harness/fixture').seedInbox();
  await require('./dashboard-fixture')(await bcrypt.hash('BioBrowserTest123!', 10));
  if(process.env.TEST_CREATOROS_ANALYTICS==='1')await require('./analytics-fixture')(await bcrypt.hash('BioBrowserTest123!',10));
  const mcp = process.env.TEST_CREATOROS_MCP === '1' && require('./mcp-fixture');
  if (mcp) mcp.configure();
  let app = require('../../index');
  if (mcp) app = await mcp.prepare(app);
  const server = app.listen(3087, '127.0.0.1', () => console.log('Smart Bio test app: http://127.0.0.1:3087'));
  const shutdown = async () => { server.close(); if (stopInstagram) await stopInstagram(); await require('../../services/dmQueueService').closeDmWorker(); await mongoose.disconnect(); await mongo.stop(); await fsp.rm(process.env.VAULT_STORAGE_PATH, { recursive: true, force: true }); process.exit(0); };
  process.once('SIGTERM', shutdown); process.once('SIGINT', shutdown);
}
main().catch(async error => { console.error(error.message); if (stopInstagram) await stopInstagram(); process.exit(1); });
