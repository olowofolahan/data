// Edge Functions: origin, validation, captcha, honeypot, size, enumeration, injection, rate limits.
// Rate-limit buckets last an hour; before re-running within the hour, run reset-rate-limits.sql.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { callFn, signIn, URL, KEY, ORIGIN } from './helpers.mjs';

const TOKEN = 'XXXX.DUMMY.TOKEN.XXXX'; // Cloudflare test token; the test secret accepts it
const run = randomUUID().slice(0, 8);
let admin;
let configured = false; // ALLOWED_ORIGINS set in Dashboard > Edge Functions > Secrets?
before(async () => {
  admin = await signIn('admin');
  const probe = await callFn('confirm-subscription', { token: 'x' });
  configured = probe.json?.error !== 'origin';
});
// Without the secrets the functions refuse everything (fail closed), so behaviour tests can't run.
const needsSecrets = (t) => {
  if (!configured) { t.skip('ALLOWED_ORIGINS secret not set on the project'); return true; }
  return false;
};

const contact = (over = {}) => ({
  name: 'Test Person', email: `contact-${run}@test.uko.invalid`,
  message: `Hello from the test suite ${run}`, turnstileToken: TOKEN, website: '', ...over,
});

test('preflight from an allowed origin gets CORS headers', async (t) => {
  if (needsSecrets(t)) return;
  const res = await fetch(`${URL}/functions/v1/contact`, {
    method: 'OPTIONS',
    headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'apikey,content-type' },
  });
  assert.ok(res.status === 200 || res.status === 204, String(res.status));
  assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
});

test('every function rejects a foreign or missing Origin with 403 origin', async () => {
  for (const fn of ['contact', 'subscribe', 'confirm-subscription', 'unsubscribe']) {
    for (const origin of ['https://evil.example', null]) {
      const r = await callFn(fn, {}, { origin });
      assert.equal(r.status, 403, `${fn} ${origin}`);
      assert.deepEqual(r.json, { error: 'origin' });
      assert.equal(r.headers.get('access-control-allow-origin'), null);
    }
  }
});

test('fails closed: with ALLOWED_ORIGINS unset even the dev origin is refused', async (t) => {
  if (configured) { t.skip('secrets are set'); return; }
  for (const fn of ['contact', 'subscribe', 'confirm-subscription', 'unsubscribe']) {
    const r = await callFn(fn, contact());
    assert.equal(r.status, 403, fn);
    assert.deepEqual(r.json, { error: 'origin' });
  }
});

test('contact validates every field on the server', async (t) => {
  if (needsSecrets(t)) return;
  const r = await callFn('contact', contact({ name: '', email: 'not-an-email', message: 'short' }));
  assert.equal(r.status, 400);
  assert.equal(r.json.ok, false);
  assert.equal(r.json.error, 'validation');
  assert.deepEqual(Object.keys(r.json.fields).sort(), ['email', 'message', 'name']);
  const long = await callFn('contact', contact({ name: 'x'.repeat(101), message: 'y'.repeat(5001) }));
  assert.equal(long.status, 400);
  assert.deepEqual(Object.keys(long.json.fields).sort(), ['message', 'name']);
  const types = await callFn('contact', contact({ name: { $ne: 1 }, email: ['a@b.co'] }));
  assert.equal(types.status, 400);
});

test('malformed JSON, wrong content type and bodies over 10 KB are refused', async (t) => {
  if (needsSecrets(t)) return;
  const bad = await callFn('contact', null, { raw: '{"name":' });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error, 'validation');
  const ct = await callFn('contact', null, { raw: 'name=x', headers: { 'Content-Type': 'text/plain' } });
  assert.ok(ct.status === 415 || ct.status === 400, String(ct.status));
  const big = await callFn('contact', contact({ message: 'z'.repeat(11 * 1024) }));
  assert.equal(big.status, 413);
  assert.ok(!/at |\.ts:\d+/.test(big.text), 'no stack trace');
});

