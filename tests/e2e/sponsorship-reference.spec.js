const { test, expect } = require('@playwright/test');
const fs = require('node:fs/promises');
async function openCalculator(page) {
  await page.goto('/login');
  await page.locator('#login-email').fill('creator@bio.test');
  await page.locator('#login-password').fill('BioBrowserTest123!');
  await Promise.all([page.waitForURL('**/dashboard'),page.locator('#email-login-form button[type=submit]').click()]);
  await page.goto('/services/sponsorship-calculator');
  await expect(page.getByRole('heading',{name:'Sponsorship Rate Calculator',exact:true})).toBeVisible();
}
async function calculate(page) {
  const pending = page.waitForResponse(r => r.url().endsWith('/api/sponsorship/calculate') && r.request().method()==='POST');
  await page.getByRole('button',{name:'Calculate rate',exact:true}).click();
  const response = await pending;
  expect(response.ok(),await response.text()).toBe(true);
  await expect(page.locator('.anchor-amount')).not.toHaveText('—');
  return (await response.json()).data;
}
test('reference quote, exact copy/download, stale input guards, reset and responsive themes',async({page},info)=>{
  const errors=[]; page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedEstimate=text;}}}));
  await openCalculator(page);
  await expect(page.getByRole('button',{name:'Copy quote',exact:true})).toBeDisabled();
  await page.locator('[name=followers]').fill('25000');
  await page.locator('[name=avgViews]').fill('18000');
  await page.locator('[name=engagementRate]').fill('5.2');
  const result=await calculate(page);
  expect(result.suggestedQuote).toBe(40000);
  await expect(page.locator('#effective-cpm')).toContainText('2,222.22');
  await expect(page.locator('.badge-retro')).toHaveText('Micro cohort');
  await page.getByRole('button',{name:'Copy quote',exact:true}).press('Enter');
  expect(await page.evaluate(()=>window.copiedEstimate)).toContain('₹40,000');
  expect(await page.evaluate(()=>window.copiedEstimate)).toContain('Published asking-rate comparison');
  await expect(page.locator('#estimate-save-status')).toHaveText('Quote copied.');
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download estimate'}).click();
  const file=await download;
  const text=await fs.readFile(await file.path(),'utf8');
  expect(text).toContain('Methodology: creator-valuation.v1');
  expect(text).toContain('https://www.digitalberries.co.in/');
  for (const width of [320,360,390,768,1366,1440,1920]) {
    await page.setViewportSize({width,height:1000});
    await page.evaluate(()=>window.scrollTo(0,0));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath('sponsorship-'+width+'.png'),fullPage:true,animations:'disabled'});
  }
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.screenshot({path:info.outputPath('sponsorship-dark-1920.png'),fullPage:true,animations:'disabled'});
  await page.locator('[name=avgViews]').fill('20000');
  await expect(page.getByRole('button',{name:'Copy quote',exact:true})).toBeDisabled();
  await expect(page.getByRole('button',{name:'Save this estimate'})).toBeDisabled();
  await expect(page.locator('.badge-retro')).toHaveText('Inputs changed');
  await page.getByRole('button',{name:'Facebook',exact:true}).click();
  await expect(page.locator('[name=estimateMode]')).toHaveValue('platform_heuristic');
  await expect(page.getByLabel('Average shares per post',{exact:true})).toBeVisible();
  await page.getByLabel('Average shares per post',{exact:true}).fill('-1');
  await page.getByRole('button',{name:'Instagram',exact:true}).click();
  await expect(page.locator('[name=avgShares]')).toBeDisabled();
  await page.locator('[name=estimateMode]').selectOption('platform_heuristic');
  await page.locator('[name=engagementRate]').fill('1');
  await page.locator('[name=contentType]').selectOption('story');
  const discounted=await calculate(page);
  const discounts=discounted.breakdown.filter(line=>line.target<0);
  expect(discounts.length).toBe(2);
  for(const line of discounts) await expect(page.locator('.breakdown-section')).toContainText(line.label);
  expect(discounted.breakdown.reduce((sum,line)=>sum+line.target,0)).toBeCloseTo(discounted.suggestedQuote,1);
  await page.screenshot({path:info.outputPath('sponsorship-discount-1920.png'),fullPage:true});
  await page.locator('#deal-details').evaluate(el=>el.open=true);
  await page.locator('[name=deliverables]').fill('0');
  await page.locator('#deal-details').evaluate(el=>el.open=false);
  await page.getByRole('button',{name:'Calculate rate',exact:true}).click();
  await expect(page.locator('#deal-details')).toHaveAttribute('open','');
  await expect(page.locator('[name=deliverables]')).toBeFocused();
  await page.getByRole('button',{name:'Reset',exact:true}).click();
  await expect(page.locator('[name=platform]')).toHaveValue('instagram');
  await expect(page.getByRole('button',{name:'Instagram',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[name=contentType]')).toHaveValue('reel');
  await expect(page.locator('[name=estimateMode]')).toHaveValue('evidence');
  await expect(page.locator('[name=followers]')).toBeEmpty();
  await expect(page.locator('[name=avgShares]')).toBeHidden();
  await expect(page.locator('.anchor-amount')).toHaveText('—');
  expect(errors).toEqual([]);
});

test('every platform and deliverable works with honest calculation modes and currency labels',async({page})=>{
  await openCalculator(page);
  await page.locator('[name=followers]').fill('25000');
  await page.locator('[name=avgViews]').fill('18000');
  await page.locator('[name=engagementRate]').fill('5.2');
  for (const platform of ['instagram','facebook','threads','x','reddit','youtube','linkedin','podcast','newsletter']) {
    await page.locator('[name=platform]').selectOption(platform);
    const heuristic=['instagram','facebook','threads','x','reddit'].includes(platform);
    await page.locator('[name=estimateMode]').selectOption(heuristic?'platform_heuristic':'evidence');
    if (!heuristic) {
      await page.locator('#deal-details').evaluate(el=>el.open=true);
      await page.locator('[name=manualRate]').fill('12500');
    }
    const formats=await page.locator(`[name=contentType] option[data-platform="${platform}"]`).evaluateAll(options=>options.map(option=>option.value));
    for (const format of formats) {
      await page.locator('[name=contentType]').selectOption(format);
      const result=await calculate(page);
      expect(result.platform).toBe(platform); expect(result.format).toBe(format);
      expect(result.mode).toBe(heuristic?'platform_heuristic':'user_scenario');
      expect(result.benchmark).toBeNull();
      await expect(page.locator('.result-panel')).toContainText(heuristic?'Heuristic':'YOUR PRICING SCENARIO');
    }
  }
  for(const [market,currency,label] of [['US','USD','United States · USD'],['GB','GBP','United Kingdom · GBP'],['OTHER','EUR','Other · EUR']]) {
    await page.locator('[name=market]').selectOption(market);
    await page.locator('[name=currency]').selectOption(currency);
    await expect(page.locator('#market-badge')).toContainText(label);
    const result=await calculate(page); expect(result.currency).toBe(currency); expect(result.suggestedQuote).toBe(12500);
  }
});

test('failed requests, clipboard denial and late calculations preserve inputs and never enable stale actions',async({page})=>{
  await openCalculator(page);
  await page.locator('[name=followers]').fill('25000');
  const api='**/api/sponsorship/calculate';
  await page.route(api,route=>route.fulfill({status:503,json:{success:false,message:'Fixture temporarily unavailable'}}));
  await page.getByRole('button',{name:'Calculate rate',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Fixture temporarily unavailable');
  await page.getByRole('button',{name:'Review inputs'}).click();
  await expect(page.locator('[name=followers]')).toBeFocused();
  await expect(page.locator('[name=followers]')).toHaveValue('25000');
  await page.unroute(api);
  await calculate(page);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw new Error('Denied');}}}));
  await page.getByRole('button',{name:'Copy quote',exact:true}).click();
  await expect(page.locator('#estimate-save-status')).toContainText('Clipboard unavailable');
  await page.route(api,async route=>{
    await new Promise(resolve=>setTimeout(resolve,300));
    await route.continue().catch(()=>{});
  });
  await page.getByRole('button',{name:'Calculate rate',exact:true}).click();
  await expect(page.getByRole('button',{name:'Calculating…'})).toBeDisabled();
  await page.locator('[name=followers]').fill('100000');
  await expect(page.locator('.anchor-amount')).toHaveText('—');
  await page.unroute(api);
  await calculate(page);
  await expect(page.locator('.badge-retro')).toHaveText('Mid-tier cohort');
  await expect(page.locator('.anchor-amount')).toContainText('70,000');
  await page.route('**/api/sponsorship/estimates?limit=20',route=>route.fulfill({status:503,json:{success:false,message:'Saved list unavailable'}}));
  await page.getByRole('button',{name:'Refresh',exact:true}).click();
  await expect(page.locator('#saved-estimates-status')).toContainText('Use Refresh to retry');
  await page.unroute('**/api/sponsorship/estimates?limit=20');
  await page.getByRole('button',{name:'Refresh',exact:true}).click();
  await expect(page.locator('#saved-estimates-status')).not.toContainText('unavailable');
});
