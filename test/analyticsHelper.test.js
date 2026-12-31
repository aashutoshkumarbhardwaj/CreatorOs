process.env.USE_MOCK_DB='false';delete process.env.MONGODB_URI;
const mongoose=require('mongoose');
const Url=require('../model/url');
const Bio=require('../model/bioProfile');
const Event=require('../model/bioAnalyticsEvent');
const Vault=require('../model/vaultFile');
const Upload=require('../model/upload');
const Creator=require('../model/creator');
const Post=require('../model/post');
const Snapshot=require('../model/analyticsSnapshot');
const {buildUnifiedAnalyticsData:build}=require('../utils/analyticsHelper');
let owner;
beforeEach(()=>{owner=new mongoose.Types.ObjectId();});

test('empty connected storage distinguishes zero counters from unavailable measurements',async()=>{
  const data=await build(owner);
  expect(data.issues).toEqual([]);expect(data.summaryCards.traffic).toMatchObject({value:0,growth:null});
  expect(data.summaryCards.revenue.value).toBeNull();expect(data.summaryCards.followers.value).toBeNull();expect(data.summaryCards.engagementRate.value).toBeNull();
  for(const key of ['views','followers','downloads','revenue','engagement'])expect(data.charts).not.toHaveProperty(key);
  expect(data.heatmap.matrix.flat().every(n=>n===0)).toBe(true);expect(data.telemetry).toBeNull();
});

test('preserves stored totals and derives engagement from the owned Creator posts',async()=>{
  await Url.create({userId:owner,shortId:'stored-'+owner,redirectUrl:'https://example.test',totalClicks:5,visitHistory:[{timestamp:new Date(),source:'direct'}]});
  await Bio.create({userId:owner,handle:'stored-'+owner,name:'Creator',stats:{views:12,clicks:3},links:[{label:'Example',url:'https://example.test'}]});
  await Vault.create({userId:owner,originalName:'guide.pdf',storedFilename:'stored-'+owner,size:1024,mimetype:'application/pdf'});
  const creator=await Creator.create({userId:owner,username:'stored-creator',platform:'instagram'});
  await Post.create({creatorId:creator._id,postId:'stored',platform:'instagram',views:100,likes:10,comments:5});
  await Snapshot.create({creatorId:creator._id,platform:'instagram',followers:600,snapshotDate:new Date()});
  const data=await build(owner);
  expect(data.summaryCards.traffic.value).toBe(1);expect(data.summaryCards.clicks.value).toBe(8);expect(data.summaryCards.views.value).toBe(112);
  expect(data.summaryCards.followers.value).toBe(600);expect(data.summaryCards.engagementRate.value).toBe(15);expect(data.summaryCards.uploads.value).toBe(1);
  expect(data.charts.clicks.reduce((n,x)=>n+x,0)).toBe(1);expect(data.breakdown.source.direct).toBe(1);
});

test('dated Bio events preserve unknown history before the first retained event',async()=>{
  const page=await Bio.create({userId:owner,handle:'dated-'+owner,name:'Creator',schemaVersion:2});
  await Event.create([{pageId:page._id,type:'view',visitorId:'a',timestamp:new Date()},{pageId:page._id,type:'click',visitorId:'a',blockId:'block-1234',timestamp:new Date()}]);
  const data=await build(owner,{range:'7'});
  expect(data.sources.smartBioEvents.status).toBe('observed');expect(data.charts.bioViews).toEqual([null,null,null,null,null,null,1]);
  expect(data.charts.bioClicks.at(-1)).toBe(1);
});

test('no event baseline is not converted to an invented zero time series',async()=>{
  await Bio.create({userId:owner,handle:'no-events-'+owner,name:'Creator',schemaVersion:2});
  const data=await build(owner,{range:'7'});
  expect(data.sources.smartBioEvents.status).toBe('no_observed_events');expect(data.charts.bioViews).toEqual(Array(7).fill(null));expect(data.charts.bioClicks).toEqual(Array(7).fill(null));
});

test('foreign account filters cannot read another owner and invalid filters fail validation',async()=>{
  const foreign=await Creator.create({userId:new mongoose.Types.ObjectId(),username:'foreign-owned',platform:'instagram'});
  await expect(build(owner,{creatorId:String(foreign._id)})).rejects.toMatchObject({status:404});
  await expect(build(owner,{creatorId:'not-an-id'})).rejects.toMatchObject({status:400});
});

test('independent reads begin together, with failed file storage isolated from real clicks',async()=>{
  await Url.create({userId:owner,shortId:'parallel-'+owner,redirectUrl:'https://example.test',totalClicks:5,visitHistory:[{timestamp:new Date()}]});
  let release;const gate=new Promise(resolve=>release=resolve);const original=Url.aggregate;
  const held=jest.spyOn(Url,'aggregate').mockImplementation((...args)=>{const query=original(...args),option=query.option.bind(query);query.option=(...opts)=>option(...opts).then(async value=>{await gate;return value;});return query;});
  const vault=jest.spyOn(Vault,'aggregate');const upload=jest.spyOn(Upload,'aggregate').mockImplementation(()=>{throw Error('isolated storage failure');});
  try{const pending=build(owner);await Promise.resolve();expect(vault).toHaveBeenCalled();release();const data=await pending;expect(data.summaryCards.traffic.value).toBe(1);expect(data.issues).toContain('files');expect(data.summaryCards.downloads.value).toBeNull();}
  finally{release();held.mockRestore();vault.mockRestore();upload.mockRestore();}
});
