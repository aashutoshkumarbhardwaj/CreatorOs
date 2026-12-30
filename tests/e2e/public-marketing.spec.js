const {test,expect}=require('@playwright/test');
const fs=require('node:fs/promises');
const path=require('node:path');
const ejs=require('ejs');
const {execFileSync}=require('node:child_process');
const {features}=require('../../utils/publicFeatures');
const {BRAND}=require('../../utils/brand');
const {faqs,graph}=require('../../routes/publicMarketing');
const {approvedShowcase}=require('../../utils/customerShowcase');
const {buildPageSeo,serializeJsonLd}=require('../../utils/seoCore');

async function capturePage(page,file) {
  await page.evaluate(()=>{document.documentElement.style.scrollBehavior='auto';document.activeElement?.blur();});
  // Exercise lazy images and native/reveal content before a full-page visual capture.
  for(let y=0;y<await page.evaluate(()=>document.documentElement.scrollHeight);y+=700) {
    await page.evaluate(y=>scrollTo({top:y,behavior:'instant'}),y);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  }
  await page.locator('img').evaluateAll(nodes=>Promise.all(nodes.map(img=>img.decode().catch(()=>{}))));
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  expect(await page.evaluate(()=>scrollY)).toBe(0);
  await page.screenshot({path:file,fullPage:true,animations:'disabled'});
}

test('landing shows real product coverage, responsive native links and a usable menu',async({page},info)=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const heavy=[];page.on('request',r=>{if(/fonts\.(googleapis|gstatic)|three\.min/.test(r.url()))heavy.push(r.url());});
  for(const width of [320,360,390,640,768,820,1024,1440,1920]) {
    await page.setViewportSize({width,height:900});await page.goto('/');
    await expect(page.locator('h1')).toHaveCount(1);await expect(page.locator('.m-feature')).toHaveCount(features.length);
    await expect(page.locator('.m-hero img')).toHaveJSProperty('complete',true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width)).toBe(true);
    if(width<=390)expect(await page.locator('.m-window-bar a,.m-footer-links a').evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().height>=44))).toBe(true);
    expect(await page.locator('img').evaluateAll(nodes=>nodes.filter(n=>n.complete&&n.naturalWidth===0).map(n=>n.src))).toEqual([]);
    await expect(page.locator('#customer-stories')).toHaveCount(0);
    if(width<=950){
      const toggle=page.locator('#navToggle');await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded','true');await expect(page.getByRole('navigation',{name:'Mobile navigation'})).toBeVisible();
      await page.keyboard.press('Escape');await expect(toggle).toBeFocused();await expect(toggle).toHaveAttribute('aria-expanded','false');
    }
    if([390,768,1440].includes(width))await capturePage(page,info.outputPath('landing-'+width+'.png'));
  }
  expect(errors).toEqual([]);expect(heavy).toEqual([]);
  await page.locator('.m-text-link[href="/features"]').first().click();await expect(page).toHaveURL(/\/features$/);
  await page.locator('a[href="/features/creator-pages"]').first().click();await expect(page.locator('h1')).toContainText('Creator pages');
  await expect(page.getByRole('heading',{name:'Before you start'})).toBeVisible();
  await page.getByRole('link',{name:'Try Pages & Files'}).click();await expect(page).toHaveURL(/\/login/);
});

test('all public sitemap URLs parse and every static marketing entry is canonical and indexable',async({page})=>{
  const index=await page.request.get('/sitemap.xml');expect(index.status()).toBe(200);
  await page.goto('/features');
  const parse=async xml=>page.evaluate(xml=>{const doc=new DOMParser().parseFromString(xml,'application/xml');return {errors:doc.querySelectorAll('parsererror').length,root:doc.documentElement.localName,locations:[...doc.querySelectorAll('loc')].map(n=>n.textContent)};},xml);
  const root=await parse(await index.text());expect(root.errors).toBe(0);expect(root.root).toBe('sitemapindex');
  const urls=[];
  for(const location of root.locations){const url=new URL(location),res=await page.request.get(url.pathname+url.search);expect(res.status()).toBe(200);const map=await parse(await res.text());expect(map.errors).toBe(0);expect(map.root).toBe('urlset');urls.push(...map.locations);}
  expect(urls.some(url=>url.endsWith('/features/integrations'))).toBe(true);
  for(const location of urls){
    const url=new URL(location);expect(url.pathname).not.toMatch(/^\/(?:services|api|dashboard|settings|login|integrations)(?:\/|$)/);
    if(!/^\/(?:b|resources)\//.test(url.pathname)){
      const response=await page.request.get(url.pathname);expect(response.status(),url.pathname).toBe(200);
      const html=await response.text();expect(html).toContain(`rel="canonical" href="${location}"`);expect(response.headers()['x-robots-tag']).not.toContain('noindex');
    }
  }
});

