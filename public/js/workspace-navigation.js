(() => {
  'use strict';
  const main = document.getElementById('main-content');
  const loading = document.getElementById('workspace-navigation-loading');
  if (!main || !loading) return;
  let timer;
  let busy = false;
  let previousBusy;
  let navigationAttempt = 0;
  const inert = new Map();
  const title = document.getElementById('workspace-navigation-title');
  const message = document.getElementById('workspace-navigation-message');
  const knownPage = path => /^\/(?:dashboard|my-links|file-upload|settings|profile|inbox|integrations)\/?$/.test(path) ||
    /^\/services\/[a-z0-9-]+\/?$/.test(path) || /^\/services\/creator-pages\/pages\/[a-f0-9]{24}\/edit\/?$/.test(path) ||
    /^\/bio(?:\/(?:editor|templates|appearance|analytics|settings))?\/?$/.test(path);
  function bounds() {
    const topbar = main.querySelector('.topbar');
    loading.style.top = Math.max(0, topbar?.getBoundingClientRect().bottom || 0) + 'px';
    loading.style.left = Math.max(0, main.getBoundingClientRect().left) + 'px';
  }
  function reset() {
    clearTimeout(timer);
    if (!busy) return;
    busy = false;
    document.body.classList.remove('workspace-navigating');
    loading.hidden = true;
    if (previousBusy === null) main.removeAttribute('aria-busy');
    else main.setAttribute('aria-busy', previousBusy);
    for (const [element, value] of inert) element.inert = value;
    inert.clear();
  }
  function show(link) {
    reset();
    busy = true;
    document.body.classList.add('workspace-navigating');
    previousBusy = main.getAttribute('aria-busy');
    main.setAttribute('aria-busy', 'true');
    title.textContent = (link.getAttribute('aria-label') || link.textContent).trim().replace(/\s+/g, ' ').slice(0, 100) || 'Loading page…';
    message.textContent = 'Getting your workspace ready.';
    for (const child of main.children) {
      if (child === loading || child.classList.contains('topbar') || child.tagName === 'SCRIPT') continue;
      inert.set(child, child.inert);
      child.inert = true;
    }
    bounds();
    loading.hidden = false;
    timer = setTimeout(() => { message.textContent = 'This is taking longer than usual. Your browser is waiting for the page.'; }, 5000);
  }
  // Run after route-specific handlers. In-page studio tabs, downloads, new tabs
  // and canceled clicks retain their existing behavior; no page is prefetched.
  window.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !knownPage(url.pathname)) return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
    event.preventDefault();
    show(link);
    const attempt = ++navigationAttempt;
    let started = false;
    const navigate = () => {
      if (started || attempt !== navigationAttempt) return;
      started = true;
      location.assign(url.href);
    };
    // Give the indicator one painted frame before the browser freezes the
    // outgoing document. Keep normal history and native beforeunload prompts.
    if (document.visibilityState === 'hidden') navigate();
    else {
      requestAnimationFrame(() => requestAnimationFrame(navigate));
      setTimeout(navigate, 100); // Also progresses when animation frames pause.
    }
  });
  // A dismissed native unsaved-changes prompt keeps the editor interactive.
  // The task runs after every beforeunload listener and the browser prompt.
  window.addEventListener('beforeunload', event => {
    setTimeout(() => { if (event.defaultPrevented) reset(); }, 0);
  });
  window.addEventListener('pageshow', reset);
  window.addEventListener('resize', () => { if (busy) bounds(); });
})();
