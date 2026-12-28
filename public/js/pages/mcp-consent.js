(() => {
  'use strict';
  const form = document.getElementById('mcp-consent-form');
  if (!form) return;
  const scopes = [...form.querySelectorAll('input[name="scopes"]')];
  const all = form.querySelector('#consent-select-all');
  const groups = [...form.querySelectorAll('[data-consent-group]')];
  const allow = form.querySelector('button[value="allow"]');
  function reflect(checkbox, inputs) {
    const selected = inputs.filter(input=>input.checked).length;
    checkbox.checked = inputs.length > 0 && selected === inputs.length;
    checkbox.indeterminate = selected > 0 && selected < inputs.length;
    return selected;
  }
  function update() {
    const selected = reflect(all, scopes);
    form.querySelector('#consent-count').textContent = `${selected} of ${scopes.length} selected`;
    for (const group of groups) {
      const master = group.querySelector('[data-consent-group-all]');
      if (!master) continue;
      const inputs = [...group.querySelectorAll('input[name="scopes"]')];
      group.querySelector('[data-consent-group-count]').textContent = `${reflect(master,inputs)}/${inputs.length} selected`;
    }
    const hasWorkspacePermission = scopes.some(input=>input.checked && input.value !== 'offline_access');
    allow.disabled = !hasWorkspacePermission;
    form.querySelector('#consent-selection-help').hidden = hasWorkspacePermission;
    const ongoing = scopes.some(input=>input.checked && input.value === 'offline_access');
    form.querySelector('#consent-duration').textContent = ongoing
      ? 'Access tokens last up to 15 minutes; ongoing access allows renewal for up to 30 days.'
      : 'Access lasts up to 15 minutes. Ongoing access is not selected.';
  }
  all.addEventListener('change',()=>{
    scopes.forEach(input=>{ input.checked = all.checked; });
    update();
  });
  for (const group of groups) {
    group.querySelector('[data-consent-group-all]')?.addEventListener('change',event=>{
      group.querySelectorAll('input[name="scopes"]').forEach(input=>{ input.checked = event.target.checked; });
      update();
    });
  }
  scopes.forEach(input=>input.addEventListener('change',update));
  // Recompute browser-restored values, including when returning from the history cache.
  window.addEventListener('pageshow',update);
  update();
  form.querySelectorAll('[data-consent-enhancement]').forEach(control=>{ control.hidden = false; });
})();
