(() => {
  'use strict';

  const main = document.getElementById('main-content');
  const sidebar = document.getElementById('sidebar');
  const loading = document.getElementById('workspace-navigation-loading');
  if (!main || !loading) return;

  const titleEl = document.getElementById('workspace-navigation-title');
  const messageEl = document.getElementById('workspace-navigation-message');

  const CACHE_TTL_MS = 90 * 1000;
  const STALE_AFTER_MS = 20 * 1000;
  const MAX_CACHE_ENTRIES = 20;
  const pageCache = new Map();
  const inFlight = new Map();

  let busy = false;
  let showTimer = null;
  let previousBusy = null;
  let activeNavController = null;
  let hoverTimer = null;
  const inertNodes = new Map();

  const normalizePath = (pathname) => {
    const clean = String(pathname || '/').replace(/\/+$/, '');
    return clean || '/';
  };

  const cacheKeyFor = (url) => `${normalizePath(url.pathname)}${url.search}`;

  const knownPage = (path) => {
    const normalized = normalizePath(path);
    return (
      /^\/(?:dashboard|my-links|file-upload|settings|profile|inbox|integrations|suggestions|billing)$/.test(normalized) ||
      /^\/services\/[a-z0-9-]+$/.test(normalized) ||
      /^\/services\/creator-pages\/pages\/[a-f0-9]{24}\/edit$/.test(normalized) ||
      /^\/bio(?:\/(?:editor|templates|appearance|analytics|settings))?$/.test(normalized)
    );
  };

  // Heavy studio editors with large stateful bundles use full navigation (still prefetched).
  const isPjaxEligible = (path) => {
    const normalized = normalizePath(path);
    if (!knownPage(normalized)) return false;
    if (
      normalized === '/bio' ||
      normalized.startsWith('/bio/') ||
      normalized === '/services/smart-bio' ||
      normalized === '/services/bio-builder' ||
      /^\/services\/creator-pages\/pages\/[a-f0-9]{24}\/edit$/.test(normalized)
    ) {
      return false;
    }
    return true;
  };

  const isSharedAsset = (hrefOrSrc) => {
    if (!hrefOrSrc) return true;
    return /\/(?:css\/(?:dashboard-layout|sidebar|global-assistant)\.css|js\/(?:workspace-navigation|global-assistant|telemetry)\.js)|fonts\.googleapis\.com/i.test(
      hrefOrSrc,
    );
  };

  function getPageNonce() {
    const node = document.querySelector('script[nonce]');
    return node?.nonce || node?.getAttribute('nonce') || '';
  }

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

  function showLoading(label) {
    reset();
    busy = true;
    previousBusy = main.getAttribute('aria-busy');
    main.setAttribute('aria-busy', 'true');

    if (titleEl) titleEl.textContent = label || 'Loading page';
    if (messageEl) messageEl.textContent = 'Opening…';

    bounds();
    document.body.classList.add('workspace-navigating');
    loading.hidden = false;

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

  function setCache(key, html) {
    if (pageCache.size >= MAX_CACHE_ENTRIES && !pageCache.has(key)) {
      const oldest = pageCache.keys().next().value;
      if (oldest) pageCache.delete(oldest);
    }
    pageCache.set(key, { html, fetchedAt: Date.now() });
  }

  function getCache(key) {
    const entry = pageCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
      pageCache.delete(key);
      return null;
    }
    return entry;
  }

  function invalidateCache() {
    pageCache.clear();
  }

  async function fetchPageHtml(url, signal) {
    const key = cacheKeyFor(url);
    if (!signal && inFlight.has(key)) {
      return inFlight.get(key);
    }

    const promise = fetch(url.href, {
      method: 'GET',
      credentials: 'same-origin',
      headers: {
        Accept: 'text/html, application/xhtml+xml',
        'X-CreatorOS-Partial': '1',
      },
      signal,
    }).then(async (res) => {
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/html')) {
        throw new Error('non-html');
      }
      // If redirected to login or external route, let full browser navigation handle it.
      if (res.redirected) {
        const finalUrl = new URL(res.url, location.href);
        if (finalUrl.origin !== location.origin || !isPjaxEligible(finalUrl.pathname)) {
          throw new Error('redirected');
        }
      }
      const html = await res.text();
      setCache(key, html);
      return html;
    }).finally(() => {
      inFlight.delete(key);
    });

    if (!signal) inFlight.set(key, promise);
    return promise;
  }

  function updateSidebarActive(targetUrl) {
    if (!sidebar) return;
    const targetPath = normalizePath(targetUrl.pathname);
    const links = sidebar.querySelectorAll('a[href]');
    links.forEach((anchor) => {
      let hrefUrl;
      try {
        hrefUrl = new URL(anchor.href, location.href);
      } catch {
        return;
      }
      const isMatch = hrefUrl.origin === location.origin && normalizePath(hrefUrl.pathname) === targetPath;
      anchor.classList.toggle('active', isMatch);
      if (isMatch) anchor.setAttribute('aria-current', 'page');
      else anchor.removeAttribute('aria-current');
    });
  }

  function syncStylesheets(nextDoc) {
    const nextHrefs = new Set();
    const pendingLinks = [];

    nextDoc.querySelectorAll('head link[rel="stylesheet"][href]').forEach((link) => {
      const href = link.getAttribute('href');
      if (!href || isSharedAsset(href)) return;
      const abs = new URL(href, location.href).href;
      nextHrefs.add(abs);

      const exists = Array.from(document.head.querySelectorAll('link[rel="stylesheet"][href]')).some(
        (existing) => new URL(existing.getAttribute('href'), location.href).href === abs,
      );
      if (!exists) {
        const el = document.createElement('link');
        el.rel = 'stylesheet';
        el.href = href;
        el.dataset.pjaxStyle = 'true';
        const loaded = new Promise((resolve) => {
          el.addEventListener('load', resolve, { once: true });
          el.addEventListener('error', resolve, { once: true });
          setTimeout(resolve, 260);
        });
        document.head.appendChild(el);
        pendingLinks.push(loaded);
      }
    });

    // Remove previous page-specific stylesheets that are not needed on the new page
    document.head.querySelectorAll('link[rel="stylesheet"][href]').forEach((link) => {
      const href = link.getAttribute('href');
      if (!href || isSharedAsset(href)) return;
      const abs = new URL(href, location.href).href;
      if (!nextHrefs.has(abs)) {
        link.remove();
      }
    });

    return Promise.all(pendingLinks);
  }

  function syncBodyClass(nextDoc) {
    const preserve = ['dark-mode', 'mobile-nav-open', 'no-motion'].filter((cls) =>
      document.body.classList.contains(cls),
    );
    const nextClasses = (nextDoc.body.className || '')
      .split(/\s+/)
      .filter((cls) => cls && cls !== 'workspace-navigating' && cls !== 'workspace-skeleton-active');
    document.body.className = Array.from(new Set([...nextClasses, ...preserve])).join(' ');
  }

  function executePageScripts(scripts) {
    const nonce = getPageNonce();
    const origAddEventListener = document.addEventListener.bind(document);
    const queuedDomReady = [];

    // Bridge DOMContentLoaded listeners registered by newly swapped page scripts
    document.addEventListener = function patchedAddEventListener(type, listener, options) {
      if (type === 'DOMContentLoaded' && typeof listener === 'function') {
        queuedDomReady.push(listener);
        return;
      }
      return origAddEventListener(type, listener, options);
    };

    const runNext = (index) => {
      if (index >= scripts.length) {
        document.addEventListener = origAddEventListener;
        queuedDomReady.forEach((fn) => {
          try { fn(); } catch { /* ignore individual page init errors */ }
        });
        return;
      }

      const oldScript = scripts[index];
      const src = oldScript.getAttribute('src');
      if (src && isSharedAsset(src)) {
        runNext(index + 1);
        return;
      }

      const fresh = document.createElement('script');
      if (src) {
        const scriptUrl = new URL(src, location.href);
        scriptUrl.searchParams.set('_pjax', String(Date.now()));
        fresh.src = scriptUrl.href;
        fresh.async = false;
        fresh.onload = () => runNext(index + 1);
        fresh.onerror = () => runNext(index + 1);
        main.appendChild(fresh);
      } else {
        const code = (oldScript.textContent || '').trim();
        if (!code) {
          runNext(index + 1);
          return;
        }
        if (nonce) fresh.setAttribute('nonce', nonce);
        // Wrap inline scripts in an IIFE so const/let declarations never collide across swaps
        fresh.textContent = `(() => {\n${code}\n})();`;
        main.appendChild(fresh);
        runNext(index + 1);
      }
    };

    runNext(0);
  }

  async function applyRightPaneHtml(html, targetUrl, pushHistory) {
    const parser = new DOMParser();
    const nextDoc = parser.parseFromString(html, 'text/html');
    const nextMain = nextDoc.getElementById('main-content');
    const nextSidebar = nextDoc.getElementById('sidebar');

    // Only swap if target page uses the same workspace shell
    if (!nextMain || !nextSidebar) {
      location.assign(targetUrl.href);
      return;
    }

    // Load page-specific CSS before swapping right-pane DOM
    await syncStylesheets(nextDoc);

    // Sync document title & CSRF token meta
    if (nextDoc.title) document.title = nextDoc.title;
    const nextCsrf = nextDoc.querySelector('meta[name="csrf-token"]');
    if (nextCsrf) {
      let currentCsrf = document.querySelector('meta[name="csrf-token"]');
      if (!currentCsrf) {
        currentCsrf = document.createElement('meta');
        currentCsrf.name = 'csrf-token';
        document.head.appendChild(currentCsrf);
      }
      currentCsrf.content = nextCsrf.content;
    }

    syncBodyClass(nextDoc);

    // Remove ONLY the right-side content nodes inside #main-content (keep .topbar constant!)
    const currentChildren = Array.from(main.children);
    currentChildren.forEach((child) => {
      if (child.classList.contains('topbar') || child === loading) return;
      child.remove();
    });

    // Insert new right-side content nodes (skipping the new doc's .topbar)
    const scriptsToRun = [];
    Array.from(nextMain.children).forEach((child) => {
      if (child.classList.contains('topbar') || child.id === 'workspace-navigation-loading') return;
      if (child.tagName === 'SCRIPT') {
        scriptsToRun.push(child);
        return;
      }
      const imported = document.importNode(child, true);
      imported.querySelectorAll('script').forEach((s) => {
        scriptsToRun.push(s);
        s.remove();
      });
      main.appendChild(imported);
    });

    // Update URL & sidebar highlight without touching sidebar DOM
    if (pushHistory) {
      history.pushState({ pjax: true, url: targetUrl.href }, '', targetUrl.href);
    }
    updateSidebarActive(targetUrl);

    // Reset loading overlay & scroll smoothly to top of right pane
    reset();
    window.scrollTo({ top: 0, behavior: 'instant' });

    // Run page-specific scripts for the new right-side content
    executePageScripts(scriptsToRun);
  }

  async function navigateTo(targetUrl, label, pushHistory = true) {
    if (activeNavController) {
      activeNavController.abort();
      activeNavController = null;
    }

    const key = cacheKeyFor(targetUrl);
    const cached = getCache(key);

    if (cached) {
      // Instant render from client cache!
      try {
        await applyRightPaneHtml(cached.html, targetUrl, pushHistory);
        // Background stale-while-revalidate if entry is older than STALE_AFTER_MS
        if (Date.now() - cached.fetchedAt > STALE_AFTER_MS) {
          fetchPageHtml(targetUrl).catch(() => {});
        }
        return;
      } catch {
        pageCache.delete(key);
      }
    }

    showLoading(label);
    const controller = new AbortController();
    activeNavController = controller;

    try {
      const html = await fetchPageHtml(targetUrl, controller.signal);
      if (controller.signal.aborted) return;
      await applyRightPaneHtml(html, targetUrl, pushHistory);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      reset();
      location.assign(targetUrl.href);
    } finally {
      if (activeNavController === controller) activeNavController = null;
    }
  }

  // Seed cache with the initial page so returning to it is instant
  setTimeout(() => {
    try {
      const initialUrl = new URL(location.href);
      if (isPjaxEligible(initialUrl.pathname)) {
        setCache(cacheKeyFor(initialUrl), document.documentElement.outerHTML);
      }
    } catch {
      // ignore
    }
  }, 400);

  // Hover / touchstart prefetch for sidebar & workspace links
  function schedulePrefetch(link) {
    if (!link || navigator.connection?.saveData) return;
    let url;
    try {
      url = new URL(link.href, location.href);
    } catch {
      return;
    }
    if (url.origin !== location.origin || !knownPage(url.pathname)) return;
    const key = cacheKeyFor(url);
    if (key === cacheKeyFor(new URL(location.href))) return;
    if (getCache(key) || inFlight.has(key)) return;

    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      if (isPjaxEligible(url.pathname)) {
        fetchPageHtml(url).catch(() => {});
      }
    }, 65);
  }

  if (sidebar) {
    sidebar.addEventListener('pointerenter', (event) => {
      const link = event.target.closest?.('a[href]');
      if (link) schedulePrefetch(link);
    }, true);
    sidebar.addEventListener('touchstart', (event) => {
      const link = event.target.closest?.('a[href]');
      if (link) schedulePrefetch(link);
    }, { passive: true, capture: true });
  }

  // Invalidate page cache on form submissions or mutations
  document.addEventListener('submit', invalidateCache, true);

  // Intercept workspace clicks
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
      if (url.hash && url.hash !== location.hash) {
        closeMobileNav();
        return;
      }
      event.preventDefault();
      closeMobileNav();
      if (window.scrollY > 16) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (!knownPage(url.pathname)) return;
    closeMobileNav();

    const label = (link.getAttribute('aria-label') || link.textContent || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 80);

    if (isPjaxEligible(url.pathname)) {
      event.preventDefault();
      navigateTo(url, label, true);
      return;
    }

    // Fallback for complex studio editors (bio-editor, page-editor): native navigation + in-place shimmer
    showLoading(label);
    setTimeout(() => {
      if (event.defaultPrevented) reset();
    }, 0);
  });

  // Support browser Back / Forward with cached right-pane swap
  window.addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (isPjaxEligible(url.pathname)) {
      navigateTo(url, 'Loading page', false);
    } else {
      location.reload();
    }
  });

  window.addEventListener('pageshow', reset);
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') reset();
  });
  window.addEventListener('resize', () => {
    if (busy) bounds();
  });
})();
