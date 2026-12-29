const {test,expect}=require('@playwright/test');
const sample={success:true,source:'huggingface',result:{captions:[
  '5 lighting tweaks that make talking-head videos look like a studio.\n\nStart with your key light and a little negative fill. What will you try first?',
  'Build a practical filming checklist:\n\n1. Position your key light above eye level.\n2. Soften the shadows.\n3. Add a little depth behind you.',
  'Make your next filming day simple. Start with one light, then shape the shadows.'
],hashtags:['#CreatorSetup','#VideoLighting','#TalkingHead','#StudioGear','#FilmmakingTips'],keywords:['studio lighting','negative fill'],ctas:['Save this for your next filming day.','Which lighting tweak will you try?','See the full guide in my bio.'],emojis:['✨','💡'],hashtagGuidance:'Topic relevance only; volume and reach are not measured.'}};
async function login(page) {
  await page.goto('/suggestions');
  if(page.url().includes('/login')) {
    await page.locator('#login-email').fill('caption-studio@bio.test');await page.locator('#login-password').fill('BioBrowserTest123!');
    await page.locator('#email-login-form button[type=submit]').click();await page.goto('/suggestions');
  }
  await expect(page.getByRole('heading',{name:'AI Caption & Hashtag Studio',exact:true})).toBeVisible();
}
async function stub(page,delay=0) {
  await page.route('**/suggestions',async route=>{
    if(route.request().method()!=='POST')return route.continue();
    if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
    await route.fulfill({json:sample});
  });
}
async function generate(page) {await page.locator('#topicInput').fill('5 lighting tweaks that make talking-head videos look like a studio');await page.locator('#generateBtn').click();await expect(page.locator('.studio-draft')).toHaveCount(3);}

