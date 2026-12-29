const {test,expect}=require('@playwright/test');
async function login(page) {
  await page.goto('/login'); await page.locator('#login-email').fill('creator@bio.test'); await page.locator('#login-password').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'),page.locator('#email-login-form button[type=submit]').click()]);
  await page.goto('/services/content-os');
}
test('production board supports real content editing and reference layouts',async({page},info)=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await login(page);
  const token=await page.locator('meta[name=csrf-token]').getAttribute('content');
  for(const [title,status,platform] of [['Audio Chain Comparison','idea','youtube'],['Batching 8 Shorts','idea','tiktok'],['Sponsor Rate Negotiation Script','scripting','youtube'],['Minimalist Studio Lighting','filming','youtube'],['How I Price Brand Integrations','editing','linkedin'],['Desk Setup and Camera Rig','ready','youtube']]) {
    const response=await page.request.post('/services/content-os/api/items',{headers:{'X-CSRF-Token':token},data:{title,status,platform,description:'Production notes',tags:['reference-fixture']}}); expect(response.ok()).toBe(true);
  }
  await page.reload();
  await expect(page.locator('.kanban-card').first()).toBeVisible();
  await page.getByRole('button',{name:'Sponsor Rate Negotiation Script',exact:true}).click();
  await page.locator('#modal-input-sponsored').check();
  await page.locator('[data-production-step=idea]').check();
  await page.locator('[data-production-step=script]').check();
  await page.locator('#modal-input-deadline').fill(new Date().toISOString().slice(0,10)+'T12:00');
  await page.getByRole('button',{name:'Save Content Item',exact:true}).click();
  await expect(page.locator('#modal-item-backdrop')).toBeHidden();
  const sponsor=page.locator('.kanban-card').filter({hasText:'Sponsor Rate Negotiation Script'});
  await expect(sponsor).toContainText('2/4');
  await expect(sponsor.locator('.sponsor-pill')).toHaveText('Sponsor');
  await page.getByRole('button',{name:'Sponsored',exact:true}).click();
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  await page.getByRole('button',{name:'Due this week',exact:true}).click();
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  await page.getByRole('button',{name:'All',exact:true}).click();
  await page.getByLabel('Search content',{exact:true}).fill('lighting');
  await expect(page.locator('.kanban-card')).toHaveCount(1);
  await page.getByLabel('Search content',{exact:true}).clear();
  await expect(page.locator('.kanban-card')).toHaveCount(6);
  await page.getByRole('button',{name:'Move to next stage: Sponsor Rate Negotiation Script',exact:true}).click();
  await expect(page.locator('#col-filming')).toContainText('Sponsor Rate Negotiation Script');
  await page.reload();
  await expect(page.locator('#col-filming')).toContainText('Sponsor Rate Negotiation Script');
  for(const width of [320,360,390,768,1366,1440,1920]) {
    await page.setViewportSize({width,height:1000});await page.evaluate(()=>window.scrollTo(0,0));
    const layout=await page.evaluate(()=>({width:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>innerWidth+1 && getComputedStyle(el).visibility!=='hidden').map(el=>({tag:el.tagName,id:el.id,className:String(el.className)})).slice(0,8)}));
    expect(layout.width,JSON.stringify(layout)).toBeLessThanOrEqual(width);
    await page.screenshot({path:info.outputPath('board-'+width+'.png'),fullPage:true,animations:'disabled'});
  }
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  const contrast=await page.evaluate(()=>{
    const rgb=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number);
    const lum=s=>rgb(s).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}).reduce((v,x,i)=>v+x*[.2126,.7152,.0722][i],0);
    return ['.card-edit','.stat-value','.os-tab-btn','#btn-open-new-item','#btn-open-ai-modal'].map(selector=>{
      const el=document.querySelector(selector), surface=selector.startsWith('#btn-')?el:(el.closest('.kanban-card,.os-stat-card')||document.querySelector('.content'));
      const a=lum(getComputedStyle(el).color),b=lum(getComputedStyle(surface).backgroundColor);
      return {selector,color:getComputedStyle(el).color,bg:getComputedStyle(surface).backgroundColor,inline:surface.getAttribute('style'),surface:getComputedStyle(surface).getPropertyValue('--co-surface'),ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
    });
  });
  for(const check of contrast)expect(check.ratio,JSON.stringify(check)).toBeGreaterThanOrEqual(4.5);
  await page.screenshot({path:info.outputPath('board-dark.png'),fullPage:true});
  for(const tab of ['calendar','ideas','script','folders','ai','integrations','kanban']) {
    await page.locator('.os-tab-btn[data-tab="'+tab+'"]').click();
    await expect(page.locator('#view-'+tab)).toBeVisible();
  }
  await page.locator('[data-tab=integrations]').click();
  await page.getByRole('button',{name:'Download Notion payload',exact:true}).click();
  await expect(page.locator('#export-status')).toContainText('Choose the content item');
  const option=page.locator('#export-item-select option').filter({hasText:'Minimalist Studio Lighting'});
  await page.locator('#export-item-select').selectOption(await option.getAttribute('value'));
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download Notion payload',exact:true}).click();
  expect((await download).suggestedFilename()).toBe('creatoros-notion-export.json');
  await expect(page.locator('#export-status')).toContainText('No external provider was contacted');
  await page.locator('[data-tab=kanban]').click();
  await page.getByRole('button',{name:'Add to Editing',exact:true}).click();
  await expect(page.locator('#modal-input-status')).toHaveValue('editing');
  await page.locator('#modal-input-title').fill('A new edited draft');
  await page.getByRole('button',{name:'Save Content Item',exact:true}).click();
  await expect(page.locator('#col-editing')).toContainText('A new edited draft');
  await page.getByRole('button',{name:'A new edited draft',exact:true}).click();
  await page.keyboard.press('Escape');await expect(page.locator('#modal-item-backdrop')).toBeHidden();
  expect(errors).toEqual([]);
});

