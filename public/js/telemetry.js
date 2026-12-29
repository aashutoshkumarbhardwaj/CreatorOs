(function () {
  'use strict';

  const BEACON_URL = '/api/telemetry/beacon';
  const queue = [];
  let flushTimer = null;
  let errorCount = 0;
  const MAX_ERRORS_PER_PAGE = 10;

  const metaTrace = document.querySelector('meta[name="creatoros-trace-id"]');
  const traceId = metaTrace ? metaTrace.getAttribute('content') || '' : '';

  function enqueue(item) {
    if (!item || typeof item !== 'object') return;
    queue.push({
      ...item,
      path: window.location.pathname,
      traceId: traceId || undefined,
    });
    if (queue.length >= 8) flush();
    else if (!flushTimer) flushTimer = setTimeout(flush, 2500);
  }

  function flush() {
    clearTimeout(flushTimer);
    flushTimer = null;
    if (!queue.length) return;
    const batch = queue.splice(0, 20);
    const payload = JSON.stringify({ events: batch });
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(BEACON_URL, new Blob([payload], { type: 'text/plain' }));
      } else {
        fetch(BEACON_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      }
    } catch (_e) {
      // Telemetry must never break user interactions.
    }
  }

  // Track Core Web Vitals (TTFB, FCP, LCP, CLS, INP) using native PerformanceObserver
  function observeVitals() {
    try {
      const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (nav && Number.isFinite(nav.responseStart) && nav.responseStart > 0) {
        enqueue({ type: 'vital', name: 'TTFB', value: Math.round(nav.responseStart) });
      }
    } catch (_e) {}

    if (typeof PerformanceObserver === 'undefined') return;

    try {
      let lcpValue = 0;
      const lcpObs = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) lcpValue = Math.round(last.startTime);
      });
      lcpObs.observe({ type: 'largest-contentful-paint', buffered: true });

      let clsValue = 0;
      const clsObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) clsValue += entry.value;
        }
      });
      clsObs.observe({ type: 'layout-shift', buffered: true });

      let maxInp = 0;
      try {
        const inpObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.duration > maxInp) maxInp = Math.round(entry.duration);
          }
        });
        inpObs.observe({ type: 'event', buffered: true, durationThreshold: 40 });
      } catch (_e) {}

      try {
        const paintObs = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.name === 'first-contentful-paint') {
              enqueue({ type: 'vital', name: 'FCP', value: Math.round(entry.startTime) });
            }
          }
        });
        paintObs.observe({ type: 'paint', buffered: true });
      } catch (_e) {}

      let vitalsSent = false;
      const reportFinalVitals = () => {
        if (vitalsSent) return;
        vitalsSent = true;
        if (lcpValue > 0) enqueue({ type: 'vital', name: 'LCP', value: lcpValue });
        enqueue({ type: 'vital', name: 'CLS', value: Math.round(clsValue * 1000) / 1000 });
        if (maxInp > 0) enqueue({ type: 'vital', name: 'INP', value: maxInp });
        flush();
      };

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') reportFinalVitals();
      });
      window.addEventListener('pagehide', reportFinalVitals);
    } catch (_e) {}
  }

  // Track uncaught runtime errors & unhandled promise rejections
  window.addEventListener('error', (event) => {
    if (errorCount >= MAX_ERRORS_PER_PAGE) return;
    errorCount += 1;
    enqueue({
      type: 'error',
      name: event.error?.name || 'Error',
      message: String(event.message || 'Unhandled script error').slice(0, 300),
      source: event.filename ? `${event.filename}:${event.lineno || 0}` : undefined,
    });
    flush();
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (errorCount >= MAX_ERRORS_PER_PAGE) return;
    errorCount += 1;
    const reason = event.reason;
    enqueue({
      type: 'error',
      name: 'UnhandledRejection',
      message: String(reason?.message || reason || 'Promise rejected').slice(0, 300),
    });
    flush();
  });

  // Public helper for feature-level event tracking (also forwards to PostHog/Clarity if configured)
  window.CreatorOSTelemetry = {
    track(name, value) {
      enqueue({ type: 'event', name: String(name || '').slice(0, 80), value: Number(value) || 0 });
      try {
        if (window.posthog && typeof window.posthog.capture === 'function') {
          window.posthog.capture(name, { path: window.location.pathname, value });
        }
        if (typeof window.clarity === 'function') {
          window.clarity('event', name);
        }
      } catch (_e) {}
    },
    flush,
  };

  observeVitals();
})();
