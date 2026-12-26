const { control } = require('./environment');

(async () => {
  const { origin } = await control('status');
  const result = await fetch(origin + '/health', { redirect: 'error', signal: AbortSignal.timeout(5000) });
  const health = await result.json();
  if (!result.ok || health.database !== 'connected') throw new Error('Harness database unavailable.');
  console.log(JSON.stringify({ origin, ...health }));
})().catch(err => { console.error(err.message); process.exitCode = 1; });
