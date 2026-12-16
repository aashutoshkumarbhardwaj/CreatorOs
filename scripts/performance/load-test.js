// Controlled local burst test. It refuses all non-loopback targets and uses
// only public marketing/static routes, so it cannot send messages or call paid APIs.
process.env.NODE_ENV = 'test';
process.env.USE_MOCK_DB = 'true';
process.env.JWT_SECRET = 'creatoros-local-performance-test';

const http = require('node:http');
const app = require('../../index');

function percentile(sorted, ratio) {
  return sorted[Math.max(0, Math.ceil(sorted.length * ratio) - 1)] || 0;
}

function request(agent, port, path) {
  const started = process.hrtime.bigint();
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path, agent, timeout: 10000 }, (res) => {
      res.resume();
      res.on('end', () => resolve({
        status: res.statusCode,
        durationMs: Number(process.hrtime.bigint() - started) / 1e6,
        bytes: Number(res.headers['content-length'] || 0),
      }));
    });
    req.on('timeout', () => req.destroy(new Error('request timeout')));
    req.on('error', () => resolve({ status: 0, durationMs: Number(process.hrtime.bigint() - started) / 1e6, bytes: 0 }));
  });
}

async function runBurst(port, concurrency) {
  const agent = new http.Agent({ keepAlive: true, maxSockets: concurrency, maxTotalSockets: concurrency });
  const paths = ['/','/css/style.css'];
  const startedAt = process.hrtime.bigint();
  const cpuStarted = process.cpuUsage();
  const memoryBefore = process.memoryUsage().rss;
  const results = await Promise.all(Array.from({ length: concurrency }, (_, index) => request(agent, port, paths[index % paths.length])));
  const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
  const cpu = process.cpuUsage(cpuStarted);
  const latencies = results.map((result) => result.durationMs).sort((a, b) => a - b);
  const statusCounts = results.reduce((counts, result) => {
    const key = String(result.status || 'network-error');
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
  agent.destroy();
  return {
    requested: concurrency,
    succeeded: results.filter((result) => result.status >= 200 && result.status < 400).length,
    failed: results.filter((result) => result.status < 200 || result.status >= 400).length,
    statusCounts,
    requestsPerSecond: +(concurrency / (elapsedMs / 1000)).toFixed(1),
    p50Ms: +percentile(latencies, 0.5).toFixed(1),
    p95Ms: +percentile(latencies, 0.95).toFixed(1),
    p99Ms: +percentile(latencies, 0.99).toFixed(1),
    maxMs: +Math.max(...latencies).toFixed(1),
    cpuMs: +((cpu.user + cpu.system) / 1000).toFixed(1),
    rssDeltaMb: +((process.memoryUsage().rss - memoryBefore) / 1024 / 1024).toFixed(1),
    elapsedMs: +elapsedMs.toFixed(1),
  };
}

async function main() {
  const concurrencyLevels = (process.env.LOAD_CONCURRENCY || '100,500,1000')
    .split(',').map((value) => Number.parseInt(value, 10))
    .filter((value) => Number.isInteger(value) && value > 0 && value <= 1000);
  if (!concurrencyLevels.length) throw new Error('Set LOAD_CONCURRENCY to local request counts from 1 to 1000.');

  const server = app.listen(0, '127.0.0.1', async () => {
    const { port } = server.address();
    try {
      const results = [];
      for (const concurrency of concurrencyLevels) results.push(await runBurst(port, concurrency));
      console.log(JSON.stringify({
        test: 'local-loopback public HTML + static CSS burst; synthetic requests, not sustained virtual users',
        host: '127.0.0.1',
        node: process.version,
        platform: `${process.platform}-${process.arch}`,
        results,
      }, null, 2));
      server.close(() => process.exit(0));
    } catch (error) {
      console.error(error.message);
      server.close(() => process.exit(1));
    }
  });
  server.on('error', (error) => {
    console.error(`Could not bind the loopback test server: ${error.message}`);
    process.exitCode = 1;
  });
}

main().catch((error) => { console.error(error.message); process.exit(1); });
