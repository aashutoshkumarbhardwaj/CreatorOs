(function () {
  'use strict';
  const section = document.getElementById('smart-bio');
  if (!section) return;
  const $ = (id) => document.getElementById(id);

  let pages = [];
  let activeId = null;

  function setStatus(message, isError = false) {
    const el = $('ua-bio-status');
    if (!el) return;
    el.textContent = message;
    el.style.color = isError ? 'var(--accent-red, #E13B3B)' : 'var(--muted, #374151)';
  }

  async function loadSummary() {
    if (!activeId) return;
    const range = $('ua-bio-range')?.value || '30';
    const exportLink = $('ua-bio-export');
    if (exportLink) {
      exportLink.href = `/bio/api/analytics.csv?pageId=${encodeURIComponent(activeId)}&range=${encodeURIComponent(range)}`;
    }
    try {
      setStatus('Loading Smart Bio metrics…');
      const res = await fetch(
        `/bio/api/analytics?pageId=${encodeURIComponent(activeId)}&range=${encodeURIComponent(range)}`,
        { credentials: 'same-origin', headers: { Accept: 'application/json' } },
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.success) throw new Error(payload.error?.message || 'Unable to load Smart Bio analytics.');
      const data = payload.data;
      $('ua-bio-views').textContent = Number(data.totals?.views ?? data.views ?? 0).toLocaleString();
      $('ua-bio-clicks').textContent = Number(data.totals?.clicks ?? data.clicks ?? 0).toLocaleString();
      const views = Number(data.totals?.views ?? data.views ?? 0);
      const clicks = Number(data.totals?.clicks ?? data.clicks ?? 0);
      $('ua-bio-ctr').textContent = views > 0 ? `${((clicks / views) * 100).toFixed(1)}%` : '—';
      setStatus(`Showing last ${range} day(s) for selected Smart Bio page.`);
    } catch (err) {
      setStatus(err.message || 'Smart Bio analytics unavailable.', true);
    }
  }

  async function loadLeads() {
    if (!activeId) return;
    const list = $('ua-bio-leads');
    if (!list) return;
    try {
      list.textContent = 'Loading submissions…';
      const res = await fetch(`/bio/api/leads?pageId=${encodeURIComponent(activeId)}`, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.success) throw new Error(payload.error?.message || 'Unable to load submissions.');
      const items = payload.data?.items || [];
      if (!items.length) {
        list.textContent = 'No messages or subscriber submissions for this page yet.';
        return;
      }
      list.replaceChildren();
      items.forEach((item) => {
        const row = document.createElement('div');
        row.style.cssText = 'padding:0.75rem; border:2px solid var(--border,#111); background:var(--card-bg,#fff); margin-top:0.5rem;';
        const title = document.createElement('strong');
        title.textContent = item.name ? `${item.name} (${item.email})` : item.email;
        const body = document.createElement('p');
        body.style.margin = '0.25rem 0 0';
        body.textContent = item.message || 'Newsletter / lead signup';
        row.append(title, body);
        list.append(row);
      });
    } catch (err) {
      list.textContent = err.message || 'Could not load submissions.';
    }
  }

  async function init() {
    try {
      const res = await fetch('/bio/api/pages', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok || !payload.success) throw new Error(payload.error?.message || 'Smart Bio analytics unavailable.');
      pages = payload.data || [];
      const select = $('ua-bio-page');
      if (!pages.length) {
        $('ua-bio-content').hidden = true;
        $('ua-bio-empty').hidden = false;
        setStatus('No Smart Bio pages created yet.');
        return;
      }
      $('ua-bio-content').hidden = false;
      $('ua-bio-empty').hidden = true;
      select.replaceChildren();
      pages.forEach((page, idx) => {
        const opt = document.createElement('option');
        opt.value = page.id;
        opt.textContent = `@${page.username} (${page.status})`;
        if (idx === 0) opt.selected = true;
        select.append(opt);
      });
      activeId = pages[0].id;
      await loadSummary();
    } catch (err) {
      setStatus(err.message || 'Smart Bio analytics unavailable.', true);
    }
  }

  $('ua-bio-page')?.addEventListener('change', (e) => {
    activeId = e.target.value;
    loadSummary();
  });
  $('ua-bio-range')?.addEventListener('change', loadSummary);
  $('ua-bio-load-leads')?.addEventListener('click', loadLeads);

  init();
})();
