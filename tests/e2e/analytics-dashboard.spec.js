const {test,expect}=require('@playwright/test');
async function login(page,email='analytics@bio.test'){
  await page.goto('/login');await page.locator('input[name=email]').fill(email);await page.locator('input[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL(/dashboard/),page.locator('form[action="/login"] button[type=submit]').click()]);
}
async function capture(page,info,name){
  await page.evaluate(()=>{document.activeElement?.blur();scrollTo({top:0,behavior:'instant'});});
  await page.screenshot({path:info.outputPath(name+'.png'),fullPage:true,animations:'disabled'});
}

test('each analytics tab has a distinct useful panel, remembers URL state and supports keyboard/history',async({page},info)=>{
  const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  await login(page);await page.goto('/services/analytics-dashboard');
  await expect(page.getByRole('heading',{name:'Analytics',exact:true})).toBeVisible();
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
  await expect(page.getByRole('heading',{name:'Audience activity',exact:true})).toBeVisible();
  await expect(page.locator('#trafficChartHost svg')).toHaveCount(1);await capture(page,info,'overview-desktop');
  const expected=[['traffic','Links & traffic'],['bio','Smart Bio performance'],['pages','Pages & files'],['intelligence','Analyze a public content link'],['vitals','Page speed']];
  for(const [view,heading] of expected){
    await page.locator('[data-analytics-tab="'+view+'"]').click();
    await expect(page).toHaveURL(new RegExp('view='+view));
    await expect(page.getByRole('tabpanel')).toHaveCount(1);
    await expect(page.getByRole('tabpanel').getByRole('heading',{name:heading,exact:true})).toBeVisible();
    if(view==='pages')await expect(page.getByRole('table').filter({hasText:'Published page'})).toContainText('Studio field notes');
    await capture(page,info,'view-'+view);
  }
  await page.goBack();await expect(page.locator('#analytics-panel-intelligence')).toBeVisible();
  await page.locator('[data-analytics-tab=all]').focus();await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-analytics-tab=traffic]')).toBeFocused();await expect(page.locator('#analytics-panel-traffic')).toBeVisible();
  await page.keyboard.press('End');await expect(page.locator('#analytics-panel-vitals')).toBeVisible();
  await page.keyboard.press('Home');await expect(page.locator('#analytics-panel-all')).toBeVisible();
  await page.locator('#overview-series').selectOption('bioViews');await expect(page.locator('#trafficChartHost svg')).toHaveAttribute('aria-label',/Smart Bio views/);
  expect(requests.filter(url=>/\/api\/analytics\/(summary|live-count)|\/bio\/api\/pages/.test(url))).toEqual([]);
  expect(requests.some(url=>/chart\.js|three\.min\.js/.test(url))).toBe(false);expect(errors).toEqual([]);
});

test('period, selected link, refresh and CSV stay consistent; public page rows open the exact route',async({page},info)=>{
  await login(page);await page.goto('/services/analytics-dashboard?view=traffic&link=analytics-guide-0&range=30');
  const before=await page.locator('#analytics-data').textContent();
  await page.locator('#globalDateRangeSelect').selectOption('7');
  await expect(page).toHaveURL(/range=7/);await expect(page).toHaveURL(/link=analytics-guide-0/);await expect(page.locator('#analytics-panel-traffic')).toBeVisible();
  const summary=await page.request.get('/api/analytics/summary?range=7&link=analytics-guide-0');const payload=await summary.json();
  await expect(page.getByRole('tabpanel').locator('dd').first()).toHaveText(payload.data.summaryCards.traffic.value.toLocaleString('en-IN'));
  const exported=await page.request.get(await page.locator('#exportCsvBtn').getAttribute('href'));
  expect(exported.ok()).toBe(true);expect(await exported.text()).toContain('analytics-guide-0');expect(await exported.text()).not.toContain('Resource 1');
  await page.getByRole('button',{name:'Refresh data'}).click();await expect(page).toHaveURL(/refresh=1/);
  expect(await page.locator('#analytics-data').textContent()).not.toBe(before);
  await page.locator('[data-analytics-tab=pages]').click();
  const link=page.getByRole('link',{name:'Open Studio field notes in a new tab'});await expect(link).toHaveAttribute('href','/resources/analytics-public-guide');
  const opened=await page.request.get(await link.getAttribute('href'));expect(opened.status()).toBe(200);expect(await opened.text()).toContain('synthetic public resource');
  await expect(page.getByRole('tabpanel')).not.toContainText('Private draft notes');await capture(page,info,'filtered-pages');
});

