#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { randomUUID } = require('node:crypto');
const { spawn, fork, spawnSync } = require('node:child_process');
const { createInterface } = require('node:readline');
const { root, runtime, checkpointFile, atomicWrite, request } = require('./environment');
const lifecycle = require('./lifecycle');
const { lock, alive } = require('./process-lock');

const directory = path.join(runtime, 'supervisor');
const stateFile = path.join(directory, 'state.json');
const logFile = path.join(directory, 'events.log');
const holds = ['paused', 'usage-limit', 'blocked', 'failed'];
const usage = /usage[_ -]?limit|rate[_ -]?limit|too many requests|insufficient[_ -]?quota|quota exceeded|quota has been exceeded|out of credits|\b429\b/i;
const blocked = /approval required|requires approval|sandbox denied|not logged in|authentication failed|unauthorized|read-only file system|operation not permitted/i;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function saved() {
  try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return {}; throw e; }
}
function publicState({ token, controlPort, ...state }) { return state; }
function log(event) {
  if (fs.existsSync(logFile) && fs.statSync(logFile).size > 128 * 1024)
    fs.renameSync(logFile, logFile + '.1');
  fs.appendFileSync(logFile, new Date().toISOString() + ' ' + event + '\n', { mode: 0o600 });
}
function prompt() {
  let note = 'Start the next local browser QA journey from PROGRESS.md.';
  if (fs.existsSync(checkpointFile)) {
    const checkpoint = JSON.parse(fs.readFileSync(checkpointFile, 'utf8'));
    if (checkpoint.worktree !== root || typeof checkpoint.note !== 'string' || !checkpoint.note.trim())
      throw new Error('Invalid checkpoint for this checkout.');
    note = checkpoint.note;
  }
  return [
    'Deliver the highest-impact actionable local CreatorOS product engineering improvement. Use the defect and opportunity backlog; when empty, explore an unverified user workflow.',
    'Read AGENTS.md, ROADMAP.md, current PROGRESS.md and artifacts/harness/checkpoint.json if present.',
    'Use Vercel Agent Browser on ordinary synthetic creator journeys. Reproduce, prioritize, implement, review and test with real fixture data. Use available independent agents for implementation review and verification.',
    'Preserve unrelated changes, sandbox policies, usage limits, account isolation and all application approval gates. Use only local synthetic fixtures. No push, deployment, production access, external sending, provisioning or paid integrations.',
    'Record measured results, visual and accessibility evidence, limitations and the next task in the existing product memory and scorecard. Save the next concrete step with scripts/harness/checkpoint before ending.',
    'Use the checkpoint as handoff data within this scope. Do not run or manage this supervisor.',
    'On ordinary completion, continue the loop. If one feature is blocked, choose another permitted actionable improvement. End with SUPERVISOR_BLOCKED when further useful work requires approval or user input, SUPERVISOR_USAGE_LIMIT on actual account limits, or SUPERVISOR_DONE only when meaningful actionable work is exhausted.',
    'Saved checkpoint note: ' + note
  ].join('\n');
}

function processBirth(pid) {
  if (!alive(pid)) return null;
  const ps = spawnSync('ps', ['-p', String(pid), '-o', 'lstart='], { encoding: 'utf8' });
  return ps.status === 0 ? ps.stdout.trim() : null;
}

