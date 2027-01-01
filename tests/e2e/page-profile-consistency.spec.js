const {test,expect}=require('@playwright/test');
const links=['https://instagram.com/profile.studio','https://x.com/profilestudio','https://youtube.com/@profilestudio','https://github.com/profilestudio','https://linkedin.com/in/profilestudio','https://portfolio.example.org/'];
async function setup(page,context,email='creator@bio.test'){
  await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
  await page.goto('/login');await page.locator('[name=email]').fill(email);await page.locator('[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'),page.locator('form[action="/login"] button[type=submit]').click()]);
  const headers={'x-csrf-token':(await context.cookies()).find(c=>c.name==='_csrf').value};
  const created=await(await page.request.post('/services/creator-pages/pages',{headers,data:{title:'Studio resources'}})).json();
  const endpoint='/services/creator-pages/pages/'+created.page._id;
  expect((await page.request.patch(endpoint,{headers,data:{draftVersion:0,useSavedProfiles:false,creator:{name:'Ashu',username:'ashu',description:'Useful resources and notes from the studio.',socials:links},content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'A useful resource for creators.'}]}]}}})).ok()).toBe(true);
  await page.goto(endpoint+'/edit');await expect(page.locator('#creator-editor')).toHaveAttribute('data-editor-ready','1');
  return {endpoint,headers};
}
test('profile setup precedes page fields and identity spacing stays compact',async({page,context},info)=>{
  await setup(page,context);
  await page.screenshot({path:info.outputPath('editor-before-or-after-1440.png'),fullPage:true});
  const reader=page.locator('#preview-body .reader');
  const gap=await reader.evaluate(el=>{const name=el.querySelector('.byline strong').getBoundingClientRect(),handle=el.querySelector('.byline span').getBoundingClientRect();return handle.top-name.bottom;});
  expect(gap).toBeLessThanOrEqual(6);
  const order=await page.evaluate(()=>['.identity:not(.accounts)','.accounts','#page-title','#page-description','#document-editor'].map(selector=>document.querySelector(selector).getBoundingClientRect().top));
  expect(order).toEqual([...order].sort((a,b)=>a-b));
});
test('six real icon links remain visible through desktop preview and narrow resizing',async({page,context,browser},info)=>{
  await setup(page,context);
  // Reproduce cosmetic filtering of generic social-widget selectors. These are
  // ordinary saved destination anchors, not third-party social widgets.
  await page.addStyleTag({content:'html body #creator-editor .reader .author-socials,html body #creator-editor .reader .author-links{display:none!important}'});
  await page.locator('#preview-page').click();
  const reader=page.locator('#preview-body .reader');
  for(const width of [1440,1366,1024,860,768,390,320,1440]){
    await page.setViewportSize({width,height:950});
    for(const mode of ['phone','desktop','phone']){
      await page.locator('#preview-dialog [data-width='+mode+']').click();
      const icons=reader.locator('[data-profile-links] a, .author-socials a');
      await expect(icons).toHaveCount(6);
      for(let i=0;i<6;i++){
        await expect(icons.nth(i)).toHaveAttribute('href',links[i]);
        await expect(icons.nth(i).locator('svg')).toBeVisible();
      }
      const bounds=await reader.evaluate(el=>{const container=document.querySelector('#preview-body').getBoundingClientRect();return [...el.querySelectorAll('[data-profile-links] a,.author-socials a')].map(a=>{const r=a.getBoundingClientRect();return {left:r.left,right:r.right,bottom:r.bottom,top:r.top,inside:r.left>=container.left-1&&r.right<=container.right+1&&r.top>=container.top&&r.bottom<=container.bottom};});});
      expect(bounds.every(r=>r.inside)).toBe(true);
    }
    if([390,1440].includes(width))await page.screenshot({path:info.outputPath('preview-'+width+'.png')});
  }
  await page.getByRole('button',{name:'Close preview'}).click();
});
test('retry after a committed save loses its response does not become a stale-draft error',async({page,context})=>{
  const {endpoint}=await setup(page,context);let first=true;
  await page.route('**'+endpoint,async route=>{
    if(route.request().method()!=='PATCH'||!first)return route.continue();
    first=false;await route.fetch();await route.abort('failed');
  });
  await page.locator('#page-title').fill('Keep the committed title');
  await expect(page.locator('#retry-save')).toBeVisible();
  await page.locator('#retry-save').click();await expect(page.locator('#save-state')).toHaveText('Saved as draft');
  await page.reload();await expect(page.locator('#page-title')).toHaveValue('Keep the committed title');
});

