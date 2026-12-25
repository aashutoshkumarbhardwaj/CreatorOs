(function () {
  'use strict';
  const section = document.getElementById('smart-bio');
  if (!section) return;
  const $ = (id) => document.getElementById(id);
  const csrf = section.dataset.csrf || '';
  const disabled = section.dataset.readonly === 'true';

  let pages = [];
  let active = null;

  function setStatus(message, isError = false) {
    const el = $('bio-settings-status');
    if (!el) return;
    el.textContent = message;
    el.style.color = isError ? 'var(--accent-red, #E13B3B)' : 'var(--muted, #374151)';
  }

  async function bioApi(path, method = 'GET', body) {
    const res = await fetch(`/bio/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'x-csrf-token': csrf,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      throw new Error(data.error?.message || data.message || `Request failed (${res.status})`);
    }
    return data.data;
  }

  function fillForm() {
    const formWrap = $('bio-settings-fields');
    const emptyWrap = $('bio-settings-empty');
    if (!active) {
      if (formWrap) formWrap.hidden = true;
      if (emptyWrap) emptyWrap.hidden = false;
      return;
    }
    if (formWrap) formWrap.hidden = false;
    if (emptyWrap) emptyWrap.hidden = true;

    const seo = active.draft?.seo || {};
    $('bio-seo-title').value = seo.title || '';
    $('bio-seo-description').value = seo.description || '';
    $('bio-seo-image').value = seo.imageUrl || '';
    $('bio-seo-indexable').checked = Boolean(seo.indexable);

    const isPublished = active.status === 'published';
    $('bio-settings-pub-state').textContent = isPublished
      ? `Published at ${active.publicUrl || '/b/' + active.username}`
      : 'Draft (not public yet)';
    $('bio-settings-unpublish').disabled = disabled || !isPublished;
    $('bio-settings-save').disabled = disabled;
    $('bio-settings-open-studio').href = `/bio?page=${encodeURIComponent(active.id)}`;
  }

  function renderPagePicker() {
    const select = $('bio-settings-page-select');
    if (!select) return;
    select.replaceChildren();
    pages.forEach((page) => {
      const opt = document.createElement('option');
      opt.value = page.id;
      opt.textContent = `@${page.username} · ${page.status === 'published' ? 'Published' : 'Draft'}`;
      if (active && page.id === active.id) opt.selected = true;
      select.append(opt);
    });
  }

  async function loadPages(preferredId) {
    try {
      setStatus('Loading Smart Bio pages…');
      pages = await bioApi('pages');
      active = (preferredId && pages.find((p) => p.id === preferredId)) || pages[0] || null;
      renderPagePicker();
      fillForm();
      setStatus(pages.length ? `Managing ${pages.length} Smart Bio page(s).` : 'No Smart Bio pages yet.');
    } catch (err) {
      setStatus(err.message || 'Smart Bio settings unavailable.', true);
    }
  }

  $('bio-settings-page-select')?.addEventListener('change', (e) => {
    active = pages.find((p) => p.id === e.target.value) || null;
    fillForm();
  });

  $('bio-settings-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!active || disabled) return;
    try {
      setStatus('Saving SEO settings…');
      const nextDraft = structuredClone(active.draft);
      nextDraft.seo = {
        ...nextDraft.seo,
        title: $('bio-seo-title').value.trim(),
        description: $('bio-seo-description').value.trim(),
        imageUrl: $('bio-seo-image').value.trim(),
        indexable: $('bio-seo-indexable').checked,
      };
      const updated = await bioApi('draft', 'PUT', {
        pageId: active.id,
        revision: active.revision,
        content: nextDraft,
      });
      active = updated;
      pages = pages.map((p) => (p.id === updated.id ? updated : p));
      renderPagePicker();
      fillForm();
      setStatus('Smart Bio SEO settings saved to draft. Publish in Smart Bio Studio to go live.');
    } catch (err) {
      setStatus(err.message || 'Could not save Smart Bio settings.', true);
    }
  });

  $('bio-settings-unpublish')?.addEventListener('click', async () => {
    if (!active || disabled) return;
    try {
      setStatus('Unpublishing page…');
      const updated = await bioApi('unpublish', 'POST', {
        pageId: active.id,
        revision: active.revision,
      });
      active = updated;
      pages = pages.map((p) => (p.id === updated.id ? updated : p));
      renderPagePicker();
      fillForm();
      setStatus(`@${updated.username} unpublished.`);
    } catch (err) {
      setStatus(err.message || 'Could not unpublish page.', true);
    }
  });

  $('bio-settings-backup')?.addEventListener('click', () => {
    if (!active) return;
    const blob = new Blob([JSON.stringify(active.draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `creatoros-bio-${active.username}-draft.json`;
    link.click();
    URL.revokeObjectURL(url);
  });

  loadPages();
})();