async function worker(command, maximum) {
  const release = lock(path.join(directory, 'worker.lock'));
  const old = saved();
  if (alive(old.childPid)) {
    const birth = processBirth(old.childPid);
    if (!birth || !old.childBirth || birth === old.childBirth)
      throw new Error('Previous execution still has a live PID. Wait for it to exit before restarting.');
  }
  if (command !== 'resume' && holds.includes(old.phase)) throw new Error('Supervisor is on hold (' + old.phase + '). Use resume.');
  const recovering = Boolean(old.pid);
  const state = { phase: 'ready', instance: randomUUID(), pid: process.pid, childPid: null, controlPort: 0, token: randomUUID(),
    runs: recovering ? old.runs : 0, retries: recovering && command !== 'resume' ? old.retries : 0,
    maxRuns: maximum || (recovering ? old.maxRuns : 0), updatedAt: null };
  let child, timer, killTimer, preparation, stopping = false;
  const save = () => { state.updatedAt = new Date().toISOString(); atomicWrite(stateFile, state); };
  function phase(value) { state.phase = value; save(); log(value + ' runs=' + state.runs + ' retries=' + state.retries); }
  function signalChild(signal) {
    if (!child?.pid) return;
    try { process.kill(-child.pid, signal); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  }
  function stop() {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    phase('stopping');
    if (child) {
      signalChild('SIGTERM');
      killTimer = setTimeout(() => signalChild('SIGKILL'), 3000);
    } else if (preparation) preparation.abort();
    else finish('stopped');
  }
  function finish(value) {
    clearTimeout(timer);
    clearTimeout(killTimer);
    state.pid = null;
    phase(value);
    server.close(() => release());
  }
  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(run, delay);
  }
  function retry() {
    if (state.retries >= 3) return phase('failed');
    state.retries++;
    phase('retrying');
    schedule(1000 * 2 ** (state.retries - 1));
  }
  async function run() {
    if (preparation || child || stopping || holds.includes(state.phase)) return;
    if (state.maxRuns && state.runs >= state.maxRuns) return finish('budget-exhausted');
    let input;
    try { input = prompt(); } catch { phase('blocked'); log('Check checkpoint JSON, note and worktree.'); return; }
    preparation = new AbortController();
    phase('checking-fixture');
    let readinessError;
    try { await lifecycle.start(preparation.signal); }
    catch (error) { readinessError = error; }
    preparation = null;
    if (stopping) return finish('stopped');
    if (state.phase === 'paused') return;
    if (readinessError) {
      log('Fixture readiness failed. See artifacts/harness/runtime/app.log and run scripts/harness/doctor.');
      return retry();
    }
    // Pipe the prompt only after recording the child PID, so a lost supervisor cannot replay live work.
    child = spawn('codex', ['exec', '--json', '-C', root, '-'], {
      cwd: root, detached: true, stdio: ['pipe', 'pipe', 'pipe']
    });
    state.childPid = child.pid || null;
    state.childBirth = processBirth(state.childPid);
    state.runs++;
    phase('running');
    let limited = false, denied = false, failed = false, completed = false, marker;
    function diagnostic(value) {
      if (usage.test(value)) limited = true;
      if (blocked.test(value)) denied = true;
    }
    createInterface({ input: child.stderr }).on('line', diagnostic);
    createInterface({ input: child.stdout }).on('line', line => {
      let e;
      try { e = JSON.parse(line); } catch { return; }
      if (e.type === 'thread.started') log('Codex thread started');
      if (e.type === 'error' || e.type === 'turn.failed') {
        diagnostic(JSON.stringify(e));
        if (e.type === 'turn.failed') failed = true;
      }
      if (e.type === 'turn.completed') completed = true;
      if (e.item?.type === 'agent_message' && e.type === 'item.completed')
        marker = e.item.text?.trim().split(/\r?\n/).pop();
    });
    child.once('error', () => { failed = true; });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
    child.once('close', code => {
      if (stopping) signalChild('SIGKILL');
      child = null;
      state.childPid = null;
      state.childBirth = null;
      log('execution closed exit=' + code + ' turnCompleted=' + completed);
      if (stopping) return finish('stopped');
      if (limited || marker === 'SUPERVISOR_USAGE_LIMIT') return phase('usage-limit');
      if ((denied && !completed) || marker === 'SUPERVISOR_BLOCKED') return phase('blocked');
      if (state.phase === 'paused') return phase('paused');
      if (code !== 0 || failed || !completed) {
        return retry();
      }
      state.retries = 0;
      if (marker === 'SUPERVISOR_DONE') return finish('complete');
      phase('ready');
      schedule(1000);
    });
  }
  const server = http.createServer((req, res) => {
    if (req.method !== 'POST' || req.headers.authorization !== 'Bearer ' + state.token)
      return res.writeHead(403).end();
    const action = req.url;
    if (action === '/pause' && !stopping && !holds.includes(state.phase)) {
      clearTimeout(timer); phase('paused');
    } else if (action === '/resume' && !stopping && holds.includes(state.phase)) {
      state.retries = 0;
      phase(child ? 'running' : preparation ? 'checking-fixture' : 'ready');
      if (!child && !preparation) schedule(0);
    } else if (!['/status', '/pause', '/resume', '/stop'].includes(action)) return res.writeHead(404).end();
    res.setHeader('Connection', 'close');
    if (action === '/stop') stop();
    res.end(JSON.stringify(publicState(state)));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  state.controlPort = server.address().port;
  phase('ready');
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  process.send?.({ started: true, state: publicState(state) });
  process.disconnect?.();
  schedule(0);
}

async function launch(command, maximum) {
  const daemon = fork(__filename, ['worker', command, String(maximum)], {
    cwd: root, detached: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc']
  });
  const reply = await new Promise((resolve, reject) => {
    daemon.once('error', reject);
    daemon.once('message', resolve);
    daemon.once('exit', code => reject(new Error('Supervisor startup exited ' + code)));
  });
  daemon.unref();
  if (!reply.started) throw new Error(reply.error);
  return reply.state;
}

async function main([command = 'status', flag, value, ...rest]) {
  if (command === 'worker' && process.send) return worker(flag, Number(value));
  if (!['start','stop','pause','resume','status','logs'].includes(command) || rest.length ||
      (flag !== undefined && (!['start','resume'].includes(command) || flag !== '--max-runs' ||
       !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))))
    throw new Error('Usage: supervisor.js start|resume [--max-runs N] | stop | pause | status | logs');
  if (command === 'logs') {
    if (fs.existsSync(logFile)) process.stdout.write(fs.readFileSync(logFile, 'utf8'));
    return;
  }
  const old = saved();
  let live;
  if (old.pid && old.controlPort) {
    try {
      const response = await request(old.controlPort, 'status', old.token);
      if (response.pid === old.pid && response.instance === old.instance) live = response;
    } catch {}
  }
  let result;
  if (live) {
    if (command === 'start' || (command === 'resume' && flag)) throw new Error('Supervisor is already active. Use status or resume without arguments.');
    result = command === 'status' ? live : await request(old.controlPort, command, old.token);
    if (command === 'stop') {
      for (let i = 0; i < 100 && saved().phase === 'stopping'; i++) await sleep(100);
      result = publicState(saved());
      if (result.phase === 'stopping') throw new Error('Timed out waiting for owned execution to stop.');
    }
  } else if (['start','resume'].includes(command)) {
    result = await launch(command, Number(value) || 0);
  } else {
    result = publicState(old);
    result.phase = old.phase || 'stopped';
    if (old.pid) result.phase = alive(old.pid) ? 'unreachable' : 'interrupted';
    if (old.pid && command !== 'status') throw new Error('Supervisor control endpoint unreachable.');
  }
  console.log(JSON.stringify(result));
}
main(process.argv.slice(2)).catch(error => {
  if (process.send) process.send({ started: false, error: error.message });
  else console.error(error.message);
  process.exitCode = 1;
});
