#!/usr/bin/env node
// Read declarations without starting the application or loading local environment files.
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('@babel/parser');

const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const methods = new Set(['get', 'post', 'put', 'delete', 'patch', 'options', 'head', 'all']);
const literalPaths = node => node?.type === 'ArrayExpression'
  ? node.elements.flatMap(literalPaths)
  : node?.type === 'StringLiteral' ? [node.value] : [];

function visit(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const child of Object.values(node)) {
    if (Array.isArray(child)) child.forEach(item => visit(item, fn));
    else if (child?.type) visit(child, fn);
  }
}

function declarations(file) {
  const ast = parse(read(file), { sourceType: 'script' });
  const variables = new Map();
  const calls = [];
  visit(ast.program, node => {
    if (node.type === 'VariableDeclarator' && node.init?.callee?.name === 'require') {
      const spec = node.init.arguments[0]?.value;
      if (spec?.startsWith('./routes/')) variables.set(node.id.name, spec.slice(2) + '.js');
    }
    const member = node.callee;
    if (node.type !== 'CallExpression' || member?.type !== 'MemberExpression') return;
    const method = member.property.name;
    if (!methods.has(method) && method !== 'use') return;
    let base = member.object;
    // Find the origin of router.route(path).get(...).post(...) chains.
    while (base.type === 'CallExpression' && methods.has(base.callee.property?.name)) base = base.callee.object;
    const chain = base.type === 'CallExpression' && base.callee.property?.name === 'route';
    const owner = chain ? base.callee.object.name : base.name;
    if (!['router', 'publicRouter', 'app'].includes(owner)) return;
    const first = chain ? base.arguments[0] : node.arguments[0];
    const paths = literalPaths(first);
    if (method !== 'use' && !paths.length) throw Error('Review dynamic route in ' + file + ':' + node.loc.start.line);
    const handlers = chain || !paths.length ? node.arguments : node.arguments.slice(1);
    calls.push({ owner, method, paths, handlers, line: node.loc.start.line });
  });
  return { variables, calls };
}

