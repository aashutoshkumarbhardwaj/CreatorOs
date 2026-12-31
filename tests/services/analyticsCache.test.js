process.env.USE_MOCK_DB='true';
jest.mock('../../services/analyticsWorkspace',()=>({...jest.requireActual('../../services/analyticsWorkspace'),build:jest.fn()}));
jest.mock('../../utils/redisCache',()=>({getJson:jest.fn(),setJson:jest.fn()}));
const {build}=require('../../services/analyticsWorkspace');
const shared=require('../../utils/redisCache');
const {summary,reset,TTL_MS,MAX_ENTRIES,MAX_ACTIVE,MAX_ENTRY_BYTES}=require('../../services/analyticsCache');
beforeEach(()=>{reset();jest.clearAllMocks();jest.useFakeTimers();jest.setSystemTime(new Date('2026-12-30T12:00:00Z'));shared.getJson.mockResolvedValue(null);shared.setJson.mockResolvedValue(true);build.mockImplementation(async(owner,scope)=>({generatedAt:new Date().toISOString(),issues:[],owner,scope}));});
afterEach(()=>jest.useRealTimers());

test('same-owner/filter readers reuse15s data, explicit refresh updates it, keys isolate filters and tenants',async()=>{
  const first=await summary('owner-one',{range:'7'});expect((await summary('owner-one',{range:'7'}))).toBe(first);expect(build).toHaveBeenCalledTimes(1);
  await summary('owner-two',{range:'7'});await summary('owner-one',{range:'30'});await summary('owner-one',{range:'7',shortLinkId:'different'});expect(build).toHaveBeenCalledTimes(4);
  await summary('owner-one',{range:'7',refresh:true});expect(build).toHaveBeenCalledTimes(5);
  jest.advanceTimersByTime(TTL_MS+1);await summary('owner-one',{range:'7'});expect(build).toHaveBeenCalledTimes(6);
});
test('distinct cold work is capped without an unbounded queue; slots recover after completion',async()=>{
  let release;const gate=new Promise(resolve=>release=resolve);build.mockImplementation(async()=>{await gate;return {generatedAt:new Date().toISOString(),issues:[]};});
  const tasks=Array.from({length:MAX_ACTIVE},(_,i)=>summary('owner-'+i));await Promise.resolve();
  await expect(summary('extra-owner')).rejects.toMatchObject({status:503,retryAfter:2});
  release();await Promise.all(tasks);await expect(summary('extra-owner')).resolves.toHaveProperty('issues',[]);
});
test('failed and oversized responses are not retained or written to shared cache',async()=>{
  build.mockResolvedValue({generatedAt:new Date().toISOString(),issues:['pages']});await summary('partial');await summary('partial');expect(build).toHaveBeenCalledTimes(2);expect(shared.setJson).not.toHaveBeenCalled();
  build.mockResolvedValue({generatedAt:new Date().toISOString(),issues:[],large:'x'.repeat(MAX_ENTRY_BYTES)});await summary('large');await summary('large');expect(build).toHaveBeenCalledTimes(4);expect(shared.setJson).not.toHaveBeenCalled();
});
test('memory entries stay bounded and malformed/future shared snapshots are ignored',async()=>{
  for(let i=0;i<MAX_ENTRIES+1;i++)await summary('owner-'+i);
  const prior=build.mock.calls.length;await summary('owner-0');expect(build).toHaveBeenCalledTimes(prior+1);
  shared.getJson.mockResolvedValue({generatedAt:new Date(Date.now()+60000).toISOString(),issues:[]});await summary('future');expect(build).toHaveBeenCalledTimes(prior+2);
});
