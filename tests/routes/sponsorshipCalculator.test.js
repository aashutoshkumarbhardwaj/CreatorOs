process.env.USE_MOCK_DB='false';
process.env.JWT_SECRET='sponsorship-fixture-secret-only';
delete process.env.MONGODB_URI;
for(const key of ['REDIS_URI','REDIS_URL','OPENAI_API_KEY']) delete process.env[key];
const request=require('supertest');
const jwt=require('jsonwebtoken');
const User=require('../../model/user');
const Estimate=require('../../model/sponsorshipEstimate');
const app=require('../../index');
const base={market:'IN',currency:'INR',platform:'instagram',contentType:'reel',followers:25000,avgViews:18000,engagementRate:5.2,deliverables:1};
let server,owner,other,cookie,otherCookie;
const call=(method,path,cookies=cookie)=>request(server)[method](path).set('Cookie',cookies).set('Accept','application/json').set('X-CSRF-Token','sponsorship-fixture');
beforeAll(async()=>{
  server=app.listen(0,'127.0.0.1'); await new Promise(resolve=>server.once('listening',resolve));
  [owner,other]=await User.create([{name:'Pricing Fixture',email:'pricing@fixture.test',password:'local-test',isVerified:true},{name:'Other Fixture',email:'other-pricing@fixture.test',password:'local-test',isVerified:true}]);
  const cookies=user=>[`token=${jwt.sign({id:String(user._id),email:user.email,name:user.name},process.env.JWT_SECRET)}`,'_csrf=sponsorship-fixture'];
  cookie=cookies(owner); otherCookie=cookies(other);
});
afterAll(async()=>{await new Promise(resolve=>server.close(resolve));});

test('calculator is protected and renders the reference controls and a safe CSRF meta tag',async()=>{
  expect((await request(server).get('/services/sponsorship-calculator').set('Accept','application/json')).status).toBe(401);
  const response=await call('get','/services/sponsorship-calculator');
  expect(response.status).toBe(200);
  for(const text of ['Sponsorship Rate Calculator','Account &amp; Deliverable Inputs','Suggested anchor quote','Effective CPM','Copy quote','Campaign, costs &amp; manual quote']) expect(response.text).toContain(text);
  expect(response.text).toContain('name="csrf-token" content="sponsorship-fixture"');
});

