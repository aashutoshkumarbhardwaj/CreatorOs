process.env.USE_MOCK_DB='false';
process.env.JWT_SECRET='caption-studio-isolated-test';
delete process.env.MONGODB_URI;
for(const key of ['REDIS_URI','REDIS_URL','OPENAI_API_KEY','CREATOROS_AI_PROVIDER','CREATOROS_AI_MODEL','CLOUDFLARE_API_TOKEN']) delete process.env[key];
const request=require('supertest');
const jwt=require('jsonwebtoken');
const {randomUUID}=require('node:crypto');
const mongoose=require('mongoose');
const User=require('../../model/user');
const Content=require('../../model/contentOs');
const {draftSchema,saveDraft,presets}=require('../../services/captionStudio');
const app=require('../../index');
let me,other,cookie;
const csrf='caption-studio-test-csrf';
const payload=(extra={})=>({requestKey:randomUUID(),topic:'Studio lighting',caption:'A practical lighting checklist.',platform:'instagram',hashtags:['#Lighting'],aiGenerated:true,...extra});
const post=body=>request(app).post('/suggestions/drafts').set('Cookie',cookie).set('x-csrf-token',csrf).send(body);
beforeAll(async()=>{
  me=await User.create({name:'Caption Fixture',email:'caption@fixture.test',password:'test-only',isVerified:true});
  other=await User.create({name:'Other Fixture',email:'caption-other@fixture.test',password:'test-only',isVerified:true});
  cookie=[`token=${jwt.sign({id:me.id,email:me.email,name:me.name},process.env.JWT_SECRET)}`,`_csrf=${csrf}`];
  await mongoose.models.ContentOs.init();
});

test('mounted studio keeps scoped identity, escaped bootstrap, current routes and private headers',async()=>{
  const page=await request(app).get('/suggestions').set('Cookie',cookie);
  expect(page.status).toBe(200);expect(page.headers['cache-control']).toContain('no-store');
  for(const text of ['AI Caption &amp; Hashtag Studio','Topic Hashtags','Recommended CTAs','captionStudioBootstrap','Caption Fixture'])expect(page.text).toContain(text);
  expect(page.text).not.toContain('globalAssistantLauncher');
  expect((await request(app).get('/services/suggestion-tool').set('Cookie',cookie)).headers.location).toBe('/suggestions');
});
test('lossless caption over 2,000 characters persists as a private editable Content OS item',async()=>{
  const caption='A'.repeat(2190)+' ✨';
  const response=await post(payload({caption}));expect(response.status).toBe(201);
  const stored=await Content.findOne({_id:response.body.item._id,userId:me.id}).lean();
  expect(stored.description).toBe(caption);expect(stored.scriptDetails.body).toBe(caption);
  expect(stored.status).toBe('idea');expect(stored.scheduledAt).toBeFalsy();expect(stored.aiGenerated).toBe(true);
  expect(stored.studioDraftDigest).toBeUndefined();expect(stored.studioDraftKey).toBeUndefined();
  const edited=await request(app).put('/services/content-os/api/items/'+stored._id).set('Cookie',cookie).set('x-csrf-token',csrf).send({title:'Edited caption',description:caption,updatedAt:new Date(stored.updatedAt).toISOString()});
  expect(edited.status).toBe(200);
});
test('simultaneous retries save once, changed replay conflicts and keys are owner scoped',async()=>{
  const data=payload();const both=await Promise.all([post(data),post(data)]);
  expect(both.map(response=>response.status)).toEqual([201,201]);
  expect(both[0].body.item._id).toBe(both[1].body.item._id);
  expect(await Content.countDocuments({userId:me.id,studioDraftKey:data.requestKey})).toBe(1);
  expect((await post({...data,caption:'Changed'})).status).toBe(409);
  const otherItem=await saveDraft(other.id,data);expect(String(otherItem._id)).not.toBe(both[0].body.item._id);
});
test.each(Object.keys(presets))('private saves preserve platform %s and exact text',async platform=>{
  const response=await post(payload({platform,hashtags:platform==='reddit' ? []:['#Lighting']}));
  expect(response.status).toBe(201);
  const stored=await Content.findById(response.body.item._id).lean();expect(stored.platform).toBe(platform);expect(stored.platforms).toEqual([platform]);
});
test('authentication, CSRF, invalid budgets/tags and unauthorized fields fail closed',async()=>{
  expect((await request(app).post('/suggestions/drafts').set('Accept','application/json').send(payload())).status).toBe(403);
  expect((await request(app).post('/suggestions/drafts').set('Cookie',cookie).send(payload())).status).toBe(403);
  expect((await post(payload({platform:'x',caption:'x'.repeat(281)}))).status).toBe(400);
  expect((await post(payload({platform:'reddit',hashtags:['#No']}))).status).toBe(400);
  expect((await post(payload({userId:other.id,status:'published'}))).status).toBe(400);
  expect(draftSchema.safeParse(payload({caption:'  '})).success).toBe(false);
});
test('unconfigured generation has no fabricated success and user input cannot break the bootstrap',async()=>{
  const response=await request(app).post('/suggestions').set('Cookie',cookie).set('x-csrf-token',csrf).set('Accept','text/html').send({topic:'</script><script>unsafe()</script>'});
  expect(response.status).toBe(503);expect(response.text).not.toContain('<script>unsafe()');expect(response.text).toContain('\\u003c/script>');
});
test('approved generation enforces owned brand context and the shared daily quota',async()=>{
  const names=['CREATOROS_AI_PROVIDER','CREATOROS_AI_MODEL','HF_INFERENCE_TOKEN','HF_INFERENCE_ALLOWED_MODELS','AI_AGENT_DAILY_CALL_LIMIT'];
  const prior=Object.fromEntries(names.map(key=>[key,process.env[key]]));
  const fetchBefore=global.fetch;
  try {
    process.env.CREATOROS_AI_PROVIDER='huggingface';process.env.CREATOROS_AI_MODEL='Qwen/Qwen3-8B:fixture-provider';
    process.env.HF_INFERENCE_ALLOWED_MODELS=process.env.CREATOROS_AI_MODEL;process.env.HF_INFERENCE_TOKEN='test-only-inference';process.env.AI_AGENT_DAILY_CALL_LIMIT='1';
    global.fetch=jest.fn().mockResolvedValue({ok:true,status:200,json:async()=>({choices:[{message:{content:JSON.stringify({captions:['One','Two','Three'],hashtags:['#Lighting']})}}],usage:{prompt_tokens:10,completion_tokens:20}})});
    const profile=await require('../../model/contentBrandProfile').create({userId:other.id,name:'Other private voice',niche:'Do not expose this'});
    const generate=body=>request(app).post('/suggestions').set('Cookie',cookie).set('x-csrf-token',csrf).set('Accept','application/json').send({topic:'Studio lighting',...body});
    expect((await generate({profileId:String(profile._id)})).status).toBe(404);
    expect(global.fetch).not.toHaveBeenCalled();
    const output=await generate({});expect(output.status).toBe(200);expect(output.body.source).toBe('huggingface');
    const blocked=await generate({});expect(blocked.status).toBe(429);expect(blocked.body.message).toContain('daily');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  } finally {
    names.forEach(key=>{if(prior[key]===undefined)delete process.env[key];else process.env[key]=prior[key];});global.fetch=fetchBefore;
  }
});
