// Synthetic HTTP timing. A fresh child with a clean environment owns the app and
// ephemeral DB. Never reuse a site URL, session, credential, or developer DB.
const { fork } = require('node:child_process');
const { AsyncLocalStorage } = require('node:async_hooks');
const http = require('node:http');
const { performance } = require('node:perf_hooks');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const round = (n) => Number(n.toFixed(2));
const now = () => performance.now();
const context = new AsyncLocalStorage();

function trace(app, mongoose) {
  // The union of Mongoose call intervals includes pool wait, hydration and
  // JS scheduling. Summing parallel queries would overstate wall time.
  for (const prototype of [mongoose.Query.prototype, mongoose.Aggregate.prototype]) {
    const exec = prototype.exec;
    prototype.exec = async function (...args) {
      const row = context.getStore();
      if (!row) return exec.apply(this, args);
      const start = now();
      const name = this.op ? this.model.modelName + '.' + this.op : this._model.modelName + '.aggregate';
      try {
        return await exec.apply(this, args);
      } finally {
        row.queries.push({ start, end: now(), name });
      }
    };
  }
  const render = app.render;
  app.render = function (view, options, cb) {
    const row = context.getStore();
    const start = now();
    return render.call(this, view, options, (...args) => {
      if (row) row.render += now() - start;
      cb(...args);
    });
  };
}

function summarize(rows) {
  const success = rows.filter((row) => row.ok).sort((a, b) => a.ms - b.ms);
  const failures = {};
  for (const row of rows.filter((row) => !row.ok)) failures[row.status] = (failures[row.status] || 0) + 1;
  if (!success.length) return { n: 0, failures };
  const at = (p) => success[Math.ceil(success.length * p) - 1];
  const tail = success.slice(Math.floor(success.length * 0.99));
  const sources = {};
  for (const r of tail) sources[r.target] = (sources[r.target] || 0) + 1;
  const mean = (fn) => round(tail.reduce((sum, r) => sum + fn(r), 0) / tail.length);
  const times = {};
  for (const r of tail) for (const q of r.queries) times[q.name] = (times[q.name] || 0) + (q.end - q.start);
  return {
    n: success.length,
    failures,
    p50: round(at(0.5).ms),
    p95: round(at(0.95).ms),
    p99: round(at(0.99).ms),
    max: round(at(1).ms),
    slowest1Pct: {
      n: tail.length,
      sources,
      meanMs: mean((r) => r.ms),
      serverMs: mean((r) => r.server),
      renderMs: mean((r) => r.render),
      mongooseMs: mean((r) => r.db),
      calls: mean((r) => r.queries.length),
      bytes: mean((r) => r.bytes),
      topQueryMs: Object.entries(times)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([key, sum]) => [key, round(sum / tail.length)]),
    },
  };
}

