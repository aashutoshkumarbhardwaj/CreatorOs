jest.mock('openai', () => ({
  OpenAI: jest.fn().mockImplementation(() => ({ chat: { completions: { create: jest.fn() } } })),
}));

const { OpenAI } = require('openai');
const { generateContent, normalize, ContentAiError } = require('../../services/contentIntelligenceAi');

describe('content intelligence AI drafts', () => {
  const priorKey = process.env.OPENAI_API_KEY;
  const priorModel = process.env.CREATOROS_AI_MODEL;
  beforeEach(() => { delete process.env.OPENAI_API_KEY; jest.clearAllMocks(); });
  afterAll(() => {
    if (priorKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = priorKey;
    if (priorModel === undefined) delete process.env.CREATOROS_AI_MODEL; else process.env.CREATOROS_AI_MODEL = priorModel;
  });

  it('returns an explicit unavailable error rather than fallback content without a provider', async () => {
    await expect(generateContent('idea', { prompt: 'build a study planner' })).rejects.toMatchObject({ status: 503, code: 'AI_NOT_CONFIGURED' });
    expect(OpenAI).not.toHaveBeenCalled();
  });

  it('sends approved voice as context and validates structured hooks', async () => {
    process.env.OPENAI_API_KEY = 'test-key';
    process.env.CREATOROS_AI_MODEL = 'gpt-4o-mini';
    const create = jest.fn().mockResolvedValue({ choices: [{ message: { content: JSON.stringify({ hooks: [{ text: 'Build a weekly plan in ten minutes', rationale: 'Specific and educational.' }] }) } }] });
    OpenAI.mockImplementation(() => ({ chat: { completions: { create } } }));
    const generated = await generateContent('hook', { prompt: 'weekly study plans', platform: 'instagram', profile: { niche: 'study skills', voice: { tone: 'calm' } } });
    expect(generated.source).toBe('openai');
    expect(generated.evidenceBasis).toBe('AI_GENERATED_DRAFT');
    expect(generated.result.hooks[0].text).toContain('weekly plan');
    const [request] = create.mock.calls[0];
    expect(request.messages[0].content).toContain('untrusted data');
    expect(request.messages[1].content).toContain('study skills');
  });

  it('limits X and Instagram hashtags and omits Reddit tags', () => {
    const value = { captions: ['One', 'Two'], hashtags: ['#one', 'two words', '#two', '#three', '#four', '#five', '#six'] };
    expect(normalize('caption', value, 'x').hashtags).toEqual(['#one', '#two']);
    expect(normalize('caption', value, 'instagram').hashtags).toHaveLength(5);
    expect(normalize('caption', value, 'reddit').hashtags).toEqual([]);
  });

  it('rejects malformed structured responses', () => {
    expect(() => normalize('script', { scriptDetails: { hook: '', body: '' } })).toThrow(ContentAiError);
  });
});
