// Manual native-client QA. A fresh application process shares only the fixture DB.
const { fork } = require('node:child_process');
const { once } = require('node:events');
const { createInterface } = require('node:readline');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');

async function serve(seed) {
  if (process.env.NODE_ENV !== 'test' || !process.send) throw Error('Fixture only');
  const fixture = require('../../tests/e2e/mcp-fixture');
  fixture.configure();
  process.env.BIO_PUBLIC_ORIGIN = process.env.MCP_ORIGIN;
  await mongoose.connect(process.env.MONGODB_URI);
  if (seed) {
    await require('../../model/user').create({
      name:'Taylor Reed',email:'creator@bio.test',isVerified:true,
      password:await require('bcryptjs').hash(require('node:crypto').randomUUID(),10)
    });
  }
  const app = await fixture.prepare(require('../../index'),{seed});
  const server = app.listen(3087,'127.0.0.1');
  await once(server,'listening');
  process.send('ready');
  process.on('disconnect',async ()=>{
    server.close();
    server.closeAllConnections();
    await mongoose.disconnect();
    process.exit(0);
  });
}

async function main() {
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY;
  if (!systemBinary) throw Error('An installed mongod is required');
  const db = await MongoMemoryServer.create({binary:{systemBinary},instance:{dbName:'creatoros_mcp_restart'}});
  const env = {
    PATH:process.env.PATH, NODE_ENV:'test', USE_MOCK_DB:'false',
    MONGODB_URI:db.getUri(), JWT_SECRET:require('node:crypto').randomBytes(32).toString('hex'),
    MCP_ACCESS_TTL_SECONDS:'60', BIO_MEDIA_DRIVER:'local'
  };
  let child;
  async function start(mode) {
    child = fork(__filename,[mode],{env});
    await Promise.race([once(child,'message'),once(child,'exit').then(()=>{throw Error('Startup failed');})]);
    console.log('Ready on http://127.0.0.1:3087. Enter status, restart or stop.');
  }
  async function stop() {
    if (!child?.connected) return;
    const exited = once(child,'exit');
    child.disconnect();
    await exited;
  }
  const input=createInterface({input:process.stdin});
  input.on('SIGINT',()=>input.close());
  try {
    await mongoose.connect(env.MONGODB_URI);
    await start('seed');
    for await (const line of input) {
      if (line.trim()==='stop') break;
      if (line.trim()==='restart') {
        await stop();
        env.MCP_ACCESS_TTL_SECONDS='900';
        await start('resume');
      } else if (line.trim()==='status') {
        const {Grant,Event}=require('../../model/mcp');
        for (const grant of await Grant.find({}).select('name revoked accessUntil')) {
          const refreshes=await Event.countDocuments({grant:grant.id,outcome:'refreshed'});
          console.log(JSON.stringify({name:grant.name,revoked:!!grant.revoked,expired:grant.accessUntil<new Date(),refreshes}));
        }
      }
    }
  } finally {
    input.close();
    await stop();
    await mongoose.disconnect();
    await db.stop();
  }
}
(process.send ? serve(process.argv[2]==='seed') : main()).catch(error=>{
  console.error('MCP restart check failed',error.name,error.code || '');
  process.exit(1);
});
