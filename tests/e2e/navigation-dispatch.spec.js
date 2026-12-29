const {test,expect}=require('@playwright/test');
const fs=require('node:fs/promises');

test('document requests start immediately without animation-frame or skeleton waits',async({page},info)=>{
  await page.route('https://fonts.googleapis.com/**',route=>route.fulfill({contentType:'text/css',body:''}));
  await page.goto('/login');await page.locator('#login-email').fill('creator@bio.test');await page.locator('#login-password').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'),page.locator('#email-login-form button[type=submit]').click()]);
  const measurements=[];let clickedAt;
  page.on('console',message=>{if(message.text().startsWith('NAV_DISPATCH_CLICK='))clickedAt=Number(message.text().slice(19));});
  for(const mode of ['normal','paused-frames','without-loading']) {
    if(mode==='without-loading')await page.route('**/js/workspace-navigation.js*',route=>route.fulfill({contentType:'application/javascript',body:''}));
    for(let sample=0;sample<3;sample++) {
      await page.goto('/dashboard');await page.waitForLoadState('load');
      await page.evaluate(paused=>{
        if(paused)window.requestAnimationFrame=()=>0;
        window.addEventListener('click',event=>{
          if(event.target.closest('a[href="/services/url-shortener"]'))console.log('NAV_DISPATCH_CLICK='+(performance.timeOrigin+performance.now()));
        },{capture:true});
      },mode==='paused-frames');
      const pending=page.waitForRequest(request=>request.isNavigationRequest() && new URL(request.url()).pathname==='/services/url-shortener');
      await page.locator('#sidebar a[href="/services/url-shortener"]').click();
      const request=await pending;
      const response=await request.response();expect(response).not.toBeNull();await response.finished();
      expect(request.timing().startTime).toBeGreaterThan(0);
      measurements.push({mode,sample:sample+1,clickToRequestMs:request.timing().startTime-clickedAt});
    }
  }
  const medians=Object.fromEntries(['normal','paused-frames','without-loading'].map(mode=>[mode,measurements.filter(row=>row.mode===mode).map(row=>row.clickToRequestMs).sort((a,b)=>a-b)[1]]));
  await fs.writeFile(info.outputPath('navigation-dispatch.json'),JSON.stringify({measurements,medians},null,2));
  console.log('NAV_DISPATCH_MEDIANS='+JSON.stringify(medians));
  expect(Number.isFinite(medians['paused-frames'])).toBe(true);
  for(const value of Object.values(medians))expect(value).toBeGreaterThanOrEqual(0);
  // Compare with native navigation in the same run; browser/automation dispatch
  // itself has an environmental cost unrelated to the loading presentation.
  expect(medians['paused-frames']-medians['without-loading']).toBeLessThan(20);
  expect(medians.normal-medians['without-loading']).toBeLessThan(20);
});
