(() => {
  const launcher = document.getElementById('globalAssistantLauncher');
  const panel = document.getElementById('globalAssistantPanel');
  const close = document.getElementById('globalAssistantClose');
  const form = document.getElementById('globalAssistantForm');
  if (!launcher || !panel || !form) return;
  const prompt = document.getElementById('globalAssistantPrompt');
  const messages = document.getElementById('globalAssistantMessages');
  const status = document.getElementById('globalAssistantStatus');
  const send = document.getElementById('globalAssistantSend');
  const queueButton = document.getElementById('globalAssistantQueue');
  const csrf = document.querySelector('meta[name="csrf-token"]')?.content || document.querySelector('input[name="_csrf"]')?.value || launcher.dataset.csrf || '';
  let chatId = null;

  const addMessage = (text, role = 'assistant') => {
    const node = document.createElement('p'); node.className = `global-assistant-message ${role}`; node.textContent = text; messages.appendChild(node); messages.scrollTop = messages.scrollHeight; return node;
  };
  const addResult = (action) => {
    const node = document.createElement('div'); node.className = 'global-assistant-action';
    if (action.status === 'approval_required') {
      const heading = document.createElement('strong'); heading.textContent = `Approval required · ${action.tool}`;
      const preview = document.createElement('pre'); preview.textContent = JSON.stringify(action.input, null, 2);
      const approve = document.createElement('button'); approve.type = 'button'; approve.textContent = 'Approve exact action';
      approve.addEventListener('click', async () => {
        approve.disabled = true; approve.textContent = 'Executing…';
        try {
          const response = await fetch(`/services/ai-assistant/api/agent/approvals/${encodeURIComponent(action.approvalId)}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ decision: 'approve' }) });
          const result = await response.json().catch(() => ({}));
          if (!response.ok || !result.success) throw new Error(result.message || 'Approval could not be executed.');
          approve.textContent = 'Completed'; approve.remove(); addMessage('Approved action completed.'); addResult(result.data);
        } catch (error) { approve.disabled = false; approve.textContent = 'Retry approval'; addMessage(error.message); }
      });
      const reject = document.createElement('button'); reject.type = 'button'; reject.textContent = 'Reject';
      reject.addEventListener('click', async () => {
        reject.disabled = true;
        try {
          const response = await fetch(`/services/ai-assistant/api/agent/approvals/${encodeURIComponent(action.approvalId)}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ decision: 'reject' }) });
          const result = await response.json().catch(() => ({})); if (!response.ok || !result.success) throw new Error(result.message || 'Approval could not be rejected.');
          approve.remove(); reject.remove(); addMessage('Action rejected. No changes were made.');
        } catch (error) { reject.disabled = false; addMessage(error.message); }
      });
      node.append(heading, preview, approve, reject);
    } else {
      node.textContent = `${action.tool || 'CreatorOS action'} · ${action.status || 'completed'}${action.result?.link?.shortUrl ? ` · ${action.result.link.shortUrl}` : ''}`;
    }
    messages.appendChild(node);
  };
  let statusLoaded = false;
  const loadAssistantStatus = () => {
    if (statusLoaded) return;
    statusLoaded = true;
    fetch('/services/ai-assistant/api/agent/status').then(response => response.json()).then(result => {
      status.textContent = result.data?.configured ? `Connected · ${result.data.provider} · ${result.data.model}` : 'AI model not configured · tool API remains available';
    }).catch(() => { status.textContent = 'Assistant status unavailable'; });
  };
  const open = () => { panel.hidden = false; launcher.setAttribute('aria-expanded', 'true'); loadAssistantStatus(); prompt.focus(); };
  const dismiss = () => { panel.hidden = true; launcher.setAttribute('aria-expanded', 'false'); launcher.focus(); };
  launcher.addEventListener('click', () => panel.hidden ? open() : dismiss());
  close.addEventListener('click', dismiss);
  document.addEventListener('keydown', event => {
    if (event.altKey && event.key.toLowerCase() === 'a') { event.preventDefault(); open(); }
    if (event.key === 'Escape' && !panel.hidden) dismiss();
  });

  const pollTask = async taskId => {
    try {
      const response = await fetch(`/services/ai-assistant/api/agent/tasks/${encodeURIComponent(taskId)}`, { headers: { 'Accept': 'application/json' } });
      const result = await response.json(); if (!response.ok || !result.success) throw new Error(result.message || 'Task status unavailable.');
      if (['completed', 'failed', 'cancelled'].includes(result.data.status)) {
        addMessage(`Background task ${result.data.status}${result.data.errorCode ? ` · ${result.data.errorCode}` : ''}.`);
        if (result.data.result?.reply) addMessage(result.data.result.reply);
        (result.data.result?.actions || []).forEach(addResult);
        return;
      }
      setTimeout(() => pollTask(taskId), 2500);
    } catch (error) { addMessage(error.message); }
  };

  queueButton?.addEventListener('click', async () => {
    const text = prompt.value.trim(); if (!text || queueButton.disabled) return;
    queueButton.disabled = true; queueButton.textContent = 'Queueing…'; addMessage(text, 'user'); prompt.value = '';
    try {
      const response = await fetch('/services/ai-assistant/api/agent/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ prompt: text, chatId, context: { route: location.pathname } }) });
      const result = await response.json().catch(() => ({})); if (!response.ok || !result.success) throw new Error(result.message || 'Background task could not be queued.');
      addMessage(`Task ${result.data.taskId} is queued. You can leave this page; return to assistant task history to inspect the result.`);
      pollTask(result.data.taskId);
    } catch (error) { addMessage(error.message); }
    finally { queueButton.disabled = false; queueButton.textContent = 'Run in background'; }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault(); const text = prompt.value.trim(); if (!text || send.disabled) return;
    addMessage(text, 'user'); prompt.value = ''; send.disabled = true; send.textContent = 'Working…';
    const waiting = addMessage('Checking authorized CreatorOS tools…');
    try {
      const response = await fetch('/services/ai-assistant/api/agent/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ prompt: text, chatId, context: { route: location.pathname } }),
      });
      const result = await response.json().catch(() => ({})); waiting.remove();
      if (!response.ok || !result.success) throw new Error(result.message || 'The request could not be completed.');
      chatId = result.data.chatId || chatId; addMessage(result.data.reply || 'Task completed.');
      (result.data.actions || []).forEach(addResult);
    } catch (error) { waiting.remove(); addMessage(error.message || 'Assistant request failed.'); }
    finally { send.disabled = false; send.textContent = 'Send'; prompt.focus(); }
  });
  prompt.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); } });
})();
