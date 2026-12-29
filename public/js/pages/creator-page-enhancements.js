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

    // Publish AI Smart SEO confirmation pop-up (works immediately even before esbuild rebuild)
    const publishBtn = document.getElementById('publish-page');
    const publishDialog = document.getElementById('publish-seo-dialog');
    const confirmBtn = document.getElementById('cp-confirm-publish');
    const aiSeoCheck = document.getElementById('cp-publish-ai-seo-check');
    const saveState = document.getElementById('save-state');
    const publishedLink = document.getElementById('published-link');

    if (publishBtn && publishDialog && confirmBtn && !publishBtn.dataset.aiSeoBound) {
      publishBtn.dataset.aiSeoBound = '1';
      const initial = JSON.parse(document.getElementById('initial-page')?.textContent || '{}');
      const api = root.dataset.api;
      const csrf = root.dataset.csrf;

      publishBtn.addEventListener(
        'click',
        (event) => {
          event.preventDefault();
          event.stopImmediatePropagation();
          publishDialog.showModal();
        },
        true
      );

      publishDialog.querySelectorAll('[data-close]').forEach((btn) => {
        btn.addEventListener('click', () => publishDialog.close());
      });

      confirmBtn.addEventListener('click', async () => {
        const enableAiSeo = Boolean(aiSeoCheck?.checked);
        publishDialog.close();
        publishBtn.disabled = true;
        if (saveState) saveState.textContent = enableAiSeo ? 'Generating AI Smart SEO & publishing…' : 'Publishing…';
        try {
          const response = await fetch(`${api}/pages/${encodeURIComponent(initial._id)}/publish`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'X-CSRF-Token': csrf || '', 'Content-Type': 'application/json' },
            body: JSON.stringify({ enableAiSeo }),
          });
          const result = await response.json().catch(() => null);
          if (!response.ok || !result?.url) {
            throw new Error(result?.error?.message || 'Could not publish. Please save and retry.');
          }
          const url = new URL(result.url, location.origin).href;
          if (publishedLink) {
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.textContent = url;
            anchor.target = '_blank';
            anchor.rel = 'noopener';
            publishedLink.replaceChildren(anchor);
            publishedLink.hidden = false;
          }
          if (saveState) saveState.textContent = enableAiSeo ? 'Published with AI Smart SEO' : 'Published';
          try {
            await navigator.clipboard.writeText(url);
            if (saveState) saveState.textContent = enableAiSeo ? 'Published with AI Smart SEO · link copied' : 'Published · link copied';
          } catch (_e) {}
        } catch (err) {
          if (saveState) {
            saveState.textContent = err.message || 'Publish failed.';
            saveState.classList.add('cp-save-error');
          }
        } finally {
          publishBtn.disabled = false;
        }
      });
    }
  });
})();
