const { randomUUID } = require('node:crypto');
const User = require('../../model/user');
const { Operation, Grant, Event } = require('../../model/mcp');
const { catalog, permissions, allowed, internal } = require('../../services/mcp/catalog');
const { invoke, decision } = require('../../services/mcp/operations');
const { owner, after, revoke } = require('../../services/mcp/access');
const { tools } = require('../../services/assistantToolRegistry');

let g, actor, other;
const read = (name,input={})=>invoke(g,actor,name,input);
const change = (name,input)=>read(name,{...input,requestKey:randomUUID()});
const approve = (id)=>decision(actor.id,id,true);
async function write(name,input){
  const response = await change(name,input);
  expect(response).toMatchObject({status:'completed'});
  return response.result;
}
beforeAll(async()=>{
  process.env.MCP_ENABLED='true';
  process.env.MCP_ORIGIN='http://127.0.0.1:3087';
  const create = email=>User.create({name:'Fixture',email,password:'test-only',isVerified:true});
  const me=await create('owner@fixture.test');
  other=await create('other@fixture.test');
  actor=await owner(me.id);
  g=await Grant.create({owner:me.id,clientId:'studio',name:'Fixture',scopes:Object.keys(permissions),resource:process.env.MCP_ORIGIN+'/mcp',expiresAt:after(3600)});
  await Operation.init();
});

test('all internal actions have explicit policy and default deny',async()=>{
  expect(Object.keys(tools).filter(n=>!catalog.has(n)).sort()).toEqual([...internal].sort());
  for(const entry of catalog.values()){
    expect(allowed({scopes:[]},entry)).toBe(false);
    expect(entry.publicTool.inputSchema.type).toBe('object');
    if(entry.mode!=='read')expect(entry.publicTool.inputSchema.required).toContain('requestKey');
    if(tools[entry.name]?.risk==='approval_required')expect(entry.mode).toBe('review');
  }
  await expect(read('unknown')).rejects.toMatchObject({status:403});
  await expect(read('list_links',{actorId:other.id})).rejects.toMatchObject({status:400});
  await expect(invoke({...g.toObject(),scopes:['links:read']},actor,'list_messages',{})).rejects.toMatchObject({status:403});
  await expect(read('generate_caption')).rejects.toMatchObject({status:403});
});

test('Bio restore, template, design, revision-based rejection and atomic approval',async()=>{
  const bio=require('../../services/smartBioService');
  await bio.create(actor.id,'creatorfixture');
  const add = await change('add_bio_link',{revision:0,title:'First',url:'https://example.test/first'});
  await write('restore_bio_draft',{operationId:add.operationId,revision:1});
  const initial=await read('get_smart_bio');
  expect(initial.draft.blocks).toHaveLength(0);
  await write('update_smart_bio_draft',{revision:2,content:initial.draft});
  await write('add_bio_link',{revision:3,title:'Next',url:'https://example.test/next'});
  const {draft}=await read('get_smart_bio');
  await write('reorder_bio_links',{revision:4,blockIds:[draft.blocks[0].id]});
  expect(await read('list_templates')).toHaveLength(48);
  await write('change_bio_template',{revision:5,templateId:'developer'});
  const pending=await change('publish_smart_bio',{revision:6});
  await write('update_bio_design',{revision:6,appearance:{font:'mono'}});
  await expect(approve(pending.operationId)).rejects.toMatchObject({status:409});
  const next=await change('publish_smart_bio',{revision:7});
  await expect(decision(other.id,next.operationId,true)).rejects.toMatchObject({status:409});
  const both=await Promise.allSettled([approve(next.operationId),approve(next.operationId)]);
  expect(both.filter(r=>r.status==='fulfilled')).toHaveLength(1);
  expect((await read('get_smart_bio')).publishedRevision).toBe(7);
});