test('public feature pages work without JavaScript and do not depend on external fonts',async({browser},info)=>{
  const context=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});
  try{const page=await context.newPage();await page.goto('/');await expect(page.getByRole('navigation',{name:'Mobile navigation'})).toBeVisible();
    await page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('link',{name:'Features',exact:true}).click();
    await page.locator('a[href="/features/dm-automation"]').first().click();await expect(page.locator('h1')).toContainText('Instagram');
    await page.getByText('Can I try a workflow before sending?',{exact:true}).click();await expect(page.getByText('Yes. The local simulator and message preview',{exact:false})).toBeVisible();
    await page.evaluate(()=>{document.activeElement?.blur();scrollTo({top:0,behavior:'instant'});});
    await page.screenshot({path:info.outputPath('feature-no-js.png'),fullPage:true,animations:'disabled'});
  }finally{await context.close();}
});

test('approved customer rail slides, supports keyboard and keeps unapproved material out',async({page},info)=>{
  // Isolated render fixture only; no customer endorsement is written to config or production.
  await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});
  const consent={granted:true,reference:'Browser test fixture only'};
  const stories=approvedShowcase([
    {name:'Browser Fixture One',quote:'An approved quote used only in this browser test.',url:'/b/fixture-one',permission:consent},
    {name:'Browser Fixture Two',quote:'Another isolated test quote.',url:'/resources/fixture-two',permission:consent},
    {name:'Browser Fixture Three',quote:'</blockquote><img src=x onerror="window.customerInjected=true">',permission:consent},
    {name:'Unapproved fixture',quote:'Must not render',permission:{granted:false}}
  ]);
  await page.route('http://127.0.0.1:3087/',async route=>{
    const original=await route.fetch(),source=await original.text(),nonce=source.match(/nonce="([^"]+)"/)?.[1]||'fixture';
    const html=await ejs.renderFile(path.resolve('view/services-hub.ejs'),{features,groups:[...new Set(features.map(f=>f.group))],showcase:stories,faqs,BRAND,nonce,
      pageSeo:options=>buildPageSeo(options,{origin:BRAND.siteUrl,path:'/',robots:'index, follow'}),serializeJsonLd,jsonLd:graph(BRAND.siteUrl),telemetryConfig:{}});
    await route.fulfill({response:original,body:html});
  });
  await page.goto('/');const rail=page.getByRole('region',{name:'Customer stories'});await rail.scrollIntoViewIfNeeded();
  await expect(rail.locator('.m-customer')).toHaveCount(3);await expect(page.getByText('Unapproved fixture')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Previous customer story'})).toBeDisabled();
  await page.getByRole('button',{name:'Next customer story'}).click();await expect.poll(()=>rail.evaluate(n=>n.scrollLeft)).toBeGreaterThan(100);
  await rail.focus();await page.keyboard.press('ArrowLeft');await expect.poll(()=>rail.evaluate(n=>n.scrollLeft)).toBeLessThanOrEqual(8);
  await expect(rail.locator('a').first()).toHaveAttribute('href','/b/fixture-one');await expect(rail.locator('img[src=x]')).toHaveCount(0);
  expect(await page.evaluate(()=>window.customerInjected)).toBeUndefined();
  await page.screenshot({path:info.outputPath('customer-rail-fixture.png'),animations:'disabled'});
});

test('record the original landing design as a visual-only baseline',async({page},info)=>{
  const original=execFileSync('git',['show','1bf4aae:view/services-hub.ejs'],{encoding:'utf8'});
  await page.route('http://127.0.0.1:3087/',async route=>{
    const response=await route.fetch(),current=await response.text(),nonce=current.match(/nonce="([^"]+)"/)?.[1]||'fixture';
    const html=ejs.render(original,{BRAND,services:require('../../services.config'),nonce,pageSeo:options=>buildPageSeo(options),telemetryConfig:{}},{filename:path.resolve('view/services-hub.ejs')});
    await route.fulfill({response,body:html});
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  for(const width of [1440,390]) {
    await page.setViewportSize({width,height:900});await page.goto('/');
    await capturePage(page,info.outputPath('before-landing-'+width+'.png'));
  }
  await fs.writeFile(info.outputPath('baseline-note.txt'),'Visual-only original template at1bf4aae rendered with current shared metadata helpers. Product data is demonstration content.');
});
