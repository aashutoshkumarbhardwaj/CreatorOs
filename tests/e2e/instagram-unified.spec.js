const {test,expect}=require('@playwright/test');const crypto=require('crypto');
test.skip(process.env.TEST_INSTAGRAM_UNIFIED!=='1','Explicit isolated Meta simulator + Redis worker required.');
async function login(page){await page.goto('/login');await page.locator('[name=email]').fill('unified-creator@bio.test');await page.locator('[name=password]').fill('BioBrowserTest123!');await Promise.all([page.waitForURL('**/dashboard'),page.locator('form[action="/login"] button[type=submit]').click()]);}
async function event(page,body){const raw=JSON.stringify(body);const signature='sha256='+crypto.createHmac('sha256','fixture-meta-secret').update(raw).digest('hex');return page.request.post('/api/webhooks/instagram',{data:raw,headers:{'Content-Type':'application/json','X-Hub-Signature-256':signature}});}
test('Unified OAuth, real durable worker, Reel automation, inbox, manual review and reconnect work locally',async({page,context},info)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await context.route('https://**',r=>r.abort());await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
 await context.route('https://test.cdninstagram.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#d0e6dd"/></svg>'}));
 let states=[];
 async function connect(){
   const response=await page.request.get('/api/instagram/oauth/connect',{maxRedirects:0});expect(response.status()).toBe(302);
   const url=new URL(response.headers().location);expect(url.origin).toBe('https://www.facebook.com');expect(url.searchParams.get('config_id')).toBe('45678');expect(url.searchParams.has('scope')).toBe(false);
   const state=url.searchParams.get('state');expect(state.length).toBeGreaterThanOrEqual(32);states.push(state);
   await page.goto('/api/instagram/oauth/callback?code=fixture-code&state='+state);await expect(page).toHaveURL('http://127.0.0.1:3087/services/dm-automation?instagram=connected');
 }
 await login(page);
 await page.goto('/services/dm-automation?instagram=not-configured');await expect(page.locator('#ad-configuration-status')).toContainText('server settings are ready now');
 expect((await (await page.request.get('/api/instagram/configuration')).json()).ready).toBe(true);
 await connect();
 await expect(page.locator('#auto')).toContainText('unified.studio');await expect(page.locator('#auto')).not.toContainText('1970');
 await page.locator('#ad-create').click();await page.locator('[data-key=kind][data-choice=reel]').click();await page.locator('[data-key=scope][data-choice=one]').click();
 await page.locator('[data-key=mediaId][data-choice="888"]').click();await page.locator('[data-field=words]').fill('guide, 🎉');await page.locator('[data-key=matchType][data-choice=contains]').click();await page.locator('#ad-next').click();
 await page.locator('[data-field=name]').fill('Unified Reel guide');await page.locator('[data-field=responseText]').fill('Here is the studio guide you requested.');
 await page.getByText('Automation schedule (optional)',{exact:true}).click();await page.locator('[data-field=startsAt]').fill('2026-01-01T12:00');await page.locator('[data-field=endsAt]').fill('2030-01-01T12:00');
 await page.locator('#ad-next').click();await expect(page.locator('#ad-next')).toHaveText('Save draft');await page.locator('#ad-next').click();
 const row=page.locator('.ad-row').filter({hasText:'Unified Reel guide'});await expect(row).toBeVisible();await row.getByRole('button',{name:'Review',exact:true}).click();await page.locator('#ad-approve').check();await page.locator('#ad-next').click();await expect(row.getByRole('switch')).toHaveAttribute('aria-checked','true');
 const comment={object:'instagram',entry:[{id:'333',time:Math.floor(Date.now()/1000),changes:[{field:'comments',value:{comment_id:'555',from:{id:'777'},text:'GUIDE 🎉',media:{id:'888',media_product_type:'REELS'}}}]}]};
 expect((await event(page,comment)).status()).toBe(200);
 await expect.poll(async()=> (await (await page.request.get('/api/instagram/automation-analytics')).json()).data.apiAccepted).toBe(1);
 expect((await event(page,comment)).status()).toBe(200);
 const dm={object:'instagram',entry:[{id:'333',messaging:[{sender:{id:'777'},recipient:{id:'333'},timestamp:Date.now(),message:{mid:'incoming-fixture-1',text:'YES'}}]}]};expect((await event(page,dm)).status()).toBe(200);
 await page.goto('/inbox');await expect.poll(async()=> (await (await page.request.get('/inbox/instagram/threads')).json()).items.length).toBe(1);await page.reload();
 await page.locator('.message-card[data-thread]:not([data-thread=""])').first().click();await expect(page.locator('#instagramHistory')).toContainText('Here is the studio guide');await expect(page.locator('#instagramHistory')).toContainText('YES');
 await page.locator('#instagramReply').fill('Thanks for your reply.');await page.locator('#instagramReviewReply').click();await expect(page.locator('#instagramReviewedText')).toHaveText('Thanks for your reply.');await page.locator('#instagramSendReply').click();await expect(page.locator('#instagramThreadStatus')).toContainText('queued');
 await expect.poll(async()=> (await (await page.request.get('/api/instagram/automation-analytics')).json()).data.apiAccepted).toBe(2);
 const accepted=await (await page.request.get('/api/instagram/deliveries')).json();
 const receipt={object:'instagram',entry:[{id:'333',messaging:accepted.data.map(row=>({sender:{id:'777'},recipient:{id:'333'},timestamp:Date.now(),read:{mid:row.messageId}}))}]};expect((await event(page,receipt)).status()).toBe(200);
 await expect.poll(async()=> (await (await page.request.get('/api/instagram/automation-analytics')).json()).data.readReceipts).toBe(2);
 await page.locator('#instagramRefresh').click();await expect(page.locator('#instagramHistory')).toContainText('Human reply · read');
 await page.locator('#instagramTags').fill('lead, studio');await page.locator('#instagramFields').fill('interest: lighting');await page.locator('#instagramSaveTags').click();await expect(page.locator('#instagramThreadStatus')).toContainText('saved');
 for(const width of [1440,768,390,320]){
   await page.setViewportSize({width,height:950});await page.evaluate(()=>window.scrollTo(0,0));await page.keyboard.press('Escape');
   if(width<=768){await expect(page.locator('#sidebar')).toBeHidden();await expect.poll(()=>page.locator('#sidebar').evaluate(el=>el.getBoundingClientRect().right)).toBeLessThanOrEqual(0);}
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
   if([1440,390].includes(width))await page.screenshot({path:info.outputPath('inbox-'+width+'.png'),fullPage:true,animations:'disabled'});
 }
 const api=await (await page.request.get('/api/instagram/accounts')).json();const accountId=api.data[0].id;
 const csrf=(await context.cookies()).find(c=>c.name==='_csrf').value;expect((await page.request.delete('/api/instagram/accounts/'+accountId,{headers:{'x-csrf-token':csrf}})).status()).toBe(200);
 await connect();expect(states[0]).not.toBe(states[1]);
 const reconnected=await (await page.request.get('/api/instagram/accounts')).json();expect(reconnected.data[0].id).toBe(accountId);
 await page.screenshot({path:info.outputPath('autodm-connected-320.png'),fullPage:true});expect(errors).toEqual([]);
});
test('public contact/deletion pages and both webhook aliases work without sign-in',async({page,request},info)=>{
 for(const path of ['/contact','/data-deletion','/privacy','/terms']){const res=await request.get(path);expect(res.status()).toBe(200);expect(res.headers()['set-cookie']).toBeUndefined();}
 for(const path of ['/api/instagram/webhook','/api/webhooks/instagram']){const response=await request.get(path,{params:{'hub.mode':'subscribe','hub.verify_token':'fixture-verify','hub.challenge':'plain-exact-challenge'}});expect(response.status()).toBe(200);expect(await response.text()).toBe('plain-exact-challenge');}
 await page.goto('/data-deletion');await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await page.screenshot({path:info.outputPath('data-deletion-390.png'),fullPage:true});
});
