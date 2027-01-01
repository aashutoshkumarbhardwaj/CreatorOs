const { catalog, allowed } = require('./catalog');
const { Grant, Operation } = require('../../model/mcp');
const { origin, live, record, quota, hash, after, owner } = require('./access');
const { z } = require('zod');
const fail = (status, message) => { throw Object.assign(new Error(message),{status}); };
const digest = data => hash(JSON.stringify(data));
const reviewUrl = id => origin()+'/integrations#review-'+id;
const statusTool = { name:'get_operation', description:'Check your own request. Approval happens only in the CreatorOS browser.',
  inputSchema:{type:'object',properties:{operationId:{type:'string'}},required:['operationId'],additionalProperties:false} };

const cancelTool = { name:'cancel_operation', description:'Withdraw a pending browser review for this connection. Cannot undo a completed change.',
  inputSchema:statusTool.inputSchema, annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true} };

async function review(tool, input, userId) {
  let data = input;
  const binding = {};
  if (['publish_smart_bio','unpublish_smart_bio'].includes(tool)) {
    const bio = await require('../smartBioService').owned(userId);
    if (!bio || bio.revision !== input.revision || (tool==='unpublish_smart_bio' && bio.publishingStatus!=='published')) fail(409,'Draft changed');
    data = { handle:bio.handle, revision:bio.revision, publishedRevision:bio.publishedRevision,
      ...(tool === 'publish_smart_bio' ? {draft:bio.draftContent} : {action:'Remove this profile from public view'}) };
  } else if (tool === 'publish_resource_page') {
    const page = await require('../../model/resourcePage').findOne({_id:input.pageId,userId});
    if (!page) fail(404,'Page missing');
    binding.draftVersion = page.draftVersion || 0;
    data = { slug:page.slug, ...require('../creatorPageService').pageSnapshot(page) };
  } else if (input.workflowId) {
    const rule = await require('../../model/dmTrigger').findOne({_id:input.workflowId,creatorId:userId}).lean();
    if (!rule) fail(404,'Missing workflow');
    const account = await require('../../model/dmConnectedAccount').findOne({_id:rule.accountId,ownerId:userId})
      .select('username status permissions loginMode tokenExpiryKnown tokenExpiresAt webhook.subscribed').lean();
    binding.workflowVersion = rule.updatedAt;
    data = {account,keywords:rule.keywords,keyword:rule.keyword,matchType:rule.matchType,response:rule.responseText,link:rule.responseUrl};
  } else if (tool === 'schedule_content') {
    data = { ...input,item:await require('../../model/contentOs').findOne({_id:input.itemId,userId,status:'ready',updatedAt:input.updatedAt})
      .select('title description platform updatedAt').lean() };
    if (!data.item) fail(409,'Content changed');
  } else if (tool === 'invite_to_meeting') {
    const slot = await require('./meetings').slot(userId,input);
    if (slot.price) fail(409,'Paid bookings require checkout');
    data = { ...input,slot };
    binding.slot = JSON.stringify(slot);
  } else if (tool === 'cancel_meeting') {
    data = { ...input,booking:await require('../../model/meetingBooking').findOne({_id:input.bookingId,userId,status:'scheduled',googleEventId:{$in:[null,'']}})
      .select('startTime endTime attendeeName attendeeEmail').lean() };
    if (!data.booking) fail(409,'Booking unavailable');
    binding.booking = data.booking;
  } else if (tool === 'update_link') {
    data = { ...input,current:await require('../../model/url').findOne({shortId:input.shortId,userId})
      .select('title redirectUrl archived expiresAt superLink').lean() };
    if (!data.current) fail(404,'Link missing');
    binding.expectedLink = { ...data.current, superLink: data.current.superLink === true ? true : { $ne:true } };
  }
  return {data,binding,snapshot:digest({data,binding})};
}
function receipt(op) {
  // A process may exit after a side effect but before persisting the final receipt.
  // Never re-execute a stale claim. Ask the creator to reconcile it first.
  if (op.status==='running' && op.updatedAt < after(-600)) {
    return {operationId:String(op._id),status:'unconfirmed',error:'Completion unknown. Verify the target in CreatorOS before retrying.'};
  }
  const state = op.status === 'pending' && op.reviewUntil <= new Date() ? 'expired' : op.status;
  return { operationId:String(op._id), status:state, ...(state==='pending'?{reviewUrl:reviewUrl(op.id),expiresAt:op.reviewUntil}:{}),
    result:op.receipt, error:op.error };
}
function safeError(err) {
  return ({400:'Invalid input',403:'Permission denied',404:'Resource unavailable',409:'Resource changed or unavailable. Reload and review again.',
    429:'Quota exceeded. Retry later.',503:'Service unavailable'})[err.status] || 'Action could not be confirmed. Check CreatorOS before retrying.';
}
async function run(op,g,tool,input,binding) {
  try {
    const current = await Grant.findOne({...live(),_id:g._id,owner:g.owner,clientId:g.clientId});
    const actor = current && await owner(current.owner,current.createdAt);
    if (!actor || !allowed(current,tool)) fail(403,'Permission denied');
    await record(g,tool.name,'started',op.digest);
    const result = await tool.run(input,actor,{ ...binding, grantId:g._id });
    const minimal = {};
    for (const k of ['id','_id','title','status','revision','templateId','draftVersion','shortId','shortUrl','publicUrl','publicPath','previewUrl','published','publishedRevision','scheduledAt','calendarOnly','timezone','updatedAt','duplicate','superLink','pageId','taskId','dealId','workflowId','changed','archived','important','read']) {
      if (result?.[k] !== undefined) minimal[k] = result[k];
    }
    op.receipt = minimal;
    op.status = 'completed';
  } catch (err) {
    op.error = safeError(err);
    op.status = err.status && err.status<500 ? 'failed':'unconfirmed';
  }
  op.input = undefined;
  await op.save();
  await record(g,tool.name,op.status,op.digest);
  return receipt(op);
}
async function invoke(g,actor,name,raw) {
  if (!origin() || String(g.owner)!==actor.id || !await Grant.exists({...live(),_id:g._id,owner:g.owner,clientId:g.clientId})) fail(403,'Connection unavailable');
  if (name===statusTool.name || name===cancelTool.name) {
    const parsed = z.object({operationId:z.string().regex(/^[a-f\d]{24}$/i)}).strict().safeParse(raw);
    if (!parsed.success) fail(400,'Invalid operation');
    const op = await Operation.findOne({_id:parsed.data.operationId,grant:g._id,owner:g.owner,expiresAt:{$gt:new Date()}});
    if (!op || !allowed(g,catalog.get(op.tool))) fail(404,'Missing operation');
    if (name===cancelTool.name && op.status==='pending' && op.reviewUntil>new Date()) {
      await record(g,op.tool,'cancellation_requested',op.digest);
      const cancelled = await Operation.findOneAndUpdate(
        {_id:op._id,grant:g._id,owner:g.owner,status:'pending',reviewUntil:{$gt:new Date()}},
        {$set:{status:'cancelled'},$unset:{input:1}},{new:true});
      if (!cancelled) fail(409,'Already decided');
      await record(g,op.tool,'cancelled',op.digest);
      return receipt(cancelled);
    }
    return receipt(op);
  }
  const tool = catalog.get(name);
  if (!allowed(g,tool)) {
    await record(g,tool ? name : 'unknown','denied');
    fail(403,'Permission denied');
  }
  const { requestKey,...args } = raw;
  const write = tool.mode!=='read';
  if (write ? typeof requestKey !== 'string' || !/^[a-zA-Z0-9_.:-]{8,100}$/.test(requestKey) : requestKey!==undefined) fail(400,'Request key');
  const checked = tool.input.safeParse(args);
  if (!checked.success) fail(400,'Invalid input');
  if (!await quota(g.owner+':'+name,tool.provider?5:write?15:60)) fail(429,'Rate limited');
  const input = checked.data;
  const signature = digest({name,input});
  if (!write) {
    await record(g,name,'reading',signature);
    try {
      const result = await tool.run(input,actor);
      if (!await Grant.exists({...live(),_id:g._id,owner:g.owner})) fail(403,'Connection revoked');
      await record(g,name,'completed',signature);
      return result;
    } catch (error) {
      await record(g,name,'failed',signature);
      throw error;
    }
  }
  const lookup = {grant:g._id,key:hash(requestKey)};
  const repeat = previous => {
    if (previous.digest!==signature) fail(409,'Request key conflict');
    return receipt(previous);
  };
  const previous = await Operation.findOne(lookup);
  if (previous) return repeat(previous);
  const pending = tool.mode==='review';
  const result = pending ? await review(name,input,g.owner) : null;
  let backup;
  if (tool.scope === 'bio:draft' && name!=='create_smart_bio') {
    const bio = await require('../smartBioService').owned(g.owner);
    if (!bio || bio.revision !== input.revision) fail(409,'Stale revision');
    backup = bio.draftContent;
  }
  if (tool.scope === 'pages:draft' && input.pageId) {
    const page = await require('../../model/resourcePage').findOne({_id:input.pageId,userId:g.owner});
    if (!page || (page.draftVersion || 0)!==input.draftVersion) fail(409,'Stale revision');
    backup = require('../creatorPageService').pageSnapshot(page);
  }
  let op;
  try {
    op = await Operation.create({...lookup,owner:g.owner,clientId:g.clientId,tool:name,scope:tool.scope,digest:signature,
      previous:backup,input:pending?input:undefined,snapshot:result?.snapshot,reviewUntil:pending?after(600):undefined,
      status:pending?'pending':'running',expiresAt:after(86400)});
  } catch (err) {
    if (err.code!==11000) throw err;
    return repeat(await Operation.findOne(lookup));
  }
  if (!pending) return run(op,g,tool,input,{});
  try {
    await record(g,name,'pending',signature);
    if (!await Grant.exists({...live(),_id:g._id,owner:g.owner})) fail(403,'Connection revoked');
  } catch (err) {
    await Operation.updateOne({_id:op._id,status:'pending'},{$set:{status:'cancelled'},$unset:{input:1}});
    throw err;
  }
  return receipt(op);
}

