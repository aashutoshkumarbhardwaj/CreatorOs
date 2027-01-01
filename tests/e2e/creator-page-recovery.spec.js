const { test, expect } = require('@playwright/test');
async function openDraft(page, context, email = 'creator@bio.test') {
  await context.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.goto('/login');
  await page.locator('[name=email]').fill(email);
  await page.locator('[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'), page.locator('form[action="/login"] button[type=submit]').click()]);
  const headers = { 'x-csrf-token': (await context.cookies()).find(c => c.name === '_csrf').value };
  const result = await (await page.request.post('/services/creator-pages/pages', { headers, data: { title: 'Saved in the cloud' } })).json();
  const endpoint = '/services/creator-pages/pages/' + result.page._id;
  await page.goto(endpoint + '/edit');
  await expect(page.locator('#creator-editor')).toHaveAttribute('data-editor-ready','1');
  await expect(page.locator('.tiptap')).toBeVisible();
  return { endpoint, headers };
}
test('failed saves retain all edits through reload and retry before publishing', async ({ page, context }, info) => {
  const { endpoint } = await openDraft(page, context);
  await page.route('**' + endpoint, route => route.request().method() === 'PATCH'
    ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Storage temporarily unavailable. Retry saving.' }) }) : route.continue());
  await page.locator('#page-title').fill('My recovered studio');
  await page.locator('#page-description').fill('Keep this introduction too.');
  await page.locator('.identity:not(.accounts) summary').click();
  await page.locator('#creator-name').fill('Recovered Creator');
  await page.locator('#creator-website').fill('https://portfolio.example.org/studio');
  await page.locator('#quick-styles [data-theme-id="winter-radio"]').click();
  await page.locator('.tiptap').fill('These important notes must survive a refresh.');
  await expect(page.locator('#save-state')).toContainText('Storage temporarily unavailable');
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await page.screenshot({path:info.outputPath('save-failure-1440.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await expect(page.locator('.sidebar')).toHaveCSS('visibility','hidden');
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('save-failure-390.png'),fullPage:true});
  await page.setViewportSize({width:1440,height:1000});
  await page.reload();
  await expect(page.locator('#page-title')).toHaveValue('My recovered studio');
  await expect(page.locator('#page-description')).toHaveValue('Keep this introduction too.');
  await expect(page.locator('.tiptap')).toContainText('These important notes must survive a refresh.');
  await expect(page.locator('#creator-name')).toHaveValue('Recovered Creator');
  await expect(page.locator('#preview-body .reader')).toHaveAttribute('data-look','winter-radio');
  await expect(page.locator('#preview-body .resource-profile-links a')).toHaveAttribute('href','https://portfolio.example.org/studio');
  await page.unroute('**' + endpoint);
  await page.getByRole('button', { name: 'Retry save', exact: true }).click();
  await expect(page.locator('#save-state')).toContainText('Saved as draft');
  await page.reload();
  await expect(page.locator('#page-title')).toHaveValue('My recovered studio');
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await page.locator('#cp-publish-ai-seo-check').uncheck();
  await page.getByRole('button', { name: 'Publish now', exact: true }).click();
  await expect(page.locator('#save-state')).toContainText('Published');
  await page.screenshot({ path: info.outputPath('recovered-and-published.png'), fullPage: true });
});
test('an edit survives reloading before the autosave debounce', async ({ page, context }) => {
  await openDraft(page, context);
  page.on('dialog', dialog => dialog.accept());
  await page.locator('#page-title').fill('Before the first network save');
  await page.reload();
  await expect(page.locator('#page-title')).toHaveValue('Before the first network save');
});

test('browsers without live-tab locks can review and restore a recovery copy without a reload loop',async({page,context})=>{
  await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
  const {endpoint}=await openDraft(page,context);page.on('dialog',dialog=>dialog.accept());
  await page.route('**'+endpoint,route=>route.request().method()==='PATCH'?route.fulfill({status:503,contentType:'application/json',body:'{"error":"Offline fixture"}'}):route.continue());
  await page.locator('#page-title').fill('Recover without Web Locks');await page.locator('.tiptap').fill('Keep this page content too.');await expect(page.locator('#save-state')).toContainText('Offline fixture');
  await page.reload();await expect(page.locator('#restore-local')).toBeVisible();
  await page.locator('#restore-local').click();await expect(page.locator('#page-title')).toHaveValue('Recover without Web Locks');await expect(page.locator('#save-state')).toContainText('Offline fixture');
  await page.reload();await expect(page.locator('#restore-local')).toBeVisible();
  await page.unroute('**'+endpoint);await page.locator('#restore-local').click();
  await expect(page.locator('#page-title')).toHaveValue('Recover without Web Locks');await expect(page.locator('.tiptap')).toContainText('Keep this page content too.');
  await expect(page.locator('#save-state')).toHaveText('Saved as draft');
  await page.reload();await expect(page.locator('#page-title')).toHaveValue('Recover without Web Locks');await expect(page.locator('#draft-recovery')).toBeHidden();
});

test('failed replacement backup and cloud save retain the original recovery source',async({page,context})=>{
  await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}));
  const {endpoint}=await openDraft(page,context);page.on('dialog',dialog=>dialog.accept());
  await page.route('**'+endpoint,route=>route.request().method()==='PATCH'?route.fulfill({status:503,contentType:'application/json',body:'{"error":"Cloud unavailable"}'}):route.continue());
  await page.locator('#page-title').fill('Do not discard my only recovery');await expect(page.locator('#save-state')).toContainText('Cloud unavailable');
  await page.reload();await expect(page.locator('#restore-local')).toBeVisible();
  await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(this===localStorage)throw new DOMException('Quota full','QuotaExceededError');return original.call(this,k,v);};});
  await page.locator('#restore-local').click();await expect(page.locator('#page-title')).toHaveValue('Do not discard my only recovery');await expect(page.locator('#save-state')).toContainText('Cloud unavailable');await expect(page.locator('#recovery-message')).toContainText('backup is unavailable');
  await page.reload();await expect(page.locator('#restore-local')).toBeVisible();
  await page.unroute('**'+endpoint);await page.locator('#restore-local').click();await expect(page.locator('#page-title')).toHaveValue('Do not discard my only recovery');await expect(page.locator('#save-state')).toHaveText('Saved as draft');
});

