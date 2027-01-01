(function () {
  'use strict';
  function initCreatorPageEnhancements() {
    const root = document.getElementById('creator-editor');
    const saveState = document.getElementById('save-state');
    if (!root) return;
    // The editor owns all preview state and revision-checked persistence.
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
