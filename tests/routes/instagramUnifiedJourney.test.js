const express=require('express'),request=require('supertest'),mongoose=require('mongoose'),crypto=require('crypto');
const Account=require('../../model/dmConnectedAccount'),Thread=require('../../model/instagramThread'),Message=require('../../model/inboxMessage'),Suppressed=require('../../model/dmSuppressedContact');
const Requests=require('../../model/instagramDeletionRequest');
const inbox=require('../../services/instagramInbox'),lifecycle=require('../../services/instagramLifecycle'),provider=require('../../services/instagramLoginProvider'),queue=require('../../services/dmQueueService');
const {encryptToken}=require('../../utils/dmTokenCrypto');
const original={...process.env};let owner,other,account,thread,app;
function signed(subject,overrides={}){const payload=Buffer.from(JSON.stringify({algorithm:'HMAC-SHA256',user_id:subject,issued_at:Math.floor(Date.now()/1000),...overrides})).toString('base64url');return crypto.createHmac('sha256',process.env.INSTAGRAM_APP_SECRET).update(payload).digest('base64url')+'.'+payload;}
function post(path,data){return request(app).post(path).set('Cookie','_csrf=test-csrf').set('x-csrf-token','test-csrf').send(data);}
beforeEach(async()=>{
 Object.assign(process.env,{DM_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,8).toString('base64'),INSTAGRAM_APP_SECRET:'fixture-app-secret',INSTAGRAM_APP_REVIEW_APPROVED:'true',SITE_URL:'https://creatorstool.in'});
 owner=new mongoose.Types.ObjectId();other=new mongoose.Types.ObjectId();
 await Promise.all([Account,Thread,Message,Suppressed,Requests,require('../../model/dmDelivery')].map(m=>m.deleteMany({})));
 account=await Account.create({ownerId:owner,providerUserId:'333',appScopedUserId:'111',username:'testcreator',accountType:'Professional',loginMode:'unified',tokenExpiryKnown:true,tokenExpiresAt:null,tokenIssuedAt:new Date(),accessTokenCiphertext:encryptToken('fixture-system-user-token'),permissions:['instagram_basic','instagram_manage_messages','instagram_manage_comments'],webhook:{subscribed:true,subscribedFields:['messages','comments','messaging_seen']}});
 thread=await inbox.recordIncoming(account,{senderId:'777',message:'Hi',messageId:'incoming-1',eventId:'evt-1',timestamp:Date.now()});
 app=express();app.use(express.json());app.use(express.urlencoded({extended:false}));app.use(require('cookie-parser')());
 app.post('/deauthorize',lifecycle.deauthorize);app.post('/deletion',lifecycle.requestDeletion);app.get('/status/:code',lifecycle.deletionStatus);
 app.use(require('../../middleware/csrf').verifyCsrf);app.use((req,res,next)=>{req.user={id:String(owner),role:'user'};next();});app.use('/inbox/instagram',require('../../routes/instagramInbox'));
 app.use((err,req,res,next)=>res.status(err.status||500).json({message:err.message}));
 jest.spyOn(queue.dmQueue,'add').mockResolvedValue({id:'queued'});
});
afterEach(()=>{jest.restoreAllMocks();process.env={...original};});
test('inbound text including short STOP is encrypted, idempotent and ordered by event time',async()=>{
 await inbox.recordIncoming(account,{senderId:'777',message:'STOP',eventId:'evt-1',timestamp:Date.now()-10000});
 expect(await Message.countDocuments({accountId:account._id})).toBe(1);
 const stored=await Message.findOne({accountId:account._id}).select('+encryptedBody').lean();expect(stored.body).toBeUndefined();expect(stored.encryptedBody).not.toContain('Hi');expect(inbox.textOf(stored)).toBe('Hi');
 const response=await request(app).get('/inbox/instagram/threads/'+thread.id);expect(response.status).toBe(200);expect(response.body.messages[0].text).toBe('Hi');expect(JSON.stringify(response.body)).not.toContain('v1.');
});
test('thread history and mutations never reveal another creator account',async()=>{
 owner=other;expect((await request(app).get('/inbox/instagram/threads/'+thread.id)).status).toBe(404);
 expect((await post('/inbox/instagram/threads/'+thread.id+'/reply-preview',{text:'Hello'})).status).toBe(409);
 expect((await request(app).patch('/inbox/instagram/threads/'+thread.id).set('Cookie','_csrf=test-csrf').set('x-csrf-token','test-csrf').send({handedOff:true})).status).toBe(404);
 expect((await request(app).get('/inbox/instagram/threads')).body.items).toHaveLength(0);
});
test('manual replies require CSRF, exact one-use review and API acceptance is distinct from read',async()=>{
 const preview=await post('/inbox/instagram/threads/'+thread.id+'/reply-preview',{text:'Your guide'});expect(preview.status).toBe(200);
 expect((await request(app).post('/inbox/instagram/threads/'+thread.id+'/reply').send({approve:true,nonce:preview.body.nonce})).status).toBe(403);
 expect((await post('/inbox/instagram/threads/'+thread.id+'/reply',{approve:false,nonce:preview.body.nonce})).status).toBe(422);
 expect((await post('/inbox/instagram/threads/'+thread.id+'/reply',{approve:true,nonce:preview.body.nonce})).status).toBe(202);
 const send=jest.spyOn(provider.unified,'sendMessage').mockResolvedValue({message_id:'meta-out-1'});
 const data={threadId:thread.id,ownerId:String(owner),nonce:preview.body.nonce,eventId:'manual-'+preview.body.nonce};
 await Promise.all([inbox.sendManual(data),inbox.sendManual(data)]);expect(send).toHaveBeenCalledTimes(1);
 const accepted=await Message.findOne({direction:'outgoing'});expect(accepted.deliveryStatus).toBe('accepted');
 await inbox.processStatus({accountId:'333',senderId:'777',kind:'seen',messageId:'meta-out-1',watermark:Date.now()+1000});
 expect((await Message.findById(accepted.id)).deliveryStatus).toBe('read');
});
test('STOP or disconnect arriving during quota await withdraws a manual send',async()=>{
 const preview=await inbox.previewReply(owner,thread.id,'Hello again');await inbox.queueApprovedReply(owner,thread.id,preview.nonce);
 jest.spyOn(queue,'enforcePerAccountRateLimit').mockImplementation(async()=>{await Suppressed.create({ownerId:owner,accountId:account._id,recipientId:'777',reason:'user_opt_out'});});
 const send=jest.spyOn(provider.unified,'sendMessage').mockResolvedValue({message_id:'must-not-send'});
 const result=await inbox.sendManual({threadId:thread.id,ownerId:String(owner),nonce:preview.nonce,eventId:'withdrawn'});expect(result.skipped).toBe(true);expect(send).not.toHaveBeenCalled();
});
test('expired windows and superseded previews cannot dispatch manual replies',async()=>{
 const first=await inbox.previewReply(owner,thread.id,'First reply');const second=await inbox.previewReply(owner,thread.id,'Second reply');
 await expect(inbox.queueApprovedReply(owner,thread.id,first.nonce)).rejects.toMatchObject({status:409});
 await Thread.updateOne({_id:thread._id},{$set:{lastInboundAt:new Date(Date.now()-86400001)}});
 await expect(inbox.previewReply(owner,thread.id,'Late reply')).rejects.toMatchObject({status:409});
 const send=jest.spyOn(provider.unified,'sendMessage');expect((await inbox.sendManual({threadId:thread.id,ownerId:String(owner),nonce:second.nonce,eventId:'late'})).skipped).toBe(true);expect(send).not.toHaveBeenCalled();
});
test('signed lifecycle requests reject tampering, stale signatures and wrong algorithm',async()=>{
 expect(lifecycle.verifySignedRequest(signed('111'))).toMatchObject({user_id:'111'});
 for(const value of [signed('111')+'x',signed('111',{algorithm:'none'}),signed('111',{issued_at:1}),'junk'])expect(lifecycle.verifySignedRequest(value)).toBeNull();
 expect((await post('/deauthorize',{signed_request:'junk'})).status).toBe(403);
 const response=await request(app).post('/deauthorize').send({signed_request:signed('111')});expect(response.status).toBe(200);
 expect((await Account.findById(account.id).select('+accessTokenCiphertext')).accessTokenCiphertext).toBeUndefined();
});
test('data deletion callback queues durable work, removes scoped content/threads and preserves other owners',async()=>{
 const foreign=await Message.create({userId:other,channel:'Email',sender:'Unrelated',body:'Keep this'});
 const response=await request(app).post('/deletion').send({signed_request:signed('111')});expect(response.status).toBe(200);expect(response.body.url).toContain('https://creatorstool.in/data-deletion/status/');
 const row=await Requests.findOne({});await lifecycle.processDeletion({requestId:row.id});
 expect(await Thread.countDocuments({accountId:account._id})).toBe(0);expect(await Message.countDocuments({accountId:account._id})).toBe(0);expect(await Message.findById(foreign.id)).not.toBeNull();
 const status=await request(app).get('/status/'+response.body.confirmation_code);expect(status.text).toContain('completed');expect(status.text).not.toContain('111');
 expect((await Account.findById(account.id)).providerUserId).toMatch(/^deleted-/);
});
test('deletion never acknowledges success when durable queue enqueue fails',async()=>{
 queue.dmQueue.add.mockRejectedValue(Object.assign(new Error('Queue unavailable'),{status:503}));
 expect((await request(app).post('/deletion').send({signed_request:signed('111')})).status).toBe(503);
 expect((await Requests.findOne({})).status).toBe('pending');
});
test('deletion locks reconnect and waits for active manual jobs before removing history',async()=>{
 const response=await request(app).post('/deletion').send({signed_request:signed('111')});expect(response.status).toBe(200);const row=await Requests.findOne({});
 const previousJobs=queue.dmQueue.getJobs,previousCounts=queue.dmQueue.getJobCounts;
 const job={data:{threadId:thread.id},isActive:jest.fn().mockResolvedValue(true),remove:jest.fn()};
 queue.dmQueue.getJobs=jest.fn().mockResolvedValue([job]);queue.dmQueue.getJobCounts=jest.fn().mockResolvedValue({active:1});
 try{
  await expect(lifecycle.processDeletion({requestId:row.id})).rejects.toMatchObject({code:'DELETION_WAITING_FOR_JOB'});
  expect(await Thread.findById(thread.id)).not.toBeNull();expect((await Requests.findById(row.id)).status).toBe('pending');
  const accounts=require('../../services/instagramAccountService');
  jest.spyOn(provider.unified,'exchangeAuthorizationCode').mockResolvedValue({access_token:'new-system-user-token'});
  jest.spyOn(provider.unified,'inspectToken').mockResolvedValue({scopes:['instagram_basic','instagram_manage_messages'],expiresAt:null});
  jest.spyOn(provider.unified,'discoverAccounts').mockResolvedValue({identity:{id:'222',client_business_id:'444'},accounts:[{id:'333',username:'reconnected'}]});
  await expect(accounts.completeUnifiedOAuth(owner,'code')).rejects.toMatchObject({code:'INSTAGRAM_DELETION_IN_PROGRESS'});
  expect((await Account.findById(account.id)).appScopedUserId).toBe('111');
  job.isActive.mockResolvedValue(false);await lifecycle.processDeletion({requestId:row.id});expect(job.remove).toHaveBeenCalledTimes(1);expect(await Thread.findById(thread.id)).toBeNull();expect((await Requests.findById(row.id)).status).toBe('completed');
 }finally{if(previousJobs)queue.dmQueue.getJobs=previousJobs;else delete queue.dmQueue.getJobs;if(previousCounts)queue.dmQueue.getJobCounts=previousCounts;else delete queue.dmQueue.getJobCounts;}
});
test('a subject replaced between lifecycle lookup and pause is not disconnected or claimed',async()=>{
 const originalUpdate=Account.findOneAndUpdate.bind(Account);let swapped=false;
 jest.spyOn(Account,'findOneAndUpdate').mockImplementation((filter,update,options)=>{
  if(filter.appScopedUserId==='111'&&!swapped){swapped=true;return {select:async()=>{await Account.updateOne({_id:account.id},{$set:{appScopedUserId:'222'}});return originalUpdate(filter,update,options);}};}
  return originalUpdate(filter,update,options);
 });
 expect(await lifecycle.pauseAccounts('111')).toHaveLength(0);const saved=await Account.findById(account.id).select('+accessTokenCiphertext');expect(saved.appScopedUserId).toBe('222');expect(saved.status).toBe('connected');expect(saved.accessTokenCiphertext).toBeDefined();
});
test('case-insensitive emoji and schedule gates match only eligible incoming events',()=>{
 const studio=require('../../services/dmStudio');const now=Date.now();const rule={activatedAt:new Date(now-1000),keyword:'🎉',keywords:['guide'],matchType:'contains',studio:{startsAt:new Date(now-1000),endsAt:new Date(now+1000)}};
 expect(studio.matches(rule,'send 🎉 please',now)).toBe(true);expect(studio.matches(rule,'guide',now-2000)).toBe(false);
 rule.studio.endsAt=new Date(now-1);expect(studio.matches(rule,'guide',now)).toBe(false);
});