test('page revisions, public file handoff, private attachment denial and stale decisions',async()=>{
  const file = await require('../../model/vaultFile').create({userId:actor.id,originalName:'Book.pdf',storedFilename:'test/handout',size:1,mimetype:'application/pdf',shareToken:'a'.repeat(30)});
  expect((await read('list_files')).files[0].shareToken).toBeUndefined();
  const {id:pageId} = await write('create_resource_page',{title:'First title'});
  expect(await read('list_resource_pages')).toHaveLength(1);
  const edit = await change('edit_resource_page',{pageId,draftVersion:0,title:'New title'});
  const request=await change('publish_resource_page',{pageId});
  await write('restore_page_draft',{pageId,draftVersion:1,operationId:edit.operationId});
  expect((await read('get_resource_page',{pageId})).title).toBe('First title');
  await expect(approve(request.operationId)).rejects.toMatchObject({status:409});
  const input={pageId,draftVersion:2,fileId:file.id};
  expect((await change('attach_page_file',input)).status).toBe('failed');
  file.visibility='public';await file.save();
  await write('attach_page_file',input);
  const result=await approve((await change('publish_resource_page',{pageId})).operationId);
  expect(result.result.publicUrl).toContain('/resources/');
});

test('links and QR use owned records and only retained events in date windows',async()=>{
  const link=await require('../../model/url').create({shortId:'safe',redirectUrl:'https://example.test',userId:actor.id,totalClicks:7,visitHistory:[{timestamp:new Date()}]});
  const {shortId}=link;
  expect((await read('list_links')).items[0].shortId).toBe(shortId);
  expect((await read('get_link_analytics',{shortId})).totalClicks).toBe(7);
  expect((await read('rank_links',{start:after(-60).toISOString(),end:after(60).toISOString()})).items[0].clicks).toBe(1);
  expect((await read('generate_qr_code',{shortId})).png).toContain('data:image/png');
  expect((await approve((await change('update_link',{shortId,archived:true})).operationId)).status).toBe('completed');
  expect((await read('list_links')).items).toHaveLength(0);
  const pending=await change('shorten_url',{redirectUrl:'https://example.test',customSlug:'myalias',utmSource:'social'});
  expect(pending.status).toBe('pending');
  await decision(actor.id,pending.operationId,false);
  expect((await read('get_operation',{operationId:pending.operationId})).status).toBe('rejected');
});

test('CRM and task writes persist and stay separate from cash receipts',async()=>{
  const {id:companyId}=await write('create_company',{companyName:'Studio'});
  const {id:contactId}=await write('create_contact',{name:'Tester',companyId});
  expect(await read('list_companies')).toHaveLength(1);
  expect(await read('search_contacts',{q:'Tester'})).toHaveLength(1);
  const {id:dealId}=await write('create_deal',{companyName:'Studio',dealName:'Sponsor',amount:1000,contactId,pipelineType:'agency'});
  await write('update_deal_stage',{dealId,stage:'qualified'});
  expect(await read('list_deals')).toHaveLength(1);
  await write('create_followup',{title:'Follow up',dueDate:after(600).toISOString(),dealId,contactId});
  expect((await read('get_pipeline_analytics')).dealCount).toBe(1);
  expect(Object.values((await read('get_revenue_summary')).receivedPaymentsByCurrency)).not.toContain(1000);
  expect(await read('calculate_sponsorship_rate',{followers:50000})).toBeTruthy();
  await write('create_proposal',{dealId});
  const {id:taskId}=await write('create_task',{title:'Check'});
  await write('update_task',{taskId,status:'completed'});
  expect(await read('list_pending_tasks')).toHaveLength(1);
});

test('Content OS saves only private drafts until a schedule is approved',async()=>{
  const profile=await require('../../model/contentBrandProfile').create({userId:actor.id,name:'Studio',niche:'Design'});
  await write('update_brand_voice',{profileId:profile.id,voice:{tone:'Calm'}});
  expect((await read('get_creator_profile'))[0].voice.tone).toBe('Calm');
  const {id:itemId}=await write('save_content_draft',{title:'Idea',platform:'instagram'});
  const draft=(await read('list_content'))[0];
  await write('edit_content',{itemId,title:'Preview',status:'ready',updatedAt:draft.updatedAt.toISOString()});
  const item=(await read('list_content'))[0];
  const pending=await change('schedule_content',{itemId,updatedAt:item.updatedAt.toISOString(),scheduledAt:after(8000).toISOString()});
  expect((await approve(pending.operationId)).result.published).toBe(false);
  expect((await read('list_content'))[0].status).toBe('scheduled');
});

