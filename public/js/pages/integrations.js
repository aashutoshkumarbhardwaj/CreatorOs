const client = document.getElementById('agent-client');
if (client) {
  const command = document.getElementById('agent-command');
  const feedback = document.getElementById('agent-feedback');
  const endpoint = command.dataset.endpoint;
  const copy = document.getElementById('agent-copy');
  const registration = document.getElementById('agent-claude');
  const prepare = document.getElementById('agent-register');
  let callbackFlags = '';
  prepare.addEventListener('click',async ()=>{
    prepare.disabled = true;
    feedback.textContent = 'Preparing client…';
    try {
      const response = await fetch('/register',{
        method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({client_name:'Claude Code',token_endpoint_auth_method:'none',
          redirect_uris:['http://127.0.0.1:39461/callback','http://localhost:39461/callback']})
      });
      if(!response.ok) throw new Error();
      const {client_id} = await response.json();
      if(!/^[a-zA-Z0-9_-]{8,128}$/.test(client_id)) throw new Error();
      callbackFlags = '--callback-port 39461 --client-id '+client_id+' ';
      renderCommand();
      prepare.textContent = 'Claude Code ready';
      feedback.textContent = 'Use the updated command for a new connection.';
    } catch {
      prepare.disabled = false;
      feedback.textContent = 'Registration unavailable. Please try again later.';
    }
  });
  function renderCommand() {
    const options = [
      'codex mcp add creatoros --url '+endpoint+'\ncodex mcp login creatoros',
      'claude mcp add --transport http '+callbackFlags+'creatoros '+endpoint+'\nclaude mcp login creatoros',
      'hermes mcp add creatoros --url '+endpoint+' --auth oauth',
      endpoint
    ];
    registration.hidden = client.selectedIndex !== 1;
    command.textContent = options[client.selectedIndex];
    copy.textContent = client.selectedIndex === 3 ? 'Copy address' : 'Copy command';
    feedback.textContent = '';
  }
  renderCommand();
  client.addEventListener('change',renderCommand);
  copy.addEventListener('click',async ()=>{
    try { await navigator.clipboard.writeText(command.textContent); feedback.textContent='Copied'; }
    catch { feedback.textContent='Select the text to copy it manually.'; }
  });
}
document.getElementById('agent-all')?.addEventListener('submit', event=>{
  if (!confirm('Revoke all agent connections and pending requests?')) event.preventDefault();
});
