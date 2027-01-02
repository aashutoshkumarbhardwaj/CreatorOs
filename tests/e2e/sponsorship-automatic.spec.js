const { test, expect } = require('@playwright/test');
async function open(page) {
  await page.goto('/login');
  await page.locator('#login-email').fill('creator@bio.test');
  await page.locator('#login-password').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'), page.locator('#email-login-form button[type=submit]').click()]);
  await page.goto('/services/sponsorship-calculator');
}
async function calculate(page) {
  const pending = page.waitForResponse(r => r.url().endsWith('/api/sponsorship/calculate') && r.request().method()==='POST');
  await page.getByRole('button',{name:'Calculate rate',exact:true}).click();
  const response = await pending;
  expect(response.ok(), await response.text()).toBe(true);
  return (await response.json()).data;
}
test('automatic quote, saving, AI review failures and stale review handling work on mobile and desktop', async ({page},info) => {
  const errors=[]; page.on('pageerror', e=>errors.push(e.message));
  await open(page);
  await expect(page.locator('[name=estimateMode]')).toHaveValue('auto');
  await page.locator('[name=platform]').selectOption('youtube');
  await page.locator('[name=followers]').fill('4000');
  await page.locator('[name=avgViews]').fill('2000');
  const quote = await calculate(page);
  expect(quote.mode).toBe('platform_heuristic');
  await expect(page.getByText('NO MATCHING BENCHMARK')).toHaveCount(0);
  await expect(page.locator('.result-panel')).toContainText('No documented benchmark matches');
  await page.getByRole('button',{name:'Save this estimate'}).click();
  await expect(page.locator('#estimate-save-status')).toContainText('Estimate saved');
  await expect(page.locator('#saved-estimates-list')).toContainText('youtube');
  await page.route('**/api/sponsorship/review', route=>route.fulfill({json:{success:true,data:{review:{summary:'Verify your recent median views.',considerations:['This estimate uses modeled CPM.'],negotiationTips:['Agree usage rights separately.'],provider:'synthetic-fixture',model:'fixture'}}}}));
  await page.getByRole('button',{name:'Review estimate with AI'}).click();
  await expect(page.locator('#ai-pricing-review')).toContainText('Verify your recent median views.');
  await expect(page.locator('#ai-pricing-review')).toContainText('Your calculated quote is unchanged.');
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:info.outputPath(`automatic-${width}.png`),fullPage:true,animations:'disabled'});
  }
  await page.unroute('**/api/sponsorship/review');
  await page.route('**/api/sponsorship/review', route=>route.fulfill({status:503,json:{success:false,message:'AI review is unavailable.'}}));
  await page.getByRole('button',{name:'Review estimate with AI'}).click();
  await expect(page.locator('#ai-pricing-review')).toContainText('Your calculated estimate is still available.');
  await expect(page.locator('.anchor-amount')).not.toHaveText('—');
  await page.locator('[name=avgViews]').fill('3000');
  await expect(page.getByRole('button',{name:'Review estimate with AI'})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Save this estimate'})).toBeDisabled();
  expect(errors).toEqual([]);
});
test('explicit evidence mode offers a working metric fallback', async ({page}) => {
  await open(page);
  await page.locator('[name=followers]').fill('1000');
  await page.locator('[name=estimateMode]').selectOption('evidence');
  await calculate(page);
  await expect(page.getByText('NO MATCHING BENCHMARK')).toBeVisible();
  await page.getByRole('button',{name:'Estimate from my metrics'}).click();
  await expect(page.locator('.anchor-amount')).toBeVisible();
  await expect(page.locator('.result-panel')).toContainText('Views are assumed at 15%');
});
test('public YouTube calculator defaults to automatic and handles small audiences without a manual quote', async ({page}) => {
  await page.goto('/sponsorship-calculator/youtube');
  await expect(page.locator('#pub-mode')).toHaveValue('auto');
  await expect(page.locator('#pub-basis')).toHaveText('Platform Heuristic');
  await page.locator('#pub-followers').fill('1000');
  await page.locator('#pub-submit').click();
  await expect(page.locator('#pub-basis')).toHaveText('Platform Heuristic');
  await expect(page.locator('#pub-quote')).not.toHaveText('Custom quote needed');
});