test('early MID read receipt survives pending send and cannot be downgraded by later settlement',async()=>{
 await inbox.prepareOutgoing(account,'777','early-receipt','Reply body');
 await inbox.processStatus({accountId:'333',senderId:'777',kind:'seen',messageId:'early-mid',watermark:Date.now()});
 await inbox.settle(account,'early-receipt','accepted','early-mid');expect((await Message.findOne({eventKey:'out:early-receipt'})).deliveryStatus).toBe('read');
 await inbox.settle(account,'early-receipt','accepted','early-mid');expect((await Message.findOne({eventKey:'out:early-receipt'})).deliveryStatus).toBe('read');
 expect((await inbox.processStatus({accountId:'333',senderId:'777',kind:'seen',watermark:Date.now()})).skipped).toBe(true);
});
test('pre-dispatch storage failure releases a manual reservation without contacting Meta',async()=>{
 const preview=await inbox.previewReply(owner,thread.id,'Hello again');await inbox.queueApprovedReply(owner,thread.id,preview.nonce);
 jest.spyOn(Message,'updateOne').mockRejectedValueOnce(new Error('Synthetic storage unavailable'));
 const send=jest.spyOn(provider.unified,'sendMessage');await expect(inbox.sendManual({threadId:thread.id,ownerId:String(owner),nonce:preview.nonce,eventId:'storage-failure'})).rejects.toThrow('Synthetic storage');expect(send).not.toHaveBeenCalled();expect(await require('../../model/dmDelivery').countDocuments({creatorId:account._id,eventId:'storage-failure'})).toBe(0);
});
test('deauthorization of a staged subject removes only that candidate and preserves live legacy data',async()=>{
 await Account.updateOne({_id:account._id},{$set:{loginMode:'legacy',appScopedUserId:'999',pendingAuthorization:{appScopedUserId:'111',ciphertext:encryptToken('staged-system-token'),stagedAt:new Date()}}});
 await lifecycle.pauseAccounts('111');const saved=await Account.findById(account.id).select('+accessTokenCiphertext +pendingAuthorization.ciphertext');expect(saved.status).toBe('connected');expect(saved.accessTokenCiphertext).toBeDefined();expect(saved.pendingAuthorization?.ciphertext).toBeUndefined();expect(await Thread.findById(thread.id)).not.toBeNull();
});
test('MCP inbox read returns only owner-authorized plaintext, never stored ciphertext',async()=>{
 const tools={};require('../../services/mcp/workflows')((name,scope,risk,description,schema,handler)=>{tools[name]={scope,schema,handler};});
 expect(tools.list_messages.scope).toBe('inbox:read');const input=tools.list_messages.schema.parse({limit:15});
 const rows=await tools.list_messages.handler(input,{id:String(owner)});expect(rows.some(r=>r.body==='Hi')).toBe(true);expect(JSON.stringify(rows)).not.toContain('encryptedBody');expect(await tools.list_messages.handler(input,{id:String(other)})).toHaveLength(0);
});
