'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const exec = require('node:util').promisify(execFile);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

// A separate checkout, mock executable and real detached worker for each case.
function fixture(t, mode) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'creatoros-supervisor-')));
  const scripts = path.join(root, 'scripts/harness');
  const artifacts = path.join(root, 'artifacts/harness');
  fs.mkdirSync(scripts, { recursive: true });
  fs.mkdirSync(artifacts, { recursive: true });
  for (const file of ['supervisor.js', 'process-lock.js', 'environment.js', 'lifecycle.js', 'server.js'])
    fs.copyFileSync(path.join(__dirname, '..', file), path.join(scripts, file));
  // Stub only startup in the copied checkout. Stop still exercises the real lifecycle.
  fs.appendFileSync(path.join(scripts,'lifecycle.js'), `
module.exports.start = async function(signal) {
  fs.appendFileSync('health-checks','check\\n');
  while (fs.existsSync('pending-readiness')) {
    signal.throwIfAborted();
    await sleep(30);
  }
  if (fs.existsSync('fixture-down')) throw new Error('Fixture unavailable.');
};
`);
  fs.writeFileSync(path.join(artifacts, 'checkpoint.json'), JSON.stringify({worktree:root, note:'first journey'}));
  fs.writeFileSync(path.join(root,'mode'), mode);
  fs.writeFileSync(path.join(root, 'codex'), `#!/usr/bin/env node
const fs = require('fs');
const mode = fs.readFileSync('mode','utf8');
const prompt = fs.readFileSync(0,'utf8');
fs.appendFileSync('calls', JSON.stringify({args:process.argv.slice(2), prompt})+'\\n');
const event = value => console.log(JSON.stringify(value));
if (mode === 'limit') { event({type:'turn.failed',error:{code:'usage_limit_reached'}}); process.exit(1); }
if (mode === 'stderr-limit') { console.error('Too many requests (429)'); process.exit(1); }
if (mode === 'failure') process.exit(1);
if (mode === 'slow') setInterval(()=>{},1000);
else {
  fs.writeFileSync('artifacts/harness/checkpoint.json',JSON.stringify({worktree:process.cwd(),note:'second journey'}));
  event({type:'item.completed',item:{type:'agent_message',text:mode === 'done' ? 'SUPERVISOR_DONE' : 'Finished this route'}});
  event({type:'turn.completed'});
}
`, { mode:0o700 });
  const env = { ...process.env, PATH: root + path.delimiter + process.env.PATH };
  const cli = async (...args) => (await exec(process.execPath, [path.join(scripts, 'supervisor.js'), ...args],
    {cwd:root, env, timeout:15000})).stdout.trim();
  const state = () => JSON.parse(fs.readFileSync(path.join(artifacts,'runtime/supervisor/state.json')));
  const calls = () => fs.existsSync(path.join(root,'calls')) ?
    fs.readFileSync(path.join(root,'calls'),'utf8').trim().split('\n').map(line=>JSON.parse(line)) : [];
  async function until(condition) {
    const end = Date.now() + 16000;
    while (Date.now() < end) {
      if (condition()) return;
      await delay(50);
    }
    assert.fail('Timed out waiting for supervisor. Last phase ' + state().phase);
  }
  t.after(async () => {
    await cli('stop');
    fs.rmSync(root, {recursive:true,force:true});
  });
  return {cli, state, calls, until, root, artifacts};
}

test('automatically continues with updated checkpoint and exact configured CLI invocation', async t => {
  const f = fixture(t, 'ok');
  await f.cli('start','--max-runs','2');
  await f.until(()=>f.state().phase === 'budget-exhausted');
  const calls = f.calls();
  assert.equal(calls.length,2);
  assert.deepEqual(fs.readFileSync(path.join(f.root, 'health-checks'), 'utf8').trim().split('\n'), ['check','check']);
  assert.match(calls[0].prompt,/Saved checkpoint note: first journey/);
  assert.match(calls[1].prompt,/Saved checkpoint note: second journey/);
  for (const call of calls) assert.deepEqual(call.args,['exec','--json','-C',f.root,'-']);
  assert.match(await f.cli('logs'),/budget-exhausted runs=2/);
});

test('concurrent starts elect one worker, pause drains, resume continues, stop reaps child', async t => {
  const f = fixture(t, 'ok');
  const starts = await Promise.allSettled([f.cli('start'),f.cli('start')]);
  assert.equal(starts.filter(r=>r.status === 'fulfilled').length,1);
  await f.until(()=>f.calls().length === 1);
  await f.cli('pause');
  await delay(1200);
  assert.equal(JSON.parse(await f.cli('status')).phase,'paused');
  assert.equal(f.calls().length,1);
  fs.writeFileSync(path.join(f.root,'mode'),'slow');
  await f.cli('resume');
  await f.until(()=>f.calls().length === 2);
  const pid = f.state().childPid;
  await f.cli('pause');
  assert.equal(f.state().childPid,pid);
  await f.cli('stop');
  assert.throws(()=>process.kill(pid,0), {code:'ESRCH'});
  assert.equal(f.state().phase,'stopped');
});

