// Disposable local workload only: never connects to an operator-provided URI.
const {
  MongoMemoryServer
} = require('mongodb-memory-server');
const mongoose = require('mongoose');
const fs = require('node:fs');
const {
  performance
} = require('node:perf_hooks');
async function main() {
  process.env.USE_MOCK_DB = 'false';
  for (const key of ['REDIS_URL', 'REDIS_URI', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']) delete process.env[key];
  const mongo = await MongoMemoryServer.create({
    binary: {
      systemBinary: process.env.MONGOMS_SYSTEM_BINARY || '/opt/homebrew/bin/mongod'
    },
    instance: {
      dbName: 'analytics_workload'
    }
  });
  try {
    process.env.MONGODB_URI = mongo.getUri();
    await mongoose.connect(mongo.getUri(), {
      monitorCommands: true
    });
    const Url = require('../../model/url');
    const owner = new mongoose.Types.ObjectId();
    const now = Date.now();
    await mongoose.model('Url').insertMany(Array.from({
      length: 200
    }, (_, i) => ({
      userId: owner,
      shortId: 'workload-' + i,
      redirectUrl: 'https://example.test/' + i,
      totalClicks: 250,
      visitHistory: Array.from({
        length: 250
      }, (_, j) => ({
        timestamp: new Date(now - j % 40 * 86400000),
        source: j % 3 ? 'direct' : 'qr'
      }))
    })));
    let returnedBytes = 0,
      commands = 0;
    const client = mongoose.connection.getClient();
    client.on('commandSucceeded', event => {
      if (['find', 'aggregate', 'count', 'getMore'].includes(event.commandName)) {
        commands++;
        returnedBytes += Buffer.byteLength(JSON.stringify(event.reply));
      }
    });
    const {
      buildUnifiedAnalyticsData
    } = require('../../utils/analyticsHelper');
    await buildUnifiedAnalyticsData(owner, {
      range: '30'
    });
    returnedBytes = 0;
    commands = 0;
    const durations = [];
    const started = performance.now();
    for (let batch = 0; batch < 5; batch++) await Promise.all(Array.from({
      length: 5
    }, async () => {
      const t = performance.now();
      await buildUnifiedAnalyticsData(owner, {
        range: '30'
      });
      durations.push(performance.now() - t);
    }));
    durations.sort((a, b) => a - b);
    const pct = p => Math.round(durations[Math.ceil(durations.length * p) - 1] * 100) / 100;
    const report = {
      fixture: {
        links: 200,
        retainedVisits: 50000,
        concurrency: 5,
        samples: 25,
        database: 'disposable local MongoDB'
      },
      p50Ms: pct(.5),
      p95Ms: pct(.95),
      p99Ms: pct(.99),
      elapsedMs: Math.round(performance.now() - started),
      commands,
      returnedBytes
    };
    const file = process.argv[2];
    if (file) {
      if (!file.startsWith('artifacts/harness/analytics-ux/')) throw Error('Output must stay in analytics-ux artifacts');
      fs.mkdirSync(require('path').dirname(file), {
        recursive: true
      });
      fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
    }
    console.log(JSON.stringify(report));
  } finally {
    await mongoose.disconnect();
    await mongo.stop();
  }
}
main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