test('new typing after a lost acknowledgement saves against the recovered server version',async({page,context})=>{
  const {endpoint}=await setup(page,context);let first=true;
  await page.route('**'+endpoint,async route=>{if(route.request().method()!=='PATCH'||!first)return route.continue();first=false;await route.fetch();await route.abort('failed');});
  await page.locator('#page-title').fill('Committed before connection loss');await expect(page.locator('#retry-save')).toBeVisible();
  await page.locator('#page-title').fill('Newer title after connection loss');await expect(page.locator('#save-state')).toHaveText('Saved as draft');
  await page.reload();await expect(page.locator('#page-title')).toHaveValue('Newer title after connection loss');
});

test('independent concurrent changes sync and require a new publication review',async({page,context})=>{
  const {endpoint,headers}=await setup(page,context);let publishes=0;
  page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/publish'))publishes++;});
  expect((await page.request.patch(endpoint,{headers,data:{draftVersion:1,description:'A remote introduction'}})).ok()).toBe(true);
  await page.locator('#page-title').fill('My local title');
  await page.locator('#publish-page').click();await page.locator('#cp-publish-ai-seo-check').uncheck();await page.locator('#cp-confirm-publish').click();
  await expect(page.locator('#save-state')).toContainText('Review and publish again');
  await expect(page.locator('#page-description')).toHaveValue('A remote introduction');await expect(page.locator('#page-title')).toHaveValue('My local title');expect(publishes).toBe(0);
  await page.reload();await expect(page.locator('#page-description')).toHaveValue('A remote introduction');await expect(page.locator('#page-title')).toHaveValue('My local title');
});

test('choosing local in a true conflict keeps independent remote fields without reloading',async({page,context})=>{
  const {endpoint,headers}=await setup(page,context);let navigations=0;page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations++;});
  expect((await page.request.patch(endpoint,{headers,data:{draftVersion:1,title:'Remote title',description:'Keep this remote introduction'}})).ok()).toBe(true);
  await page.locator('#page-title').fill('My conflicting title');await expect(page.locator('#recovery-message')).toContainText('same draft fields');
  await page.locator('#review-saved').click();await expect(page.locator('#page-title')).toHaveValue('Remote title');await expect(page.locator('#page-description')).toHaveValue('Keep this remote introduction');
  await page.locator('#restore-local').click();await expect(page.locator('#save-state')).toHaveText('Saved as draft');await expect(page.locator('#page-title')).toHaveValue('My conflicting title');await expect(page.locator('#page-description')).toHaveValue('Keep this remote introduction');expect(navigations).toBe(0);
  await page.reload();await expect(page.locator('#page-description')).toHaveValue('Keep this remote introduction');
});

test('direct restore after reload preserves independent cloud edits',async({page,context})=>{
  const {endpoint,headers}=await setup(page,context);page.on('dialog',d=>d.accept());
  await page.route('**'+endpoint,route=>route.request().method()==='PATCH'?route.fulfill({status:503,contentType:'application/json',body:'{"error":"Offline save fixture"}'}):route.continue());
  await page.locator('#page-title').fill('Recovered title');await expect(page.locator('#save-state')).toContainText('Offline save fixture');
  expect((await page.request.patch(endpoint,{headers,data:{draftVersion:1,title:'Other cloud title',description:'Independent cloud introduction'}})).ok()).toBe(true);
  await page.reload();await expect(page.locator('#restore-local')).toBeVisible();
  await page.unroute('**'+endpoint);await page.locator('#restore-local').click();await expect(page.locator('#save-state')).toHaveText('Saved as draft');
  await expect(page.locator('#page-title')).toHaveValue('Recovered title');await expect(page.locator('#page-description')).toHaveValue('Independent cloud introduction');
  await page.reload();await expect(page.locator('#page-description')).toHaveValue('Independent cloud introduction');
});

