const {test,expect}=require('@playwright/test');
const urls=['https://instagram.com/universal.studio','https://youtube.com/@universalstudio','https://portfolio.example.org/work?ref=bio#projects'];
async function setup(page,context){
  await context.route('https://fonts.googleapis.com/**',route=>route.fulfill({contentType:'text/css',body:''}));
  await page.goto('/login');await page.locator('[name=email]').fill('creator@bio.test');await page.locator('[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'),page.locator('form[action="/login"] button[type=submit]').click()]);
  return {'x-csrf-token':(await context.cookies()).find(c=>c.name==='_csrf').value};
}
async function shot(page,info,name){await page.screenshot({path:info.outputPath(name+'.png'),fullPage:true,animations:'disabled'});}
test('recover Bio block links, select horizontal icons, publish exact links and reuse through Settings and the Link Library',async({page,context,browser},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));const headers=await setup(page,context);
  const bioResponse=await page.request.post('/bio/api/page',{headers,data:{username:'universal-'+Date.now().toString(36),content:{profile:{name:'Universal Studio',socialsConfigured:true,socials:[]},blocks:urls.map((url,i)=>({id:'universal-link-'+i,type:'link',content:{title:'My link '+i,url}}))}}});expect(bioResponse.status()).toBe(201);const bio=(await bioResponse.json()).data;
  const state=await (await page.request.get('/api/settings/social-profiles')).json();
  expect((await page.request.put('/api/settings/social-profiles',{headers,data:{revision:state.revision,profiles:[]}})).ok()).toBe(true);
  const resource=await (await page.request.post('/services/creator-pages/pages',{headers,data:{title:'Universal link studio'}})).json();const endpoint='/services/creator-pages/pages/'+resource.page._id;
  await page.goto(endpoint+'/edit');await page.locator('.accounts > summary').click();
  await page.getByRole('button',{name:'Choose from link library',exact:true}).click();const library=page.getByRole('dialog',{name:'Your link library'});
  await expect(library).toContainText('No links found');await library.getByLabel('Source',{exact:true}).selectOption('bio');
  await expect(library.getByRole('checkbox',{name:'Show '+urls[0],exact:true})).toBeVisible();
  await library.getByLabel('Source',{exact:true}).selectOption('');await expect(library.getByRole('checkbox')).toHaveCount(0);
  expect((await (await page.request.get('/api/settings/social-profiles')).json()).profiles).toEqual([]);
  await library.getByLabel('Source',{exact:true}).selectOption('bio');
  for(const url of urls)await library.getByRole('checkbox',{name:'Show '+url,exact:true}).check();
  await shot(page,info,'import-bio-desktop');
  await library.getByRole('button',{name:'Use selected links'}).click();await expect(library).toHaveCount(0);
  await expect(page.locator('#preview-body .resource-profile-links a')).toHaveCount(3);
  await expect(page.locator('#save-state')).toContainText('Saved as draft');await page.reload();
  await expect(page.locator('#preview-body .resource-profile-links a')).toHaveCount(3);await shot(page,info,'page-icons-desktop');
  await page.setViewportSize({width:390,height:1000});await shot(page,info,'page-icons-mobile');await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'Publish',exact:true}).click();await page.locator('#cp-publish-ai-seo-check').uncheck();await page.getByRole('button',{name:'Publish now',exact:true}).click();await expect(page.locator('#save-state')).toContainText('Published');
  const publicUrl=await page.locator('#published-link a').getAttribute('href');const visitor=await browser.newContext();const publicPage=await visitor.newPage();
  await publicPage.goto(publicUrl);await expect(publicPage.locator('.resource-profile-links a')).toHaveCount(3);
  await expect(publicPage.locator('.resource-profile-links svg').first()).toBeVisible();
  const top=await publicPage.locator('.resource-profile-links a').evaluateAll(links=>links.map(link=>Math.round(link.getBoundingClientRect().top)));expect(new Set(top).size).toBe(1);
  for(const [i,url]of urls.entries())await expect(publicPage.locator('.resource-profile-links a').nth(i)).toHaveAttribute('href',url);
  let opened;await visitor.route('https://instagram.com/**',route=>route.fulfill({contentType:'text/html',body:'Exact external profile fixture'}));
  const popup=publicPage.waitForEvent('popup');await publicPage.locator('.resource-profile-links a').first().click();opened=await popup;await opened.waitForLoadState();expect(opened.url()).toBe(urls[0]);await opened.close();
  for(const width of [320,390,768,1440]){await publicPage.setViewportSize({width,height:900});expect(await publicPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);if(width===390)await shot(publicPage,info,'public-icons-mobile');}
  const samples=[];await Promise.all(Array.from({length:10},async()=>{for(let i=0;i<10;i++){const start=performance.now();const res=await visitor.request.get(publicUrl);const html=await res.text();expect(res.status()).toBe(200);expect(html).toContain('resource-profile-links');expect(html).not.toContain('shared-profile-library.js');samples.push(performance.now()-start);}}));samples.sort((a,b)=>a-b);
  await require('node:fs/promises').writeFile(info.outputPath('public-read-workload.json'),JSON.stringify({fixture:'one synthetic published page, warm local HTTP, Chromium APIRequestContext, MongoDB8.2, no Redis',requests:100,concurrency:10,p50Ms:samples[49],p95Ms:samples[94],p99Ms:samples[98],note:'Diagnostic only; not 10,000-user or hosted capacity verification.'},null,2));
  await page.goto('/settings#social-profiles');await expect(page.locator('#shared-social-list li')).toHaveCount(3);
  await page.getByRole('button',{name:'Edit Website '+urls[2],exact:true}).click();await page.locator('#shared-social-address').fill('https://portfolio.example.org/updated');await page.getByRole('button',{name:'Update link',exact:true}).click();await page.getByRole('button',{name:'Save profiles',exact:true}).click();await expect(page.locator('#shared-social-status')).toContainText('Profiles saved');
  await publicPage.reload();await expect(publicPage.locator('.resource-profile-links a').nth(2)).toHaveAttribute('href',urls[2]);
  await page.goto('/bio?page='+bio.id);await page.getByRole('button',{name:'Choose from link library',exact:true}).click();const bioPicker=page.getByRole('dialog',{name:'Your link library'});await bioPicker.getByLabel('Source',{exact:true}).selectOption('bio');await bioPicker.getByRole('checkbox',{name:'Show '+urls[2],exact:true}).check();await bioPicker.getByRole('button',{name:'Use selected links'}).click();
  await expect(page.locator('#social-accounts [data-path]')).toHaveCount(1);
  await expect(page.locator('#save-status')).toHaveText('Saved');
  const savedState=await (await page.request.get('/api/settings/social-profiles')).json();await page.request.put('/api/settings/social-profiles',{headers,data:{revision:savedState.revision,profiles:savedState.profiles.filter(url=>url!==urls[1])}});
  await page.goto('/my-links');await page.getByRole('button',{name:'Use a saved profile or website'}).click();const picker=page.getByRole('dialog',{name:'Your link library'});await picker.getByLabel('Source',{exact:true}).selectOption('bio');await picker.getByRole('checkbox',{name:'Show '+urls[1],exact:true}).check();await picker.getByRole('button',{name:'Use selected links'}).click();await expect(page.locator('#redirect-url')).toHaveValue(urls[1]);
  expect(errors).toEqual([]);await visitor.close();
});
test('library handles failure/retry, keyboard close, narrow screens and dark mode without losing selections',async({page,context},info)=>{
  await setup(page,context);await page.goto('/settings#social-profiles');await expect(page.locator('#shared-social-status')).toContainText('These profiles');
  await page.route('**/social-profiles/discover?**',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Import source unavailable'})}));
  await page.getByRole('button',{name:'Import existing links'}).click();const library=page.getByRole('dialog',{name:'Your link library'});await expect(library).toContainText('Import source unavailable');await shot(page,info,'import-error');
  await page.unroute('**/social-profiles/discover?**');await library.getByRole('button',{name:'Retry',exact:true}).click();await expect(library).toContainText('Review the links to import');
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(await library.evaluate(el=>el.getBoundingClientRect().width<=innerWidth)).toBe(true);if(width===390)await shot(page,info,'import-mobile');}
  await page.evaluate(()=>document.documentElement.dataset.theme='dark');await page.emulateMedia({reducedMotion:'reduce'});await shot(page,info,'import-dark');
  await page.keyboard.press('Escape');await expect(library).toHaveCount(0);await expect(page.getByRole('button',{name:'Import existing links'})).toBeFocused();
});
test('selection cap and a concurrent Settings edit preserve the current page until a reviewed retry',async({page,context})=>{
  const headers=await setup(page,context);let state=await (await page.request.get('/api/settings/social-profiles')).json();
  const profiles=Array.from({length:16},(_,i)=>'https://github.com/library-limit-'+i);
  expect((await page.request.put('/api/settings/social-profiles',{headers,data:{revision:state.revision,profiles}})).ok()).toBe(true);
  const resource=await (await page.request.post('/services/creator-pages/pages',{headers,data:{title:'Selection limits'}})).json();await page.goto('/services/creator-pages/pages/'+resource.page._id+'/edit');await page.locator('.accounts > summary').click();await page.getByRole('button',{name:'Choose from link library',exact:true}).click();
  const library=page.getByRole('dialog',{name:'Your link library'});const extra=library.getByRole('checkbox',{name:'Show '+profiles[6],exact:true});await extra.click();await expect(extra).not.toBeChecked();await expect(library).toContainText('Choose up to 6 links');
  const fresh='https://portfolio.example.org/conflicting-library';expect((await page.request.post('/bio/api/page',{headers,data:{username:'library-conflict-'+Date.now().toString(36),content:{profile:{name:'Conflict fixture',socialsConfigured:true,socials:[]},blocks:[{id:'conflict-link',type:'link',content:{title:'New work',url:fresh}}]}}})).status()).toBe(201);
  await library.getByRole('checkbox',{name:'Show '+profiles[0],exact:true}).uncheck();await library.getByLabel('Source',{exact:true}).selectOption('bio');await library.getByRole('checkbox',{name:'Show '+fresh,exact:true}).check();await library.getByRole('button',{name:'Use selected links'}).click();await expect(library).toContainText('Close and reopen');
  await expect(page.locator('#social-list input:checked')).toHaveCount(6);await library.getByRole('button',{name:'Close',exact:true}).click();await page.getByRole('button',{name:'Choose from link library',exact:true}).click();await expect(page.getByRole('dialog',{name:'Your link library'}).getByRole('checkbox',{name:'Show '+fresh,exact:true})).toBeVisible();
  await page.getByRole('dialog',{name:'Your link library'}).getByRole('button',{name:'Close',exact:true}).click();state=await(await page.request.get('/api/settings/social-profiles')).json();await page.request.put('/api/settings/social-profiles',{headers,data:{revision:state.revision,profiles:[]}});
  await page.getByRole('button',{name:'Choose from link library',exact:true}).click();const refreshed=page.getByRole('dialog',{name:'Your link library'});await expect(refreshed.getByRole('checkbox')).toHaveCount(6);for(const checkbox of await refreshed.getByRole('checkbox').all())await checkbox.uncheck();await refreshed.getByRole('button',{name:'Use selected links'}).click();await page.locator('#use-saved-profiles').check();await expect(page.locator('#social-list input:checked')).toHaveCount(0);await expect(page.locator('#save-state')).toContainText('Saved as draft');
});
test('adding a block to a link-only Bio keeps its empty icon choice and publishes the reviewed draft',async({page,context})=>{
  const headers=await setup(page,context),state=await(await page.request.get('/api/settings/social-profiles')).json();
  await page.request.put('/api/settings/social-profiles',{headers,data:{revision:state.revision,profiles:[]}});
  const created=await(await page.request.post('/bio/api/page',{headers,data:{username:'link-only-'+Date.now().toString(36)}})).json();const bio=created.data;
  await page.goto('/bio?page='+bio.id);await page.locator('#bio-nav [data-section=blocks]').click();await page.locator('#add-block').click();await page.getByRole('button',{name:'Website link',exact:true}).click();
  const block=page.locator('.bio-block-editor').first();await block.getByLabel('Title',{exact:true}).fill('My portfolio');await block.getByLabel('Destination URL',{exact:true}).fill('https://portfolio.example.org/link-only-browser');await expect(page.locator('#save-status')).toHaveText('Saved');
  await page.locator('#publish').click();await page.locator('#publish-ai-seo-check').uncheck();await page.locator('#confirm-publish-bio').click();await expect(page.locator('#publishing-status')).toHaveText('Published');
  const saved=await(await page.request.get('/bio/api/page?pageId='+bio.id)).json();expect(saved.data.draft.profile.socials).toEqual([]);
  const published=await page.request.get('/b/'+bio.username);expect(published.status()).toBe(200);expect(await published.text()).toContain('My portfolio');
  expect((await(await page.request.get('/api/settings/social-profiles')).json()).profiles).toContain('https://portfolio.example.org/link-only-browser');
});
