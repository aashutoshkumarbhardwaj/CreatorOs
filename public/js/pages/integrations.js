(() => {
  const client = document.getElementById('agent-client');
  if (client) {
    const command = document.getElementById('agent-command');
    const feedback = document.getElementById('agent-feedback');
    const endpoint = command.dataset.endpoint;
    const copy = document.getElementById('agent-copy');
    const registration = document.getElementById('agent-claude');
    const cursorRegistration = document.getElementById('agent-cursor');
    const prepare = document.getElementById('agent-register');
    const prepareCursor = document.getElementById('agent-register-cursor');
    const help = document.getElementById('agent-client-help');
    const label = document.getElementById('agent-command-label');
    const buttons = document.querySelector('.agent-client-buttons');
    let claudeId = '';
    let cursorId = '';
    buttons.hidden = false;
    // Keep the original select usable for Hermes, other clients and keyboard users.
    const jsonConfig = config => JSON.stringify({mcpServers:{creatoros:config}},null,2);
    function renderCommand() {
      const name = client.value;
      const commands = {
        'Codex CLI':'codex mcp add creatoros --url '+endpoint+'\ncodex mcp login creatoros',
        'Claude Code':'claude mcp add --transport http '+(claudeId ? '--callback-port 39461 --client-id '+claudeId+' ' : '')+'creatoros '+endpoint+'\nclaude mcp login creatoros',
        'Hermes Agent':'hermes mcp add creatoros --url '+endpoint+' --auth oauth',
        'Other MCP client':endpoint,
        Cursor:jsonConfig({url:endpoint,...(cursorId ? {auth:{CLIENT_ID:cursorId}} : {})}),
        Windsurf:jsonConfig({url:endpoint})
      };
      const config = ['Cursor','Windsurf'].includes(name);
      registration.hidden = name !== 'Claude Code';
      cursorRegistration.hidden = name !== 'Cursor';
      command.textContent = commands[name];
      copy.textContent = name === 'Other MCP client' ? 'Copy address' : config ? 'Copy config' : 'Copy command';
      label.textContent = config ? name.toLowerCase()+' · JSON' : name.toLowerCase()+' · '+(name === 'Other MCP client' ? 'HTTP' : 'shell');
      help.textContent = name === 'Windsurf' ?
        'Current Windsurf / Devin releases: merge into the MCP config opened from Customize → MCPs, then authenticate. Older releases may use another format. Native sign-in is unverified.' :
        name === 'Cursor' ? 'Prepare the desktop client ID before copying. This avoids unsupported web callbacks. Native sign-in is unverified.' :
        name === 'Other MCP client' ? 'Use Streamable HTTP with OAuth, public client registration and a local callback. Your client must support these features.' :
        'OAuth opens in your default browser. Choose only the permissions you need.';
      for (const button of buttons.querySelectorAll('button')) button.setAttribute('aria-pressed',String(button.dataset.agentClient === name));
      feedback.textContent = '';
    }
    async function register(button,name,redirects,setId) {
      button.disabled = true;
      feedback.textContent = 'Preparing public client ID…';
      try {
        const response = await fetch('/register',{
          method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({client_name:name,token_endpoint_auth_method:'none',redirect_uris:redirects}),
          signal:AbortSignal.timeout(10000)
        });
        if (!response.ok) throw new Error();
        const {client_id} = await response.json();
        if (!/^[a-zA-Z0-9_-]{8,128}$/.test(client_id)) throw new Error();
        setId(client_id);
        renderCommand();
        button.textContent = name+' ready';
        feedback.textContent = 'Copy the updated setup. No workspace access is granted until you approve browser sign-in.';
      } catch {
        button.disabled = false;
        feedback.textContent = 'Registration unavailable. Check the gateway and try again.';
      }
    }
    prepare.addEventListener('click',()=>register(prepare,'Claude Code',[
      'http://127.0.0.1:39461/callback','http://localhost:39461/callback'
    ],id=>{claudeId=id;}));
    prepareCursor.addEventListener('click',()=>register(prepareCursor,'Cursor',[
      'http://localhost:8787/callback'
    ],id=>{cursorId=id;}));
    renderCommand();
    client.addEventListener('change',renderCommand);
    buttons.addEventListener('click',event=>{
      const button = event.target.closest('[data-agent-client]');
      if (!button) return;
      client.value = button.dataset.agentClient;
      renderCommand();
    });
    copy.addEventListener('click',async()=>{
      try { await navigator.clipboard.writeText(command.textContent); feedback.textContent='Copied '+(copy.textContent.includes('config')?'config.':'setup.'); }
      catch { command.focus(); feedback.textContent='Clipboard unavailable. Select the setup text and copy it manually.'; }
    });
    const handshake = document.getElementById('agent-handshake');
    const result = document.getElementById('agent-handshake-result');
    const gateway = document.getElementById('agent-gateway');
    const gatewayLabel = document.getElementById('agent-gateway-label');
    handshake.addEventListener('click',async()=>{
      handshake.disabled = true;
      handshake.setAttribute('aria-busy','true');
      result.textContent = 'Checking gateway configuration, OAuth discovery and authentication challenge…';
      gatewayLabel.textContent = 'Checking MCP gateway';
      delete gateway.dataset.state;
      const controller = new AbortController();
      const timeout = setTimeout(()=>controller.abort(),10000);
      try {
        const statusResponse = await fetch('/integrations/status',{cache:'no-store',signal:controller.signal});
        if (!statusResponse.ok || !statusResponse.headers.get('content-type')?.includes('application/json')) throw new Error();
        const status = await statusResponse.json();
        if (!status.enabled || status.endpoint !== endpoint) throw new Error();
        const base = new URL(endpoint);
        if (base.origin !== location.origin) throw new Error();
        const options = {credentials:'omit',cache:'no-store',signal:controller.signal};
        const [resourceResponse,authResponse,challenge] = await Promise.all([
          fetch(new URL('/.well-known/oauth-protected-resource/mcp',base),options),
          fetch(new URL('/.well-known/oauth-authorization-server',base),options),
          fetch(endpoint,{...options,method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
        ]);
        if (!resourceResponse.ok || !authResponse.ok || challenge.status !== 401 ||
          !challenge.headers.get('www-authenticate')?.includes('oauth-protected-resource/mcp')) throw new Error();
        const [resource,auth] = await Promise.all([resourceResponse.json(),authResponse.json()]);
        if (resource.resource !== endpoint || !resource.authorization_servers?.some(value=>new URL(value).origin === base.origin) ||
          !auth.code_challenge_methods_supported?.includes('S256')) throw new Error();
        gateway.dataset.state = 'ready';
        gatewayLabel.textContent = 'MCP gateway verified';
        result.textContent = 'Handshake passed: OAuth discovery and the authentication challenge respond correctly. This read-only check did not authorize or connect an agent and does not verify native-client login.';
      } catch {
        gateway.dataset.state = 'error';
        gatewayLabel.textContent = 'MCP gateway not verified';
        result.textContent = 'Could not verify the gateway. Sign in again, check the server origin and configuration, then retry. No agent access was granted.';
      } finally {
        clearTimeout(timeout);
        handshake.disabled = false;
        handshake.removeAttribute('aria-busy');
      }
    });
  }
  const promptFeedback = document.getElementById('agent-prompt-feedback');
  for (const button of document.querySelectorAll('[data-agent-prompt]')) {
    button.addEventListener('click',async()=>{
      try {
        await navigator.clipboard.writeText(button.dataset.agentPrompt);
        promptFeedback.textContent = 'Prompt copied. Paste it into your connected agent. Nothing has been run.';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(button.lastElementChild);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        promptFeedback.textContent = 'Clipboard unavailable. The prompt is selected; copy it manually.';
      }
    });
  }
  document.getElementById('agent-all')?.addEventListener('submit',event=>{
    if (!confirm('Revoke all agent connections and pending requests?')) event.preventDefault();
  });
})();