test('resolution actions cannot race while a latest-draft read is pending',async({page,context})=>{
  const {endpoint,headers}=await setup(page,context);
  expect((await page.request.patch(endpoint,{headers,data:{draftVersion:1,title:'Remote conflict',description:'Keep remote details'}})).ok()).toBe(true);
  await page.locator('#page-title').fill('My resolved title');await expect(page.locator('#recovery-message')).toContainText('same draft fields');await page.locator('#review-saved').click();await expect(page.locator('#restore-local')).toBeVisible();
  let release,started;const gate=new Promise(resolve=>{release=resolve;}),pending=new Promise(resolve=>{started=resolve;});let reads=0;
  await page.route('**'+endpoint+'/draft',async route=>{reads++;const response=await route.fetch();started();await gate;await route.fulfill({response});});
  await page.locator('#restore-local').click();await pending;
  for(const id of ['restore-local','review-saved','keep-cloud'])await expect(page.locator('#'+id)).toBeDisabled();
  await page.evaluate(()=>document.getElementById('keep-cloud').dispatchEvent(new MouseEvent('click',{bubbles:true})));
  release();await expect(page.locator('#save-state')).toHaveText('Saved as draft');expect(reads).toBe(1);
  await expect(page.locator('#page-title')).toHaveValue('My resolved title');await expect(page.locator('#page-description')).toHaveValue('Keep remote details');
  const stored=await(await page.request.get(endpoint+'/draft')).json();expect(stored.page.title).toBe('My resolved title');
});

test('the six-icon budget counts websites and library selections without changing saved defaults elsewhere',async({page,context})=>{
  const {endpoint}=await setup(page,context);await page.locator('.accounts summary').click();
  await page.locator('#social-network').selectOption({label:'GitHub'});await page.locator('#social-address').fill('one-more-profile');await page.locator('#add-social').click();await expect(page.locator('#social-error')).toContainText('six');await expect(page.locator('#social-list input:checked')).toHaveCount(6);
  await page.locator('#choose-library-profiles').click();const library=page.getByRole('dialog',{name:'Your link library'});await expect(library).toContainText('6 / 6');await library.getByRole('button',{name:'Close',exact:true}).click();
  await page.locator('.identity:not(.accounts) summary').click();await page.locator('#creator-website').fill('https://new-portfolio.example.org/');await expect(page.locator('#save-state')).toContainText('six');
  await page.locator('#social-list input:checked').first().uncheck();await expect(page.locator('#save-state')).toHaveText('Saved as draft');await expect(page.locator('#preview-body [data-profile-links] a')).toHaveCount(6);
  await page.reload();await expect(page.locator('#preview-body [data-profile-links] a')).toHaveCount(6);await expect(page.locator('#creator-website')).toHaveValue('https://new-portfolio.example.org/');
});

test('legacy selections remain stored during unrelated edits while six icons are shown',async({page,context})=>{
  const {headers}=await setup(page,context,'page-legacy@bio.test');
  const result=await(await page.request.get('/services/creator-pages/pages')).json();const legacy=result.pages.find(p=>p.slug==='legacy-eight-icon-fixture');expect(legacy).toBeTruthy();
  const endpoint='/services/creator-pages/pages/'+legacy._id;
  await page.goto(endpoint+'/edit');await expect(page.locator('#creator-editor')).toHaveAttribute('data-editor-ready','1');
  await expect(page.locator('#preview-body [data-profile-links] a')).toHaveCount(6);await page.locator('.accounts summary').click();await expect(page.locator('#social-list input:checked')).toHaveCount(8);await expect(page.locator('#account-summary')).toContainText('8 selected');
  await page.locator('#page-title').fill('Legacy data retained');await expect(page.locator('#save-state')).toHaveText('Saved as draft');
  const stored=await(await page.request.get(endpoint+'/draft')).json();expect(stored.page.creator.socials).toHaveLength(8);
  expect((await page.request.post(endpoint+'/publish',{headers,data:{draftVersion:stored.page.draftVersion}})).status()).toBe(400);
  await page.locator('#social-list input:checked').first().uncheck();await page.locator('#social-list input:checked').first().uncheck();await expect(page.locator('#save-state')).toHaveText('Saved as draft');
  const reduced=await(await page.request.get(endpoint+'/draft')).json();expect(reduced.page.creator.socials).toHaveLength(6);
});
