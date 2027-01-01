const {test,expect}=require('@playwright/test');
const socials=['https://instagram.com/header.studio','https://x.com/headerstudio','https://youtube.com/@headerstudio','https://github.com/headerstudio','https://portfolio.example.org/'];
test('profile icons sit below the identity and the chevron controls only the description in preview and public readers',async({page,context,browser},info)=>{
  await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
  await page.goto('/login');await page.locator('[name=email]').fill('creator@bio.test');await page.locator('[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'),page.locator('form[action="/login"] button[type=submit]').click()]);
  const headers={'x-csrf-token':(await context.cookies()).find(c=>c.name==='_csrf').value};
  const created=await(await page.request.post('/services/creator-pages/pages',{headers,data:{title:'The studio notes'}})).json();const endpoint='/services/creator-pages/pages/'+created.page._id;
  const saved=await page.request.patch(endpoint,{headers,data:{draftVersion:0,useSavedProfiles:false,templateId:'aurora',creator:{name:'Ashu',username:'ashu',description:'Design, stories and useful ideas from my studio.',socials},content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'A few notes from the studio.'}]}]}}});expect(saved.ok()).toBe(true);
  await page.goto(endpoint+'/edit');const reader=page.locator('#preview-body .reader'),toggle=reader.getByRole('button',{name:'Show creator description',exact:true}),panel=reader.locator('.author-bio-wrap');
  await expect(reader.locator('.resource-profile-links a')).toHaveCount(5);await expect(panel).toBeHidden();
  await expect(toggle).toBeVisible();await toggle.click();await expect(panel).toBeVisible();await expect(panel).toHaveCSS('opacity','1');await expect(panel).toContainText('Design, stories and useful ideas from my studio.');await expect(reader.getByRole('button',{name:'Hide creator description',exact:true})).toHaveAttribute('aria-expanded','true');
  await panel.locator('p').click();await expect(panel).toBeVisible();
  await reader.getByRole('button',{name:'Hide creator description',exact:true}).press('Space');await expect(panel).toBeHidden();
  await reader.getByRole('button',{name:'Show creator description',exact:true}).press('Enter');await expect(panel).toBeVisible();
  await expect(panel).toHaveCSS('opacity','1');await page.screenshot({path:info.outputPath('editor-expanded.png'),fullPage:true});
  await page.locator('.identity:not(.accounts) summary').click();await page.locator('#creator-description').fill('');await expect(reader.locator('.author-bio-toggle')).toBeHidden();await expect(panel).toBeHidden();await expect(reader.locator('.resource-profile-links a')).toHaveCount(5);
  await page.locator('#creator-description').fill('Design, stories and useful ideas from my studio.');await expect(reader.getByRole('button',{name:'Show creator description',exact:true})).toBeVisible();await expect(page.locator('#save-state')).toContainText('Saved as draft');
  await page.getByRole('button',{name:'Publish',exact:true}).click();await page.locator('#cp-publish-ai-seo-check').uncheck();await page.getByRole('button',{name:'Publish now',exact:true}).click();await expect(page.locator('#save-state')).toContainText('Published');
  const url=await page.locator('#published-link a').getAttribute('href'),visitor=await browser.newContext(),publicPage=await visitor.newPage();await visitor.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));await visitor.route('https://instagram.com/**',r=>r.fulfill({contentType:'text/html',body:'Exact profile destination fixture'}));
  try{
    await publicPage.goto(url);const profile=publicPage.locator('.author'),description=profile.locator('.author-bio-wrap');
    for(const width of [320,360,390,768,1366,1440,1920]){
      await publicPage.setViewportSize({width,height:900});await expect(description).toBeHidden();await profile.getByRole('button',{name:'Show creator description',exact:true}).click();await expect(description).toBeVisible();await expect(description).toContainText('Design, stories and useful ideas from my studio.');await expect(description).toHaveCSS('opacity','1');await expect(profile.locator('.author-bio-chevron')).toHaveCSS('transform','matrix(-1, 0, 0, -1, 0, 0)');
      const dimensions=await profile.locator('.resource-profile-links a').evaluateAll(links=>links.map(a=>({width:a.getBoundingClientRect().width,height:a.getBoundingClientRect().height,top:a.getBoundingClientRect().top})));expect(dimensions.every(r=>r.width>=44&&r.height>=44)).toBe(true);
      if(width>=390)expect(new Set(dimensions.map(r=>Math.round(r.top))).size).toBe(1);
      expect(await publicPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      if([390,1440].includes(width))await publicPage.screenshot({path:info.outputPath('public-expanded-'+width+'.png'),fullPage:true});
      await profile.getByRole('button',{name:'Hide creator description',exact:true}).click();await expect(description).toBeHidden();await expect(profile.locator('.author-bio-chevron')).toHaveCSS('transform','none');
      if(width===390)await publicPage.screenshot({path:info.outputPath('public-collapsed-390.png'),fullPage:true});
    }
    await publicPage.emulateMedia({reducedMotion:'reduce'});await profile.getByRole('button',{name:'Show creator description',exact:true}).focus();await publicPage.keyboard.press('Space');await expect(description).toBeVisible();await expect(description).toHaveCSS('animation-name','none');await expect(profile.locator('.author-bio-chevron')).toHaveCSS('transition-duration','0s');await publicPage.keyboard.press('Enter');await expect(description).toBeHidden();
    const popup=publicPage.waitForEvent('popup');await profile.getByRole('link',{name:'Instagram',exact:true}).click();const opened=await popup;await opened.waitForLoadState();expect(opened.url()).toBe(socials[0]);await opened.close();await expect(description).toBeHidden();
  }finally{await visitor.close();}
});
