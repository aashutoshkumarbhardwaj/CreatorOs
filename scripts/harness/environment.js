const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const root = path.resolve(__dirname, '../..');
const runtime = path.join(root, 'artifacts/harness/runtime');
const stateFile = path.join(runtime, 'state.json');
const checkpointFile = path.join(root, 'artifacts/harness/checkpoint.json');
function isolatedEnv() {
  const env = { NODE_ENV: 'test', USE_MOCK_DB: 'false', MONGOMS_RUNTIME_DOWNLOAD: 'false' };
  for (const key of ['PATH', 'HOME', 'TMPDIR', 'SystemRoot']) if (process.env[key]) env[key] = process.env[key];
  const candidates = process.env.MONGOMS_SYSTEM_BINARY ? [process.env.MONGOMS_SYSTEM_BINARY]
    : env.PATH.split(path.delimiter).map(dir => path.join(dir, 'mongod'));
  env.MONGOMS_SYSTEM_BINARY = candidates.find(file => fs.existsSync(file) && fs.statSync(file).isFile());
  if (!env.MONGOMS_SYSTEM_BINARY) throw new Error('Install mongod or set MONGOMS_SYSTEM_BINARY to a local executable.');
  return env;
}
function portNumber(value) {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid harness port.');
  return port;
}
function availablePort(host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, host, () => { const { port } = server.address(); server.close(() => resolve(port)); });
  });
}
function atomicWrite(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const temp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(value, null, 2), { mode: 0o600 });
  fs.renameSync(temp, file);
}
async function request(port, route, token) {
  const response = await fetch(`http://127.0.0.1:${port}/${route}`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token }, redirect: 'error', signal: AbortSignal.timeout(1500)
  });
  if (!response.ok) throw new Error('Harness control request failed (' + response.status + ').');
  return response.json();
}
async function control(action) {
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  return request(portNumber(state.controlPort), action, state.token);
}
module.exports = { root, runtime, stateFile, checkpointFile, isolatedEnv, portNumber, availablePort, atomicWrite, request, control };
