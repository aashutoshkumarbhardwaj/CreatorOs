// Started only by start-app.js with an allowlisted environment.
if (process.env.CREATOROS_HARNESS_CHILD !== '1' || process.env.NODE_ENV !== 'test') throw new Error('Use start-app.js.');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const http = require('node:http');
const { lock } = require('./process-lock');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { runtime, stateFile, portNumber, atomicWrite } = require('./environment');

async function listen(server, port) {
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
}

async function main() {
  const unlock = lock(path.join(runtime, 'fixture-server.lock'));
  const preferred = process.argv[2] === '0' ? 0 : portNumber(process.argv[2]);
  const token = crypto.randomBytes(32).toString('hex');
  const admin = http.createServer();
  const appServer = http.createServer();
  await listen(admin, 0);
  const lockPort = admin.address().port;
  let mongo, dir, stopping;
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    appServer?.closeAllConnections();
    if (appServer?.listening) await new Promise(resolve => appServer.close(resolve));
    await mongoose.disconnect();
    if (mongo) await mongo.stop();
    if (dir) await fs.rm(dir, { recursive: true, force: true });
    const state = await fs.readFile(stateFile, 'utf8').catch(() => null);
    if (state && JSON.parse(state).token === token) await fs.rm(stateFile, { force: true });
    admin.close();
    unlock();
  }
  try {
    try { await listen(appServer, preferred); }
    catch (error) {
      if (!preferred || error.code !== 'EADDRINUSE') throw error;
      await listen(appServer, 0);
    }
    const appPort = appServer.address().port;
    const origin = 'http://127.0.0.1:' + appPort;
    dir = await fs.mkdtemp(path.join(runtime, 'run-'));
    Object.assign(process.env, {
      JWT_SECRET: crypto.randomBytes(32).toString('hex'), BIO_PUBLIC_ORIGIN: origin,
      APP_URL: origin, VAULT_STORAGE_PATH: path.join(dir, 'vault')
    });
    mongo = await MongoMemoryServer.create({ instance: { dbName: 'creatoros_harness', ip: '127.0.0.1' } });
    process.env.MONGODB_URI = mongo.getUri('creatoros_harness');
    await mongoose.connect(process.env.MONGODB_URI);
    const { seed } = require('./fixture');
    await seed();
    appServer.on('request', require('../../index'));
    const health = await (await fetch(origin + '/health')).json();
    if (health.status !== 'ok' || health.database !== 'connected') throw new Error('Mongo health check failed.');
    admin.on('request', async (req, res) => {
      if (req.method !== 'POST' || req.headers.authorization !== 'Bearer ' + token) return res.writeHead(403).end();
      try {
        if (req.url === '/seed') await seed();
        else if (req.url !== '/stop' && req.url !== '/status') return res.writeHead(404).end();
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ origin }));
        if (req.url === '/stop') { await shutdown(); process.exit(0); }
      } catch { res.writeHead(500).end(); }
    });
    atomicWrite(stateFile, { pid: process.pid, parentPid: process.ppid, root: path.resolve(__dirname, '../..'),
      origin, appPort, controlPort: lockPort, token, startedAt: new Date().toISOString() });
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => shutdown().then(() => process.exit(0), () => process.exit(1)));
    process.stdout.write('Harness ready at ' + origin + '\n');
  } catch (error) {
    await shutdown();
    throw error;
  }
}
main().catch(error => { console.error(error.message); process.send?.({ error: error.message }); process.exit(1); });
