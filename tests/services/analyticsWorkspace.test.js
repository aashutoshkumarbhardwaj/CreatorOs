process.env.USE_MOCK_DB='false';process.env.JWT_SECRET='analytics-isolated-test-secret';delete process.env.MONGODB_URI;
for(const key of ['REDIS_URI','REDIS_URL','UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN'])delete process.env[key];
const mongoose=require('mongoose');
const request=require('supertest');
const jwt=require('jsonwebtoken');
const User=require('../../model/user');
const Url=require('../../model/url');
const Bio=require('../../model/bioProfile');
const Event=require('../../model/bioAnalyticsEvent');
const Page=require('../../model/resourcePage');
const Vault=require('../../model/vaultFile');
const Creator=require('../../model/creator');
const Post=require('../../model/post');
const {build}=require('../../services/analyticsWorkspace');
const {summary,reset}=require('../../services/analyticsCache');
const app=require('../../index');
let server,owner,other,cookie;
const DAY=86400000;
beforeAll(async()=>{
  server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  owner=await User.create({name:'Analytics owner',email:'analytics-owner@test.invalid',password:'local-test-password',isVerified:true});
  other=await User.create({name:'Other analytics owner',email:'analytics-other@test.invalid',password:'local-test-password',isVerified:true});
  cookie='token='+jwt.sign({id:String(owner._id),email:owner.email,role:owner.role},process.env.JWT_SECRET);
});
afterAll(async()=>{await new Promise(resolve=>server.close(resolve));});
beforeEach(async()=>{reset();for(const model of [mongoose.model('Url'),Bio,Event,Page,Vault,mongoose.model('Creator'),mongoose.model('Post')])await model.deleteMany({});});

test('UTC period totals, charts and source counts agree; foreign data and future visits stay out',async()=>{
  const now=new Date(),start=new Date((Math.floor(now/DAY)-6)*DAY);
  await Url.create([
    {userId:owner._id,shortId:'real-link',redirectUrl:'https://example.test',totalClicks:4,visitHistory:[
      {timestamp:start,source:'qr'},{timestamp:now,source:'direct'},
      {timestamp:new Date(start-DAY),source:'direct'},{timestamp:new Date(+now+DAY),source:'qr'}]},
    {userId:other._id,shortId:'foreign-link',redirectUrl:'https://private.test',totalClicks:90,visitHistory:[{timestamp:now,source:'direct'}]}
  ]);
  const data=await build(owner._id,{range:'7'});
  expect(data.issues).toEqual([]);expect(data.summaryCards.traffic.value).toBe(2);
  expect(data.charts.clicks.reduce((a,b)=>a+b,0)).toBe(2);expect(data.sources.links.previous).toBe(1);
  expect(data.breakdown).toEqual({source:{direct:1,qr:1}});
  expect(data.tables.links.map(r=>r.shortId)).toEqual(['real-link']);
  expect(JSON.stringify(data)).not.toContain('foreign-link');expect(data.telemetry).toBeNull();
  expect(data.heatmap.matrix.flat().some(n=>n>0)).toBe(true);
});

test('evicted visit history is a lower bound with no invented growth',async()=>{
  await Url.create({userId:owner._id,shortId:'partial-link',redirectUrl:'https://example.test',totalClicks:100,visitHistory:[{timestamp:new Date(),source:'direct'}]});
  const data=await build(owner._id,{range:'7'});
  expect(data.sources.links.partial).toBe(true);expect(data.summaryCards.traffic.value).toBe(1);expect(data.summaryCards.traffic.growth).toBeNull();
});

test('Bio retains unknown history and uses only owned v2 pages',async()=>{
  const page=await Bio.create({userId:owner._id,handle:'owner-bio-events',name:'Owner Bio',schemaVersion:2});
  const foreign=await Bio.create({userId:other._id,handle:'foreign-bio-events',name:'Foreign Bio',schemaVersion:2});
  const now=new Date(),midnight=Math.floor(now/DAY)*DAY;
  await Event.create([{pageId:page._id,type:'view',visitorId:'a',timestamp:new Date(midnight-2*DAY+100)},
    {pageId:page._id,type:'click',visitorId:'a',blockId:'block-12345',timestamp:now},
    {pageId:foreign._id,type:'view',visitorId:'foreign',timestamp:now}]);
  const data=await build(owner._id,{range:'7'});
  expect(data.charts.bioViews.slice(0,4)).toEqual([null,null,null,null]);
  expect(data.report.bioViews).toBe(1);expect(data.report.bioClicks).toBe(1);
  expect(data.tables.bios).toHaveLength(1);expect(data.tables.bios[0].id).toBe(String(page._id));
});