test('a stale tab preserves local edits and requires explicit restoration over the newer cloud version', async ({ page, context }, info) => {
  const { endpoint, headers } = await openDraft(page, context);
  page.on('dialog', dialog => dialog.accept());
  const remote = await page.request.patch(endpoint, { headers, data: { title: 'Newer cloud draft', draftVersion: 0 } });
  expect(remote.ok()).toBe(true);
  await page.locator('#page-title').fill('Keep my local version');
  await expect(page.locator('#recovery-message')).toContainText('Another save changed');
  await expect(page.locator('#page-title')).toBeDisabled();
  await page.getByRole('button', { name:'Review saved draft',exact:true }).click();
  await expect(page.locator('#page-title')).toHaveValue('Newer cloud draft');
  await expect(page.locator('#restore-local')).toBeVisible();
  await page.screenshot({path:info.outputPath('conflict-review.png'),fullPage:true});
  await page.getByRole('button',{name:'Restore local edits',exact:true}).click();
  await expect(page.locator('#page-title')).toHaveValue('Keep my local version');
  await expect(page.locator('#save-state')).toHaveText('Saved as draft');
  await page.reload();await expect(page.locator('#page-title')).toHaveValue('Keep my local version');
});

test('a creator can keep the cloud draft and continue editing after a conflict', async ({page,context})=>{
  const {endpoint,headers}=await openDraft(page,context);page.on('dialog',dialog=>dialog.accept());
  expect((await page.request.patch(endpoint,{headers,data:{title:'Keep the cloud copy',draftVersion:0}})).ok()).toBe(true);
  await page.locator('#page-title').fill('Obsolete device edit');await expect(page.locator('#recovery-message')).toContainText('Another save changed');
  await page.locator('#keep-cloud').click();await expect(page.locator('#page-title')).toHaveValue('Keep the cloud copy');await expect(page.locator('#page-title')).toBeEnabled();
  await expect(page.locator('#creator-editor')).toHaveAttribute('data-editor-ready','1');
  await page.locator('#page-title').fill('Continue from the cloud copy');await expect(page.locator('#save-state')).toHaveText('Saved as draft');
  await page.reload();await expect(page.locator('#page-title')).toHaveValue('Continue from the cloud copy');await expect(page.locator('#draft-recovery')).toBeHidden();
});