for (const mode of ['limit', 'stderr-limit', 'failure']) {
  test('holds after ' + mode + ' until explicitly resumed', async t => {
    const f = fixture(t, mode);
    await f.cli('start');
    await f.until(()=>f.state().phase === (mode === 'failure' ? 'failed' : 'usage-limit'));
    assert.equal(f.calls().length,mode === 'failure' ? 4 : 1);
    fs.writeFileSync(path.join(f.root,'mode'),'done');
    await f.cli('resume');
    await f.until(()=>f.state().phase === 'complete');
  });
}

test('recovery preserves a live orphan and stale foreign fixture PID', async t => {
  const f = fixture(t, 'slow');
  await f.cli('start');
  await f.until(()=>f.calls().length === 1);
  const {pid, childPid} = f.state();
  // Restore mock process ownership for teardown even if an assertion fails.
  try {
    process.kill(pid,'SIGKILL');
    await f.until(()=>{try { process.kill(pid,0); return false; } catch { return true; }});
    await assert.rejects(f.cli('start'), /Previous execution still has a live PID/);
  } finally { process.kill(childPid,'SIGTERM'); }
  fs.writeFileSync(path.join(f.root,'mode'),'done');
  await f.cli('start');
  await f.until(()=>f.state().phase === 'complete');
  const file = path.join(f.artifacts,'runtime/state.json');
  fs.writeFileSync(file,JSON.stringify({pid:process.pid, root:f.root, token:'stale', origin:'http://127.0.0.1:1', appPort:1, controlPort:1}));
  await exec(process.execPath,['-e',"require('./scripts/harness/lifecycle').stop()"],{cwd:f.root});
  assert.ok(!fs.existsSync(file));
  assert.ok(fs.readdirSync(path.dirname(file)).some(name=>name.startsWith('state.json.stale-')));
});

test('invalid checkpoint blocks execution and preserves the handoff', async t => {
  const f = fixture(t,'ok');
  const file = path.join(f.artifacts,'checkpoint.json');
  fs.writeFileSync(file,'{');
  await f.cli('start');
  await f.until(()=>f.state().phase === 'blocked');
  assert.equal(f.calls().length,0);
  assert.equal(fs.readFileSync(file,'utf8'),'{');
});

test('stale reused PID and interrupted run budget recover without signalling the PID', async t => {
  const f = fixture(t, 'done');
  const dir = path.join(f.artifacts,'runtime/supervisor');
  fs.mkdirSync(dir, {recursive:true});
  fs.writeFileSync(path.join(dir,'state.json'),JSON.stringify({
    pid:999999999, childPid:process.pid, childBirth:'old process', runs:1, maxRuns:2, retries:0, phase:'running'
  }));
  assert.equal(JSON.parse(await f.cli('status')).phase,'interrupted');
  await f.cli('start');
  await f.until(()=>f.state().phase === 'complete');
  assert.equal(f.state().runs,2);
  assert.equal(f.state().maxRuns,2);
  assert.equal(f.calls().length,1);
});

test('corrupt fixture state is archived and cannot be retired across a live fixture lock', async t => {
  const f = fixture(t,'ok');
  const dir = path.join(f.artifacts,'runtime');
  fs.mkdirSync(dir, {recursive:true});
  const file = path.join(dir,'state.json');
  fs.writeFileSync(file,'broken');
  const { lock } = require('../process-lock');
  const release = lock(path.join(dir,'fixture-server.lock'));
  const stop = () => exec(process.execPath,['-e',"require('./scripts/harness/lifecycle').stop()"],{cwd:f.root});
  try {
    await assert.rejects(stop(),/already in use/);
    assert.equal(fs.readFileSync(file,'utf8'),'broken');
  } finally { release(); }
  await stop();
  assert.ok(!fs.existsSync(file));
});

test('pause/resume during startup preserves one readiness probe; stop cancels the pending launch', async t => {
  const f = fixture(t, 'ok');
  const gate = path.join(f.root, 'pending-readiness');
  fs.writeFileSync(gate, '');
  await f.cli('start');
  await f.until(()=>f.state().phase === 'checking-fixture');
  await f.cli('pause');
  await f.cli('resume');
  await f.cli('stop');
  assert.equal(f.state().phase, 'stopped');
  assert.equal(f.calls().length, 0);
  assert.equal(fs.readFileSync(path.join(f.root, 'health-checks'), 'utf8'), 'check\n');
});

test('unavailable fixture exhausts bounded retries without consuming the Codex budget', async t => {
  const f = fixture(t, 'done');
  const outage = path.join(f.root,'fixture-down');
  fs.writeFileSync(outage,'');
  await f.cli('start','--max-runs','1');
  await f.until(()=>f.state().phase === 'failed');
  assert.equal(f.calls().length,0);
  assert.equal(f.state().runs,0);
  assert.equal(f.state().retries,3);
  fs.unlinkSync(outage);
  await f.cli('resume');
  await f.until(()=>f.state().phase === 'complete');
  assert.equal(f.calls().length,1);
});
