(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const root = document.getElementById('creator-editor');
    const reader = document.querySelector('#preview-body .reader');
    const linksSelect = document.getElementById('reader-links-layout');
    const bioInput = document.getElementById('creator-description');
    if (!root || !reader) return;

    function syncBioToggle() {
      const toggle = reader.querySelector('.author-bio-toggle');
      const wrap = reader.querySelector('.author-bio-wrap');
      if (!toggle) return;
      const hasBio = Boolean((bioInput?.value || '').trim());
      toggle.hidden = !hasBio;
      if (!hasBio && wrap) {
        wrap.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
        const label = toggle.querySelector('.toggle-label');
        if (label) label.textContent = 'About';
      }
    }

    if (bioInput) {
      bioInput.addEventListener('input', syncBioToggle);
      syncBioToggle();
    }

    // If the esbuild editor bundle has not been rebuilt yet, persist linksLayout directly
    // via PATCH so the selector works immediately on deploy as well as after build:creator-pages.
    if (linksSelect && !linksSelect.dataset.boundByEditor) {
      const initial = JSON.parse(document.getElementById('initial-page')?.textContent || '{}');
      const api = root.dataset.api;
      const csrf = root.dataset.csrf;
      const saveState = document.getElementById('save-state');

      linksSelect.addEventListener('change', async () => {
        const nextLayout = linksSelect.value === 'horizontal' ? 'horizontal' : 'vertical';
        reader.dataset.linksLayout = nextLayout;
        if (!api || !initial._id) return;
        try {
          if (saveState) saveState.textContent = 'Saving…';
          const res = await fetch(`${api}/pages/${encodeURIComponent(initial._id)}`, {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf || '' },
            body: JSON.stringify({ linksLayout: nextLayout }),
          });
          if (res.ok && saveState) saveState.textContent = 'Saved as draft';
        } catch (_e) {
          // Keep visual state even if offline
        }
      });
    }
  });
})();