test('opener-created tabs retain separate recovery copies when one tab successfully saves', async ({page,context})=>{
  const {endpoint}=await openDraft(page,context);let allowFirst=false,allowBoth=false;
  await context.route('**'+endpoint,route=>{
    if(route.request().method()!=='PATCH'||allowBoth||(allowFirst&&route.request().frame().page()===page))return route.continue();
    return route.fulfill({status:503,contentType:'application/json',body:'{"error":"Temporary storage failure"}'});
  });
  await page.locator('#page-title').fill('First tab edit');await expect(page.locator('#save-state')).toContainText('Temporary storage failure');
  const popupPromise=page.waitForEvent('popup');await page.evaluate(url=>window.open(url,'_blank'),endpoint+'/edit');const second=await popupPromise;second.on('dialog',dialog=>dialog.accept());
  await expect(second.locator('#keep-cloud')).toBeVisible();await second.locator('#keep-cloud').click();await expect(second.locator('#page-title')).toBeEnabled();
  await expect(second.locator('#creator-editor')).toHaveAttribute('data-editor-ready','1');
  await second.locator('#page-title').fill('Second tab edit');await expect(second.locator('#save-state')).toContainText('Temporary storage failure');
  const copies=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('creatoros:page-recovery:')));
  expect((await copies()).length).toBe(2);
  allowFirst=true;await page.locator('#retry-save').click();await expect(page.locator('#save-state')).toHaveText('Saved as draft');
  expect((await copies()).length).toBe(1);await expect(second.locator('#page-title')).toHaveValue('Second tab edit');
  await second.reload();await expect(second.locator('#page-title')).toHaveValue('First tab edit');await expect(second.locator('#restore-local')).toBeVisible();
  allowBoth=true;await second.locator('#restore-local').click();await expect(second.locator('#page-title')).toHaveValue('Second tab edit');await expect(second.locator('#save-state')).toHaveText('Saved as draft');
  await second.close();
});

test('a slow save acknowledgement cannot clear a newer edit recovery copy', async ({page,context})=>{
  const {endpoint}=await openDraft(page,context);page.on('dialog',dialog=>dialog.accept());
  let release,started;const gate=new Promise(resolve=>{release=resolve;});const requestStarted=new Promise(resolve=>{started=resolve;});let first=true;
  await page.route('**'+endpoint,async route=>{
    if(route.request().method()!=='PATCH')return route.continue();
    if(!first)return route.fulfill({status:503,contentType:'application/json',body:'{"error":"Storage temporarily offline"}'});
    first=false;const response=await route.fetch();started();await gate;await route.fulfill({response});
  });
  await page.locator('#page-title').fill('Earlier save');await requestStarted;
  await page.locator('#page-title').fill('Newer edit during save');release();await expect(page.locator('#save-state')).toContainText('Storage temporarily offline');
  await page.reload();await expect(page.locator('#page-title')).toHaveValue('Newer edit during save');
  await page.unroute('**'+endpoint);await page.locator('#retry-save').click();await expect(page.locator('#save-state')).toHaveText('Saved as draft');
});

test('sign-in HTML and denied storage preserve edits and block publication until saving succeeds', async ({ page, context }) => {
  const {endpoint}=await openDraft(page,context);
  let publishes=0;
  page.on('request',request=>{if(request.method()==='POST'&&request.url().endsWith('/publish'))publishes++;});
  await page.route('**'+endpoint,route=>route.request().method()==='PATCH' ? route.fulfill({status:200,contentType:'text/html',body:'<h1>Sign in</h1>'}) : route.continue());
  await page.locator('#page-title').fill('Retain this while signed out');
  await expect(page.locator('#save-state')).toContainText('Sign in again');
  await page.getByRole('button',{name:'Publish',exact:true}).click();await page.locator('#cp-publish-ai-seo-check').uncheck();await page.locator('#cp-confirm-publish').click();
  await expect(page.locator('#save-state')).toContainText('Sign in again');expect(publishes).toBe(0);
  expect(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('creatoros:page-recovery:')))).toBe(true);
  await page.unroute('**'+endpoint);await page.locator('#retry-save').click();await expect(page.locator('#save-state')).toHaveText('Saved as draft');
  await page.route('**'+endpoint,route=>route.request().method()==='PATCH' ? route.fulfill({status:503,contentType:'application/json',body:'{"error":"Storage offline"}'}) : route.continue());
  await page.evaluate(()=>{Storage.prototype.setItem=function(){throw new DOMException('Blocked','QuotaExceededError');};});
  await page.locator('#page-title').fill('Download when device storage is blocked');
  await expect(page.locator('#recovery-message')).toContainText('backup is unavailable');
  const download=page.waitForEvent('download');await page.locator('#download-draft').click();expect((await download).suggestedFilename()).toBe('creator-page-recovery.json');
});

