const gateway = require('../../services/aiGateway');

describe('CreatorOS AI gateway configuration', () => {
  const names = ['CREATOROS_AI_PROVIDER', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY'];
  let previous;
  beforeEach(() => { previous = Object.fromEntries(names.map(name => [name, process.env[name]])); names.forEach(name => { delete process.env[name]; }); });
  afterEach(() => { names.forEach(name => { if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name]; }); });

  test('reports unavailable without credentials and fails closed without a network call', async () => {
    expect(gateway.getStatus()).toMatchObject({ configured: false, provider: null, model: null });
    await expect(gateway.completeJson({ messages: [{ role: 'user', content: 'Hello' }] })).rejects.toMatchObject({ status: 503, code: 'AI_PROVIDER_UNAVAILABLE' });
  });
});