async function main() {
  const [count = 500, concurrency = 4, history = 100] = process.argv.slice(2).map(Number);
  if (
    ![count, concurrency, history].every(Number.isInteger) ||
    count < 1 ||
    count > 500 ||
    concurrency < 1 ||
    concurrency > 12 ||
    history < 0 ||
    history > 500
  )
    throw Error('Expected 1–500 samples, 1–12 clients and 0–500 events per link');
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const mongoose = require('mongoose');
  const mongo = await MongoMemoryServer.create({
    binary: { systemBinary: process.env.MONGOMS_SYSTEM_BINARY },
  });
  const server = http.createServer();
  const agent = new http.Agent({ keepAlive: true, maxSockets: concurrency });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = 'http://127.0.0.1:' + server.address().port;
    process.env.MONGODB_URI = mongo.getUri();
    Object.assign(process.env, {
      MCP_ENABLED: 'true',
      MCP_ORIGIN: origin,
      BIO_PUBLIC_ORIGIN: origin,
      JWT_SECRET: randomBytes(32).toString('hex'),
    });
    await mongoose.connect(process.env.MONGODB_URI);
    const app = require('../../index');
    app.enable('view cache');
    trace(app, mongoose);
    const jwt = require('jsonwebtoken');
    const { Grant } = require('../../model/mcp');
    const { hash, random, after } = require('../../services/mcp/access');
    const { permissions } = require('../../services/mcp/catalog');
    const User = require('../../model/user');
    const Url = mongoose.model('Url');
    const bio = require('../../services/smartBioService');
    const owners = [];
    const start = after(-7 * 86400).toISOString(),
      end = new Date().toISOString();
    const visits = Array.from({ length: history }, (_, i) => ({
      source: 'direct',
      timestamp: after(-3600 * (i + 1)),
    }));
    for (let i = 0; i < 32; i++) {
      const email = 'creator' + i + '@example.test';
      const user = await User.create({ name: 'Test Creator', email, password: random(), isVerified: true });
      const token = random();
      await Grant.create({
        owner: user.id,
        clientId: 'local-' + i,
        name: 'Local test',
        scopes: Object.keys(permissions),
        resource: origin + '/mcp',
        access: hash(token),
        accessUntil: after(900),
        expiresAt: after(900),
      });
      await bio.create(user.id, 'profile' + i);
      await Url.insertMany(
        Array.from({ length: 48 }, (_, j) => ({
          shortId: 'p' + i + 'x' + j,
          userId: user.id,
          title: 'Example ' + j,
          redirectUrl: 'https://example.test/' + j,
          visitHistory: visits,
          totalClicks: history,
        })),
      );
      owners.push({
        id: i,
        owner: user._id,
        token,
        cookie:
          'token=' +
          jwt.sign({ id: user.id, name: user.name, email, role: user.role }, process.env.JWT_SECRET, {
            expiresIn: '15m',
          }),
      });
    }
    await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
    const rows = new Map();
    server.on('request', (req, res) => {
      const row = rows.get(req.headers['x-local-sample']);
      const t = now();
      res.once('finish', () => {
        if (row) row.server = now() - t;
      });
      context.run(row, () => app(req, res));
    });
    const targets = [
      '/',
      '/dashboard',
      '/my-links',
      '/integrations',
      'redirect',
      'tools/list',
      'list_links',
      'get_smart_bio',
      'rank_links',
      'generate_qr_code',
    ];
    let seq = 0;
    function sample(target, i) {
      const who = owners[i % owners.length];
      const link = 'p' + who.id + 'x0';
      const id = String(++seq);
      const row = { target, render: 0, server: 0, db: 0, queries: [] };
      rows.set(id, row);
      const headers = { 'x-local-sample': id };
      let path = target,
        body;
      if (target === 'redirect') path = '/u/' + link;
      else if (target.startsWith('/')) {
        if (target !== '/' && target !== '/health') headers.cookie = who.cookie;
      } else {
        path = '/mcp';
        headers.authorization = 'Bearer ' + who.token;
        headers.accept = 'application/json, text/event-stream';
        headers['content-type'] = 'application/json';
        const args =
          target === 'rank_links' ? { start, end } : target === 'generate_qr_code' ? { shortId: link } : {};
        const method = target === 'tools/list' ? target : 'tools/call';
        body = JSON.stringify({
          jsonrpc: '2.0',
          id,
          method,
          params: method === 'tools/list' ? {} : { name: target, arguments: args },
        });
      }
      const t = now();
      return new Promise((resolve) => {
        function done(status, ok = false, bytes = 0) {
          if (!rows.delete(id)) return;
          let right = 0;
          for (const q of row.queries.sort((a, b) => a.start - b.start)) {
            row.db += Math.max(0, q.end - Math.max(q.start, right));
            right = Math.max(right, q.end);
          }
          resolve({ ...row, ms: (row.received ?? now()) - t, status, ok, bytes });
        }
        const request = http.request(
          origin + path,
          { method: body ? 'POST' : 'GET', headers, agent, timeout: 10000 },
          (res) => {
            const chunks = [];
            res.on('data', (chunk) => chunks.push(chunk));
            res.on('error', () => done('response-error'));
            res.on('end', () => {
              row.received = now();
              const bytes = chunks.reduce((n, c) => n + c.length, 0);
              if (res.statusCode !== (target === 'redirect' ? 302 : 200)) return done(res.statusCode);
              if (target === 'redirect' && res.headers.location !== 'https://example.test/0')
                return done('bad-redirect');
              if (body || target === '/health') {
                try {
                  const payload = JSON.parse(Buffer.concat(chunks));
                  if (
                    body
                      ? !payload.result || payload.result.isError || payload.error || payload.id !== id
                      : payload.database !== 'connected'
                  )
                    return done('invalid-result');
                } catch {
                  return done('invalid-json');
                }
              }
              done(res.statusCode, true, bytes);
            });
          },
        );
        request.on('timeout', () => request.destroy(Error('timeout')));
        request.on('error', (e) => done(e.code || 'request-error'));
        request.end(body);
      });
    }
    if (!(await sample('/health', 0)).ok) throw Error('Database not ready');
    const report = {
      node: process.version,
      mongo: (await mongoose.connection.db.admin().buildInfo()).version,
      count,
      concurrency,
      history,
      owners: owners.length,
      linksPerOwner: 48,
      warmups: 20,
    };
    async function run(n) {
      let next = 0;
      const results = [];
      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (next < n * targets.length) {
            const k = next++,
              i = Math.floor(k / targets.length);
            results.push(await sample(targets[(k + i) % targets.length], i));
          }
        }),
      );
      return results;
    }
    const warm = await run(20);
    const bad = warm.find((r) => !r.ok);
    if (bad) throw Error('Warmup failed for ' + bad.target + ' ' + bad.status);
    const measured = await run(count);
    report.total = summarize(measured);
    report.byRoute = Object.fromEntries(
      targets.map((t) => [t, summarize(measured.filter((r) => r.target === t))]),
    );
    // Compare decoded document sizes outside the timed workload. These figures
    // exclude wire compression, command envelopes and server-side scan costs.
    const owner = owners[0].owner;
    const full = await Url.listForUser(owner, { limit: 16 });
    const current = await Url.listForUser(owner, { limit: 16, publicFieldsOnly: true });
    const slim = await Url.find({ userId: owner, archived: { $ne: true } })
      .select('_id shortId title expiresAt archived')
      .sort({ createdAt: -1, _id: -1 })
      .limit(16)
      .lean();
    const bsonBytes = (docs) =>
      docs.reduce((sum, doc) => sum + mongoose.mongo.BSON.calculateObjectSize(doc), 0);
    report.listLinksBson = {
      documents: full.length,
      fullBytes: bsonBytes(full),
      currentBytes: bsonBytes(current),
      projectedBytes: bsonBytes(slim),
    };
    console.log(JSON.stringify(report));
    if (report.total.n !== measured.length) process.exitCode = 1;
  } finally {
    agent.destroy();
    server.close();
    server.closeAllConnections();
    await mongoose.disconnect();
    await mongo.stop();
  }
}
if (process.send && process.env.NODE_ENV === 'test') {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
} else {
  if (!process.env.MONGOMS_SYSTEM_BINARY) throw Error('Set MONGOMS_SYSTEM_BINARY to an installed mongod');
  fork(__filename, process.argv.slice(2), {
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'test',
      USE_MOCK_DB: 'false',
      MONGOMS_SYSTEM_BINARY: process.env.MONGOMS_SYSTEM_BINARY,
    },
  }).on('exit', (code) => {
    process.exitCode = code ?? 1;
  });
}