test('premium content pages match preview and public reading without another network request', async ({page,context,browser},info)=>{
  const {endpoint,headers}=await openDraft(page,context,'page-premium@bio.test');
  const text=Array.from({length:300},(_,i)=>'note'+i).join(' ');
  const content={type:'doc',content:[{type:'paragraph',content:[{type:'text',text,marks:[{type:'bold'},{type:'link',attrs:{href:'https://example.org/full-guide'}}]}]}]};
  expect((await page.request.patch(endpoint,{headers,data:{draftVersion:0,content}})).ok()).toBe(true);
  await page.reload();await expect(page.locator('#word-count')).toHaveText('300 / 500 words');
  const preview=page.locator('#preview-body');await expect(preview.locator('.reader-page-status')).toHaveText('Page 1 of 3');
  await preview.getByRole('button',{name:'Page 2',exact:true}).click();await expect(preview.locator('.reader-leaf:visible')).toContainText('note100');await expect(preview.locator('.reader-leaf:visible strong')).toBeVisible();
  await page.getByRole('button',{name:'Publish',exact:true}).click();await page.locator('#cp-publish-ai-seo-check').uncheck();await page.locator('#cp-confirm-publish').click();await expect(page.locator('#save-state')).toContainText('Published');
  const url=await page.locator('#published-link a').getAttribute('href');
  const visitor=await browser.newContext();await visitor.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));const reader=await visitor.newPage();
  const errors=[];reader.on('pageerror',e=>errors.push(e.message));
  try{
    let releaseReader;const ready=new Promise(resolve=>{releaseReader=resolve;});
    await reader.route('**/js/creator-reader-pages.js*',async route=>{await ready;await route.continue();});
    const opening=reader.goto(url);
    await expect(reader.locator('.reader-leaf')).toHaveCount(3);
    await expect(reader.locator('.reader-leaf').first()).toBeVisible();
    await expect(reader.locator('.reader-leaf').last()).toBeHidden();
    releaseReader();await opening;
    let requests=0;reader.on('request',request=>{if(['fetch','xhr','document'].includes(request.resourceType()))requests++;});
    for(const width of [320,390,768,1440]){
      await reader.setViewportSize({width,height:900});
      await reader.getByRole('button',{name:'Page 3',exact:true}).click();
      await expect(reader.locator('.reader-leaf:visible')).toContainText('note299');
      await expect(reader.locator('.reader-page-status')).toHaveText('Page 3 of 3');
      await expect(reader.getByRole('button',{name:'Next',exact:true})).toBeDisabled();
      await expect(reader.locator('.reader-leaf:visible a')).toHaveAttribute('href','https://example.org/full-guide');
      expect(await reader.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      if([390,1440].includes(width))await reader.screenshot({path:info.outputPath('public-page-3-'+width+'.png'),fullPage:true});
      await reader.getByRole('button',{name:'Previous',exact:true}).press('Enter');await expect(reader.locator('.reader-page-status')).toHaveText('Page 2 of 3');
    }
    expect(requests).toBe(0);expect(errors).toEqual([]);
    const noJs=await browser.newContext({javaScriptEnabled:false});const plain=await noJs.newPage();await plain.goto(url);await expect(plain.locator('#published-content')).toContainText('note299');await expect(plain.locator('.reader-pagination')).toBeHidden();await expect(plain.locator('.reader-leaf').last()).toBeVisible();await noJs.close();
    const missingScript=await visitor.newPage();await missingScript.route('**/js/creator-reader-pages.js*',route=>route.abort());await missingScript.goto(url);await expect(missingScript.locator('.reader-leaf').last()).toBeVisible();await expect(missingScript.locator('.reader-pagination')).toBeHidden();await missingScript.close();
  }finally{await visitor.close();}
});