test('page retention gaps stay unknown and rankings open the real published route',async()=>{
  const now=new Date(),today=now.toISOString().slice(0,10);
  await Page.create({userId:owner._id,slug:'measured-resource',title:'Measured resource',status:'published',publishedContent:{title:'Public'},viewCount:22,dailyViews:{[today]:2},viewTrackingSince:new Date(now-90*DAY)});
  await Page.create({userId:owner._id,slug:'private-draft',title:'Private draft',status:'draft',viewCount:0});
  const data=await build(owner._id,{range:'90'});
  expect(data.charts.pageViews.slice(0,30).every(n=>n===null)).toBe(true);
  expect(data.report.pageViews).toBe(2);expect(data.summaryCards.pages.value).toBe(22);
  expect(data.tables.pages).toEqual([expect.objectContaining({url:'/resources/measured-resource',period:2,lifetime:22})]);
  expect(data.moduleMetrics.resourcePages.draftPages).toBe(1);
});

test('owned Creator post IDs are used; foreign account filters are rejected',async()=>{
  const creator=await Creator.create({userId:owner._id,username:'ownedcreator',platform:'instagram'});
  const foreign=await Creator.create({userId:other._id,username:'foreigncreator',platform:'instagram'});
  await Post.create([{creatorId:creator._id,platform:'instagram',postId:'owned-post',views:100,likes:10,comments:5},
    {creatorId:foreign._id,platform:'instagram',postId:'foreign-post',views:9999,likes:900}]);
  const data=await build(owner._id,{creatorId:String(creator._id)});
  expect(data.summaryCards.engagementRate.value).toBe(15);
  await expect(build(owner._id,{creatorId:String(foreign._id)})).rejects.toMatchObject({status:404});
  await expect(build(owner._id,{range:'invalid'})).rejects.toMatchObject({status:400});
});

test('tables stay bounded as source records grow and aggregates return no event arrays',async()=>{
  await mongoose.model('Url').insertMany(Array.from({length:40},(_,i)=>({userId:owner._id,shortId:'bounded-'+i,redirectUrl:'https://example.test',totalClicks:i,visitHistory:[{timestamp:new Date(),source:'direct'}]})));
  const spy=jest.spyOn(Url,'find');
  const data=await build(owner._id);
  expect(data.moduleMetrics.urlShortener.totalLinks).toBe(40);expect(data.tables.links).toHaveLength(12);
  expect(JSON.stringify(data)).not.toContain('visitHistory');expect(spy).not.toHaveBeenCalled();spy.mockRestore();
});

test('source failure remains unavailable and is not cached as a successful zero',async()=>{
  const spy=jest.spyOn(Page,'aggregate').mockImplementation(()=>({option:()=>Promise.reject(Error('isolated timeout'))}));
  const data=await summary(owner._id);
  expect(data.issues).toContain('pages');expect(data.summaryCards.pages.value).toBeNull();expect(data.report.pageViews).toBeNull();
  spy.mockRestore();const retry=await summary(owner._id);expect(retry.issues).toEqual([]);
});

test('same-owner burst coalesces, refresh sees new data and filters never share a snapshot',async()=>{
  await Url.create({userId:owner._id,shortId:'coalesced-link',redirectUrl:'https://example.test',totalClicks:1});
  const spy=jest.spyOn(Url,'aggregate');
  const results=await Promise.all(Array.from({length:10000},()=>summary(owner._id,{range:'7'})));
  expect(spy).toHaveBeenCalledTimes(1);expect(results.every(r=>r.summaryCards.clicks.value===1)).toBe(true);
  await Url.updateOne({userId:owner._id,shortId:'coalesced-link'},{$set:{totalClicks:8}});
  expect((await summary(owner._id,{range:'7'})).summaryCards.clicks.value).toBe(1);
  expect((await summary(owner._id,{range:'7',refresh:true})).summaryCards.clicks.value).toBe(8);
  expect((await summary(other._id,{range:'7'})).summaryCards.clicks.value).toBe(0);spy.mockRestore();
});

