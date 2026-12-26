const { spawnSync } = require('node:child_process');
const path = require('node:path');

describe('web cold-start dependency loading', () => {
  it('does not initialize feature-only SDKs during ordinary app import', () => {
    const root = path.resolve(__dirname, '../..');
    const script = `
      process.env.NODE_ENV = 'test';
      process.env.USE_MOCK_DB = 'true';
      process.env.JWT_SECRET = 'isolated-startup-test';
      require('./index');
      const featureOnly = ['swagger-jsdoc', 'swagger-ui-express', 'pdfkit', 'fontkit', 'sharp', '@huggingface/hub', 'openai', 'bullmq', 'ioredis', 'qrcode'];
      const loaded = Object.keys(require.cache).filter(file => featureOnly.some(name => file.includes('/node_modules/' + name + '/')));
      console.log('FEATURE_ONLY_MODULES=' + JSON.stringify(loaded));
      process.exit(0);
    `;
    const result = spawnSync(process.execPath, ['-e', script], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'test', USE_MOCK_DB: 'true', JWT_SECRET: 'isolated-startup-test' },
      timeout: 15000,
    });

    expect(result.status).toBe(0);
    const line = result.stdout.split('\n').find((value) => value.startsWith('FEATURE_ONLY_MODULES='));
    expect(line).toBeTruthy();
    expect(JSON.parse(line.slice('FEATURE_ONLY_MODULES='.length))).toEqual([]);
  });
});
