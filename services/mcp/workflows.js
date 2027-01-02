const { z } = require('zod');
const mongoose = require('mongoose');
const Url = require('../../model/url');
const Page = require('../../model/resourcePage');
const Inbox = require('../../model/inboxMessage');
const Content = require('../../model/contentOs');
const Task = require('../../model/task');
const Meeting = require('../../model/meetingBooking');
const notices = require('../smartNotificationService');
const pages = require('../creatorPageService');
const { origin } = require('./access');
const id = z.string().regex(/^[a-f\d]{24}$/i);
const time = z.string().datetime({ offset:true });
const size = z.number().int().min(1).max(30).default(15);
const obj = shape => z.object(shape).strict();
const empty = obj({});
const text = z.string().trim().min(1).max(160);
const checked = row => {
  if (!row) throw Object.assign(new Error('Resource missing or changed.'), { status:409 });
  return row;
};
const changed = (model, query, update, fields) => model.findOneAndUpdate(query, { $set:update },
  { new:true,runValidators:true }).select(fields).lean().then(checked);
const list = (model, query, fields, limit) => model.find(query).select(fields).sort({ createdAt:-1 }).limit(limit).lean();

module.exports = add => {
  add('list_links','links:read','read','Find owned short links by name or keyword. Continue with the returned cursor.',
    obj({ limit:size, cursor:id.optional(), search:text.optional(), archivedOnly:z.boolean().optional() }),
    async (input,a) => {
      const rows = await Url.listForUser(a.id,{ ...input,limit:input.limit+1,publicFieldsOnly:true });
      const items = rows.slice(0,input.limit).map(l => ({ shortId:l.shortId,title:l.title,
        shortUrl:origin()+'/u/'+encodeURIComponent(l.shortId),expiresAt:l.expiresAt,archived:l.archived,superLink:l.superLink === true }));
      return { items,nextCursor:rows.length>input.limit ? String(rows[input.limit-1]._id) : null };
    });
  add('shorten_url','links:write','review','Create a public short URL with optional tracking, expiry and custom alias.',
    obj({ redirectUrl:z.string().url().max(2048).regex(/^https?:\/\//i),customSlug:text.optional(),title:text.optional(),
      utmSource:text.optional(),utmMedium:text.optional(),utmCampaign:text.optional(),expiresAt:time.optional(),superLink:z.boolean().optional() }),
    async (input,a) => {
      const {link,duplicate} = await require('../../controller/url').createShortLinkForUser({input,actor:a,origin:origin()});
      return { shortId:link.shortId,shortUrl:link.shortUrl,superLink:link.superLink,duplicate:!!duplicate };
    });
  add('update_link','links:write','review','Change the destination, title, expiration or archive state of an owned link.',
    obj({ shortId:text,redirectUrl:z.string().url().max(2048).optional(),title:text.optional(),archived:z.boolean().optional(),expiresAt:time.nullable().optional(),superLink:z.boolean().optional() }),
    async ({shortId,...changes},a,binding) => {
      if (changes.redirectUrl) {
        if (!require('../../utils/validators').isValidUrl(changes.redirectUrl)) throw Object.assign(new Error(),{status:400});
        await require('../../utils/ssrf').assertSafePublicHttpUrl(changes.redirectUrl);
      }
      if (changes.expiresAt !== undefined) changes.securitySettingsVersion = 1;
      if (!Object.keys(changes).length || (changes.expiresAt && new Date(changes.expiresAt)<=new Date())) throw Object.assign(new Error(),{status:400});
      return changed(Url,{userId:a.id,shortId,...binding.expectedLink},changes,'shortId title archived expiresAt superLink');
    },{ requires:['links:read'] });
  add('rank_links','analytics:read','read','Top links by recorded visit timestamps in a period of up to 90 days. End is exclusive.',
    obj({ start:time,end:time,limit:size }),async ({start,end,limit},a) => {
      const from = new Date(start), to = new Date(end);
      if (to<=from || to-from>90*86400000) throw Object.assign(new Error(),{status:400});
      const items = await Url.aggregate([
        { $match:{userId:new mongoose.Types.ObjectId(a.id),archived:{$ne:true},'visitHistory.timestamp':{$gte:from,$lt:to}} },
        { $project:{shortId:1,_id:0,clicks:{$size:{$filter:{input:'$visitHistory',as:'v',
          cond:{$and:[{$gte:['$$v.timestamp',from]},{$lt:['$$v.timestamp',to]}]}}}}} },
        { $match:{clicks:{$gt:0}} },{$sort:{clicks:-1,shortId:1}},{$limit:limit}
      ]).option({maxTimeMS:3000});
      return {start,end,items,source:'Retained CreatorOS visit events only. Totals may exceed retained history.'};
    });
  add('create_smart_bio','bio:draft','write','Claim a username and create a private Sky Ticket profile with saved social icons. Optionally choose a template ID from list_templates or describe the background; exact ID takes priority. Never publishes.',obj({username:text,templateId:z.enum(require('../../public/js/bio-registry').templates.map(template=>template.id)).optional(),backgroundDescription:z.string().trim().min(1).max(500).optional()}),
    async ({username,...design},a)=>{
      const profile = await require('../smartBioService').create(a.id,username,undefined,design);
      return {id:String(profile._id),revision:profile.revision,templateId:profile.draftContent.templateId,previewUrl:origin()+'/bio/preview?page='+profile._id,published:false};
    },{requires:['bio:read']});
  add('unpublish_smart_bio','bio:publish_request','review','Remove an existing profile from public view without deleting it.',
    obj({revision:z.number().int().nonnegative()}),async ({revision},a)=>{
      const profile = await require('../smartBioService').mutate(a.id,revision,{publishingStatus:'unpublished'});
      return {revision:profile.revision,status:profile.publishingStatus,published:false};
    },{requires:['bio:read']});
  add('list_templates','bio:read','read','List Smart Bio and Creator Pages design IDs, colors and background descriptions. Use these IDs to create or change a bio template.',empty,
    () => require('../../public/js/bio-registry').templates.map(({id,name,category,description,background})=>({id,name,category,description,background,default:id===require('../../public/js/bio-registry').defaultTemplateId})));
  add('get_resource_page','pages:read','read','Read a private draft and its version.',obj({ pageId:id }),
    async ({pageId},a) => {
      const page = checked(await Page.findOne({_id:pageId,userId:a.id}));
      return { ...pages.pageSnapshot(page),draftVersion:page.draftVersion || 0 };
    });
  add('edit_page_block','pages:draft','write','Replace one top-level Tiptap block by zero-based index at a specific draft version.',
    obj({pageId:id,draftVersion:z.number().int().nonnegative(),index:z.number().int().nonnegative(),block:z.record(z.unknown())}),
    async ({pageId,draftVersion,index,block},a)=>{
      const page = checked(await Page.findOne({_id:pageId,userId:a.id}));
      const content = page.content;
      if (!content.content[index]) throw Object.assign(new Error(),{status:400});
      content.content[index] = block;
      const saved = checked(await pages.saveDraft(a.id,pageId,{draftVersion,content}));
      return {id:pageId,draftVersion:saved.draftVersion,previewUrl:origin()+'/services/creator-pages/pages/'+pageId+'/edit'};
    },{requires:['pages:read']});
  add('edit_resource_page','pages:draft','write','Edit a private page by version. Content is a Tiptap document.',
    obj({ pageId:id,draftVersion:z.number().int().nonnegative(),title:text.optional(),description:z.string().max(300).optional(),
      templateId:text.optional(),content:z.object({type:z.literal('doc'),content:z.array(z.record(z.unknown())).max(500)}).strict().optional() }),
    async ({pageId,...patch},a) => {
      const p = checked(await pages.saveDraft(a.id,pageId,patch));
      return {id:pageId,draftVersion:p.draftVersion,previewUrl:origin()+'/services/creator-pages/pages/'+pageId+'/edit'};
    },{requires:['pages:read']});
  async function previous(operationId, scope, owner, grant) {
    return checked(await require('../../model/mcp').Operation.findOne({
      _id:operationId, grant, owner, scope, status:'completed', previous:{$exists:true}, expiresAt:{$gt:new Date()}
    }).select('+previous'));
  }
  add('restore_bio_draft','bio:draft','write','Undo a draft edit by operation ID within 24 hours. The public profile stays unchanged.',
    obj({operationId:id,revision:z.number().int().nonnegative()}),async ({operationId,revision},a,b)=>{
      const backup = await previous(operationId,'bio:draft',a.id,b.grantId);
      const restored = await require('../smartBioService').mutate(a.id,revision,{draftContent:backup.previous});
      return {revision:restored.revision,previewUrl:origin()+'/bio/preview',published:false};
    },{requires:['bio:read']});
  add('restore_page_draft','pages:draft','write','Restore the draft before a specific page edit within 24 hours.',
    obj({operationId:id,pageId:id,draftVersion:z.number().int().nonnegative()}),async ({operationId,pageId,draftVersion},a,b)=>{
      const backup = await previous(operationId,'pages:draft',a.id,b.grantId);
      if (backup.receipt.id!==pageId) throw Object.assign(new Error(),{status:409});
      const page = checked(await pages.saveDraft(a.id,pageId,{...backup.previous,draftVersion}));
      return {id:pageId,draftVersion:page.draftVersion,published:false};
    },{requires:['pages:read']});
  add('attach_page_file','pages:draft','write','Add an already public Vault file link to a private page draft. Private files cannot be shared this way.',
    obj({fileId:id,pageId:id,draftVersion:z.number().int().nonnegative()}),async ({fileId,pageId,draftVersion},a)=>{
      const file = checked(await require('../../model/vaultFile').findOne({_id:fileId,userId:a.id,visibility:'public',shareToken:{$type:'string'}}));
      const page = checked(await Page.findOne({_id:pageId,userId:a.id}));
      const content = page.content;
      if (content.content.length>=500) throw Object.assign(new Error(),{status:400});
      const href = origin()+'/resources/files/'+encodeURIComponent(file.shareToken);
      content.content.push({type:'paragraph',content:[{type:'text',text:file.originalName,marks:[{type:'link',attrs:{href}}]}]});
      const saved = checked(await pages.saveDraft(a.id,pageId,{draftVersion,content}));
      return {id:pageId,draftVersion:saved.draftVersion,published:false};
    },{requires:['pages:read','files:read']});
  add('list_files','files:read','read','List Vault metadata. Uploads and sharing are controlled in CreatorOS.',obj({ limit:size }),
    async ({limit},a) => ({ uploadPage:origin()+'/file-upload',
      files:await list(require('../../model/vaultFile'),{userId:a.id},'originalName mimetype size visibility',limit) }));
  add('get_deal','crm:read','read','Read notes, deliverables and contract status. File URLs are excluded.',
    obj({dealId:id}),async ({dealId},a)=>checked(await require('../../model/crmDeal').findOne({_id:dealId,creatorId:a.id})
      .select('dealName stage notes deliverables contracts.title contracts.status contracts.signedDate updatedAt').lean()));
  add('edit_deal_notes','crm:write','write','Replace deal notes and deliverables using the last update timestamp.',
    obj({dealId:id,updatedAt:time,notes:z.string().max(4000),deliverables:z.string().max(4000)}),
    ({dealId,updatedAt,...patch},a)=>changed(require('../../model/crmDeal'),{creatorId:a.id,_id:dealId,updatedAt},patch,'updatedAt'),
    {requires:['crm:read']});
  add('get_media_kit','crm:read','read','View your saved media kit and package prices.',empty,
    (_,a)=>require('../../model/crmMediaKit').findOne({creatorId:a.id}).select('displayName bio stats packages updatedAt').lean(),
    {requires:['finance:read']});
  add('list_invoices','finance:read','read','View recorded invoices and payments. Amounts due are separate from collected payments.',
    obj({limit:size}),({limit},a)=>list(require('../../model/crmInvoice'),{creatorId:a.id},
      'invoiceName invoiceNumber amount amountPaid payments.amount payments.recordedAt currency status dueDate',limit));
  add('list_deals','crm:read','read','List recent CRM deal names, stages and next steps.',obj({ limit:size }),
    ({limit},a) => list(require('../../model/crmDeal'),{creatorId:a.id},'dealName stage updatedAt',limit));
  add('list_companies','crm:read','read','List owned CRM brands.',obj({limit:size}),
    ({limit},a) => list(require('../../model/crmBrand'),{creatorId:a.id},'companyName category website',limit));
  add('create_task','tasks:write','write','Create a private task.',obj({title:text,dueDate:time.optional()}),
    async (input,a) => {
      const task = await Task.create({creatorId:a.id,...input});
      return {id:String(task._id),status:task.status};
    });
  add('update_task','tasks:write','write','Update an owned, unarchived task.',
    obj({taskId:id,status:z.enum(['todo','in_progress','review','completed']),dueDate:time.optional()}),
    async ({taskId,...patch},a) => {
      const task = await changed(Task,{creatorId:a.id,_id:taskId,isArchived:{$ne:true}},patch,'status dueDate');

      return task;
    },{requires:['tasks:read']});
  add('list_content','content:read','read','Read content drafts and calendar dates in UTC.',obj({limit:size}),
    ({limit},a)=>list(Content,{userId:a.id},'title description platform type status scheduledAt updatedAt',limit));
  add('edit_content','content:write','write','Update an unscheduled draft at its current modification time.',
    obj({itemId:id,updatedAt:time,title:text,description:z.string().max(5000).optional(),status:z.enum(['idea','scripting','filming','editing','ready'])}),
    ({itemId,updatedAt,...patch},a)=>changed(Content,{_id:itemId,userId:a.id,updatedAt,status:{$nin:['scheduled','published']}},patch,'status updatedAt'),
    {requires:['content:read']});
  add('schedule_content','content:write','review','Place a ready item on the calendar without publishing. Supply an ISO time with offset and a display time zone.',
    obj({itemId:id,updatedAt:time,scheduledAt:time,timezone:text.default('UTC')}),async ({itemId,updatedAt,scheduledAt,timezone},a)=>{
      try { new Intl.DateTimeFormat('en',{timeZone:timezone}); } catch { throw Object.assign(new Error(),{status:400}); }
      if (new Date(scheduledAt)<=new Date()) throw Object.assign(new Error(),{status:400});
      const query = {_id:itemId,userId:a.id,status:'ready',updatedAt,platform:{$in:['instagram','youtube','twitter','tiktok','general']}};
      const item = checked(await Content.findOne(query));
      const Calendar = require('../../model/scheduledContent');
      const filter = {userId:a.id,platform:item.platform,status:'scheduled',scheduledAt};
      if (await Content.exists(filter) || await Calendar.exists(filter)) throw Object.assign(new Error(),{status:409});
      const scheduled = checked(await Content.findOneAndUpdate(query,{$set:{scheduledAt,status:'scheduled'}},{new:true}));
      try {
        checked(await require('../contentOsScheduler').syncScheduledContent({userId:a.id,item:scheduled,previousItem:item,calendarOnly:true,timezone}));
      } catch (err) {
        await Content.updateOne({_id:itemId,userId:a.id,status:'scheduled',updatedAt:scheduled.updatedAt},{$set:{status:'ready',scheduledAt:item.scheduledAt || null}});
        if (err.code===11000) throw Object.assign(new Error(),{status:409});
        throw err;
      }
      return {id:itemId,status:'scheduled',scheduledAt,calendarOnly:true,timezone,published:false};
    },{requires:['content:read']});
  add('list_messages','inbox:read','read','Read saved Inbox messages. No live provider fetch.',
    obj({limit:size,search:text.optional(),important:z.boolean().optional(),archived:z.boolean().default(false),unread:z.boolean().optional(),channel:z.enum(['Email','Instagram','SMS','X']).optional()}),
    async ({limit,archived,unread,channel,search,important},a)=>{
      const query = {userId:a.id,archived,$and:[{$or:[{expiresAt:{$exists:false}},{expiresAt:{$gt:new Date()}}]}]};
      if (channel) query.channel = channel;
      if (unread!==undefined) query.read = !unread;
      if (important!==undefined) query.important = important;
      if (search) {
        const match = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i');
        query.$or = [{sender:match},{subject:match},{body:match}];
      }
      const rows = await list(Inbox,query,'sender subject channel body +encryptedBody read important archived createdAt direction source deliveryStatus threadId',limit).maxTimeMS(3000);
      return rows.map(row => { const {encryptedBody,...publicRow}=row; return {...publicRow,body:encryptedBody ? require('../instagramInbox').textOf(row) : row.body}; });
    });
  add('update_message','inbox:write','write','Set read, important or archived status on one saved message.',
    obj({messageId:id,field:z.enum(['read','important','archived']),value:z.boolean()}),
    ({messageId,field,value},a)=>changed(Inbox,{userId:a.id,_id:messageId},{[field]:value},'read important archived'),{requires:['inbox:read']});
  add('list_meetings','meetings:read','read','Read availability rules and upcoming busy times without attendee details.',obj({limit:size}),
    async ({limit},a)=>({
      rules:await list(require('../../model/eventType'),{userId:a.id,isActive:true},'title duration availability bufferBefore bufferAfter',limit),
      bookings:await Meeting.find({userId:a.id,endTime:{$gt:new Date()},status:{$in:['pending_sync','scheduled']}})
        .select('startTime endTime timeZone status eventTypeId').sort({startTime:1}).limit(limit).lean()
    }));
  add('check_meeting_slot','meetings:read','read','Check a proposed time against work hours and local calendar conflicts.',
    obj({eventTypeId:id,startTime:time}), (input,a)=>require('./meetings').slot(a.id,input));
  add('invite_to_meeting','meetings:write','review','Invite an attendee to a free event via a connected Google Calendar.',
    obj({eventTypeId:id,startTime:time,attendeeName:text,attendeeEmail:z.string().email().max(254)}),
    require('./meetings').invite,{requires:['meetings:read']});
  add('cancel_meeting','meetings:write','review','Cancel a local meeting. Calendar-linked changes must use CreatorOS.',
    obj({bookingId:id,reason:text}),({bookingId,reason},a,binding)=>changed(Meeting,
      {...binding.booking,_id:bookingId,userId:a.id,status:'scheduled',googleEventId:{$in:[null,'']}},{status:'cancelled',cancelReason:reason},'status'),
    {requires:['meetings:read']});
  add('list_notifications','notifications:read','read','List notifications and current quiet hours.',obj({limit:size}),
    async ({limit},a)=>({items:await list(require('../../model/notification'),{userId:a.id},'title category status createdAt',limit),
      preferences:await require('../../model/notificationPreference').findOne({userId:a.id}).select('quietHours').lean()}));
  add('read_notification','notifications:write','write','Mark one notification as read.',obj({notificationId:id}),
    async ({notificationId},a)=>({status:checked(await notices.markAsRead(a.id,notificationId)).status}),{requires:['notifications:read']});
  const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
  add('set_quiet_hours','notifications:write','write','Set notification quiet hours using a named time zone.',
    obj({enabled:z.boolean(),startTime:clock,endTime:clock,timezone:text}),async (quietHours,a)=>{
      try { new Intl.DateTimeFormat('en',{timeZone:quietHours.timezone}); } catch { throw Object.assign(new Error(),{status:400}); }
      return (await notices.updatePreferences(a.id,{quietHours})).quietHours;
    },{requires:['notifications:read']});
};
