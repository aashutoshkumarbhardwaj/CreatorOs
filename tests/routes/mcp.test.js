jest.mock('../../utils/ssrf',()=>({...jest.requireActual('../../utils/ssrf'),assertSafePublicHttpUrl:jest.fn(async url=>{
  if (new URL(url).hostname!=='example.test') throw new Error('Only the isolated fixture is allowed');
})}));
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

test('MCP creates designed bios with shared icons and chooses catalog backgrounds without publishing', async () => {
  const user = await User.create({ name: 'Design Fixture', email: 'design@fixture.test', password: 'test-only', isVerified: true,
    socialProfilesConfigured: true, socialProfiles: ['https://instagram.com/design.fixture', 'https://youtube.com/@designfixture'] });
  const identity = await owner(user.id);
  const grant = await Grant.create({ owner: user.id, clientId: 'design-client', name: 'Design fixture', scopes: ['bio:read','bio:draft'], resource: process.env.MCP_ORIGIN+'/mcp', expiresAt: after(3600) });
  const result = await invoke(grant, identity, 'create_smart_bio', { username: 'design-fixture', backgroundDescription: 'rainy glass with blue lights', requestKey: randomUUID() });
  expect(result.result).toMatchObject({ templateId: 'rain-window', published: false });
  const first = await invoke(grant, identity, 'get_smart_bio', {});
  expect(first.draft.profile.socials.map(account=>account.url)).toEqual(user.socialProfiles);
  expect(first.status).toBe('draft');
  const changed = await invoke(grant, identity, 'change_bio_template', { revision: first.revision, backgroundDescription: 'retro printed paper', requestKey: randomUUID() });
  expect(changed.result).toMatchObject({ templateId: 'ink-press', published: false });
  const next = await invoke(grant, identity, 'get_smart_bio', {});
  expect(next.draft.profile.socials).toEqual(first.draft.profile.socials);
  expect(next.draft.appearance.background).toBeUndefined();
  await expect(invoke(grant, identity, 'change_bio_template', { revision: first.revision, templateId: 'pink-pop', requestKey: randomUUID() })).rejects.toMatchObject({ status: 409 });
  await expect(invoke(grant, other, 'get_smart_bio', {})).rejects.toMatchObject({ status: 403 });
  expect(await invoke(grant, identity, 'list_templates', {})).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'sky-ticket', default: true, description: expect.any(String) })]));
});

