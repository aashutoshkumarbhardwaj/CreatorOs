'use strict';

const MAX_RECENT_ERRORS = 100;
const MAX_VITAL_SAMPLES = 500;
const MAX_EVENTS_PER_BEACON = 20;
const ALLOWED_TYPES = new Set(['vital', 'error', 'event', 'perf']);
const ALLOWED_VITALS = new Set(['LCP', 'CLS', 'INP', 'FCP', 'TTFB']);

const state = {
  startedAt: new Date().toISOString(),
  totalBeacons: 0,
  totalEvents: 0,
  totalErrors: 0,
  vitals: { LCP: [], CLS: [], INP: [], FCP: [], TTFB: [] },
  eventCounts: new Map(),
  recentErrors: [],
};

function sanitizeString(value, maxLen = 200) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return Math.round(sorted[idx] * 1000) / 1000;
}

function recordBeacon(payload, context = {}) {
  const items = Array.isArray(payload?.events) ? payload.events.slice(0, MAX_EVENTS_PER_BEACON) : [];
  if (!items.length) return { accepted: 0 };

  state.totalBeacons += 1;
  let accepted = 0;

  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const type = sanitizeString(raw.type, 20).toLowerCase();
    if (!ALLOWED_TYPES.has(type)) continue;

    const name = sanitizeString(raw.name, 80);
    const path = sanitizeString(raw.path || context.path || '/', 160);
    const traceId = sanitizeString(raw.traceId || context.traceId || '', 64);
    const value = Number(raw.value);

    accepted += 1;
    state.totalEvents += 1;

    if (type === 'vital' && ALLOWED_VITALS.has(name) && Number.isFinite(value) && value >= 0 && value < 600000) {
      const bucket = state.vitals[name];
      if (bucket.length >= MAX_VITAL_SAMPLES) bucket.shift();
      bucket.push(value);
    } else if (type === 'error') {
      state.totalErrors += 1;
      const entry = {
        at: new Date().toISOString(),
        traceId: traceId || undefined,
        path,
        name: name || 'runtime_error',
        message: sanitizeString(raw.message, 300),
        source: sanitizeString(raw.source, 160) || undefined,
      };
      if (state.recentErrors.length >= MAX_RECENT_ERRORS) state.recentErrors.shift();
      state.recentErrors.push(entry);
      if (context.logger) {
        context.logger.warn('client_runtime_error', entry);
      }
    } else if (name) {
      const key = `${type}:${name}`;
      state.eventCounts.set(key, (state.eventCounts.get(key) || 0) + 1);
    }
  }

  return { accepted };
}

function getTelemetrySummary() {
  const vitalsSummary = {};
  for (const [metric, samples] of Object.entries(state.vitals)) {
    vitalsSummary[metric] = {
      samples: samples.length,
      p50: percentile(samples, 0.5),
      p75: percentile(samples, 0.75),
      p95: percentile(samples, 0.95),
    };
  }

  const events = {};
  for (const [key, count] of state.eventCounts.entries()) {
    events[key] = count;
  }

  return {
    startedAt: state.startedAt,
    providers: getConfiguredProviders(),
    totals: {
      beacons: state.totalBeacons,
      events: state.totalEvents,
      clientErrors: state.totalErrors,
    },
    webVitals: vitalsSummary,
    events,
    recentErrors: state.recentErrors.slice(-20).reverse(),
  };
}

function getConfiguredProviders() {
  const posthogKey = (process.env.POSTHOG_KEY || '').trim();
  const posthogHost = (process.env.POSTHOG_HOST || 'https://us.i.posthog.com').trim();
  const clarityId = (process.env.CLARITY_PROJECT_ID || '').trim();
  return {
    builtinRum: true,
    posthog: Boolean(posthogKey),
    posthogHost: posthogKey ? posthogHost : null,
    clarity: Boolean(clarityId),
  };
}

function getClientTelemetryConfig() {
  const posthogKey = (process.env.POSTHOG_KEY || '').trim();
  const posthogHost = (process.env.POSTHOG_HOST || 'https://us.i.posthog.com').trim();
  const clarityId = (process.env.CLARITY_PROJECT_ID || '').trim();
  return {
    posthogKey: /^[a-zA-Z0-9_-]{8,128}$/.test(posthogKey) ? posthogKey : '',
    posthogHost: /^https:\/\/[a-zA-Z0-9.-]+$/.test(posthogHost) ? posthogHost : 'https://us.i.posthog.com',
    clarityId: /^[a-zA-Z0-9]{4,32}$/.test(clarityId) ? clarityId : '',
  };
}

function resetTelemetryForTests() {
  state.totalBeacons = 0;
  state.totalEvents = 0;
  state.totalErrors = 0;
  for (const key of Object.keys(state.vitals)) state.vitals[key].length = 0;
  state.eventCounts.clear();
  state.recentErrors.length = 0;
}

module.exports = {
  recordBeacon,
  getTelemetrySummary,
  getConfiguredProviders,
  getClientTelemetryConfig,
  resetTelemetryForTests,
};
