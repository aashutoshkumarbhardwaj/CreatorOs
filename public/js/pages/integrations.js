const client = document.getElementById('agent-client');
if (client) {
  const command = document.getElementById('agent-command');
  const feedback = document.getElementById('agent-feedback');
  const endpoint = command.dataset.endpoint;
  const copy = document.getElementById('agent-copy');
  function renderCommand() {
    const options = [
      'codex mcp add creatoros --url '+endpoint+'\ncodex mcp login creatoros',
      'claude mcp add --transport http creatoros '+endpoint+'\nclaude mcp login creatoros',
      'hermes mcp add creatoros --url '+endpoint+' --auth oauth',
      endpoint
    ];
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
