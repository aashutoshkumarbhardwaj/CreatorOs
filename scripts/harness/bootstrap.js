const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { root, isolatedEnv } = require('./environment');
const env = isolatedEnv();
if (!fs.existsSync(path.join(root, 'node_modules/jest/bin/jest.js'))) {
  const install = spawnSync('npm', ['ci'], { cwd: root, stdio: 'inherit', env });
  if (install.status !== 0) process.exit(install.status ?? 1);
}
for (const command of ['node', 'npm', 'agent-browser', env.MONGOMS_SYSTEM_BINARY]) {
  const result = spawnSync(command, ['--version'], { env, encoding: 'utf8' });
  if (result.status !== 0) throw new Error('Unavailable command: ' + command);
  console.log(command + ' ' + result.stdout.trim().split('\n')[0]);
}
