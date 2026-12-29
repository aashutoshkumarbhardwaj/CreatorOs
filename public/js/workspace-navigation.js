(() => {
  'use strict';

  const main = document.getElementById('main-content');
  const loading = document.getElementById('workspace-navigation-loading');
  if (!main || !loading) return;

  const titleEl = document.getElementById('workspace-navigation-title');
  const messageEl = document.getElementById('workspace-navigation-message');

  let busy = false;
  let showTimer = null;
  let previousBusy = null;
  const inertNodes = new Map();

  const normalizePath = (pathname) => {
    const clean = String(pathname || '/').replace(/\/+$/, '');
    return clean || '/';
  };

  const knownPage = (path) => {
    const normalized = normalizePath(path);
    return (
      /^\/(?:dashboard|my-links|file-upload|settings|profile|inbox|integrations|suggestions|billing)$/.test(normalized) ||
      /^\/services\/[a-z0-9-]+$/.test(normalized) ||
      /^\/services\/creator-pages\/pages\/[a-f0-9]{24}\/edit$/.test(normalized) ||
      /^\/bio(?:\/(?:editor|templates|appearance|analytics|settings))?$/.test(normalized)
    );
  };

  function closeMobileNav() {
    const layout = document.getElementById('dashboardLayout');
    if (layout) layout.classList.remove('mobile-nav-open');
    document.body.classList.remove('mobile-nav-open');
  }

  function bounds() {
    const topbar = main.querySelector('.topbar');
    const topOffset = Math.max(0, Math.round(topbar?.getBoundingClientRect().bottom || 0));
    const leftOffset = Math.max(0, Math.round(main.getBoundingClientRect().left || 0));
    loading.style.top = `${topOffset}px`;
    loading.style.left = `${leftOffset}px`;
  }

  function reset() {
    if (showTimer) {
      clearTimeout(showTimer);
      showTimer = null;
    }
    if (!busy) return;
    busy = false;
    document.body.classList.remove('workspace-navigating', 'workspace-skeleton-active');
    main.classList.remove('is-element-skeleton');
    loading.hidden = true;
    if (previousBusy === null) main.removeAttribute('aria-busy');
    else main.setAttribute('aria-busy', previousBusy);
    for (const [node, value] of inertNodes) {
      node.inert = value;
    }
    inertNodes.clear();
  }

  function show(link) {
    reset();
    busy = true;
    previousBusy = main.getAttribute('aria-busy');
    main.setAttribute('aria-busy', 'true');

    const label = (link.getAttribute('aria-label') || link.textContent || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 80);

    if (titleEl) titleEl.textContent = label || 'Loading page';
    if (messageEl) messageEl.textContent = 'Opening…';

    bounds();
    document.body.classList.add('workspace-navigating');
    loading.hidden = false;

    // Keep the real page elements visible in place and turn them into a subtle
    // in-place shimmer skeleton only if navigation takes longer than 90ms.
    showTimer = setTimeout(() => {
      if (!busy) return;
      document.body.classList.add('workspace-skeleton-active');
      main.classList.add('is-element-skeleton');
      for (const child of main.children) {
        if (child === loading || child.classList.contains('topbar') || child.tagName === 'SCRIPT') continue;
        inertNodes.set(child, child.inert);
        child.inert = true;
      }
    }, 90);
  }

  window.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    const link = event.target.closest?.('a[href]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) {
      return;
    }
    if (link.dataset.allowReload === 'true') return;

    let url;
    try {
      url = new URL(link.href, location.href);
    } catch {
      return;
    }
    if (url.origin !== location.origin) return;

    const samePath = normalizePath(url.pathname) === normalizePath(location.pathname);
    const sameSearch = url.search === location.search;

    if (samePath && sameSearch) {
      // Allow jumping to a different in-page anchor without reloading or showing a skeleton.
      if (url.hash && url.hash !== location.hash) {
        closeMobileNav();
        return;
      }
      // Same page already open: prevent pointless full-page reload.
      event.preventDefault();
      closeMobileNav();
      if (window.scrollY > 16) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (!knownPage(url.pathname)) return;
    closeMobileNav();
    show(link);

    // If a downstream in-page handler cancels the click, immediately clear loading state.
    setTimeout(() => {
      if (event.defaultPrevented) reset();
    }, 0);
  });

  window.addEventListener('beforeunload', (event) => {
    setTimeout(() => {
      if (event.defaultPrevented) reset();
    }, 0);
  });
  window.addEventListener('pageshow', reset);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') reset();
  });
  window.addEventListener('resize', () => {
    if (busy) bounds();
  });
})();