async function decision(userId,id,approve) {
  const op = await Operation.findOneAndUpdate({_id:id,owner:userId,status:'pending',reviewUntil:{$gt:new Date()}},
    {$set:{status:approve?'running':'rejected'},$unset:{input:1}},{new:false}).select('+input');
  if (!op) fail(409,'Already handled or expired');
  const g = await Grant.findOne({...live(),_id:op.grant,owner:userId,clientId:op.clientId});
  const tool = catalog.get(op.tool);
  if (!approve) {
    if (g) await record(g,op.tool,'rejected',op.digest);
    return;
  }
  let binding, input;
  try {
    if (!g || tool?.mode!=='review' || !allowed(g,tool)) fail(403,'Revoked');
    input = tool.input.parse(op.input);
    const current = await review(op.tool,input,userId);
    if (digest({name:op.tool,input})!==op.digest || current.snapshot!==op.snapshot) fail(409,'Changed');
    binding = current.binding;
    await record(g,op.tool,'approved',op.digest);
  } catch (err) {
    await Operation.updateOne({_id:id},{$set:{status:'failed',error:safeError(err)}});
    if (g) await record(g,op.tool,'stale',op.digest);
    fail(409,'Request changed. Request a new preview.');
  }
  op.status='running';
  return run(op,g,tool,input,binding);
}
module.exports = { statusTool, cancelTool, review, invoke, decision, safeError };
