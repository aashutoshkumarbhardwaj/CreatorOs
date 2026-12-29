const {test,expect} = require('@playwright/test');
test.skip(process.env.TEST_CREATOROS_MCP !== '1','Requires the isolated MCP simulator fixture');
async function login(page) {
  await page.goto('/integrations');
  if (page.url().includes('/login')) {
    await page.locator('#login-email').fill('creator@bio.test');
    await page.locator('#login-password').fill('BioBrowserTest123!');
    await Promise.all([page.waitForURL('**/dashboard'),page.locator('#email-login-form button[type=submit]').click()]);
    await page.goto('/integrations');
  }
  await expect(page.getByRole('heading',{name:'Integrations',exact:true})).toBeVisible();
}

test('client setup, clipboard, read-only handshake, failure recovery and responsive layouts',async({page},info)=>{
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.fixtureCopiedText=text;}}});
  });
  await login(page);
  await expect(page.locator('#agent-command')).toContainText('codex mcp add creatoros --url');
  await page.locator('#agent-copy').click();
  expect(await page.evaluate(()=>window.fixtureCopiedText)).toContain('codex mcp login creatoros');
  for(const name of ['Claude Code','Cursor','Windsurf','Codex CLI']) {
    const button=page.getByRole('button',{name,exact:true});
    await button.press('Enter');
    await expect(page.locator('#agent-client')).toHaveValue(name);
    await expect(button).toHaveAttribute('aria-pressed','true');
    if(['Cursor','Windsurf'].includes(name)) {
      const config=JSON.parse(await page.locator('#agent-command').innerText());
      expect(config.mcpServers.creatoros.url).toBe('http://127.0.0.1:3087/mcp');
    }
  }
  await page.locator('#agent-client').selectOption({label:'Hermes Agent'});
  await expect(page.locator('#agent-command')).toContainText('hermes mcp add creatoros');
  await page.locator('#agent-client').selectOption({label:'Other MCP client'});
  await expect(page.locator('#agent-command')).toHaveText('http://127.0.0.1:3087/mcp');
  await page.getByRole('button',{name:'Cursor',exact:true}).click();
  await page.locator('#agent-register-cursor').click();
  await expect(page.locator('#agent-register-cursor')).toHaveText('Cursor ready');
  expect(JSON.parse(await page.locator('#agent-command').innerText()).mcpServers.creatoros.auth.CLIENT_ID).toMatch(/^[\w-]{8,128}$/);
  await page.getByRole('button',{name:'Claude Code',exact:true}).click();
  await page.locator('#agent-register').click();
  await expect(page.locator('#agent-command')).toContainText('--callback-port 39461 --client-id');
  const beforeAgents=await page.locator('.agent-connections article').count();
  const beforeEvents=await page.locator('.agent-activity tbody tr').count();
  const mutations=[];
  page.on('request',request=>{
    if(request.method()!=='GET') mutations.push(new URL(request.url()).pathname);
  });
  await page.locator('#agent-handshake').click();
  await expect(page.locator('#agent-handshake-result')).toContainText('Handshake passed');
  await expect(page.locator('#agent-gateway-label')).toHaveText('MCP gateway verified');
  await expect(page.locator('#agent-handshake-result')).toContainText('did not authorize or connect an agent');
  expect(mutations).toEqual(['/mcp']);
  const patterns='**/.well-known/oauth-protected-resource/mcp';
  await page.route(patterns,route=>route.fulfill({status:503,body:'Fixture unavailable'}));
  await page.locator('#agent-handshake').click();
  await expect(page.locator('#agent-handshake-result')).toContainText('Could not verify');
  await expect(page.locator('#agent-handshake')).toBeEnabled();
  await page.unroute(patterns);
  await page.locator('#agent-handshake').click();
  await expect(page.locator('#agent-handshake-result')).toContainText('Handshake passed');
  for(const prompt of await page.locator('[data-agent-prompt]').all()) {
    await prompt.click();
    expect(await page.evaluate(()=>window.fixtureCopiedText)).toBe(await prompt.getAttribute('data-agent-prompt'));
  }
  await page.getByRole('link',{name:'Check connection',exact:false}).click();
  await expect(page.locator('.agent-connections article')).toHaveCount(beforeAgents);
  await expect(page.locator('.agent-activity tbody tr')).toHaveCount(beforeEvents);
  for(const width of [360,390,768,1366,1440,1920]) {
    await page.setViewportSize({width,height:1000});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({animations:'disabled',path:info.outputPath('integrations-'+width+'.png'),fullPage:true});
  }
  await page.locator('#theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await page.screenshot({animations:'disabled',path:info.outputPath('integrations-dark-1920.png'),fullPage:true});
  expect(errors).toEqual([]);
});