test('all internal actions have explicit policy and default deny',async()=>{
  expect(Object.keys(tools).filter(n=>!catalog.has(n)).sort()).toEqual([...internal].sort());
  for(const entry of catalog.values()){
    for(const needed of [entry.scope,...(entry.requires || [])]) {
      expect(allowed({scopes:g.scopes.filter(s=>s!==needed)},entry)).toBe(false);
    }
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
  await write('create_smart_bio',{username:'creatorfixture'});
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
  const publicBio=await read('get_smart_bio');
  expect(publicBio.publishedRevision).toBe(7);
  const remove=await change('unpublish_smart_bio',{revision:publicBio.revision});
  expect((await approve(remove.operationId)).result.status).toBe('unpublished');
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
  const page=await read('get_resource_page',{pageId});
  const block={type:'paragraph',content:[{type:'text',text:'Revised heading'}]};
  await write('edit_page_block',{pageId,index:0,draftVersion:page.draftVersion,block});
  expect((await read('get_resource_page',{pageId})).content.content[0].content[0].text).toBe('Revised heading');
  const result=await approve((await change('publish_resource_page',{pageId})).operationId);
  expect(result.result.publicUrl).toContain('/resources/');
});

test('links and QR use owned records and only retained events in date windows',async()=>{
  const link=await require('../../model/url').create({shortId:'safe',redirectUrl:'https://example.test',userId:actor.id,totalClicks:7,visitHistory:[{timestamp:new Date()}]});
  const {shortId}=link;
  expect((await read('list_links')).items[0].shortId).toBe(shortId);
  expect((await read('get_link_analytics',{shortId})).totalClicks).toBe(7);
  expect((await read('rank_links',{start:after(-60).toISOString(),end:after(60).toISOString()})).items[0].clicks).toBe(1);
  const {png}=await read('generate_qr_code',{shortId});
  const image=require('pngjs').PNG.sync.read(Buffer.from(png.split(',')[1],'base64'));
  expect(require('jsqr')(image.data,image.width,image.height).data).toBe(process.env.MCP_ORIGIN+'/u/safe');
  await expect(read('rank_links',{start:after(-100*86400).toISOString(),end:after(60).toISOString()})).rejects.toMatchObject({status:400});
  expect((await approve((await change('update_link',{shortId,archived:true})).operationId)).status).toBe('completed');
  expect((await read('list_links')).items).toHaveLength(0);
  const pending=await change('shorten_url',{redirectUrl:'https://example.test',customSlug:'myalias',utmSource:'social'});
  expect(pending.status).toBe('pending');
  await decision(actor.id,pending.operationId,false);
  expect((await read('get_operation',{operationId:pending.operationId})).status).toBe('rejected');
});

test('Super Link mutations keep approval and stale-review protection',async()=>{
  const Url=require('../../model/url');
  const row=await Url.create({shortId:'super-agent',redirectUrl:'https://example.test/path#exact',userId:actor.id});
  const pending=await change('update_link',{shortId:row.shortId,superLink:true});
  expect(pending.status).toBe('pending');
  expect((await Url.findById(row._id)).superLink).toBe(false);
  expect((await approve(pending.operationId)).status).toBe('completed');
  expect((await read('list_links')).items.find(item=>item.shortId===row.shortId).superLink).toBe(true);
  const stale=await change('update_link',{shortId:row.shortId,title:'Reviewed title'});
  await Url.updateOne({_id:row._id},{$set:{superLink:false}});
  await expect(approve(stale.operationId)).rejects.toMatchObject({status:409});
  expect((await Url.findById(row._id)).title).not.toBe('Reviewed title');
});

test('legacy links reject a concurrent Super Link toggle during the approved atomic write',async()=>{
  const Url=require('../../model/url');
  const row=await Url.create({shortId:'legacy-super-agent',redirectUrl:'https://example.test/legacy',userId:actor.id});
  const collection=require('mongoose').model('Url').collection;
  await collection.updateOne({_id:row._id},{$unset:{superLink:''}});
  const pending=await change('update_link',{shortId:row.shortId,title:'Approved legacy title'});
  const original=Url.findOneAndUpdate.bind(Url);
  const raced=jest.spyOn(Url,'findOneAndUpdate').mockImplementationOnce((query,update,options)=>({
    select(fields){return {lean:async()=>{
      await collection.updateOne({_id:row._id},{$set:{superLink:true}});
      return original(query,update,options).select(fields).lean();
    }};}
  }));
  try {
    expect((await approve(pending.operationId)).status).toBe('failed');
    expect((await Url.findById(row._id)).title).not.toBe('Approved legacy title');
    expect((await Url.findById(row._id)).superLink).toBe(true);
  } finally {raced.mockRestore();}
});

test('approved alias, duplicate detection, UTM and expiration use the shared link handler',async()=>{
  const input={redirectUrl:'https://example.test/shop',customSlug:'studio-shop',superLink:true,utmSource:'launch',utmMedium:'email',expiresAt:after(3600).toISOString()};
  async function submit(args) {return approve((await change('shorten_url',args)).operationId);}
  const created=await submit(input);
  expect(created.result).toMatchObject({shortId:'studio-shop',duplicate:false,superLink:true});
  const link=await require('../../model/url').findOne({shortId:'studio-shop',userId:actor.id});
  expect(link.redirectUrl).toContain('utm_source=launch');
  expect(link.expiresAt.toISOString()).toBe(input.expiresAt);
  expect((await read('list_links',{search:'utm_source'})).items).toHaveLength(0);
  expect((await submit(input)).result.duplicate).toBe(true);
  expect((await submit({...input,redirectUrl:'https://example.test/other'})).status).toBe('failed');
});

test('CRM and task writes persist and stay separate from cash receipts',async()=>{
  const {id:companyId}=await write('create_company',{companyName:'Studio'});
  const {id:contactId}=await write('create_contact',{name:'Tester',companyId});
  expect(await read('list_companies')).toHaveLength(1);
  expect(await read('search_contacts',{q:'Tester'})).toHaveLength(1);
  const {id:dealId}=await write('create_deal',{companyName:'Studio',dealName:'Sponsor',amount:1000,contactId,pipelineType:'agency'});
  await write('update_deal_stage',{dealId,stage:'qualified'});
  expect(await read('list_deals')).toHaveLength(1);
  const deal=await read('get_deal',{dealId});
  await write('edit_deal_notes',{dealId,updatedAt:deal.updatedAt.toISOString(),notes:'Brief',deliverables:'Podcast'});
  expect((await read('get_deal',{dealId})).notes).toBe('Brief');
  await require('../../model/crmInvoice').create({creatorId:actor.id,companyName:'Studio',invoiceName:'Pilot',amount:500,amountPaid:150,payments:[{amount:150}]});
  expect((await read('list_invoices'))[0]).toMatchObject({amount:500,amountPaid:150});
  await require('../../model/crmMediaKit').create({creatorId:actor.id,displayName:'Sample kit'});
  expect((await read('get_media_kit')).displayName).toBe('Sample kit');
  await write('create_followup',{title:'Follow up',dueDate:after(600).toISOString(),dealId,contactId});
  expect((await read('get_pipeline_analytics')).dealCount).toBe(1);
  expect(Object.values((await read('get_revenue_summary')).receivedPaymentsByCurrency)).not.toContain(1000);
  expect(await read('calculate_sponsorship_rate',{followers:50000})).toBeTruthy();
  await write('create_proposal',{dealId});
  const {id:taskId}=await write('create_task',{title:'Check'});
  await write('update_task',{taskId,status:'completed'});
  expect(await read('list_pending_tasks')).toHaveLength(1);
});

test('MCP clients manage complete Content OS drafts and folders with scoped versioned edits',async()=>{
  const folder=await write('create_content_folder',{name:'Agent production',color:'#f2e9e1'});
  const created=await write('save_content_draft',{title:'Agent camera guide',platform:'youtube',status:'filming',folderId:String(folder._id),sponsored:true,productionChecklist:{idea:true,script:true,filming:false,editing:false},scriptDetails:{hook:'A clear setup',body:'Explain the lighting',cta:'Save this'},mediaAssets:[{url:'https://example.org/lighting.png',name:'Lighting',type:'image'}]});
  const item=await read('get_content_item',{itemId:created.id});
  expect(item.sponsored).toBe(true); expect(item.status).toBe('filming');
  const args={itemId:created.id,updatedAt:new Date(item.updatedAt).toISOString(),changes:{productionChecklist:{idea:true,script:true,filming:true,editing:true},status:'ready',deadlineAt:after(3600).toISOString()},requestKey:randomUUID()};
  const completed=await read('update_content_draft',args);
  expect(completed.status).toBe('completed');
  expect((await read('update_content_draft',args)).operationId).toBe(completed.operationId);
  const actual=await read('get_content_item',{itemId:created.id});
  expect(actual.productionChecklist.editing).toBe(true); expect(actual.scriptDetails.hook).toBe('A clear setup');
  expect((await read('list_content_items',{search:'Agent camera',limit:10})).items).toHaveLength(1);
  expect((await read('list_content_folders')).folders.some(row=>row.name==='Agent production')).toBe(true);
  const scoped={...g.toObject(),scopes:['content:read']};
  await expect(invoke(scoped,actor,'update_content_draft',{...args,requestKey:randomUUID()})).rejects.toMatchObject({status:403});
  expect((await change('update_content_draft',{itemId:created.id,updatedAt:new Date(item.updatedAt).toISOString(),changes:{title:'Stale'}})).status).toBe('failed');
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
  const outcome=await approve(pending.operationId);
  expect(outcome.result).toMatchObject({published:false,calendarOnly:true});
  const Calendar=require('../../model/scheduledContent');
  const slot=await Calendar.findOne({userId:actor.id,contentOsId:itemId});
  expect(slot.calendarOnly).toBe(true);
  const conflict=await write('save_content_draft',{title:'Second',platform:'instagram'});
  const [second]=await read('list_content');
  const ready=await write('edit_content',{itemId:conflict.id,title:'Second',status:'ready',updatedAt:second.updatedAt.toISOString()});
  const collision=await change('schedule_content',{itemId:conflict.id,updatedAt:new Date(ready.updatedAt).toISOString(),scheduledAt:slot.scheduledAt.toISOString()});
  expect((await approve(collision.operationId)).status).toBe('failed');
  slot.scheduledAt=after(-500);await slot.save();
  await require('../../workers/contentPublishWorker').publishDueContent();
  expect((await Calendar.findById(slot.id)).status).toBe('scheduled');
  expect((await read('list_content')).find(c=>String(c._id)===itemId).status).toBe('scheduled');
});

test('generation uses only an enabled provider and remains separate from publication',async()=>{
  const gateway=jest.spyOn(require('../../services/aiGateway'),'getStatus').mockReturnValue({configured:true});
  const generate=jest.spyOn(require('../../services/contentIntelligenceAi'),'generateContent').mockResolvedValue({result:{hashtags:['#fixture']}});
  const edit=jest.spyOn(require('../../services/aiAssistantService'),'suggestResourceEdit').mockResolvedValue({text:'Fixture'});
  try {
    for (const name of ['generate_caption','research_hashtags','generate_hooks','generate_video_script']) {
      expect(await read(name,{prompt:'Test copy'})).toBeTruthy();
    }
    expect(generate).toHaveBeenCalledTimes(4);
    const {id:pageId}=await write('create_resource_page',{title:'Private suggestion'});
    expect(await read('suggest_resource_edit',{pageId,target:'title',text:'Title',instruction:'Refine'})).toEqual({text:'Fixture'});
    expect((await read('get_resource_page',{pageId})).title).toBe('Private suggestion');
  } finally {gateway.mockRestore();generate.mockRestore();edit.mockRestore();}
});

test('saved messages, notices and preferences are scoped to the creator',async()=>{
  const Message=require('../../model/inboxMessage');
  const [mine,theirs]=await Message.create([actor.id,other.id].map(userId=>({userId,sender:'Sample',channel:'Email',body:'Message'})));
  expect(await read('list_messages',{search:'Sample',unread:true})).toHaveLength(1);
  expect(await read('list_messages',{search:'.*'})).toHaveLength(0);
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
  process.env.INSTAGRAM_APP_REVIEW_APPROVED='true';
  acct.webhook.subscribedFields=['messages'];
  acct.permissions=['instagram_business_basic','instagram_business_manage_messages'];await acct.save();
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
  const calendar=require('../../services/googleCalendarService');
  const configured=jest.spyOn(calendar,'isConfigured').mockReturnValue(true);
  const send=jest.spyOn(calendar,'createCalendarEvent').mockResolvedValue({eventId:'fixture-event'});
  try {
    await User.updateOne({_id:actor.id},{$set:{googleCalendarTokens:{isConnected:true,accessToken:'fixture',expiryDate:after(500)}}});
    const invite=await change('invite_to_meeting',invitation);
    expect(send).not.toHaveBeenCalled();
    expect((await approve(invite.operationId)).status).toBe('completed');
    await expect(approve(invite.operationId)).rejects.toMatchObject({status:409});
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1].notifyAttendee).toBe(true);
  } finally {configured.mockRestore();send.mockRestore();}

});

