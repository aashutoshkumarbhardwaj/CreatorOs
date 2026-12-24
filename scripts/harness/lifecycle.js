const fs = require('node:fs');
const path = require('node:path');
const { alive, lock } = require('./process-lock');
const { spawn } = require('node:child_process');
const { root, runtime, stateFile, checkpointFile, isolatedEnv, portNumber, atomicWrite, request } = require('./environment');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function readState() { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return null; } }
async function owned(state) {
  if (!state || state.root !== root || !alive(state.pid) || !state.token ||
      state.origin !== 'http://127.0.0.1:' + state.appPort) return false;
  try {
    const result = await request(portNumber(state.controlPort), 'status', state.token);
    return result.origin === state.origin;
  } catch { return false; }
}
async function healthy(state) {
  if (!await owned(state)) return false;
  try {
    const response = await fetch(state.origin + '/health', { redirect: 'error', signal: AbortSignal.timeout(1200) });
    const value = await response.json();
    return response.ok && value.status === 'ok' && value.database === 'connected';
  } catch { return false; }
}
function archive() {
  if (fs.existsSync(stateFile)) fs.renameSync(stateFile, stateFile + '.stale-' + Date.now());
}
async function retire(state) {
  if (await owned(state)) {
    await request(state.controlPort, 'stop', state.token);
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline && alive(state.pid)) await sleep(100);
    if (alive(state.pid)) throw new Error('Owned fixture did not stop in time.');
  }
  // An inaccessible live fixture may own the files (for example across sandbox boundaries).
  const release = lock(path.join(runtime, 'fixture-server.lock'));
  try { archive(); } finally { release(); }
}
async function status() {
  const state = readState();
  if (await healthy(state)) { console.log(JSON.stringify({ status: 'healthy', origin: state.origin, pid: state.pid })); return true; }
  console.log(JSON.stringify({ status: fs.existsSync(stateFile) ? 'stale' : 'stopped', checkpoint: fs.existsSync(checkpointFile) })); return false;
}
async function start(signal) {
  signal?.throwIfAborted();
  const old = readState();
  if (await healthy(old)) { console.log('Harness already healthy at ' + old.origin); return; }
  signal?.throwIfAborted();
  await retire(old);
  fs.mkdirSync(runtime, { recursive: true, mode: 0o700 });
  const log = fs.openSync(path.join(runtime, 'app.log'), 'a', 0o600);
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      signal?.throwIfAborted();
      const appPort = attempt === 0 && process.env.HARNESS_PORT ? portNumber(process.env.HARNESS_PORT) : 0;
      const env = isolatedEnv(); env.CREATOROS_HARNESS_CHILD = '1';
      const child = spawn(process.execPath, [path.join(__dirname, 'server.js'), String(appPort)], {
        cwd: root, env, detached: true, stdio: ['ignore', log, log]
      });
      const childPid = child.pid;
      let spawnError;
      child.once('error', error => { spawnError = error; });
      child.unref();
      const deadline = Date.now() + 30000;
      while (Date.now() < deadline) {
        const state = readState();
        if (state && state.pid === childPid && await healthy(state)) { console.log('Harness ready at ' + state.origin); return; }
        if (signal?.aborted) break;
        if (spawnError) throw spawnError;
        if (child.exitCode !== null || child.signalCode !== null || !alive(childPid)) break;
        await sleep(250);
      }
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
      await sleep(500);
    }
  } finally { fs.closeSync(log); }
  throw new Error('Harness failed readiness after four isolated startup attempts. See artifacts/harness/runtime/app.log.');
}
async function stop() {
  const state = readState();
  await retire(state);
  console.log('Harness stopped.');
}
function checkpoint(note = 'Resume autonomous engineering from current verified state.') {
  const state = readState();
  const defectsPath = path.join(root, 'docs/harness/defects.json');
  atomicWrite(checkpointFile, { updatedAt: new Date().toISOString(), worktree: root, note,
    runtime: state ? { origin: state.origin, pid: state.pid } : null,
    defects: fs.existsSync(defectsPath) ? JSON.parse(fs.readFileSync(defectsPath, 'utf8')) : [] });
  console.log('Checkpoint saved.');
}
function resume() {
  try { const value = JSON.parse(fs.readFileSync(checkpointFile, 'utf8')); console.log(JSON.stringify(value, null, 2)); }
  catch { console.log(JSON.stringify({ status: 'no-checkpoint', next: 'Run doctor, then start.' })); }
}
async function exclusive(action) {
  const release = lock(path.join(runtime, 'fixture.lock'));
  try { return await action(); } finally { release(); }
}
module.exports = { start: signal => exclusive(() => start(signal)), stop: () => exclusive(stop), status, checkpoint, resume };
