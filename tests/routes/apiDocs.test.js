const request = require('supertest');
const app = require('../../index');

describe('lazy API documentation route', () => {
  it('initializes the docs router on demand and serves the existing UI', async () => {
    const response = await request(app).get('/api-docs/').expect(200);
    expect(response.text).toContain('Swagger UI');
  });
});
