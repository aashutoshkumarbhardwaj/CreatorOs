const {test,expect}=require('@playwright/test');
const fs=require('node:fs/promises');

async function login(page) {
  await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
  await page.goto('/login');
  await page.locator('#login-email').fill('creator@bio.test');
  await page.locator('#login-password').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'),page.locator('#email-login-form button[type=submit]').click()]);
  await page.waitForLoadState('load');
}

test('refresh and a new tab wait for critical shell CSS before the first content paint',async({page,context},info)=>{
  await login(page);
  for(const current of [page,await context.newPage()]) {
    await current.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    let release,heldResolve;
    const held=new Promise(r=>heldResolve=r),gate=new Promise(r=>release=r);
    await current.route('**/css/dashboard-layout.css*',async route=>{heldResolve();await gate;await route.continue().catch(()=>{});});
    await current.addInitScript(()=>{window.firstPaints=[];new PerformanceObserver(list=>window.firstPaints.push(...list.getEntries().map(e=>({name:e.name,time:e.startTime})))).observe({type:'paint',buffered:true});});
    const navigating=current===page?current.reload({waitUntil:'domcontentloaded'}):current.goto('/dashboard',{waitUntil:'domcontentloaded'});
    await held;
    // Explicit CSS fault injection: observe while held; this is not an app delay.
    await current.waitForTimeout(350);
    expect(await current.evaluate(()=>window.firstPaints)).toEqual([]);
    release();await navigating;
    await expect(current.locator('#sidebar')).toHaveCSS('display','flex');
    const assets=await current.evaluate(()=>['sidebar.css','upcoming-tools.css','global-assistant.css'].map(name=>({name,
      links:[...document.querySelectorAll('link[rel=stylesheet]')].filter(l=>new URL(l.href).pathname==='/css/'+name).map(l=>({parent:l.parentNode.tagName,ready:!!l.sheet}))
    })));
    for(const asset of assets)expect(asset.links,asset.name).toEqual([{parent:'HEAD',ready:true}]);
    await current.screenshot({path:info.outputPath(current===page?'refresh.png':'new-tab.png'),animations:'disabled'});
  }
});

test('suspended background fetches cannot capture navigation after hours idle',async({page},info)=>{
  await login(page);
  await page.clock.install();await page.clock.fastForward('04:00:00');
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  const requests=[];let release;
  const blocked=new Promise(r=>release=r);
  await page.route('**/integrations',async route=>{
    requests.push(route.request().resourceType());
    if(route.request().resourceType()==='fetch'){await blocked;await route.abort().catch(()=>{});}
    else await route.continue();
  });
  try {
    const navigation=page.waitForRequest(r=>r.isNavigationRequest()&&new URL(r.url()).pathname==='/integrations',{timeout:5000});
    await page.locator('#sidebar a[href="/integrations"]').click({noWaitAfter:true});
    await navigation;
    await expect(page).toHaveURL(/\/integrations$/);
    await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
    expect(requests).toEqual(['document']);
    await fs.writeFile(info.outputPath('idle-navigation.json'),JSON.stringify({requests,idleHours:4}));
  } finally {release();}
});

test('expired authentication opens sign-in rather than a cached private pane',async({page,context})=>{
  await login(page);
  await page.clock.install();await page.clock.fastForward(500);
  await page.locator('#sidebar a[href="/services/url-shortener"]').click();
  await expect(page).toHaveURL(/\/services\/url-shortener$/);
  await expect(page.locator('#url-shortener-input')).toBeEditable();
  const auth=(await context.cookies()).find(c=>c.name==='token');expect(auth).toBeTruthy();
  await context.addCookies([{...auth,expires:1}]);
  await page.locator('#sidebar').getByRole('link',{name:'Dashboard',exact:true}).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.locator('#email-login-form')).toBeVisible();
  await expect(page.locator('#main-content')).toHaveCount(0);
});

test('delayed destination CSS never exposes the next page without its styles',async({page},info)=>{
  await login(page);
  await page.addInitScript(()=>{
    window.unstyledPaints=[];
    new PerformanceObserver(list=>{for(const entry of list.getEntries()) {
      if(location.pathname==='/services/url-shortener')window.unstyledPaints.push({paint:entry.name,styled:[...document.styleSheets].some(s=>s.href?.includes('/css/titli.css'))});
    }}).observe({type:'paint',buffered:true});
  });
  let release,heldResolve;const gate=new Promise(r=>release=r),held=new Promise(r=>heldResolve=r);
  await page.route('**/css/titli.css*',async route=>{heldResolve();await gate;await route.continue().catch(()=>{});});
  try {
    await page.locator('#sidebar a[href="/services/url-shortener"]').click({noWaitAfter:true});
    await held;await page.waitForTimeout(500);
    const pending=await page.evaluate(()=>window.unstyledPaints);expect(pending).toEqual([]);
    release();await page.waitForLoadState('load');
    await expect(page.locator('#url-shortener-input')).toBeEditable();
    await expect.poll(()=>page.evaluate(()=>window.unstyledPaints.length)).toBeGreaterThan(0);
    const paints=await page.evaluate(()=>window.unstyledPaints);expect(paints.every(p=>p.styled)).toBe(true);
    await fs.writeFile(info.outputPath('stylesheet-paints.json'),JSON.stringify(paints,null,2));
    await page.screenshot({path:info.outputPath('shortener-styled.png'),animations:'disabled'});
  } finally {release();}
});

