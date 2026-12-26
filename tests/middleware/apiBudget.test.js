const express = require('express');
const request = require('supertest');

// Use the real shared MongoDB collection. Keep references for teardown because
// each limiter opens its own client outside the Jest fixture's Mongoose pool.
jest.mock('rate-limit-mongo', () => {
  const Store = jest.requireActual('rate-limit-mongo');
  return jest.fn(options => new Store(options));
});

test('ordinary API traffic does not consume the login budget in MongoDB', async () => {
  const Store = require('rate-limit-mongo');
  const { generalLimiter, loginLimiter } = require('../../middleware/rateLimiters');
  const app = express();
  app.get('/api', generalLimiter, (req, res) => res.sendStatus(200));
  app.post('/login', loginLimiter, (req, res) => res.sendStatus(200));
  try {
    await request(app).get('/api').expect(200).expect('RateLimit-Remaining', '99');
    await request(app).post('/login').expect(200).expect('RateLimit-Remaining', '9');
    expect(Store).toHaveBeenCalled();
  } finally {
    await Promise.all(Store.mock.results.map(async ({ value }) => {
      if (value?.client) await value.client.close();
    }));
  }
});
