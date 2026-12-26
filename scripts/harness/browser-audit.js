#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { spawnSync, execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const artifacts = path.join(root, 'artifacts/harness');
const publicPages = ['/', '/login', '/signup', '/services', '/about', '/terms', '/privacy', '/changelog'];
const visualWidths = [360, 390, 768, 1366, 1440, 1920];
const defaultVisual = ['/', '/login', '/dashboard', '/my-links', '/file-upload', '/bio'];
const metrics = `(async () => {
  await document.fonts.ready;
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  // Capture the settled layout, including the dashboard shell's delayed entrance.
  const entrances = document.getAnimations().filter(a => a.playState === 'running' &&
    Number.isFinite(a.effect?.getComputedTiming().endTime));
  await Promise.race([Promise.allSettled(entrances.map(a => a.finished)), new Promise(done => setTimeout(done, 2000))]);
  const nav = performance.getEntriesByType('navigation')[0];
  const resources = performance.getEntriesByType('resource');
  return {
    actualPath: location.pathname, title: document.title, width: innerWidth,
    scrollWidth: document.documentElement.scrollWidth, status: nav.responseStatus,
    ttfbMs: Math.round(nav.responseStart - nav.requestStart),
    loadMs: Math.round(nav.loadEventEnd), resourceTransferBytes: resources.reduce((n, r) => n + r.transferSize, 0),
    links: [...new Set(Array.from(document.links).filter(a => a.origin === location.origin).map(a => a.pathname))],
    api: resources.filter(r => ['fetch','xmlhttprequest'].includes(r.initiatorType) && new URL(r.name).origin === location.origin)
      .map(r => ({path: new URL(r.name).pathname, durationMs: Math.round(r.duration), status: r.responseStatus}))
  };
})()`;

function run(visual = false, selected = process.argv.slice(2)) {
  execFileSync(process.execPath, [path.join(__dirname, 'health-check.js')], { stdio: 'inherit' });
  const { origin } = JSON.parse(fs.readFileSync(path.join(artifacts, 'runtime/state.json')));
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Expected the local harness origin');
  const routes = JSON.parse(execFileSync(process.execPath, [path.join(__dirname, 'discover-routes.js'), '--browser']));
  const approved = new Set([...publicPages, ...routes]);
  const pages = selected.length ? selected : visual ? defaultVisual : [...approved];
  if (pages.some(route => !approved.has(route) || new URL(route, origin).origin !== origin)) {
    throw new Error('Choose a reviewed page from discover-routes.js --browser');
  }
  const id = randomUUID();
  const logs = path.join(artifacts, 'browser-logs', id);
  const shots = path.join(artifacts, 'screenshots', id);
  fs.mkdirSync(logs, { recursive: true });
  fs.mkdirSync(shots, { recursive: true });
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR,
    AGENT_BROWSER_NO_VERSION_CHECK: '1', AGENT_BROWSER_DEFAULT_TIMEOUT: '10000' };
  const session = 'creatoros-' + id;
  function batch(commands) {
    const proc = spawnSync('agent-browser', ['--session', session, '--allowed-domains', '127.0.0.1', 'batch', '--bail', '--json', '--omit-command'],
      { input: JSON.stringify(commands), env, encoding: 'utf8', timeout: 75000, maxBuffer: 8 * 1024 * 1024 });
    if (proc.error) throw proc.error;
    if (!proc.stdout?.startsWith('[')) throw new Error('Agent Browser unavailable: ' + proc.stderr.slice(-400));
    const rows = JSON.parse(proc.stdout);
    const failed = rows.find(row => !row.success);
    if (failed || proc.status !== 0) throw new Error('Browser command failed: ' + (failed?.error || proc.status));
    return rows.map(row => row.result);
  }
  const report = { id, mode: visual ? 'visual' : 'browser', origin, complete: false, samples: [], failures: [] };
  function persist() {
    fs.writeFileSync(path.join(logs, 'report.json'), JSON.stringify(report, null, 2));
  }
  function capture(route, width) {
    const height = width < 700 ? 844 : 1000;
    const key = route.replace(/[^a-zA-Z0-9-]+/g, '_') + '-' + width;
    const screenshot = path.join(shots, key + '.png');
    const [, , , , , , snapshot, sample, , errors, requests, consoleLog] = batch([
      ['set', 'viewport', String(width), String(height)], ['network', 'requests', '--clear'],
      ['errors', '--clear'], ['console', '--clear'], ['open', origin + route], ['wait', '--load', 'load'],
      ['snapshot', '-i'], ['eval', metrics], ['screenshot', screenshot], ['errors'], ['network', 'requests'], ['console']
    ]);
    const failedRequests = requests.requests.filter(r => r.status >= 400 || r.failed || r.errorText || r.failure)
      .map(r => ({ path: new URL(r.url, origin).pathname, status: r.status, local: new URL(r.url, origin).origin === origin }));
    fs.writeFileSync(path.join(logs, key + '.txt'), snapshot.snapshot);
    const item = { route, ...sample.result, screenshot: path.relative(root, screenshot), failedRequests,
      pageErrors: errors.errors.length, consoleErrors: consoleLog.messages.filter(m => m.type === 'error').length };
    report.samples.push(item);
    if (item.width !== width || item.scrollWidth > width || item.status >= 400 || item.pageErrors ||
        (!publicPages.includes(route) && item.actualPath === '/login')) report.failures.push({route, width, issue: 'Inspect sample'});
    persist();
  }
  try {
    batch([['set', 'media', 'light', 'reduced-motion']]);
    for (const signedIn of [false, true]) {
      const group = pages.filter(route => publicPages.includes(route) !== signedIn);
      if (!group.length) continue;
      if (signedIn) {
        batch([['open', origin + '/login'], ['snapshot', '-i'], ['fill', 'input[name=email]', 'creator@bio.test'],
          ['fill', 'input[name=password]', 'BioBrowserTest123!'], ['click', 'form[action="/login"] button[type=submit]'],
          ['wait', '--url', '**/dashboard'], ['snapshot', '-i']]);
      }
      for (const route of group) {
        for (const width of visual ? visualWidths : [390, 1440]) {
          try { capture(route, width); }
          catch (error) { report.failures.push({route, width, error: error.message}); persist(); }
        }
      }
    }
    report.complete = true;
  } finally {
    persist();
    console.log(path.relative(root, path.join(logs, 'report.json')));
    batch([['close']]);
  }
  if (report.failures.length) process.exitCode = 1;
}
if (require.main === module) run();
module.exports = { run };
