const { test, expect } = require('@playwright/test');
const { randomBytes,createHash } = require('node:crypto');
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const { permissions } = require('../../services/mcp/catalog');
const base = 'http://127.0.0.1:3087';
const endpoint = base+'/mcp';
const callback = 'http://127.0.0.1:39129/callback';
test.skip(process.env.TEST_CREATOROS_MCP !== '1','Requires the isolated MCP simulator fixture');

async function begin(page,request,scopes) {
  const registered = await request.post('/register',{data:{client_name:'Studio client',redirect_uris:[callback],token_endpoint_auth_method:'none'}});
  expect(registered.status()).toBe(201);
  const {client_id} = await registered.json();
  const code_verifier = randomBytes(32).toString('base64url');
  const auth = new URLSearchParams({client_id,redirect_uri:callback,scope:scopes.join(' '),resource:endpoint,
    response_type:'code',state:'local-testing',code_challenge_method:'S256',code_challenge:createHash('sha256').update(code_verifier).digest('base64url')});
  await page.route(callback+'*', route=>route.fulfill({body:'Returned to client'}));
  await page.goto('/authorize?'+auth);
  return {client_id,code_verifier};
}

async function connect(page,request,scopes,google=true,selected=scopes) {
  const {client_id,code_verifier}=await begin(page,request,scopes);
  if (page.url().includes('/login')) {
    if (google) {
      await page.locator('a[href="/auth/google"]').first().click();
      await page.getByText('Sign in as test creator').click();
    } else {
      await page.locator('#login-email').fill('creator@bio.test');
      await page.locator('#login-password').fill('BioBrowserTest123!');
      await page.locator('#email-login-form button[type=submit]').click();
    }
  }
  await expect(page.locator('.agent-consent')).toBeVisible();
  await page.locator('.consent-scope-details').evaluateAll(details=>details.forEach(detail=>{detail.open=true;}));
  for (const checkbox of await page.locator('input[name=scopes]').all()) await checkbox.setChecked(selected.includes(await checkbox.inputValue()));
  await page.screenshot({animations:'disabled',path:test.info().outputPath('consent-'+selected.length+'.png')});
  await page.locator('button[value=allow]').click();
  await page.waitForURL(callback+'*');
  const query = new URL(page.url()).searchParams;
  expect(query.get('state')).toBe('local-testing');
  const form = {client_id,grant_type:'authorization_code',redirect_uri:callback,code_verifier,resource:endpoint,code:query.get('code')};
  for (const mismatch of [{resource:base+'/elsewhere'},{redirect_uri:callback+'/other'},{code_verifier:randomBytes(32).toString('base64url')}]) {
    expect((await request.post('/token',{form:{...form,...mismatch}})).status()).toBe(400);
  }
  const exchange = await request.post('/token',{form});
  expect(exchange.status()).toBe(200);
  expect((await request.post('/token',{form})).status()).toBe(400);
  const tokens = await exchange.json();
  const client = new Client({name:'creatoros-smoke',version:'1'},{capabilities:{}});
  await client.connect(new StreamableHTTPClientTransport(new URL(endpoint),{requestInit:{headers:{Authorization:'Bearer '+tokens.access_token}}}));
  const call = async (name,args={})=>{
    const result = await client.callTool({name,arguments:args});
    expect(result.isError,name).toBeFalsy();
    return result.structuredContent.data;
  };
  return {client,call,tokens,client_id};
}

