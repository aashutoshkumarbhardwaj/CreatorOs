'use strict';
document.querySelectorAll('.bio-lead-form').forEach(form => {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const status = form.querySelector('[role="status"]');
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true; status.textContent = 'Sending…';
    try {
      const response = await fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))), signal: AbortSignal.timeout(15000) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.fields?.map(f => f.message).join(' ') || result.error?.message || 'Your message could not be sent. Please retry.');
      form.reset(); status.textContent = result.data.message;
    } catch (error) { status.textContent = error.message || 'Network error. Please retry.'; }
    finally { button.disabled = false; }
  });
});
function updateCountdowns() {
  document.querySelectorAll('[data-countdown]').forEach(node => {
    const remaining = Date.parse(node.dataset.countdown) - Date.now();
    if (!Number.isFinite(remaining)) return;
    if (remaining <= 0) { node.textContent = 'The moment is here.'; return; }
    const days = Math.floor(remaining / 86400000), hours = Math.floor(remaining / 3600000) % 24, minutes = Math.floor(remaining / 60000) % 60;
    node.textContent = `${days} days · ${hours} hours · ${minutes} minutes`;
  });
}
updateCountdowns(); setInterval(updateCountdowns, 60000);
