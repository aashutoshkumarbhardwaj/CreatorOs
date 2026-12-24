const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { root, isolatedEnv } = require('./environment');
const result = spawnSync(process.execPath, [
  path.join(root, 'node_modules/jest/bin/jest.js'), '--runInBand', ...process.argv.slice(2)
], { cwd: root, env: isolatedEnv(), stdio: 'inherit' });
process.exitCode = result.status ?? 1;
