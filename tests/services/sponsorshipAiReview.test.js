process.env.USE_MOCK_DB = 'true';
jest.mock('../../services/aiGateway', () => ({ getStatus: jest.fn(), completeJson: jest.fn() }));
jest.mock('../../services/assistantUsageService', () => ({ reserveCall: jest.fn(), recordTokens: jest.fn() }));
jest.mock('../../services/sponsorshipPricingService', () => ({ calculateCreatorValuation: jest.fn() }));
const gateway = require('../../services/aiGateway');
const usage = require('../../services/assistantUsageService');
const pricing = require('../../services/sponsorshipPricingService');
const { reviewSponsorshipRate } = require('../../services/sponsorshipAiReview');
const estimate = { status:'calculated', mode:'platform_heuristic', suggestedQuote:100, range:{low:75,median:100,high:135}, benchmark:null };
beforeEach(() => {
  jest.clearAllMocks();
  gateway.getStatus.mockReturnValue({configured:true});
  pricing.calculateCreatorValuation.mockResolvedValue(estimate);
  usage.reserveCall.mockResolvedValue({});
  gateway.completeJson.mockResolvedValue({content:JSON.stringify({summary:'Review the assumed reach.',considerations:['Verify average views.'],negotiationTips:['Agree usage rights separately.']}),provider:'fixture',model:'fixture-model',usage:{prompt_tokens:20}});
});
test('AI review preserves quote provenance and records per-creator usage', async () => {
  const result = await reviewSponsorshipRate({followers:1000},'actor');
  expect(result.estimate).toEqual(estimate);
  expect(result.review.evidenceBasis).toBe('AI_GENERATED_ADVISORY');
  expect(result.review.provider).toBe('fixture');
  expect(usage.reserveCall).toHaveBeenCalledWith('actor');
  expect(usage.recordTokens).toHaveBeenCalledWith('actor',{prompt_tokens:20});
  expect(gateway.completeJson.mock.calls[0][0].messages[0].content).toContain('Do not invent market rates');
});
test('missing config and missing actor never call a provider', async () => {
  await expect(reviewSponsorshipRate({},null)).rejects.toMatchObject({status:401});
  gateway.getStatus.mockReturnValue({configured:false});
  await expect(reviewSponsorshipRate({},'actor')).rejects.toMatchObject({status:503,code:'AI_NOT_CONFIGURED'});
  expect(gateway.completeJson).not.toHaveBeenCalled();
});
test('daily quota failures prevent provider calls', async () => {
  usage.reserveCall.mockRejectedValueOnce(Object.assign(new Error('Daily limit'),{status:429,code:'AI_DAILY_LIMIT'}));
  await expect(reviewSponsorshipRate({},'actor')).rejects.toMatchObject({status:429,code:'AI_DAILY_LIMIT'});
  expect(gateway.completeJson).not.toHaveBeenCalled();
});
test.each(['invalid JSON','{}','null','[]'])('invalid model response %s produces an error without fabricated success', async content => {
  gateway.completeJson.mockResolvedValueOnce({content});
  await expect(reviewSponsorshipRate({},'actor')).rejects.toMatchObject({status:502,code:'INVALID_AI_RESPONSE'});
});
test('provider failures are bounded and sanitized', async () => {
  gateway.completeJson.mockRejectedValueOnce(new Error('private upstream details'));
  await expect(reviewSponsorshipRate({},'actor')).rejects.toMatchObject({status:503,code:'AI_PROVIDER_ERROR'});
});
test('an unavailable strict benchmark requires automatic mode before AI use', async () => {
  pricing.calculateCreatorValuation.mockResolvedValueOnce({status:'benchmark_unavailable'});
  await expect(reviewSponsorshipRate({},'actor')).rejects.toThrow(/Automatic mode/);
  expect(gateway.completeJson).not.toHaveBeenCalled();
});
test('agent schema accepts performance metrics and Threads, MCP review requires both AI and finance scopes', () => {
  const { sponsorshipInput } = require('../../utils/sponsorshipInput');
  const parsed = sponsorshipInput.parse({platform:'threads',contentType:'threads_thread',avgViews:4000,avgReplies:50,campaignDuration:30});
  expect(parsed.estimateMode).toBe('auto');
  expect(parsed.avgReplies).toBe(50);
  const { allowed, catalog } = require('../../services/mcp/catalog');
  const tool = catalog.get('review_sponsorship_rate');
  expect(allowed({scopes:['ai:generate']},tool)).toBe(false);
  expect(allowed({scopes:['finance:read']},tool)).toBe(false);
  expect(allowed({scopes:['finance:read','ai:generate']},tool)).toBe(true);
  gateway.getStatus.mockReturnValue({configured:false});
  expect(allowed({scopes:['finance:read','ai:generate']},tool)).toBe(false);
});
