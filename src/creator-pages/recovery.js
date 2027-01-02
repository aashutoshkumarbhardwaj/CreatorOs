// Recovery is a device copy, never an acknowledgement that the cloud saved.
// Separate tab keys keep two editors from erasing one another's unsaved work.
export async function createRecovery(owner, pageId) {
  const prefix = 'creatoros:page-recovery:';
  const scope = prefix + owner + ':' + pageId + ':';
  const ttl = 7 * 24 * 60 * 60 * 1000;
  let key;
  let loaded;
  try {
    let tab = sessionStorage.getItem(prefix + 'tab');
    if (!tab) { tab = crypto.randomUUID(); sessionStorage.setItem(prefix + 'tab', tab); }
    if (navigator.locks) {
      // Duplicating a tab copies sessionStorage. A live lock distinguishes that
      // duplicate from a reload without guessing from an expiring heartbeat.
      const claim = id => new Promise(resolve => {
        navigator.locks.request(scope + id, { ifAvailable: true }, async lock => {
          if (!lock) { resolve(false); return; }
          key = scope + id; resolve(true);
          await new Promise(release => window.addEventListener('pagehide', release, { once: true }));
        }).catch(() => resolve(false));
      });
      if (!await claim(tab)) {
        tab = crypto.randomUUID();
        sessionStorage.setItem(prefix + 'tab', tab);
        if (!await claim(tab)) key = undefined;
      }
    } else {
      // A fresh key is safer than sharing writes when live-tab claims are not
      // supported. Recovery remains available through explicit review.
      key = scope + crypto.randomUUID();
    }
  } catch { /* A denied browser store must not prevent cloud saves. */ }
  function entries() {
    const rows = [];
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const name = localStorage.key(i);
      if (!name?.startsWith(prefix)) continue;
      try {
        const data = JSON.parse(localStorage.getItem(name));
        if (!data || !Number.isFinite(data.at) || Date.now() - data.at > ttl) { localStorage.removeItem(name); continue; }
        rows.push({ name, data });
      } catch { localStorage.removeItem(name); }
    }
    return rows.sort((a, b) => b.data.at - a.data.at);
  }
  function valid(data) {
    const p = data?.payload;
    return Number.isSafeInteger(data?.baseVersion) && data.baseVersion >= 0 &&
      p && typeof p.title === 'string' && typeof p.description === 'string' &&
      p.content?.type === 'doc' && Array.isArray(p.content.content) &&
      p.creator && typeof p.creator.name === 'string' && Array.isArray(p.creator.socials) &&
      Array.isArray(p.socialOptions) && typeof p.useSavedProfiles === 'boolean';
  }
  function ignoredCopies() {
    const value = JSON.parse(sessionStorage.getItem(scope + 'ignored') || '[]');
    return Array.isArray(value) ? value : value ? [value] : [];
  }
  function ignoreLoaded() {
    if (!loaded) return;
    const ignored = ignoredCopies().filter(row => row.name !== loaded.name);
    ignored.push({name:loaded.name, at:loaded.data.at});
    sessionStorage.setItem(scope + 'ignored', JSON.stringify(ignored.slice(-10)));
  }
  return {
    load() {
      try {
        const ignored = ignoredCopies();
        const rows = entries().filter(row => row.name.startsWith(scope) && valid(row.data) && !ignored.some(copy => copy.name === row.name && copy.at === row.data.at));
        const row = rows.find(row => row.name === key) || rows[0];
        loaded = row;
        return row ? { ...row.data, external: row.name !== key } : null;
      } catch { return null; }
    },
    save(payload, baseVersion, basePayload) {
      try {
        if (!key) return false;
        const serialized = JSON.stringify({ at: Date.now(), baseVersion, payload, ...(basePayload ? {basePayload} : {}) });
        if (serialized.length > 600000) return false;
        // Bound device storage without silently evicting unexpired work from
        // another tab/page. Report unavailable backup when the budget is full.
        let total = serialized.length;
        let kept = 1;
        for (const row of entries()) {
          if (row.name === key) continue;
          total += JSON.stringify(row.data).length;
          if (++kept > 10 || total > 1000000) return false;
        }
        localStorage.setItem(key, serialized);
        return true;
      } catch { return false; }
    },
    clear() { try { if (key) localStorage.removeItem(key); } catch {} },
    retireSource() {
      // Only call after a durable replacement or cloud acknowledgement. Never
      // delete a source that may still belong to another live tab.
      try {
        if (loaded && loaded.name !== key) ignoreLoaded();
      } catch { /* A redundant recovery prompt is safer than lost work. */ }
    },
    dismiss() {
      try {
        if (loaded?.name === key || !loaded) { if (key) localStorage.removeItem(key); }
        else ignoreLoaded();
        return true;
      } catch { return false; }
    },
  };
}

export async function pageRequest(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, { ...options, credentials: 'same-origin', signal: controller.signal,
      headers: { ...options.headers, Accept: 'application/json' } });
    const result = await response.json().catch(() => null);
    let message = typeof result?.error === 'string' ? result.error : result?.error?.message || result?.message;
    if (response.status === 401 || response.redirected || (!result && response.ok)) message = 'Sign in again, then reload this editor to recover your edits.';
    else if (response.status === 403) message = 'Your session or permission changed. Sign in again, then reload to recover your edits.';
    else if (response.status === 413) message = 'Page too large. Shorten the draft or remove large embedded content.';
    if (!response.ok || response.redirected || !result) throw Object.assign(new Error(message || 'Could not reach storage. Your edits are still here; retry saving.'), { status: response.status, ...(response.status === 409 ? {page:result?.page} : {}) });
    return result;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('Saving timed out. Keep this tab open and retry; your edits are still here.');
    if (error instanceof TypeError) throw new Error('Connection unavailable. Keep this tab open and retry saving.');
    throw error;
  } finally { clearTimeout(timer); }
}
