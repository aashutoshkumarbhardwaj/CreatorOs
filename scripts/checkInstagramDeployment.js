// Run in the target environment. Reports presence/validation only, never secrets.
const names=['SITE_URL','APP_URL','BASE_URL','BIO_PUBLIC_ORIGIN','INSTAGRAM_APP_ID','INSTAGRAM_APP_SECRET','INSTAGRAM_LOGIN_CONFIG_ID','INSTAGRAM_OAUTH_REDIRECT_URI','INSTAGRAM_WEBHOOK_VERIFY_TOKEN','DM_TOKEN_ENCRYPTION_KEY','MONGODB_URI','JWT_SECRET','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','GOOGLE_CALLBACK_URL','SUPPORT_EMAIL'];
const rows=names.map(name=>({name,configured:Boolean(process.env[name]?.trim())}));
const errors=[];
for(const row of rows)if(!row.configured)errors.push(row.name+' is missing');
for(const name of ['SITE_URL','APP_URL','BASE_URL','BIO_PUBLIC_ORIGIN'])if(process.env[name]&&process.env[name]!=='https://creatorstool.in')errors.push(name+' must match the canonical apex origin');
if(!process.env.REDIS_URI&&!process.env.REDIS_URL)errors.push('Durable Redis TCP/TLS URL is missing');
const loginReadiness=require('../services/instagramReadiness').getReadiness();
for(const check of loginReadiness.checks)if(check.status!=='ready')errors.push(check.name+' is '+check.status+'; '+check.requirement);
if(process.env.INSTAGRAM_OAUTH_REDIRECT_URI!=='https://creatorstool.in/api/instagram/oauth/callback')errors.push('Instagram callback must use the exact canonical production path');
if(process.env.GOOGLE_CALLBACK_URL!=='https://creatorstool.in/auth/google/callback')errors.push('Google callback must use the exact canonical production path');
console.log(JSON.stringify({checks:rows,loginReadiness,redisConfigured:Boolean(process.env.REDIS_URI||process.env.REDIS_URL),errors,liveProviderVerified:false},null,2));
process.exitCode=errors.length?1:0;