test('reference studio edits, inserts, copies and saves exact private drafts with safe replay',async({page},info)=>{
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{if(window.fixtureClipboardFail)throw Error('blocked');window.fixtureCopied=text;}}}));
  await login(page);await stub(page,300);
  await page.locator('#topicInput').fill('5 lighting tweaks that make talking-head videos look like a studio');
  await page.locator('#generateBtn').click();await expect(page.locator('#studioSkeleton')).toBeVisible();await expect(page.locator('#regenerateBtn')).toBeDisabled();
  await expect(page.locator('.studio-draft')).toHaveCount(3);
  await page.locator('#caption-draft-1').fill('My editable lighting checklist.');
  await expect(page.locator('#activeDraftLabel')).toHaveText('Editing Draft #2');
  await page.locator('#hashtagList button').first().click();await page.locator('#ctaList button').first().click();
  await expect(page.locator('#caption-draft-1')).toHaveValue('My editable lighting checklist.\n\n#CreatorSetup\n\nSave this for your next filming day.');
  await page.locator('#hashtagList button').first().click();await expect(page.locator('#studioFeedback')).toContainText('already');
  await page.locator('.studio-draft').nth(1).getByRole('button',{name:'Copy',exact:true}).click();
  expect(await page.evaluate(()=>window.fixtureCopied)).toContain('My editable lighting checklist.');
  await page.evaluate(()=>{window.fixtureClipboardFail=true;});
  await page.locator('#copyAllTags').click();await expect(page.locator('#studioFeedback')).toContainText('blocked');
  const longCaption='A'.repeat(2100)+'\n\nA complete private draft.';
  await page.locator('#caption-draft-1').fill(longCaption);
  const saveRequest=page.waitForRequest(request=>request.url().endsWith('/suggestions/drafts')&&request.method()==='POST');
  const saveResponse=page.waitForResponse(response=>response.url().endsWith('/suggestions/drafts'));
  await page.locator('#saveCaptionDraftBtn').click();const payload=(await saveRequest).postDataJSON();const response=await saveResponse;expect(response.status()).toBe(201);
  const {item}=await response.json();await expect(page.locator('#saveCaptionDraftBtn')).toHaveText('Saved to Content OS');
  const stored=await (await page.request.get('/services/content-os/api/items/'+item._id)).json();expect(stored.item.description).toBe(longCaption);expect(stored.item.scriptDetails.body).toBe(longCaption);expect(stored.item.status).toBe('idea');
  const replay=await page.request.post('/suggestions/drafts',{headers:{'X-CSRF-Token':await page.locator('#captionStudio').getAttribute('data-csrf')},data:payload});expect((await replay.json()).item._id).toBe(item._id);
  await page.locator('#caption-draft-1').fill(sample.result.captions[1]);
  for(const width of [320,360,390,768,1366,1440,1920]) {
    await page.setViewportSize({width,height:1000});await page.evaluate(()=>window.scrollTo(0,0));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath('studio-'+width+'.png'),fullPage:true,animations:'disabled'});
  }
  await page.setViewportSize({width:1440,height:1000});await page.locator('#theme-toggle').click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.screenshot({path:info.outputPath('studio-dark-1440.png'),fullPage:true,animations:'disabled'});
  await page.setViewportSize({width:390,height:1000});await page.screenshot({path:info.outputPath('studio-dark-390.png'),fullPage:true,animations:'disabled'});
  await page.locator('[data-platform="x"]').press('Enter');await expect(page.locator('[data-platform="x"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#statusBannerMessage')).toContainText('Existing drafts still use Instagram');
  await page.locator('#resetStudio').click();await expect(page.locator('#topicInput')).toHaveValue('');await expect(page.locator('.studio-draft')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('errors preserve edits, changed save keys are safe, reset rejects late results and counts block overflow',async({page})=>{
  await login(page);await stub(page);await generate(page);await page.locator('#caption-draft-0').fill('Keep my edited caption.');
  await page.unroute('**/suggestions');await page.route('**/suggestions',route=>route.request().method()==='POST' ? route.fulfill({status:503,json:{success:false,message:'Fixture provider unavailable',retryable:true}}):route.continue());
  await page.locator('#regenerateBtn').click();await expect(page.locator('#statusRetryBtn')).toBeVisible();await expect(page.locator('#caption-draft-0')).toHaveValue('Keep my edited caption.');
  await page.locator('#caption-draft-0').fill('X'.repeat(2201));await expect(page.locator('#saveCaptionDraftBtn')).toBeDisabled();await expect(page.locator('#caption-count-0')).toContainText('over budget');
  await page.locator('.studio-draft').first().getByRole('button',{name:'Copy + tags',exact:true}).click();await expect(page.locator('#studioFeedback')).toContainText('exceeds');
  await page.locator('#hashtagList button').first().click();await expect(page.locator('#studioFeedback')).toContainText('exceed');
  await page.unroute('**/suggestions');await stub(page,700);await page.locator('#statusRetryBtn').click();await expect(page.locator('#studioSkeleton')).toBeVisible();await page.locator('#resetStudio').click();
  await page.waitForTimeout(900);await expect(page.locator('.studio-draft')).toHaveCount(0);await expect(page.locator('#topicInput')).toHaveValue('');
});

test('language, tone, format, brand retry and optional account-scoped device history work',async({page})=>{
  await login(page);await stub(page);
  await page.locator('#studioAdvanced summary').click();await page.locator('#languageSelect').selectOption('hindi');await page.locator('#lengthSelect').selectOption('short');
  await page.locator('[data-tone="professional"]').press('Space');await page.locator('#contentType').selectOption('carousel');
  const request=page.waitForRequest(request=>request.url().endsWith('/suggestions')&&request.method()==='POST');await generate(page);
  expect((await request).postDataJSON()).toMatchObject({language:'hindi',length:'short',tone:'professional',contentType:'carousel'});
  await page.reload();await page.locator('#studioAdvanced summary').click();await expect(page.locator('#studioHistory button')).toHaveCount(0);
  await page.locator('#rememberStudio').check();await generate(page);await page.reload();await page.locator('#studioAdvanced summary').click();
  await expect(page.locator('#studioHistory button')).toHaveCount(1);await page.locator('#studioHistory button').click();await expect(page.locator('.studio-draft')).toHaveCount(3);
  await page.locator('#rememberStudio').uncheck();await expect(page.locator('#studioHistory button')).toHaveCount(0);
  await page.route('**/services/content-os/api/brand-profiles',route=>route.fulfill({status:503,json:{success:false}}));await page.reload();await page.locator('#studioAdvanced summary').click();await expect(page.locator('#retryBrandProfiles')).toBeVisible();
  await page.unroute('**/services/content-os/api/brand-profiles');await page.locator('#retryBrandProfiles').click();await expect(page.locator('#brandProfileStatus')).toContainText('optional');
});

test('all studio-only presets stay editable after saving, opening Content OS and reloading',async({page})=>{
  await login(page);await stub(page);
  for(const platform of ['x','facebook','reddit','youtube_shorts','threads']) {
    await page.goto('/suggestions');
    if(['facebook','reddit','youtube_shorts'].includes(platform)) {await page.locator('#studioAdvanced summary').click();await page.locator('#extraPlatform').selectOption(platform);}
    else await page.locator(`[data-platform="${platform}"]`).click();
    const title='Caption workflow '+platform;
    await page.locator('#topicInput').fill(title);await page.locator('#generateBtn').click();await expect(page.locator('.studio-draft')).toHaveCount(3);
    const caption=platform==='youtube_shorts' ? 'A'.repeat(2500) : 'A private caption for '+platform;
    await page.locator('#caption-draft-0').fill(caption);
    const response=page.waitForResponse(response=>response.url().endsWith('/suggestions/drafts'));
    await page.locator('#saveCaptionDraftBtn').click();const {item}=await (await response).json();
    await page.goto('/services/content-os');await page.locator('#os-search-input').fill(title);
    await page.getByRole('button',{name:title,exact:true}).click();
    await expect(page.locator('#modal-input-platform')).toHaveValue(platform);await expect(page.locator('#modal-input-description')).toHaveValue(caption);
    await expect(page.locator(`.platform-checkbox[value="${platform}"]`)).toBeChecked();
    await page.locator('#modal-input-description').fill(caption+' edited');await page.getByRole('button',{name:'Save Content Item',exact:true}).click();
    await expect(page.locator('#modal-item-backdrop')).toBeHidden();await page.reload();await page.locator('#os-search-input').fill(title);
    await page.getByRole('button',{name:title,exact:true}).click();await expect(page.locator('#modal-input-platform')).toHaveValue(platform);
    const stored=await (await page.request.get('/services/content-os/api/items/'+item._id)).json();expect(stored.item.description).toBe(caption+' edited');
    await page.keyboard.press('Escape');
  }
});