function discover() {
  const { variables, calls } = declarations('index.js');
  const routes = [];
  const mounted = new Set();
  const guarded = args => args.some(arg => arg.name === 'protect');
  function add(call, prefix, file, guards) {
    for (const local of call.paths) {
      const full = path.posix.join(prefix, local).replace(/\/$/, '') || '/';
      const protectedRoute = guarded(call.handlers) || guards.some(guard =>
        guard === '/' || local === guard || local.startsWith(guard + '/'));
      routes.push({ method: call.method.toUpperCase(), path: full, file, line: call.line, protect: protectedRoute });
    }
  }
  for (const call of calls) {
    if (call.method !== 'use') {
      add(call, '/', 'index.js', []);
      continue;
    }
    for (const handler of call.handlers) {
      const file = variables.get(handler.name || handler.object?.name);
      if (!file) continue;
      const owner = handler.property?.name || 'router';
      mounted.add(file);
      for (const prefix of call.paths.length ? call.paths : ['/']) {
        const guards = guarded(call.handlers) ? ['/'] : [];
        for (const route of declarations(file).calls.filter(r => r.owner === owner)) {
          if (route.method !== 'use') add(route, prefix, file, guards);
          else if (guarded(route.handlers)) guards.push(...(route.paths.length ? route.paths : ['/']));
        }
      }
    }
  }
  const navigation = [];
  function scanViews(dir) {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const file = dir + '/' + entry.name;
      if (entry.isDirectory()) { scanViews(file); continue; }
      if (!/\.(ejs|html)$/.test(file)) continue;
      const source = read(file);
      const collect = regex => [...new Set([...source.matchAll(regex)].map(m => m[1]))].sort();
      const links = collect(/\bhref=["']((?:\/(?!\/)|#)[^"'<>\s]*)["']/gi);
      const tabs = collect(/\bdata-tab=["']([\w-]+)["']/gi);
      const dialogs = (source.match(/\brole=["']dialog["']|<dialog\b/gi) || []).length;
      if (links.length || tabs.length || dialogs) navigation.push({ file, links, tabs, dialogs });
    }
  }
  scanViews('view');
  const services = require('../../services.config').map(service => service.route);
  const approved = read('docs/FEATURE_INVENTORY.md').split('\n')
    .filter(line => line.startsWith('| `/')).flatMap(line => [...line.split('|')[1].matchAll(/`([^`]+)`/g)].map(m => m[1]));
  const getPaths = new Set(routes.filter(r => r.method === 'GET').map(r => r.path));
  const browser = approved.filter(url => /^\/(?!\/)[\w/?=&-]*$/.test(url) &&
    (getPaths.has(url.split('?')[0]) || (getPaths.has('/services/:serviceKey') && services.includes(url))));
  if (browser.length !== approved.length) throw Error('Review stale or invalid browser entries: ' + approved.filter(url => !browser.includes(url)).join(', '));
  const unmounted = fs.readdirSync(path.join(root, 'routes')).filter(name => name.endsWith('.js') && !mounted.has('routes/' + name));
  return { routes, services, navigation, browser, unmounted };
}

function markdown(data) {
  const rows = data.routes.map(r => '| ' + r.method + ' | `' + r.path + '` | ' +
    (r.protect ? 'protect' : 'inspect handler') + ' | ' + r.file + ':' + r.line + ' |');
  const refs = items => items.map(item => '`' + item.replaceAll('|', '%7C') + '`').join(', ') || '—';
  return [
    '# Route inventory', '',
    'Generated by `node scripts/harness/discover-routes.js --write`. Run with `--json` for machine-readable routes and UI references, `--browser` for reviewed page entry paths and `--check` to detect drift.', '',
    'The table follows source registration order and includes conditional declarations. The guard column records explicit protect middleware at the mount, router or handler. Inspect other authentication, signature, ownership and role checks in the source. Express static files, the middleware-mounted Swagger UI at `/api-docs`, the final 404 handler and runtime-created routes are outside the method table.', '',
    'The [feature inventory](FEATURE_INVENTORY.md) maps entry pages to personas, controls and workflows. Catalog destinations for the service dispatcher and specific service routers include ' + refs(data.services) + '.', '',
    'Route modules without a recognized mount in index.js include ' + refs(data.unmounted) + '.', '',
    '| Method | Path | Guard | Declaration |', '| --- | --- | --- | --- |', ...rows, '',
    '## Template navigation', '',
    'Literal local hrefs include fragment navigation, redirects and action links. Only reviewed entry paths appear in the browser list. Dynamic EJS bindings and JavaScript-created controls require a rendered accessibility snapshot.', '',
    '| Template | Literal links | Tabs | Dialog declarations |', '| --- | --- | --- | --- |',
    ...data.navigation.map(n => '| ' + n.file + ' | ' + refs(n.links) + ' | ' + refs(n.tabs) + ' | ' + n.dialogs + ' |'), ''
  ].join('\n');
}

if (require.main === module) {
  const data = discover();
  const flag = process.argv[2];
  const file = path.join(root, 'docs/ROUTE_INVENTORY.md');
  if (flag === '--write') fs.writeFileSync(file, markdown(data));
  else if (flag === '--check') {
    if (fs.readFileSync(file, 'utf8') !== markdown(data)) throw Error('Route inventory is stale. Run discover-routes.js --write and review changes.');
    console.log('Route inventory current (' + data.routes.length + ' method/path declarations).');
  } else if (flag === '--browser') console.log(JSON.stringify(data.browser, null, 2));
  else if (!flag || flag === '--json') console.log(JSON.stringify(data, null, 2));
  else throw Error('Expected --browser, --check, --write or --json');
}
module.exports = { discover };
