(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const listEl = document.getElementById('settings-link-list');
    const statsEl = document.getElementById('settings-link-stats');
    const statusEl = document.getElementById('settings-link-status');
    const searchEl = document.getElementById('settings-link-search');
    const form = document.getElementById('settings-add-link-form');
    const urlInput = document.getElementById('settings-link-url');
    const aliasInput = document.getElementById('settings-link-alias');
    const submitBtn = document.getElementById('settings-link-submit');
    if (!listEl || !statusEl) return;

    let allLinks = [];
    const csrf = () => document.querySelector('meta[name="csrf-token"]')?.content || '';

    function renderLinks() {
      const q = (searchEl?.value || '').trim().toLowerCase();
      const filtered = allLinks.filter((item) => {
        if (!q) return true;
        return (
          String(item.shortId || '').toLowerCase().includes(q) ||
          String(item.redirectUrl || '').toLowerCase().includes(q)
        );
      });

      const totalClicks = allLinks.reduce((sum, item) => sum + (Number(item.totalClicks) || 0), 0);
      if (statsEl) {
        statsEl.textContent = '';
        for (const text of [
          `${allLinks.length} total link${allLinks.length === 1 ? '' : 's'}`,
          `${totalClicks.toLocaleString()} total clicks`,
          `${allLinks.filter((l) => !l.archived).length} active`,
        ]) {
          const pill = document.createElement('span');
          pill.textContent = text;
          pill.style.cssText = 'padding:4px 10px;border:1px solid currentColor;border-radius:999px;font-weight:600;opacity:.85;';
          statsEl.appendChild(pill);
        }
      }

      listEl.textContent = '';
      if (!filtered.length) {
        statusEl.textContent = allLinks.length
          ? 'No links match your search.'
          : 'No shortened links yet. Add your first link above.';
        return;
      }

      statusEl.textContent = `Showing ${filtered.length} of ${allLinks.length} link(s).`;
      for (const item of filtered.slice(0, 30)) {
        const li = document.createElement('li');
        li.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border:1px solid color-mix(in srgb, currentColor 20%, transparent);border-radius:10px;flex-wrap:wrap;';

        const info = document.createElement('div');
        info.style.cssText = 'min-width:0;flex:1 1 220px;';
        const shortUrl = `${window.location.origin}/u/${item.shortId}`;
        const title = document.createElement('strong');
        title.textContent = `/u/${item.shortId}`;
        title.style.cssText = 'display:block;font-size:14px;';
        const dest = document.createElement('span');
        dest.textContent = item.redirectUrl || '';
        dest.style.cssText = 'display:block;font-size:12.5px;opacity:.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        const meta = document.createElement('small');
        meta.textContent = `${Number(item.totalClicks) || 0} clicks${item.archived ? ' · Archived' : ''}`;
        meta.style.cssText = 'display:block;font-size:11.5px;opacity:.68;margin-top:2px;';
        info.append(title, dest, meta);

        const actions = document.createElement('div');
        actions.style.cssText = 'display:flex;gap:6px;flex:none;';
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn-secondary';
        copyBtn.textContent = 'Copy';
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(shortUrl);
            copyBtn.textContent = 'Copied';
            setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1600);
          } catch {
            statusEl.textContent = `Short URL: ${shortUrl}`;
          }
        });
        const openLink = document.createElement('a');
        openLink.href = shortUrl;
        openLink.target = '_blank';
        openLink.rel = 'noopener noreferrer';
        openLink.className = 'btn-secondary';
        openLink.style.textDecoration = 'none';
        openLink.textContent = 'Open ↗';

        actions.append(copyBtn, openLink);
        li.append(info, actions);
        listEl.appendChild(li);
      }
    }

    async function loadLinks() {
      statusEl.textContent = 'Loading your links…';
      try {
        const res = await fetch('/api/urls', { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload?.message || payload?.error || 'Could not load links.');
        allLinks = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.urls) ? payload.urls : [];
        renderLinks();
      } catch (err) {
        statusEl.textContent = err.message || 'Could not load links.';
      }
    }

    if (searchEl) searchEl.addEventListener('input', renderLinks);

    if (form && urlInput) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (submitBtn) submitBtn.disabled = true;
        try {
          const body = { url: urlInput.value.trim() };
          if (aliasInput?.value.trim()) body.customAlias = aliasInput.value.trim();
          const res = await fetch('/api/urls/shorten', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'x-csrf-token': csrf(),
            },
            body: JSON.stringify(body),
          });
          const payload = await res.json();
          if (!res.ok) throw new Error(payload?.message || payload?.error || 'Could not shorten URL.');
          urlInput.value = '';
          if (aliasInput) aliasInput.value = '';
          statusEl.textContent = 'New link added to your Link Library.';
          await loadLinks();
        } catch (err) {
          statusEl.textContent = err.message || 'Could not add link.';
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    loadLinks();
  });
})();