test('an expired connection cannot read, restore or approve',async()=>{
  const temp=await Grant.create({owner:actor.id,clientId:'expired',scopes:g.scopes,resource:g.resource,expiresAt:after(120)});
  const op=await invoke(temp,actor,'shorten_url',{requestKey:randomUUID(),redirectUrl:'https://example.test/not-live'});
  await Grant.updateOne({_id:temp._id},{$set:{expiresAt:after(-30)}});
  await expect(invoke(temp,actor,'list_links',{})).rejects.toMatchObject({status:403});
  await expect(invoke(temp,actor,'get_operation',{operationId:op.operationId})).rejects.toMatchObject({status:403});
  await expect(approve(op.operationId)).rejects.toMatchObject({status:409});
});

test('connection-specific cancellation and retries do not allow execution',async()=>{
  const input={redirectUrl:'https://example.test/draft',requestKey:randomUUID()};
  const op=await read('shorten_url',input);
  const second=await Grant.create({owner:actor.id,clientId:'other',scopes:g.scopes,resource:g.resource,expiresAt:after(120)});
  const args={operationId:op.operationId};
  await expect(invoke(second,actor,'cancel_operation',args)).rejects.toMatchObject({status:404});
  await expect(invoke(g,{id:other.id},'list_links',{})).rejects.toMatchObject({status:403});
  expect((await read('cancel_operation',args)).status).toBe('cancelled');
  expect((await read('shorten_url',input)).status).toBe('cancelled');
  await expect(approve(op.operationId)).rejects.toMatchObject({status:409});
  await User.updateOne({_id:other.id},{$set:{role:'contributor'}});
  expect(await owner(other.id)).toBeNull();
});