test('all native views render distinct panels, filter state survives and private telemetry is operator-only',async()=>{
  await Url.create({userId:owner._id,shortId:'selected-link',redirectUrl:'https://example.test',totalClicks:2});
  for(const view of ['all','traffic','bio','pages','intelligence','vitals']){
    const res=await request(server).get('/services/analytics-dashboard?range=7&view='+view+'&link=selected-link').set('Cookie',cookie);
    expect(res.status).toBe(200);expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.text).toContain('id="analytics-panel-'+view+'"');expect(res.text).toContain('data-analytics-tab="'+view+'"');
    expect(res.text).toContain('name="link" value="selected-link"');expect(res.text).not.toContain('Built-in RUM Active');
  }
  expect((await request(server).get('/api/telemetry/summary').set('Cookie',cookie)).status).toBe(403);
  expect((await request(server).get('/api/analytics/summary').set('Accept','application/json')).status).toBe(401);
  expect((await request(server).get('/api/analytics/summary?link=foreign-link').set('Cookie',cookie)).status).toBe(404);
});


test('legacy Bio period counts remain unknown and details preserve the selected profile',async()=>{
  const legacy=await Bio.create({userId:owner._id,handle:'legacy-period-profile',name:'Legacy period',schemaVersion:1,stats:{views:100,clicks:30}});
  const data=await build(owner._id);
  expect(data.tables.bios[0]).toMatchObject({views:null,clicks:null,lifetimeViews:100,lifetimeClicks:30});
  const html=await request(server).get('/services/analytics-dashboard?view=bio').set('Cookie',cookie);
  expect(html.text).toContain('/bio/analytics?page='+legacy._id);expect(html.text).not.toContain('/bio/analytics?pageId=');
});

test('CSV matches selected scope and neutralizes spreadsheet formulas',async()=>{
  await Url.create([{userId:owner._id,shortId:'csv-filtered',title:'=HYPERLINK("bad")',redirectUrl:'https://example.test',totalClicks:2,visitHistory:[{timestamp:new Date(),source:'direct'}]},
    {userId:owner._id,shortId:'csv-excluded',title:'Excluded row',redirectUrl:'https://example.test',totalClicks:8}]);
  const res=await request(server).get('/api/analytics/export?range=7&link=csv-filtered').set('Cookie',cookie);
  expect(res.status).toBe(200);expect(res.headers['cache-control']).toBe('private, no-store');expect(res.text).toContain('csv-filtered');expect(res.text).not.toContain('Excluded row');
  expect(res.text).toContain("'=HYPERLINK");expect(res.text).toContain('recorded period events');
  expect((await request(server).get('/api/analytics/export?link=not-owned').set('Cookie',cookie)).status).toBe(404);
});

test('temporary chart failures are not rendered as measured zero or an empty account',async()=>{
  const spy=jest.spyOn(Url,'aggregate').mockImplementation(()=>({option:()=>Promise.reject(Error('isolated timeout'))}));
  try{
    const res=await request(server).get('/services/analytics-dashboard').set('Cookie',cookie);
    expect(res.status).toBe(200);expect(res.text).toContain('Data temporarily unavailable');expect(res.text).toContain('Link data is temporarily unavailable');
    expect(res.text).not.toContain('Your shared links will appear here.');
  }finally{spy.mockRestore();}
});


test('v2 event history is not presented as a zero lifetime counter',async()=>{
  const profile=await Bio.create({userId:owner._id,handle:'v2-lifetime-unknown',name:'V2 profile',schemaVersion:2,stats:{views:0,clicks:0}});
  await Event.create({pageId:profile._id,type:'view',visitorId:'lifetime-fixture',timestamp:new Date()});
  const data=await build(owner._id);
  expect(data.report.bioViews).toBe(1);expect(data.tables.bios[0].lifetimeViews).toBeNull();
  expect(data.moduleMetrics.smartBio.views).toBeNull();expect(data.summaryCards.clicks.value).toBeNull();
});