test('canceling an unsaved Bio departure and restoring history leaves the page usable',async({page})=>{
  await login(page);await page.goto('/bio?new=1');
  await page.locator('#bio-nav [data-section=editor]').click();
  const display=page.getByLabel('Display name',{exact:true});await display.fill('Unsaved recovery fixture');
  const prompt=page.waitForEvent('dialog',{timeout:10000});
  const clicked=page.locator('#sidebar').getByRole('link',{name:'Dashboard',exact:true}).click({noWaitAfter:true});
  const dialog=await prompt;expect(dialog.type()).toBe('beforeunload');await dialog.dismiss();await clicked;
  await expect(page).toHaveURL(/\/bio/);await expect(display).toBeEditable();await expect(display).toHaveValue('Unsaved recovery fixture');
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  const leaving=page.waitForEvent('dialog');
  const again=page.locator('#sidebar').getByRole('link',{name:'Dashboard',exact:true}).click({noWaitAfter:true});
  await (await leaving).accept();await again;await expect(page).toHaveURL(/\/dashboard$/);
  await page.goBack();await expect(page).toHaveURL(/\/bio/);
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  await expect(page.locator('#main-content')).not.toHaveAttribute('aria-busy','true');
});

test('content links retain native activation and the shell works without JavaScript',async({page,browser})=>{
  await login(page);
  const request=page.waitForRequest(r=>r.isNavigationRequest()&&new URL(r.url()).pathname==='/file-upload');
  await page.locator('.ov-metric[href="/file-upload"]').click();await request;
  await expect(page.locator('#library-list')).toHaveAttribute('aria-busy','false');
  await page.goBack();await expect(page.getByRole('heading',{name:'Dashboard',exact:true})).toBeVisible();
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  const native=await browser.newContext({storageState:await page.context().storageState(),javaScriptEnabled:false});
  try {
    const tab=await native.newPage();await tab.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
    await tab.goto('/dashboard');
    await tab.locator('#sidebar a[href="/services/url-shortener"]').click();
    await expect(tab).toHaveURL(/\/services\/url-shortener$/);await expect(tab.locator('#url-shortener-input')).toBeEditable();
    await expect(tab.locator('#workspace-navigation-loading')).toBeHidden();
  } finally {await native.close();}
});

test('native navigation keeps its destination skeleton painted until the response arrives',async({page},info)=>{
  await login(page);await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});await page.locator('#theme-toggle').click();
  await page.locator('#sidebarToggle').click();
  const states=[],frames=[];let collecting=false;
  page.on('console',message=>{if(message.text().startsWith('PENDING_FEEDBACK=')) {
    states.push(JSON.parse(message.text().slice(17)));collecting=true;
  }});
  await page.evaluate(()=>{
    const loading=document.getElementById('workspace-navigation-loading');
    new MutationObserver(()=>console.log('PENDING_FEEDBACK='+JSON.stringify({
      shown:!loading.hidden,height:loading.getBoundingClientRect().height,
      layout:document.getElementById('workspace-navigation-shape').dataset.layout,
      busy:document.getElementById('main-content').getAttribute('aria-busy'),
      motion:document.querySelector('.workspace-skeleton-line')?getComputedStyle(document.querySelector('.workspace-skeleton-line')).animationName:null
    }))).observe(loading,{attributes:true,attributeFilter:['hidden']});
  });
  await page.route('**/services/dm-automation',async route=>{
    await new Promise(resolve=>setTimeout(resolve,1200));await route.continue();
  });
  const cdp=await page.context().newCDPSession(page);
  cdp.on('Page.screencastFrame',event=>{
    if(collecting&&frames.length<100)frames.push(event.data);
    cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
  });
  page.on('framenavigated',frame=>{if(frame===page.mainFrame())collecting=false;});
  await cdp.send('Page.startScreencast',{format:'png',everyNthFrame:1});
  await page.locator('#sidebar a[href="/services/dm-automation"]').click();
  await page.waitForURL('**/services/dm-automation');
  await cdp.send('Page.stopScreencast');await cdp.detach();
  expect(states).toHaveLength(1);expect(states[0]).toMatchObject({shown:true,layout:'automations',busy:'true',motion:'none'});
  expect(states[0].height).toBeGreaterThan(500);expect(frames.length).toBeGreaterThan(0);
  await fs.writeFile(info.outputPath('mobile-dark-loading.png'),Buffer.from(frames.at(-1),'base64'));
  await fs.writeFile(info.outputPath('pending-feedback.json'),JSON.stringify({states,frameCount:frames.length},null,2));
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  await expect(page.getByRole('heading',{name:'AutoDM',exact:true})).toBeVisible();
});

test('sidebar uses spare height without a gap below Coming Soon or clipped controls',async({page},info)=>{
  await login(page);
  for(const [width,height] of [[1440,1100],[1920,1080],[1366,900],[900,800],[769,800],[768,800],[390,844],[360,640]]) {
    await page.setViewportSize({width,height});
    if(width<=768)await page.locator('#sidebarToggle').click();
    const geometry=await page.locator('#sidebar').evaluate(sidebar=>{
      const soon=sidebar.querySelector('#open-upcoming').getBoundingClientRect();
      const account=sidebar.querySelector('.sidebar-footer').getBoundingClientRect();
      return {gap:account.top-soon.bottom,overflow:document.documentElement.scrollWidth>innerWidth,
        small:[...sidebar.querySelectorAll('nav a,nav button')].filter(n=>n.getBoundingClientRect().height<44).map(n=>n.textContent.trim())};
    });
    expect(geometry.gap).toBeGreaterThanOrEqual(12);expect(geometry.gap).toBeLessThanOrEqual(40);
    expect(geometry.small).toEqual([]);expect(geometry.overflow).toBe(false);
    const signout=page.locator('#sidebar a[href="/logout"]');await signout.scrollIntoViewIfNeeded();await expect(signout).toBeInViewport();
    await page.screenshot({path:info.outputPath(`sidebar-${width}x${height}.png`),animations:'disabled'});
    if(width<=768)await page.keyboard.press('Escape');
  }
});