test('feature switches, quotas and unavailable audit storage fail closed',async()=>{
  const {quota,origin}=require('../../services/mcp/access');
  process.env.MCP_ENABLED='false';
  try {
    expect(origin()).toBeNull();
    await expect(read('list_links')).rejects.toMatchObject({status:403});
  } finally { process.env.MCP_ENABLED='true'; }
  const bucket=randomUUID();
  expect(await quota(bucket,1)).toBe(true);
  expect(await quota(bucket,1)).toBe(false);
  process.env.MCP_DISABLED_TOOLS='list_links';
  try { await expect(read('list_links')).rejects.toMatchObject({status:403}); }
  finally { delete process.env.MCP_DISABLED_TOOLS; }
  const audit=jest.spyOn(Event,'create').mockRejectedValueOnce(new Error('offline'));
  try {
    const task=await change('create_task',{title:'Do not create'});
    expect(task.status).toBe('unconfirmed');
    expect(await require('../../model/task').exists({title:'Do not create'})).toBeNull();
  } finally { audit.mockRestore(); }
});

test('an interrupted response after persistence replays the receipt without repeating the effect',async()=>{
  const input={title:'One task, two requests',requestKey:randomUUID()};
  const original=Event.create.bind(Event);
  const audit=jest.spyOn(Event,'create').mockImplementation(async row=>{
    const persisted=await original(row);
    if(row.tool==='create_task' && row.outcome==='completed') throw new Error('Response interrupted');
    return persisted;
  });
  try {
    await expect(read('create_task',input)).rejects.toThrow('Response interrupted');
  } finally {audit.mockRestore();}
  const receipt=await read('create_task',input);
  expect(receipt.status).toBe('completed');
  expect(await require('../../model/task').countDocuments({creatorId:actor.id,title:input.title})).toBe(1);
  expect((await read('get_operation',{operationId:receipt.operationId})).result.id).toBe(receipt.result.id);
});

