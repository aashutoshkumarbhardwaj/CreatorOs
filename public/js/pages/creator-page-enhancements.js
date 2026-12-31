(function () {
  'use strict';

  function initCreatorPageEnhancements() {
    const root = document.getElementById('creator-editor');
    const reader = document.querySelector('#preview-body .reader');
    const linksSelect = document.getElementById('reader-links-layout');
    const bioInput = document.getElementById('creator-description');
    const nameInput = document.getElementById('creator-name');
    const usernameInput = document.getElementById('creator-username');
    const avatarInput = document.getElementById('creator-avatar');
    const socialList = document.getElementById('social-list');
    const websiteInput = document.getElementById('creator-website');
    const useSavedInput = document.getElementById('use-saved-profiles');
    const saveState = document.getElementById('save-state');
    if (!root || !reader) return;

    let initialPageData = {};
    try {
      initialPageData = JSON.parse(document.getElementById('initial-page')?.textContent || '{}');
    } catch (_e) {
      initialPageData = {};
    }

    let explicitAppliedUrls = null;
    let syncingNav = false;

    function syncBioToggle() {
      const toggle = reader.querySelector('.author-bio-toggle');
      const wrap = reader.querySelector('.author-bio-wrap');
      if (!toggle) return;
      const hasBio = Boolean((bioInput?.value || '').trim());
      toggle.hidden = !hasBio;
      if (!hasBio && wrap) {
        wrap.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
      }
    }

    function collectActiveSocialUrls() {
      const checked = socialList
        ? Array.from(socialList.querySelectorAll('input[type="checkbox"]:checked'), (el) => el.value).filter(Boolean)
        : [];
      let base = checked;
      if (!base.length && Array.isArray(explicitAppliedUrls) && explicitAppliedUrls.length) {
        base = explicitAppliedUrls;
      }
      if (!base.length) {
        const useSaved = useSavedInput ? useSavedInput.checked : initialPageData.useSavedProfiles !== false;
        if (Array.isArray(initialPageData.selectedSocials) && initialPageData.selectedSocials.length) {
          base = initialPageData.selectedSocials;
        } else if (useSaved && Array.isArray(initialPageData.suggestedSocials) && initialPageData.suggestedSocials.length) {
          base = initialPageData.suggestedSocials;
        }
      }
      const site = (websiteInput?.value || '').trim();
      return [...new Set([...base, site].filter(Boolean))].slice(0, 15);
    }

    function syncSocialIcons() {
      const nav = reader.querySelector('.author-socials');
      if (!nav || !window.resourceReader || typeof window.resourceReader.socials !== 'function') return;
      const urls = collectActiveSocialUrls();
      const markup = window.resourceReader.socials(urls);
      if (nav.innerHTML !== markup) {
        syncingNav = true;
        nav.innerHTML = markup;
        syncingNav = false;
      }
      const summary = document.getElementById('account-summary');
      if (summary && urls.length) {
        summary.textContent = `${urls.length} shown on this page`;
      }
    }

    async function persistSelectedSocials(urls) {
      const api = root.dataset.api;
      const csrf = root.dataset.csrf;
      if (!api || !initialPageData._id) return;
      try {
        if (saveState) {
          saveState.classList.remove('cp-save-error');
          saveState.textContent = 'Saving…';
        }
        const res = await fetch(`${api}/pages/${encodeURIComponent(initialPageData._id)}`, {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf || '' },
          body: JSON.stringify({
            useSavedProfiles: false,
            socialOptions: urls.slice(0, 15),
            creator: {
              name: (nameInput?.value || '').trim(),
              username: (usernameInput?.value || '').trim().replace(/^@/, ''),
              description: (bioInput?.value || '').trim(),
              avatarUrl: (avatarInput?.value || '').trim(),
              website: (websiteInput?.value || '').trim(),
              socials: urls.slice(0, 15),
            },
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
          initialPageData.selectedSocials = urls.slice(0, 15);
          if (saveState) {
            saveState.classList.remove('cp-save-error');
            saveState.textContent = 'Saved as draft';
          }
        } else if (saveState) {
          saveState.classList.add('cp-save-error');
          saveState.textContent = data.error?.message || 'Could not save selected links.';
        }
      } catch (_e) {
        if (saveState) {
          saveState.classList.add('cp-save-error');
          saveState.textContent = 'Could not save selected links.';
        }
      }
    }

    if (bioInput) {
      bioInput.addEventListener('input', syncBioToggle);
      syncBioToggle();
    }

    // Keep social icons visible & synced immediately in Live Preview
    if (socialList) {
      socialList.addEventListener('change', () => {
        explicitAppliedUrls = null;
        syncSocialIcons();
      });
      const listObserver = new MutationObserver(() => syncSocialIcons());
      listObserver.observe(socialList, { childList: true, subtree: true });
    }
    if (websiteInput) websiteInput.addEventListener('input', syncSocialIcons);
    if (useSavedInput) useSavedInput.addEventListener('change', () => {
      explicitAppliedUrls = null;
      syncSocialIcons();
    });

    // Guard against stale pre-built bundle clearing .author-socials on initial hydration
    const navEl = reader.querySelector('.author-socials');
    if (navEl) {
      const navObserver = new MutationObserver(() => {
        if (syncingNav) return;
        const expected = collectActiveSocialUrls();
        if (expected.length > 0 && !navEl.querySelector('a')) {
          syncSocialIcons();
        }
      });
      navObserver.observe(navEl, { childList: true });
    }

    // Instant render when user clicks "Use selected links" in Link Library.
    // Let the editor's own debounced save persist first; only fall back to direct PATCH
    // if the editor didn't finish saving within 1.6s (prevents 409 draftVersion races).
    window.addEventListener('creatoros:social-profiles-applied', (event) => {
      const urls = Array.isArray(event.detail?.urls) ? event.detail.urls.filter(Boolean) : [];
      explicitAppliedUrls = urls;
      initialPageData.selectedSocials = urls;
      initialPageData.useSavedProfiles = false;
      syncSocialIcons();
      setTimeout(() => {
        const text = (saveState?.textContent || '').trim();
        if (text !== 'Saved as draft' && !text.startsWith('Saving')) {
          persistSelectedSocials(urls);
        }
      }, 1600);
    });

    // If no social icons are present yet on load, automatically discover from Smart Bio
    // so the icons appear below @username without manual setup.
    async function hydrateFromSmartBioIfEmpty() {
      const existing = collectActiveSocialUrls();
      if (existing.length > 0) return;
      if (useSavedInput && !useSavedInput.checked && initialPageData.useSavedProfiles === false) return;
      try {
        const res = await fetch('/api/settings/social-profiles/discover?source=bio', {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        const urls = Array.isArray(data.candidates)
          ? data.candidates.map((c) => c?.url).filter(Boolean).slice(0, 15)
          : [];
        if (!urls.length) return;
        explicitAppliedUrls = urls;
        initialPageData.suggestedSocials = urls;
        syncSocialIcons();
      } catch (_e) {
        // silent fallback
      }
    }

    syncSocialIcons();
    setTimeout(syncSocialIcons, 120);
    setTimeout(syncSocialIcons, 450);
    hydrateFromSmartBioIfEmpty();

    // If the esbuild editor bundle has not been rebuilt yet, persist linksLayout directly
    if (linksSelect && !linksSelect.dataset.boundByEditor) {
      const api = root.dataset.api;
      const csrf = root.dataset.csrf;

      linksSelect.addEventListener('change', async () => {
        const nextLayout = linksSelect.value === 'horizontal' ? 'horizontal' : 'vertical';
        reader.dataset.linksLayout = nextLayout;
        if (!api || !initialPageData._id) return;
        try {
          if (saveState) saveState.textContent = 'Saving…';
          const res = await fetch(`${api}/pages/${encodeURIComponent(initialPageData._id)}`, {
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

    // Publish AI Smart SEO confirmation pop-up
    const publishBtn = document.getElementById('publish-page');
    const publishDialog = document.getElementById('publish-seo-dialog');
    const confirmBtn = document.getElementById('cp-confirm-publish');
    const aiSeoCheck = document.getElementById('cp-publish-ai-seo-check');

    if (publishBtn && publishDialog && confirmBtn && !publishBtn.dataset.aiSeoBound) {
      publishBtn.dataset.aiSeoBound = '1';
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

      confirmBtn.addEventListener('click', () => {
        const enableAiSeo = Boolean(aiSeoCheck?.checked);
        publishDialog.close();
        if (root.dataset.publisherReady === '1') {
          root.dispatchEvent(new CustomEvent('creatoros:publish-page', { detail: { enableAiSeo } }));
          return;
        }
        if (saveState) {
          saveState.textContent = 'Reload this editor before publishing. Your saved draft is still available.';
          saveState.classList.add('cp-save-error');
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCreatorPageEnhancements, { once: true });
  } else {
    initCreatorPageEnhancements();
  }
})();
