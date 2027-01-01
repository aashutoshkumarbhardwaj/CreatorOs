// Isolated Meta simulator. Imported only by the opt-in disposable browser fixture.
const {spawn}=require('child_process');const net=require('net');const fs=require('fs/promises');const os=require('os');const path=require('path');
function configureProvider(){
 const originalFetch=global.fetch;
 global.fetch=async(input,options={})=>{
  const url=new URL(String(input));if(!['graph.facebook.com','graph.instagram.com','api.instagram.com'].includes(url.hostname))return originalFetch(input,options);
  if(url.hostname!=='graph.facebook.com')throw new Error('Unified fixture rejected an incompatible API host');
  const resource=url.pathname.replace(/^\/v\d+\.0\//,'');let body;
  if(resource==='oauth/access_token')body={access_token:'isolated-system-user-token'};
  else if(resource==='debug_token')body={data:{is_valid:true,app_id:'12345',type:'SYSTEM_USER',expires_at:0,scopes:['instagram_basic','instagram_manage_messages','instagram_manage_comments']}};
  else if(resource==='me')body={id:'111',client_business_id:'222'};
  else if(resource==='me/assigned_instagram_accounts')body={data:[{id:'333',username:'unified.studio'}]};
  else if(resource==='333/subscribed_apps')body={success:true};
  else if(resource==='333')body={id:'333',username:'unified.studio'};
  else if(resource==='333/media')body={data:[{id:'888',caption:'Fixture studio guide',media_product_type:'REELS',media_type:'VIDEO',timestamp:new Date().toISOString(),permalink:'https://instagram.com/reel/fixture',thumbnail_url:'https://test.cdninstagram.com/fixture.jpg'}]};
  else if(resource==='888')body={id:'888',owner:{id:'333'},media_product_type:'REELS',caption:'Fixture studio guide',permalink:'https://instagram.com/reel/fixture'};
  else if(resource==='555')body={id:'555',timestamp:new Date().toISOString(),text:'GUIDE 🎉',from:{id:'777'},media:{id:'888'}};
  else if(resource==='333/messages'){
   const payload=JSON.parse(options.body);await require('mongoose').connection.db.collection('fixture_meta_sends').insertOne({recipient:payload.recipient,at:new Date()});
   body={message_id:'fixture-'+require('crypto').randomUUID(),recipient_id:'777'};
  } else if(resource==='555/replies')body={id:'public-reply'};
  else throw new Error('Unhandled isolated Meta fixture endpoint: '+resource);
  return new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});
 };
}
async function start(){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'creatoros-instagram-redis-'));
 const server=net.createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;await new Promise(resolve=>server.close(resolve));
 const redis=spawn('/opt/homebrew/bin/redis-server',['--bind','127.0.0.1','--port',String(port),'--save','','--appendonly','no','--dir',dir],{stdio:'ignore'});
 const IORedis=require('ioredis');const client=new IORedis('redis://127.0.0.1:'+port,{retryStrategy:()=>50});await client.ping();client.disconnect();
 Object.assign(process.env,{REDIS_URI:'redis://127.0.0.1:'+port,INSTAGRAM_APP_ID:'12345',INSTAGRAM_APP_SECRET:'fixture-meta-secret',INSTAGRAM_WEBHOOK_VERIFY_TOKEN:'fixture-verify',INSTAGRAM_LOGIN_MODE:'unified',INSTAGRAM_LOGIN_CONFIG_ID:'45678',INSTAGRAM_OAUTH_REDIRECT_URI:'http://127.0.0.1:3087/api/instagram/oauth/callback',DM_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,9).toString('base64'),INSTAGRAM_TEST_ACCOUNT_IDS:'333',INSTAGRAM_APP_REVIEW_APPROVED:'false',INSTAGRAM_REELS_VERIFIED:'true'});
 configureProvider();
 const worker=spawn(process.execPath,[path.join(__dirname,'instagram-unified-worker.js')],{env:process.env,stdio:['ignore','inherit','inherit']});
 await new Promise(resolve=>setTimeout(resolve,500));
 return async()=>{worker.kill('SIGTERM');await new Promise(resolve=>worker.once('exit',resolve));redis.kill('SIGTERM');await new Promise(resolve=>redis.once('exit',resolve));await fs.rm(dir,{recursive:true,force:true});};
}
module.exports={start,configureProvider};