test('a worker outage never turns an interrupted write into an automatic retry',async()=>{
  const input={title:'Interrupted task',requestKey:randomUUID()};
  const {hash}=require('../../services/mcp/access');
  const normalized=catalog.get('create_task').input.parse({title:input.title});
  const operation=await Operation.create({owner:g.owner,grant:g.id,clientId:g.clientId,scope:'tasks:write',tool:'create_task',
    key:hash(input.requestKey),digest:hash(JSON.stringify({name:'create_task',input:normalized})),status:'running',expiresAt:after(300)});
  await Operation.updateOne({_id:operation.id},{$set:{updatedAt:after(-3600)}},{timestamps:false});
  const receipt=await read('create_task',input);
  expect(receipt.status).toBe('unconfirmed');
  expect(await require('../../model/task').countDocuments({creatorId:actor.id,title:input.title})).toBe(0);
});

test('expired or changed requests cannot execute',async()=>{
  for(const patch of [{reviewUntil:after(-30)},{input:{redirectUrl:'https://example.test/changed'}}]) {
    const op=await change('shorten_url',{redirectUrl:'https://example.test/approved'});
    await Operation.updateOne({_id:op.operationId},{$set:patch});
    await expect(approve(op.operationId)).rejects.toMatchObject({status:409});
  }
});

test('MCP CRM draft edits preserve fields, ownership, versions and financial boundaries',async()=>{
  const brand=await write('create_company',{companyName:'MCP Audio Studio',contactName:'Asha',category:'Audio',notes:'Relationship notes'});
  const contact=await write('create_contact',{name:'MCP Asha',companyId:brand.id,notes:'Warm introduction',website:'https://example.org/asha'});
  expect((await read('get_crm_record',{kind:'contact',recordId:contact.id})).consent.status).toBe('unknown');
  const deal=await write('create_deal',{dealName:'MCP Audio review',companyName:'MCP Audio Studio',brandId:brand.id,contactId:contact.id,deliverables:'One dedicated review',amount:60000,currency:'INR',priority:'high'});
  const current=await read('get_crm_record',{kind:'deal',recordId:deal.id});
  expect(current.deliverables).toBe('One dedicated review');
  const args={kind:'deal',recordId:deal.id,updatedAt:new Date(current.updatedAt).toISOString(),changes:{notes:'Updated private proposal',stage:'proposal_sent'},requestKey:randomUUID()};
  const changed=await read('update_crm_record',args);expect(changed.status).toBe('completed');
  expect((await read('update_crm_record',args)).operationId).toBe(changed.operationId);
  const afterEdit=await read('get_crm_record',{kind:'deal',recordId:deal.id});
  expect(afterEdit.notes).toBe('Updated private proposal');expect(afterEdit.deliverables).toBe('One dedicated review');
  expect((await change('update_crm_record',{...args,requestKey:randomUUID(),changes:{notes:'Stale'}})).status).toBe('failed');
  const scoped={...g.toObject(),scopes:['crm:read']};
  await expect(invoke(scoped,actor,'update_crm_record',{...args,requestKey:randomUUID()})).rejects.toMatchObject({status:403});
  expect(catalog.has('record_invoice_payment')).toBe(false);
});

test('revocation cancels pending changes and audit records contain no raw input',async()=>{
  const op=await change('shorten_url',{redirectUrl:'https://example.test/private-marker'});
  await revoke(g);
  await expect(read('list_links')).rejects.toMatchObject({status:403});
  await expect(approve(op.operationId)).rejects.toMatchObject({status:409});
  expect(await Operation.findById(op.operationId)).toMatchObject({status:'cancelled'});
  expect(JSON.stringify(await Event.find({}))).not.toContain('private-marker');
});