test('saved messages, notices and preferences are scoped to the creator',async()=>{
  const Message=require('../../model/inboxMessage');
  const [mine,theirs]=await Message.create([actor.id,other.id].map(userId=>({userId,sender:'Sample',channel:'Email',body:'Message'})));
  expect(await read('list_messages')).toHaveLength(1);
  const patch={messageId:mine.id,field:'archived',value:true};
  await write('update_message',patch);
  expect(await read('list_messages')).toHaveLength(0);
  await write('update_message',{...patch,value:false});
  expect((await change('update_message',{...patch,messageId:theirs.id})).status).toBe('failed');
  const notice=await require('../../model/notification').create({userId:actor.id,title:'Inbox',message:'Saved'});
  await write('read_notification',{notificationId:notice.id});
  await write('set_quiet_hours',{enabled:true,startTime:'21:00',endTime:'08:00',timezone:'Asia/Kolkata'});
  const result=await read('list_notifications');
  expect(result.items[0].status).toBe('read');
  expect(result.preferences.quietHours.timezone).toBe('Asia/Kolkata');
});

test('DM approval rejects changed workflows and missing messaging permissions',async()=>{
  const acct=await require('../../model/dmConnectedAccount').create({ownerId:actor.id,providerUserId:'fixture',appScopedUserId:'fixture',username:'sample',accountType:'Business',
    accessTokenCiphertext:'test',tokenIssuedAt:new Date(),tokenExpiresAt:after(600),webhook:{subscribed:true}});
  expect((await read('list_connected_accounts'))[0].accessTokenCiphertext).toBeUndefined();
  const {id:workflowId}=await write('create_dm_workflow',{accountId:acct.id,keywords:['hello'],responseText:'Hi'});
  expect((await read('validate_dm_workflow',{workflowId})).ready).toBe(false);
  expect((await approve((await change('activate_dm_workflow',{workflowId})).operationId)).status).toBe('failed');
  acct.permissions=['instagram_business_manage_messages'];await acct.save();
  const pending=await change('activate_dm_workflow',{workflowId});
  await require('../../model/dmTrigger').updateOne({_id:workflowId},{$set:{responseText:'Changed'}});
  await expect(approve(pending.operationId)).rejects.toMatchObject({status:409});
  expect((await approve((await change('activate_dm_workflow',{workflowId})).operationId)).status).toBe('completed');
  await approve((await change('pause_dm_workflow',{workflowId})).operationId);
  expect((await read('list_dm_workflows'))[0].isActive).toBe(false);
});

test('meeting scope validates hours, conflicts, review and disconnected provider',async()=>{
  const event=await require('../../model/eventType').create({userId:actor.id,title:'Consult',slug:'consult',availability:{days:['mon','tue','wed','thu','fri','sat','sun'],startTime:'09:00',endTime:'16:00',timeZone:'UTC'}});
  const start=after(86400);start.setUTCHours(10,0,0,0);
  const slot={eventTypeId:event.id,startTime:start.toISOString()};
  const invitation={...slot,attendeeName:'Example',attendeeEmail:'guest@fixture.test'};
  expect((await read('check_meeting_slot',slot)).title).toBe('Consult');
  const pending=await change('invite_to_meeting',invitation);
  expect((await approve(pending.operationId)).status).not.toBe('completed');
  const booking=await require('../../model/meetingBooking').create({...invitation,userId:actor.id,endTime:new Date(+start+1800000)});
  await expect(read('check_meeting_slot',slot)).rejects.toMatchObject({status:409});
  const cancelled=await approve((await change('cancel_meeting',{bookingId:booking.id,reason:'No longer needed'})).operationId);
  expect(cancelled.status).toBe('completed');
  expect((await read('list_meetings')).bookings).toHaveLength(0);
});

test('revocation cancels pending changes and audit records contain no raw input',async()=>{
  const op=await change('shorten_url',{redirectUrl:'https://example.test/private-marker'});
  await revoke(g);
  await expect(approve(op.operationId)).rejects.toMatchObject({status:409});
  expect(await Operation.findById(op.operationId)).toMatchObject({status:'cancelled'});
  expect(JSON.stringify(await Event.find({}))).not.toContain('private-marker');
});
