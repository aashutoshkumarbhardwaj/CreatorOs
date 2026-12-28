const {test,expect}=require('@playwright/test');
const {randomBytes,createHash}=require('node:crypto');
const {permissions}=require('../../services/mcp/catalog');
const base='http://127.0.0.1:3087';
const callback='http://127.0.0.1:39129/callback';
test.skip(process.env.TEST_CREATOROS_MCP!=='1','Requires the isolated MCP Google simulator');

async function openConsent(page,request,scopes=Object.keys(permissions)) {
  const response=await request.post('/register',{data:{client_name:'Studio client',redirect_uris:[callback],token_endpoint_auth_method:'none'}});
  expect(response.status()).toBe(201);
  const {client_id}=await response.json();
  const verifier=randomBytes(32).toString('base64url');
  const params=new URLSearchParams({client_id,redirect_uri:callback,scope:scopes.join(' '),resource:base+'/mcp',
    response_type:'code',state:'consent-ui-test',code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')});
  await page.route(callback+'*',route=>route.fulfill({body:'Returned to local client'}));
  await page.goto('/authorize?'+params);
  if(page.url().includes('/login')) {
    await page.locator('#login-email').fill('creator@bio.test');
    await page.locator('#login-password').fill('BioBrowserTest123!');
    await page.locator('#email-login-form button[type=submit]').click();
  }
  await expect(page.getByRole('heading',{name:'Continue as Taylor Reed'})).toBeVisible();
  return {client_id,verifier};
}

test('five groups, select-all, partial keyboard selection, responsive/dark consent and exact subset grant',async({page,request},info)=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const {client_id,verifier}=await openConsent(page,request);
  const all=page.locator('#consent-select-all');
  const groups=page.locator('[data-consent-group]');
  await expect(groups).toHaveCount(5);
  await expect(page.locator('#globalAssistantLauncher')).toHaveCount(0);
  await expect(page.locator('input[name=scopes]:checked')).toHaveCount(1);
  expect(await all.evaluate(input=>input.indeterminate)).toBe(true);
  await expect(page.locator('input[value=offline_access]')).not.toBeChecked();
  await all.focus();
  await all.press('Space');
  await expect(page.locator('input[name=scopes]:checked')).toHaveCount(27);
  await expect(page.locator('#consent-duration')).toContainText('up to 30 days');
  await all.press('Space');
  await expect(page.locator('button[value=allow]')).toBeDisabled();
  await expect(page.locator('button[value=deny]')).toBeEnabled();
  const publishing=page.locator('[data-consent-group=publishing]');
  await publishing.locator('[data-consent-group-all]').check();
  await expect(publishing.locator('input[name=scopes]:checked')).toHaveCount(10);
  await publishing.locator('summary').press('Enter');
  await publishing.locator('input[value="bio:read"]').uncheck();
  expect(await publishing.locator('[data-consent-group-all]').evaluate(input=>input.indeterminate)).toBe(true);
  await expect(page.locator('#consent-count')).toHaveText('9 of 27 selected');
  await publishing.locator('summary').press('Enter');
  await page.evaluate(()=>window.scrollTo(0,0));
  for(const width of [320,360,390,768,1366,1440,1920]) {
    await page.setViewportSize({width,height:1000});
    await page.evaluate(()=>window.scrollTo(0,0));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({animations:'disabled',fullPage:true,path:info.outputPath(`consent-${width}.png`)});
  }
  await page.setViewportSize({width:1440,height:1000});
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.screenshot({animations:'disabled',fullPage:true,path:info.outputPath('consent-dark-1440.png')});
  await page.setViewportSize({width:390,height:1000});
  await page.locator('#consent-select-all').focus();
  await page.screenshot({animations:'disabled',fullPage:true,path:info.outputPath('consent-dark-390.png')});
  await publishing.locator('summary').click();
  await page.screenshot({animations:'disabled',fullPage:true,path:info.outputPath('consent-expanded-dark-390.png')});
  await page.locator('button[value=allow]').click();
  await page.waitForURL(callback+'*');
  const query=new URL(page.url()).searchParams;
  expect(query.get('state')).toBe('consent-ui-test');
  const exchange=await request.post('/token',{form:{client_id,code_verifier:verifier,code:query.get('code'),grant_type:'authorization_code',redirect_uri:callback,resource:base+'/mcp'}});
  expect(exchange.status()).toBe(200);
  const token=await exchange.json();
  expect(token.scope.split(' ').sort()).toEqual(['links:read','links:write','analytics:read','bio:draft','bio:publish_request','pages:read','pages:draft','pages:publish_request','files:read'].sort());
  expect(token.refresh_token).toBeUndefined();
  expect(errors).toEqual([]);
});

test('only requested permissions appear, ongoing access alone cannot continue, cancel issues no code',async({page,request})=>{
  await openConsent(page,request,['bio:read','offline_access']);
  await expect(page.locator('[data-consent-group]')).toHaveCount(5);
  await expect(page.getByText('Not requested by this agent',{exact:true})).toHaveCount(3);
  await expect(page.locator('input[name=scopes]')).toHaveCount(2);
  await expect(page.locator('button[value=allow]')).toBeDisabled();
  await page.locator('[data-consent-group=planning] [data-consent-group-all]').check();
  await expect(page.locator('button[value=allow]')).toBeDisabled();
  await expect(page.locator('#consent-selection-help')).toBeVisible();
  await page.locator('[data-consent-group=publishing] [data-consent-group-all]').check();
  await expect(page.locator('button[value=allow]')).toBeEnabled();
  await page.locator('button[value=deny]').click();
  await page.waitForURL(callback+'*');
  const query=new URL(page.url()).searchParams;
  expect(query.get('error')).toBe('access_denied');
  expect(query.has('code')).toBe(false);
});

test('without JavaScript individual permission disclosures and submission still work',async({browser,request})=>{
  const context=await browser.newContext({javaScriptEnabled:false});
  const page=await context.newPage();
  try {
    await openConsent(page,request,['bio:read','offline_access']);
    await expect(page.locator('#consent-select-all')).toBeHidden();
    const publishing=page.locator('[data-consent-group=publishing]');
    await publishing.locator('summary').click();
    await publishing.locator('input[name=scopes]').check();
    await expect(page.locator('#consent-count')).toHaveText('2 permissions requested');
    await page.locator('button[value=allow]').click();
    await page.waitForURL(callback+'*');
    expect(new URL(page.url()).searchParams.has('code')).toBe(true);
  } finally { await context.close(); }
});