test('non-UTC date edits, comments and script revisions preserve content',async({browser})=>{
  const context=await browser.newContext({timezoneId:'Asia/Kolkata'});
  const page=await context.newPage();
  await login(page);
  const token=await page.locator('meta[name=csrf-token]').getAttribute('content');
  const created=await page.request.post('/services/content-os/api/items',{headers:{'X-CSRF-Token':token},data:{title:'Revision test script',platform:'youtube',type:'script',status:'scripting',deadlineAt:'2027-01-09T10:00:00.000Z',scriptDetails:{hook:'Original hook',body:'Original body',cta:'Subscribe'}}});
  expect(created.ok()).toBe(true);const item=(await created.json()).item;
  await page.reload();await page.getByRole('button',{name:'Revision test script',exact:true}).click();
  await expect(page.locator('#modal-input-deadline')).toHaveValue('2027-01-09T15:30');
  await page.locator('#modal-input-description').fill('Unsaved local note');
  await page.locator('#modal-comment-text').fill('Please review the opening');
  await page.locator('#btn-post-comment').click();
  await expect(page.locator('#comments-thread-list')).toContainText('Please review the opening');
  await page.getByRole('button',{name:'Save Content Item',exact:true}).click();
  await expect(page.locator('#modal-item-backdrop')).toBeHidden();
  const saved=(await (await page.request.get('/services/content-os/api/items/'+item._id)).json()).item;
  expect(saved.deadlineAt).toBe('2027-01-09T10:00:00.000Z');expect(saved.description).toBe('Unsaved local note');
  await page.locator('[data-tab=script]').click();
  await page.locator('#script-items-list li').filter({hasText:'Revision test script'}).click();
  await page.locator('#script-body-input').fill('Current script body');
  await page.locator('#btn-save-script').click();
  await expect(page.locator('#script-save-status')).toHaveText('Script saved.');
  await page.locator('#script-body-input').fill('Second script body');await page.locator('#btn-save-script').click();
  await expect(page.locator('#script-save-status')).toHaveText('Script saved.');
  await page.request.put('/services/content-os/api/items/'+item._id,{headers:{'X-CSRF-Token':token},data:{title:'External edit'}});
  await page.locator('#script-body-input').fill('Stale local writing');await page.locator('#btn-save-script').click();
  await expect(page.locator('#script-save-status')).toContainText('changed');
  const final=(await (await page.request.get('/services/content-os/api/items/'+item._id)).json()).item;
  expect(final.title).toBe('External edit');expect(final.scriptDetails.body).toBe('Second script body');
  await context.close();
});
