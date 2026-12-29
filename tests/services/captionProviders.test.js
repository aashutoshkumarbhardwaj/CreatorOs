const gateway=require('../../services/aiGateway');
const {generateAISuggestions}=require('../../controller/suggestionController');
const names=['CREATOROS_AI_PROVIDER','CREATOROS_AI_MODEL','HF_INFERENCE_TOKEN','HF_INFERENCE_ALLOWED_MODELS','OPENAI_API_KEY','SUGGESTIONS_TEMPLATE_MODE'];
let previous,fetchBefore;
beforeEach(()=>{previous=Object.fromEntries(names.map(key=>[key,process.env[key]]));names.forEach(key=>delete process.env[key]);fetchBefore=global.fetch;});
afterEach(()=>{names.forEach(key=>{if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];});global.fetch=fetchBefore;});
function configure() {process.env.CREATOROS_AI_PROVIDER='huggingface';process.env.CREATOROS_AI_MODEL='Qwen/Qwen3-8B:fixture-provider';process.env.HF_INFERENCE_TOKEN='isolated-inference-token';process.env.HF_INFERENCE_ALLOWED_MODELS=process.env.CREATOROS_AI_MODEL;}
function mock(content,ok=true) {global.fetch=jest.fn().mockResolvedValue({ok,status:ok ? 200:400,json:async()=>({choices:[{message:{content}}],usage:{prompt_tokens:10,completion_tokens:20}})});}
test('HF requires a dedicated credential and exact model/provider approval; dynamic routing is rejected',async()=>{
  configure();mock('{}');
  for(const model of ['Qwen/Qwen3-8B','Qwen/Qwen3-8B:auto','Qwen/Qwen3-8B:fastest','Qwen/Qwen3-8B:cheapest','Other/Model:fixture-provider']) {
    process.env.CREATOROS_AI_MODEL=model;expect(gateway.getStatus().configured).toBe(false);
    await expect(gateway.completeJson({messages:[]})).rejects.toMatchObject({code:'AI_PROVIDER_UNAVAILABLE'});
  }
  expect(global.fetch).not.toHaveBeenCalled();
});
test('approved HF generation pins one provider, bounds tokens and exposes accurate provenance',async()=>{
  configure();mock(JSON.stringify({captions:['First','Second','Third','Ignored extra'],hashtags:['#Lighting','#lighting','#Creator'],ctas:['Try it'],keywords:['studio'],songs:['Never rendered']}));
  const result=await generateAISuggestions({topic:'Studio lighting',platform:'instagram',language:'hindi'});
  expect(result.source).toBe('huggingface');expect(result.captions).toHaveLength(3);expect(result.hashtags).toHaveLength(2);expect(result.songs).toEqual([]);
  expect(result.usage).toEqual({inputTokens:10,outputTokens:20});
  const [url,options]=global.fetch.mock.calls[0];expect(url).toBe('https://router.huggingface.co/v1/chat/completions');
  const body=JSON.parse(options.body);expect(body.model).toBe(process.env.CREATOROS_AI_MODEL);expect(body.max_tokens).toBe(1800);expect(body.messages[0].content).toContain('hindi');
  expect(options.headers.Authorization).toBe('Bearer isolated-inference-token');expect(options.signal).toBeDefined();
});
test('an explicitly selected provider never falls back to OpenAI or template mode',async()=>{
  configure();process.env.OPENAI_API_KEY='isolated-other-key';process.env.SUGGESTIONS_TEMPLATE_MODE='true';mock('{}',false);
  await expect(generateAISuggestions('Studio lighting')).rejects.toMatchObject({code:'PROVIDER_ERROR'});
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch.mock.calls[0][0]).toContain('huggingface');
});
test('unparseable and empty HF responses are actionable failures',async()=>{
  configure();mock('bad JSON');await expect(generateAISuggestions('Studio lighting')).rejects.toMatchObject({code:'INVALID_RESPONSE'});
  mock('{"captions":[" "]}');await expect(generateAISuggestions('Studio lighting')).rejects.toMatchObject({code:'INVALID_RESPONSE'});
});

test('timeouts surface without retries and disabled emoji output remains disabled',async()=>{
  configure();global.fetch=jest.fn().mockRejectedValue(Object.assign(new Error('fixture timeout'),{name:'TimeoutError'}));
  await expect(generateAISuggestions('Studio lighting')).rejects.toMatchObject({code:'TIMEOUT'});expect(global.fetch).toHaveBeenCalledTimes(1);
  mock(JSON.stringify({captions:['Original'],emojis:['✨'],hashtags:['#Safe']}));
  const result=await generateAISuggestions({topic:'Studio lighting',includeEmojis:false});expect(result.emojis).toEqual([]);
});
