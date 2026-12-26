const { isAllowedOrigin, originCallback } = require('../../utils/corsPolicy');
const express = require('express');
const cors = require('cors');
const request = require('supertest');

describe('CORS origin policy', () => {
  test('allows configured application and explicit API client origins', () => {
    const env = {
      NODE_ENV: 'production',
      APP_URL: 'https://officialcreatoros.vercel.app',
      CORS_ALLOWED_ORIGINS: 'https://agency.example, https://client.example/path',
    };
    expect(isAllowedOrigin('https://officialcreatoros.vercel.app', env)).toBe(true);
    expect(isAllowedOrigin('https://agency.example', env)).toBe(true);
    expect(isAllowedOrigin('https://client.example', env)).toBe(true);
    expect(isAllowedOrigin('https://attacker.example', env)).toBe(false);
  });

  test('allows local development origins only outside production', () => {
    expect(isAllowedOrigin('http://localhost:5173', { NODE_ENV: 'development' })).toBe(true);
    expect(isAllowedOrigin('http://localhost:5173', { NODE_ENV: 'production' })).toBe(false);
    expect(isAllowedOrigin('https://localhost.example', { NODE_ENV: 'development' })).toBe(false);
  });

  test('does not reject non-browser requests or malformed origins', () => {
    expect(isAllowedOrigin(undefined, { NODE_ENV: 'production' })).toBe(true);
    expect(isAllowedOrigin('null', { NODE_ENV: 'production' })).toBe(false);
    expect(isAllowedOrigin('javascript:alert(1)', { NODE_ENV: 'development' })).toBe(false);
  });

  test('CORS callback denies unlisted origins without failing the application request', done => {
    const original = { ...process.env };
    process.env.NODE_ENV = 'production';
    process.env.APP_URL = 'https://creatoros.example';
    delete process.env.CORS_ALLOWED_ORIGINS;
    originCallback('https://attacker.example', (error, allowed) => {
      process.env = original;
      expect(error).toBeNull();
      expect(allowed).toBe(false);
      done();
    });
  });

  test('actual CORS middleware exposes responses only to configured browser origins', async () => {
    const previous = { ...process.env };
    process.env.NODE_ENV = 'production';
    process.env.APP_URL = 'https://creatoros.example';
    delete process.env.CORS_ALLOWED_ORIGINS;
    const app = express();
    app.use(cors({ origin: originCallback }));
    app.get('/health', (_req, res) => res.json({ ok: true }));

    try {
      const allowed = await request(app).get('/health').set('Origin', 'https://creatoros.example');
      const denied = await request(app).get('/health').set('Origin', 'https://attacker.example');
      expect(allowed.headers['access-control-allow-origin']).toBe('https://creatoros.example');
      expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    } finally {
      process.env = previous;
    }
  });
});
