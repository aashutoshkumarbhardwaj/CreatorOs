const path = require('path');
const { spawnSync } = require('child_process');

describe('legacy generic worker entrypoint', () => {
  test('fails loudly instead of marking simulation jobs successful', () => {
    const result = spawnSync(process.execPath, [path.resolve(__dirname, '../../worker.js')], {
      encoding: 'utf8',
      timeout: 3000,
    });

    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stderr.trim())).toMatchObject({
      event: 'legacy_worker_disabled',
      code: 'NO_IMPLEMENTED_HANDLERS',
    });
  });
});
