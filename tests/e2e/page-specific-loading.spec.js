const {test,expect}=require('@playwright/test');
const fs=require('node:fs/promises');
async function login(page) {
  await page.route('https://fonts.googleapis.com/**',route=>route.fulfill({contentType:'text/css',body:''}));
  await page.goto('/login');await page.locator('#login-email').fill('creator@bio.test');await page.locator('#login-password').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'),page.locator('#email-login-form button[type=submit]').click()]);
}
const cases=[
  ['/services/url-shortener','shortener'],['/my-links','links'],['/file-upload','library'],['/bio','bio-editor'],
  ['/services/creator-crm','crm-board'],['/services/content-os','content-board'],['/services/content-os?tab=calendar','calendar'],
  ['/services/dm-automation','automations'],['/services/analytics-dashboard','analytics'],['/settings','settings'],
  ['/integrations','integrations'],['/suggestions','caption-studio'],['/services/sponsorship-calculator','calculator'],
];
test('destination loading follows each page and never prevents native navigation',async({page},info)=>{
  await login(page);const errors=[];page.on('pageerror',error=>errors.push(error.message));
  for(const [path,layout] of cases) {
    await page.goto('/dashboard');
    await page.route('http://127.0.0.1:3087'+path,async route=>{await new Promise(resolve=>setTimeout(resolve,800));await route.continue();});
    const flags=[],snapshots=[],frames=[];let collecting=false;
    const listener=message=>{
      if(message.text().startsWith('NATIVE_CLICK='))flags.push(message.text().slice(13));
      if(message.text().startsWith('NATIVE_SHAPE=')){snapshots.push(JSON.parse(message.text().slice(13)));collecting=true;}
    };
    const committed=frame=>{if(frame===page.mainFrame())collecting=false;};
    page.on('console',listener);page.on('framenavigated',committed);
    await page.evaluate(({path,layout})=>{
      const link=document.createElement('a');link.id='test-destination';link.href=path;link.textContent=layout;document.querySelector('.topbar').append(link);
      window.addEventListener('click',event=>{if(event.target.id==='test-destination')console.log('NATIVE_CLICK='+event.defaultPrevented);});
      const loading=document.getElementById('workspace-navigation-loading');
      new MutationObserver(()=>{
        if(!loading.hidden){const shape=document.getElementById('workspace-navigation-shape');console.log('NATIVE_SHAPE='+JSON.stringify({layout:shape.dataset.layout,nodes:shape.querySelectorAll('*').length}));}
      }).observe(loading,{attributes:true,attributeFilter:['hidden']});
    },{path,layout});
    const cdp=await page.context().newCDPSession(page);
    cdp.on('Page.screencastFrame',event=>{if(collecting && frames.length<8)frames.push(event.data);cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});});
    await cdp.send('Page.startScreencast',{format:'png',everyNthFrame:1});
    await page.locator('#test-destination').click();
    await page.waitForURL(url=>url.pathname===path.split('?')[0] && (!path.includes('?') || url.search==='?'+path.split('?')[1]));
    await cdp.send('Page.stopScreencast');await cdp.detach();
    expect(snapshots[0]?.layout).toBe(layout);expect(snapshots[0]?.nodes).toBeGreaterThan(8);expect(snapshots[0]?.nodes).toBeLessThan(180);
    expect(frames.length,layout+' paints while waiting').toBeGreaterThan(0);
    await fs.writeFile(info.outputPath(layout+'.png'),Buffer.from(frames[Math.min(1,frames.length-1)],'base64'));
    await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
    expect(flags).toEqual(['false']);page.off('console',listener);page.off('framenavigated',committed);await page.unroute('http://127.0.0.1:3087'+path);
  }
  expect(errors).toEqual([]);
});

test('ready library data replaces loading immediately even with paused animation frames',async({page},info)=>{
  await login(page);const timings=[];
  page.on('console',message=>{if(message.text().startsWith('LIBRARY_RENDER='))timings.push(Number(message.text().slice(15)));});
  await page.addInitScript(()=>{
    if(location.pathname!=='/file-upload')return;
    window.requestAnimationFrame=()=>0;
    let ready;
    const original=window.fetch;
    window.fetch=async(...args)=>{
      const response=await original(...args);
      if(String(args[0]).endsWith('/services/creator-pages/pages')) {
        const json=response.json.bind(response);response.json=async()=>{const data=await json();ready=performance.now();return data;};
      }
      return response;
    };
    document.addEventListener('DOMContentLoaded',()=>{
      const list=document.getElementById('library-list');
      new MutationObserver(()=>{if(ready && list.getAttribute('aria-busy')==='false')console.log('LIBRARY_RENDER='+(performance.now()-ready));}).observe(list,{attributes:true,attributeFilter:['aria-busy']});
    });
  });
  await page.goto('/file-upload');await expect(page.locator('#library-list')).toHaveAttribute('aria-busy','false');
  await expect(page.locator('#library-list .workspace-skeleton')).toHaveCount(0);
  await expect(page.locator('#storage-summary')).toContainText('Your library');
  expect(timings.length).toBeGreaterThan(0);expect(timings[0]).toBeLessThan(30);
  await fs.writeFile(info.outputPath('data-render-timing.json'),JSON.stringify({dataReadyToRenderMs:timings[0]},null,2));
});

test('canceled local actions, modified clicks, new tabs, downloads and history do not leave a loader',async({page})=>{
  await login(page);
  await page.evaluate(()=>{
    const link=document.createElement('a');link.id='test-local-action';link.href='/services/content-os';link.textContent='Local action';link.addEventListener('click',event=>event.preventDefault());document.querySelector('.topbar').append(link);
  });
  await page.locator('#test-local-action').click();await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  await page.evaluate(()=>{const link=document.createElement('a');link.id='test-late-action';link.href='/services/content-os';link.textContent='Late local action';document.querySelector('.topbar').append(link);window.addEventListener('click',event=>{if(event.target.id==='test-late-action')event.preventDefault();});});
  await page.locator('#test-late-action').click();await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  const popup=page.context().waitForEvent('page');await page.locator('#sidebar a[href="/services/url-shortener"]').click({modifiers:['ControlOrMeta']});const tab=await popup;await tab.close();
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();
  await page.evaluate(()=>{const link=document.createElement('a');link.id='test-download';link.href='/dashboard';link.download='fixture.html';link.textContent='Download';document.querySelector('.topbar').append(link);});
  const download=page.waitForEvent('download');await page.locator('#test-download').click();await download;
  await expect(page.locator('#workspace-navigation-loading')).toBeHidden();await expect(page.locator('#main-content')).not.toHaveAttribute('aria-busy','true');
});