test('Google simulator, scoped tools, owner review, responsive controls and revocation', async ({page,request}, info)=>{
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const metadata=await request.get('/.well-known/oauth-authorization-server');
  expect((await metadata.json()).code_challenge_methods_supported).toContain('S256');
  const challenge = await request.post('/mcp',{data:{}});
  expect(challenge.status()).toBe(401);
  expect(challenge.headers()['www-authenticate']).toContain('oauth-protected-resource/mcp');
  expect((await request.get('/.well-known/oauth-protected-resource/mcp')).status()).toBe(200);
  expect((await request.post('/register',{data:{redirect_uris:['https://example.test/return'],token_endpoint_auth_method:'none'}})).status()).toBe(400);
  const {client,call,tokens}=await connect(page,request,['links:read','bio:read','bio:draft','bio:publish_request','offline_access']);
  expect((await request.get('/integrations',{headers:{Authorization:'Bearer '+tokens.access_token,Accept:'application/json'},maxRedirects:0})).status()).toBe(401);
  expect((await request.post('/mcp',{headers:{Origin:'https://example.test',Authorization:'Bearer '+tokens.access_token},data:{}})).status()).toBe(403);
  const names=(await client.listTools()).tools.map(t=>t.name);
  expect(names).toContain('list_links');
  expect(names).not.toContain('search_contacts');
  expect((await client.callTool({name:'search_contacts',arguments:{}})).isError).toBe(true);
  expect(JSON.stringify(await call('list_links'))).not.toContain('omitted');
  const initial=await call('get_smart_bio');
  const edit={title:'Launch',url:'https://example.test/start',revision:initial.revision,requestKey:'insert-1'};
  const saved=await call('add_bio_link',edit);
  expect(saved.status).toBe('completed');
  expect(await call('add_bio_link',edit)).toEqual(saved);
  expect((await client.callTool({name:'add_bio_link',arguments:{...edit,title:'Changed'}})).isError).toBe(true);
  const pending=await call('publish_smart_bio',{revision:saved.result.revision,requestKey:'publish-1'});
  expect(pending.status).toBe('pending');
  await page.goto(pending.reviewUrl);
  await expect(page.locator('.agent-review')).toContainText('Launch');
  expect((await page.request.post('/integrations/decision',{form:{id:pending.operationId,decision:'approve'}})).status()).toBe(403);
  await page.screenshot({animations:'disabled',path:info.outputPath('review.png')});
  await page.locator('button[value=approve]').click();
  await expect(page.locator('.agent-notice')).toContainText('Change saved');
  expect((await call('get_operation',{operationId:pending.operationId})).status).toBe('completed');
  expect((await request.get('/b/fixturestudio')).status()).toBe(200);
  for(const width of [360,390,768,1366,1440,1920]){
    await page.setViewportSize({width,height:900});
    await page.locator('#agent-client').selectOption({index:width===390?2:1});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await expect(page.locator('#main-content')).toHaveCSS('opacity','1');
    await page.screenshot({animations:'disabled',path:info.outputPath('integrations-'+width+'.png')});
    await page.locator('#theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
    await page.screenshot({animations:'disabled',path:info.outputPath('integrations-dark-'+width+'.png')});
    await page.locator('#theme-toggle').click();
  }
  await page.locator('#agent-client').selectOption({label:'Claude Code'});
  await page.locator('#agent-register').press('Enter');
  await expect(page.locator('#agent-command')).toContainText('--callback-port 39461 --client-id');
  await page.locator('article button').first().click();
  await expect(page.locator('.agent-notice')).toContainText('revoked');
  expect((await request.post('/mcp',{headers:{Authorization:'Bearer '+tokens.access_token},data:{}})).status()).toBe(401);
  await client.close();
  const reconnected=await connect(page,request,['links:read','bio:read','offline_access'],true,['links:read']);
  expect((await reconnected.client.listTools()).tools.map(t=>t.name).sort()).toEqual(['generate_qr_code','list_links']);
  expect(reconnected.tokens.refresh_token).toBeUndefined();
  expect((await reconnected.call('list_links')).items.length).toBeGreaterThan(0);
  expect((await request.post('/mcp',{headers:{Authorization:'Bearer '+tokens.access_token},data:{}})).status()).toBe(401);
  await reconnected.client.close();
  expect(errors).toEqual([]);
});

test('email login, tool discovery, changed page, declined approval and token rotation',async({page,request})=>{
  const {client,call,tokens,client_id}=await connect(page,request,Object.keys(permissions),false);
  const websiteSession=(await page.context().cookies()).find(c=>c.name==='token');
  expect((await page.request.post('/mcp',{headers:{Authorization:'Bearer '+websiteSession.value},data:{}})).status()).toBe(401);
  const {tools}=await client.listTools();
  expect(tools.length).toBeGreaterThan(50);
  const pageId=(await call('create_resource_page',{title:'New draft',requestKey:'new-page'})).result.id;
  const args={pageId,requestKey:'publish-page'};
  const approval=await call('publish_resource_page',args);
  await call('edit_resource_page',{pageId,draftVersion:0,title:'Changed draft',requestKey:'edit-page'});
  expect((await client.callTool({name:'approve_operation',arguments:{operationId:approval.operationId}})).isError).toBe(true);
  await page.goto(approval.reviewUrl);
  await expect(page.getByText('The target changed',{exact:false})).toBeVisible();
  await expect(page.locator('button[value=approve]')).toHaveCount(0);
  await page.locator('button[value=reject]').click();
  expect((await call('get_operation',{operationId:approval.operationId})).status).toBe('rejected');
  const form={client_id,refresh_token:tokens.refresh_token,grant_type:'refresh_token',resource:endpoint};
  const rotated=await request.post('/token',{form});
  expect(rotated.status()).toBe(200);
  const current=await rotated.json();
  expect((await request.post('/token',{form})).status()).toBe(400);
  expect((await request.post('/mcp',{headers:{Authorization:'Bearer '+current.access_token},data:{}})).status()).toBe(401);
  await client.close();
});

test('Google cancellation and invalid state issue no session',async({page,request})=>{
  await begin(page,request,['links:read']);
  await page.locator('a[href="/auth/google"]').first().click();
  await page.getByRole('link',{name:'Cancel'}).click();
  await expect(page).toHaveURL(/error=google_cancelled/);
  await page.locator('a[href="/auth/google"]').first().click();
  await page.goto('/auth/google/callback?code=approve-fixture&state=wrong');
  await expect(page).toHaveURL(/error=google_failed/);
  expect((await page.context().cookies()).some(c=>c.name==='token')).toBe(false);
});

test('two-factor completion resumes consent and denial returns no code',async({page,request})=>{
  await begin(page,request,['links:read','offline_access']);
  await page.locator('#login-email').fill('two-factor@bio.test');
  await page.locator('#login-password').fill('BioBrowserTest123!');
  await page.locator('#email-login-form button[type=submit]').click();
  await expect(page.locator('#login-otp')).toBeVisible();
  expect((await page.context().cookies()).some(c=>c.name==='token')).toBe(false);
  const {generateHotp,decodeBase32}=require('../../utils/totp');
  await page.locator('#login-otp').fill(generateHotp(decodeBase32('JBSWY3DPEHPK3PXP'),Math.floor(Date.now()/30000)));
  await page.locator('#email-login-form button[type=submit]').click();
  await expect(page.locator('.agent-consent')).toContainText('two-factor@bio.test');
  await page.locator('button[value=deny]').click();
  await page.waitForURL(callback+'*');
  const params=new URL(page.url()).searchParams;
  expect(params.get('error')).toBe('access_denied');
  expect(params.has('code')).toBe(false);
  await page.goto('/integrations');
  await expect(page.locator('.agent-hub')).toContainText('No agents connected');
});
