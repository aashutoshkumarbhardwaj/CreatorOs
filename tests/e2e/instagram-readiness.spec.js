const { test, expect } = require('@playwright/test');
test.skip(process.env.TEST_INSTAGRAM_READINESS!=='1','Requires the explicit isolated missing-settings fixture.');
test('AutoDM shows actual missing settings and Connect never bypasses secure configuration', async ({page,request}, info) => {
  const anonymous=await request.get('/api/instagram/configuration',{maxRedirects:0});expect([302,401]).toContain(anonymous.status());
  await page.goto('/login');await page.locator('[name=email]').fill('creator@bio.test');await page.locator('[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'),page.locator('form[action="/login"] button[type=submit]').click()]);
  await page.goto('/services/dm-automation?instagram=not-configured');
  const status=page.locator('#ad-configuration-status');await expect(status).toContainText('Instagram sign-in setup needs attention');
  await status.locator('summary').click();await expect(status).toContainText('INSTAGRAM_LOGIN_CONFIG_ID');await expect(status).toContainText('DM_TOKEN_ENCRYPTION_KEY');
  await expect(status).not.toContainText('INSTAGRAM_APP_SECRET — missing');
  const api=await (await page.request.get('/api/instagram/configuration')).json();expect(api.ready).toBe(false);expect(api.checks.filter(c=>c.status==='missing').map(c=>c.name)).toEqual(['INSTAGRAM_LOGIN_CONFIG_ID','DM_TOKEN_ENCRYPTION_KEY']);
  expect(JSON.stringify(api)).not.toContain('synthetic-readiness-secret');
  const connect=await page.request.get('/api/instagram/oauth/connect',{maxRedirects:0});expect(connect.headers().location).toBe('/services/dm-automation?instagram=not-configured');
  for(const width of [1440,390]){await page.setViewportSize({width,height:950});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);await page.screenshot({path:info.outputPath('readiness-'+width+'.png'),fullPage:true,animations:'disabled'});}
});