test('source benchmark stays independent of views and engagement; fees and net match the service',async()=>{
  const response=await call('post','/api/sponsorship/calculate').send({...base,usageRightsFee:3000,productionCost:4000,agencyCommissionPercent:10});
  expect(response.status).toBe(200);
  const result=response.body.data;
  expect(result.mode).toBe('evidence_benchmark');
  expect(result.range).toEqual({low:28000,median:43000,high:58000});
  expect(result.agencyCommission).toBe(4300);
  expect(result.estimatedNetEarnings).toBe(34700);
  expect(result.assumptions.performanceAdjusted).toBe(false);
  expect(result.benchmark.sourceUrl).toMatch(/^https:\/\//);
});

test('saved snapshots are owner-scoped, bounded and recomputed from inputs',async()=>{
  const response=await call('post','/api/sponsorship/estimates').send({...base,campaignDuration:30,snapshot:{suggestedQuote:1}});
  expect(response.status).toBe(201);
  expect(response.body.data.snapshot.suggestedQuote).toBe(40000);
  expect(response.body.data.inputs.campaignDuration).toBe(30);
  expect(response.body.data.snapshot.assumptions.campaignDuration).toBe(30);
  expect(await Estimate.countDocuments({creatorId:String(owner._id)})).toBe(1);
  const list=await call('get','/api/sponsorship/estimates?limit=1');
  expect(list.body.count).toBe(1);
  expect((await call('get','/api/sponsorship/estimates',otherCookie)).body.data).toEqual([]);
  expect((await request(server).post('/api/sponsorship/estimates').set('Cookie',cookie).set('Accept','application/json').send(base)).status).toBe(403);
});

test('unsupported combinations stay unavailable or explicit manual scenarios without FX conversion',async()=>{
  const unsupported={...base,estimateMode:'evidence',platform:'youtube',contentType:'youtube_video',currency:'USD',market:'US'};
  expect((await call('post','/api/sponsorship/calculate').send(unsupported)).body.data.status).toBe('benchmark_unavailable');
  expect((await call('post','/api/sponsorship/estimates').send(unsupported)).status).toBe(422);
  const manual=await call('post','/api/sponsorship/calculate').send({...unsupported,manualRate:12500});
  expect(manual.body.data).toMatchObject({mode:'user_scenario',currency:'USD',suggestedQuote:12500,benchmark:null});
});

test.each([{followers:-1},{agencyCommissionPercent:101},{deliverables:0},{campaignDuration:366},{currency:'FAKE'},{platform:'instagram',contentType:'youtube_video'}])('invalid input is rejected: %j',async invalid=>{
  expect((await call('post','/api/sponsorship/calculate').send({...base,...invalid})).status).toBe(400);
});


test('automatic unsupported cohorts calculate and save without a manual quote', async () => {
  const input = { ...base, platform:'youtube', contentType:'youtube_video', market:'US', currency:'USD' };
  const calculated = await call('post','/api/sponsorship/calculate').send(input);
  expect(calculated.status).toBe(200);
  expect(calculated.body.data).toMatchObject({ status:'calculated', mode:'platform_heuristic', benchmark:null });
  const saved = await call('post','/api/sponsorship/estimates').send(input);
  expect(saved.status).toBe(201);
  expect(saved.body.data.snapshot.suggestedQuote).toBe(calculated.body.data.suggestedQuote);
  expect(saved.body.data.snapshot.fallbackReason).toMatch(/No documented benchmark/);
});

test('AI review is protected, CSRF checked and reports missing configuration honestly', async () => {
  const gateway = require('../../services/aiGateway');
  const unavailable = jest.spyOn(gateway,'getStatus').mockReturnValue({configured:false});
  try {
    expect((await call('post','/api/sponsorship/review',['_csrf=sponsorship-fixture']).send(base)).status).toBe(401);
    expect((await request(server).post('/api/sponsorship/review').set('Cookie',cookie).send(base)).status).toBe(403);
    const response = await call('post','/api/sponsorship/review').send(base);
    expect(response.status).toBe(503);
    expect(response.body.code).toBe('AI_NOT_CONFIGURED');
    expect((await call('post','/api/sponsorship/calculate').send(base)).status).toBe(200);
  } finally { unavailable.mockRestore(); }
});

test('public automatic calculation uses the same range and validates inputs', async () => {
  const input = { ...base, platform:'linkedin', contentType:'linkedin' };
  const publicResult = await request(server).post('/api/public/sponsorship/calculate').send(input);
  const protectedResult = await call('post','/api/sponsorship/calculate').send(input);
  expect(publicResult.status).toBe(200);
  expect(publicResult.body.data.range).toEqual(protectedResult.body.data.range);
  expect((await request(server).post('/api/public/sponsorship/calculate').send({...input,deliverables:1.5})).status).toBe(400);
});

test('assistant tool calculates Threads with views, engagement and duration', async () => {
  const {executeTool} = require('../../services/assistantToolRegistry');
  const result = await executeTool('calculate_sponsorship_rate', {platform:'threads',contentType:'threads_thread',avgViews:5000,avgReplies:30,engagementRate:4,campaignDuration:30}, {id:String(owner._id),role:'creator'});
  expect(result.result).toMatchObject({status:'calculated',mode:'platform_heuristic',platform:'threads',assumptions:{campaignDuration:30,avgViews:5000}});
});

test('AI review route and agent use the same quote, reserve usage and label generated advice', async () => {
  const gateway = require('../../services/aiGateway');
  const configured = jest.spyOn(gateway,'getStatus').mockReturnValue({configured:true});
  const completion = jest.spyOn(gateway,'completeJson').mockResolvedValue({content:JSON.stringify({summary:'Review your recent performance.',considerations:['Reach is a modeling assumption.'],negotiationTips:['Clarify the usage term.']}),provider:'fixture',model:'fixture-only',usage:{prompt_tokens:20}});
  try {
    const input = {...base,platform:'youtube',contentType:'youtube_integration'};
    const response = await call('post','/api/sponsorship/review').send(input);
    expect(response.status).toBe(200);
    expect(response.body.data.review).toMatchObject({provider:'fixture',evidenceBasis:'AI_GENERATED_ADVISORY'});
    const {executeTool} = require('../../services/assistantToolRegistry');
    const agent = await executeTool('review_sponsorship_rate',input,{id:String(owner._id),role:'creator'});
    expect(agent.result.estimate.suggestedQuote).toBe(response.body.data.estimate.suggestedQuote);
    const counter = await require('../../model/assistantUsageCounter').findOne({actorId:String(owner._id)}).lean();
    expect(counter.calls).toBe(2);
    expect(counter.inputTokens).toBe(40);
  } finally { configured.mockRestore(); completion.mockRestore(); }
});
