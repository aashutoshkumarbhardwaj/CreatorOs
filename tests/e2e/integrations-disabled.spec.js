const {test,expect}=require('@playwright/test');
test('disabled MCP keeps setup honest and the reference layout responsive',async({page},info)=>{
  test.skip(process.env.TEST_CREATOROS_MCP==='1','Requires the disabled fixture');
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/login');
  await page.locator('[name=email]').fill('creator@bio.test');
  await page.locator('[name=password]').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'),page.locator('form[action="/login"] button[type=submit]').click()]);
  await page.goto('/integrations');
  await expect(page.getByRole('heading',{name:'Integrations',exact:true})).toBeVisible();
  await expect(page.locator('#agent-gateway-label')).toHaveText('MCP gateway disabled');
  await expect(page.locator('#agent-handshake')).toHaveCount(0);
  const state=await (await page.request.get('/integrations/status')).json();
  expect(state).toEqual({enabled:false,endpoint:null,toolCount:0});
  for(const width of [1440,390]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath('disabled-'+width+'.png'),fullPage:true});
  }
  expect(errors).toEqual([]);
});