test('Bio submissions load only on request, paginate and escape text; analyzer has pending/error/retry states',async({page},info)=>{
  await login(page);await page.goto('/services/analytics-dashboard?view=bio');
  await page.getByRole('button',{name:'View submissions'}).first().click();await expect(page.locator('#bio-submissions-status')).toHaveText('50 submissions loaded.');
  await page.getByRole('button',{name:'Load more'}).click();await expect(page.locator('#bio-submissions-status')).toHaveText('51 submissions loaded.');
  await expect(page.locator('#bio-submissions-list script')).toHaveCount(0);await capture(page,info,'bio-submissions');
  await page.locator('[data-analytics-tab=intelligence]').click();
  await page.locator('#contentAnalyzerUrl').fill('https://www.instagram.com/reel/ABC123/');
  let release;const gate=new Promise(resolve=>release=resolve);
  await page.route('**/api/analytics/analyze-url',async route=>{await gate;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({success:false,message:'Provider temporarily unavailable.'})});});
  await page.getByRole('button',{name:'Analyze link'}).click();await expect(page.getByRole('button',{name:'Analyzing…'})).toBeDisabled();
  await capture(page,info,'analyzer-pending');release();await expect(page.locator('#contentAnalyzerResult')).toContainText('Provider temporarily unavailable');
  await expect(page.locator('#contentAnalyzerUrl')).toHaveValue('https://www.instagram.com/reel/ABC123/');
  await page.unroute('**/api/analytics/analyze-url');await page.getByRole('button',{name:'Analyze link'}).click();
  await expect(page.locator('#contentAnalyzerResult')).toContainText('Instagram');await expect(page.locator('#contentAnalyzerResult')).toContainText('does not yet have a verified live data adapter');
  await capture(page,info,'analyzer-ready');
});

test('all reports fit mobile/tablet/desktop, retain dark contrast and support reduced motion',async({page},info)=>{
  await login(page);await page.goto('/services/analytics-dashboard');
  for(const width of [320,360,390,768,1024,1440,1920]){
    await page.setViewportSize({width,height:900});
    for(const view of ['all','traffic','bio','pages','intelligence','vitals']){
      await page.locator('[data-analytics-tab="'+view+'"]').click();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' '+view).toBe(true);
    }
    await page.locator('[data-analytics-tab=all]').click();if([390,768,1440].includes(width))await capture(page,info,'responsive-'+width);
  }
  await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>document.documentElement.dataset.theme='dark');
  await page.setViewportSize({width:390,height:844});await capture(page,info,'dark-mobile');
  const ratios=await page.locator('.ax-page').evaluate(root=>{
    const rgb=text=>text.match(/[\d.]+/g).slice(0,3).map(Number);
    const luminance=channels=>channels.map(x=>{x/=255;return x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4);}).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);
    const bg=luminance(rgb(getComputedStyle(root).backgroundColor));
    return ['h1','p','.ax-tab.is-active'].map(selector=>{const fg=luminance(rgb(getComputedStyle(root.querySelector(selector)).color));return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);});
  });
  expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5);
});

test('empty accounts and no-JavaScript navigation offer meaningful next actions',async({browser},info)=>{
  const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  try{const page=await context.newPage();await login(page,'analytics-empty@bio.test');await page.goto('/services/analytics-dashboard');
    await expect(page.getByRole('status').filter({hasText:'No activity recorded yet'})).toBeVisible();
    for(const view of ['traffic','bio','pages','vitals']){
      await page.locator('[data-analytics-tab="'+view+'"]').click();await expect(page).toHaveURL(new RegExp('view='+view));await expect(page.getByRole('tabpanel')).toHaveCount(1);
    }
    await page.locator('[data-analytics-tab=traffic]').click();await page.locator('#globalDateRangeSelect').selectOption('7');await page.getByRole('button',{name:'Apply',exact:true}).click();
    await expect(page).toHaveURL(/range=7/);await expect(page.getByRole('link',{name:'Create a short link ↗',exact:true})).toBeVisible();await capture(page,info,'no-js-empty');
  }finally{await context.close();}
});


test('the Details action opens the selected owned Bio rather than the first profile',async({page})=>{
  await login(page);await page.goto('/services/analytics-dashboard?view=bio');
  const row=page.getByRole('row').filter({hasText:'@analytics-second-profile'});const link=row.getByRole('link',{name:'Details'});
  const href=await link.getAttribute('href');expect(href).toMatch(/\/bio\/analytics\?page=[a-f0-9]{24}$/);
  await link.click();await expect(page).toHaveURL(new RegExp('page='+href.split('page=')[1]));
  const state=await page.locator('#bio-bootstrap').textContent();const parsed=JSON.parse(state);
  expect(JSON.stringify(parsed.page||parsed)).toContain('analytics-second-profile');
});