test('missing or junk captcha token is rejected with 403 captcha', async (t) => {
  if (needsSecrets(t)) return;
  for (const t of ['', undefined, 'x'.repeat(5000)]) {
    const r = await callFn('contact', contact({ turnstileToken: t }));
    assert.equal(r.status, 403, `token ${String(t).slice(0, 5)}`);
    assert.deepEqual(r.json, { error: 'captcha' });
  }
});

test('honeypot: filled `website` looks like success but stores nothing', async (t) => {
  if (needsSecrets(t)) return;
  const marker = `honeypot-${run}`;
  const r = await callFn('contact', contact({ website: 'http://spam.example', message: `Buy now ${marker}` }));
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  const { data } = await admin.from('messages').select('id').ilike('body', `%${marker}%`);
  assert.equal(data.length, 0);
});

test('contact stores injection-style text exactly as plain text', async (t) => {
  if (needsSecrets(t)) return;
  const body = `Robert'); DROP TABLE messages;-- <script>alert(1)</script> ${run}`;
  const name = `<img src=x onerror=alert(1)> ' OR '1'='1`;
  const r = await callFn('contact', contact({ name, message: body }));
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json, { ok: true });
  const { data, error } = await admin.from('messages').select('name,body,email,handled').eq('body', body);
  assert.ifError(error);
  assert.equal(data.length, 1);
  assert.equal(data[0].name, name);
  assert.equal(data[0].handled, false);
});

test('subscribe answers identically for new and existing emails', async (t) => {
  if (needsSecrets(t)) return;
  const email = `sub-${run}@test.uko.invalid`;
  const first = await callFn('subscribe', { email, consent: true, turnstileToken: TOKEN, website: '' });
  const again = await callFn('subscribe', { email: email.toUpperCase(), consent: true, turnstileToken: TOKEN, website: '' });
  assert.equal(first.status, 200, first.text);
  assert.equal(again.status, first.status);
  assert.equal(again.text, first.text);
  const { data } = await admin.from('subscribers').select('email,status,consent_at').eq('email', email);
  assert.equal(data.length, 1);
  assert.equal(data[0].status, 'pending');
  assert.ok(data[0].consent_at);
});

test('subscribe requires consent and a valid email', async (t) => {
  if (needsSecrets(t)) return;
  const r = await callFn('subscribe', { email: 'nope', consent: false, turnstileToken: TOKEN, website: '' });
  assert.equal(r.status, 400);
  assert.deepEqual(Object.keys(r.json.fields).sort(), ['consent', 'email']);
});

test('confirm-subscription and unsubscribe reject unknown or malformed tokens', async (t) => {
  if (needsSecrets(t)) return;
  for (const fn of ['confirm-subscription', 'unsubscribe']) {
    for (const token of ['A'.repeat(43), "' or 1=1 --", '', 12345]) {
      const r = await callFn(fn, { token });
      assert.equal(r.status, 400, `${fn} ${token}`);
      assert.deepEqual(r.json, { error: 'invalid_token' });
    }
  }
});

test('non-POST methods are refused', async (t) => {
  if (needsSecrets(t)) return;
  const res = await fetch(`${URL}/functions/v1/contact`, { method: 'GET', headers: { apikey: KEY, Origin: ORIGIN } });
  assert.equal(res.status, 405);
});

// Keep last: uses up this hour's quota for contact from this IP.
test('contact is rate limited to 5 an hour per IP (429 rate_limited)', async (t) => {
  if (needsSecrets(t)) return;
  let got429 = null;
  for (let i = 0; i < 7 && !got429; i++) {
    const r = await callFn('contact', contact({ message: `rate limit probe ${i} ${run}` }));
    if (r.status === 429) got429 = r;
    else assert.equal(r.status, 200, r.text);
  }
  assert.ok(got429, 'expected a 429 within 7 requests');
  assert.deepEqual(got429.json, { error: 'rate_limited' });
});
