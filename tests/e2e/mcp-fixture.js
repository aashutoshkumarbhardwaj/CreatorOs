// Only imported from isolated browser tests. No production configuration can select this strategy.
const url = 'http://127.0.0.1:3087';
function configure() {
  if (process.env.NODE_ENV !== 'test') throw new Error('Test only');
  Object.assign(process.env,{MCP_ENABLED:'true',MCP_ORIGIN:url,APP_URL:url,BASE_URL:url,
    GOOGLE_CLIENT_ID:'simulator',GOOGLE_CLIENT_SECRET:'test-only',GOOGLE_CALLBACK_URL:url+'/auth/google/callback'});
}
async function prepare(app, { seed = true } = {}) {
  const strategy = require('passport')._strategy('google');
  strategy._oauth2._authorizeUrl = url+'/google-simulator';
  strategy._oauth2.getOAuthAccessToken = (code, options, done) => code==='approve-fixture' ?
    done(null,'fixture',null,{}) : done(new Error('Unknown simulator code'));
  strategy.userProfile = (token,done) => done(null,{id:'synthetic-google',displayName:'Taylor Reed',emails:[{value:'creator@bio.test'}]});
  if (seed) {
    await require('../../model/user').create({
      name:'Two Factor', email:'two-factor@bio.test',isVerified:true,
      password:await require('bcryptjs').hash('BioBrowserTest123!',10),
      twoFactorEnabled:true,twoFactorSecret:'JBSWY3DPEHPK3PXP'
    });
    const creator = await require('../../model/user').findOne({email:'creator@bio.test'});
    await require('../../services/smartBioService').create(creator.id,'fixturestudio');
    await require('../../model/url').create({userId:creator.id,shortId:'summer',title:'Summer launch',redirectUrl:'https://example.test/?secret=omitted',totalClicks:3});
  }
  const wrapper = require('express')();
  wrapper.get('/google-simulator',(req,res)=>{
    const state = encodeURIComponent(req.query.state || '');
    res.send('<a href="/auth/google/callback?code=approve-fixture&state='+state+'">Sign in as test creator</a> <a href="/auth/google/callback?error=access_denied&state='+state+'">Cancel</a>');
  });
  wrapper.use(app);
  return wrapper;
}
module.exports = {configure,prepare};
