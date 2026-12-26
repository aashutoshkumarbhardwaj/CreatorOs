import http from 'k6/http';
import { check, sleep } from 'k6';
import { hmac } from 'k6/crypto';
import { Counter, Rate, Trend } from 'k6/metrics';

const endpoint = __ENV.DM_WEBHOOK_URL || 'http://127.0.0.1:3000/api/instagram/webhook';
const secret = __ENV.DM_WEBHOOK_APP_SECRET;
const runId = __ENV.DM_LOAD_RUN_ID || `local-${Date.now()}`;
const errors = new Counter('webhook_non_200');
const accepted = new Rate('webhook_accepted');
const latency = new Trend('webhook_ingest_latency', true);
const eventCount = Number(__ENV.DM_LOAD_EVENTS || 10000);
const vus = Number(__ENV.DM_LOAD_VUS || 50);
const accountCount = Math.max(1, Number(__ENV.DM_LOAD_ACCOUNTS || 100));

export const options = {
  scenarios: {
    webhook_ingestion: {
      executor: 'shared-iterations',
      vus,
      iterations: eventCount,
      maxDuration: __ENV.DM_LOAD_MAX_DURATION || '15m',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    webhook_accepted: ['rate>0.99'],
    webhook_ingest_latency: ['p(95)<1000'],
  },
};

export default function () {
  if (!secret) throw new Error('Set DM_WEBHOOK_APP_SECRET to the isolated test app secret.');
  const identity = `${runId}-${__VU}-${__ITER}`;
  const duplicateEvery = Number(__ENV.DM_LOAD_DUPLICATE_EVERY || 0);
  const eventIdentity = duplicateEvery > 1
    ? `${runId}-${__VU}-${Math.floor(__ITER / duplicateEvery)}`
    : identity;
  const now = Date.now();
  const payload = JSON.stringify({
    object: 'instagram',
    entry: [{
      id: `load-test-unconnected-account-${__VU % accountCount}`,
      time: Math.floor(now / 1000),
      messaging: [{
        sender: { id: `load-user-${__VU}` },
        timestamp: now,
        message: { mid: eventIdentity, text: 'LOAD_TEST_EVENT' },
      }],
    }],
  });
  const signature = hmac('sha256', secret, payload, 'hex');
  const started = Date.now();
  const response = http.post(endpoint, payload, {
    headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': `sha256=${signature}` },
    timeout: '15s',
    tags: { component: 'dm-webhook' },
  });
  latency.add(Date.now() - started);
  const ok = check(response, { 'webhook accepted durably': (res) => res.status === 200 });
  accepted.add(ok);
  if (!ok) errors.add(1);
  if (__ENV.DM_LOAD_PACING_MS) sleep(Number(__ENV.DM_LOAD_PACING_MS) / 1000);
}
