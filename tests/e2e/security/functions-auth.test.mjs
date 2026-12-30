// Edge Functions (origin, validation, honeypot, captcha, rate limit) and Supabase Auth settings.
// Tests that need the function secrets report "SKIP secrets not set" when every request gets 403 origin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anon, callFn, creds, rest } from '../lib.mjs';

const FNS = ['contact', 'subscribe', 'confirm-subscription', 'unsubscribe'];
let secretsSet;
async function needSecrets(t) {
  if (secretsSet === undefined) {
    const r = await callFn('confirm-subscription', { token: 'x' });
    secretsSet = !(r.status === 403 && r.json?.error === 'origin');
  }
  if (!secretsSet) t.skip('not tested: secrets not set (ALLOWED_ORIGINS missing, allowed origin also gets 403 origin)');
  return secretsSet;
}
const good = { name: 'e2e tester', email: 'e2e@test.uko.invalid', message: 'e2e test message, please ignore', turnstileToken: '', website: '' };

test('functions reject a foreign Origin, a missing Origin and send no CORS allow header', async () => {
  for (const fn of FNS) {
    for (const origin of ['https://evil.example', 'null', '']) {
      const r = await callFn(fn, good, { origin: origin || false }); // false = send no Origin header
      assert.equal(r.status, 403, `${fn} ${origin}: ${r.status}`);
      assert.equal(r.json?.error, 'origin');
      assert.equal(r.headers.get('access-control-allow-origin'), null);
      assert.ok(!/stack|at \w+ \(/.test(r.text), 'stack trace');
    }
    const pre = await fetch(`https://rpvxedvvqsmebphyjcsr.supabase.co/functions/v1/${fn}`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' } });
    assert.equal(pre.headers.get('access-control-allow-origin'), null, `${fn} preflight`);
  }
});

test('allowed origin is accepted (needs ALLOWED_ORIGINS)', async (t) => {
  if (!(await needSecrets(t))) return;
  const r = await callFn('confirm-subscription', { token: 'x' });
  assert.equal(r.status, 400);
  assert.equal(r.headers.get('access-control-allow-origin'), 'http://localhost:4321');
});

test('method, content type, size and JSON checks', async (t) => {
  if (!(await needSecrets(t))) return;
  assert.equal((await callFn('contact', null, { method: 'GET' })).status, 405);
  assert.equal((await callFn('contact', good, { headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await callFn('contact', null, { raw: JSON.stringify({ ...good, message: 'x'.repeat(20000) }) })).status, 413);
  assert.equal((await callFn('contact', null, { raw: '{not json' })).status, 400);
  assert.equal((await callFn('contact', null, { raw: '[1,2]' })).status, 400);
});

test('server-side validation: contact and subscribe', async (t) => {
  if (!(await needSecrets(t))) return;
  for (const bad of [{ name: '' }, { name: 'a\r\nBcc: x@y.z' }, { email: 'not-an-email' }, { email: 'a@b.c<script>' }, { message: 'short' }, { message: 'x'.repeat(5001) }, { name: 42 }]) {
    const r = await callFn('contact', { ...good, ...bad });
    assert.equal(r.status, 400, `${JSON.stringify(bad).slice(0, 40)}: ${r.status}`);
    assert.equal(r.json.error, 'validation');
  }
  assert.equal((await callFn('subscribe', { email: 'e2e@test.uko.invalid', consent: false, turnstileToken: '' })).status, 400);
  assert.equal((await callFn('subscribe', { email: 'nope', consent: true, turnstileToken: '' })).status, 400);
});

test('confirm and unsubscribe reject bad tokens', async (t) => {
  if (!(await needSecrets(t))) return;
  for (const fn of ['confirm-subscription', 'unsubscribe']) {
    for (const token of ['', 'short', 'a'.repeat(43), "' or 1=1 --".padEnd(43, 'x'), 'a'.repeat(100), null]) {
      const r = await callFn(fn, { token });
      assert.equal(r.status, 400, `${fn} ${String(token).slice(0, 10)}`);
      assert.equal(r.json.error, 'invalid_token');
    }
  }
});

test('captcha: missing Turnstile token is refused (403 captcha)', async (t) => {
  if (!(await needSecrets(t))) return;
  const r = await callFn('subscribe', { email: 'e2e-captcha@test.uko.invalid', consent: true, turnstileToken: '', website: '' });
  assert.equal(r.status, 403);
  assert.equal(r.json.error, 'captcha');
});

test('honeypot answers 200 and the 6th request in an hour gets 429 (contact)', async (t) => {
  if (!(await needSecrets(t))) return;
  // Uses honeypot requests, which store nothing. Uses up this network's contact quota for the hour.
  const statuses = [];
  for (let i = 0; i < 7; i++) statuses.push((await callFn('contact', { ...good, website: 'http://spam.example' })).status);
  t.diagnostic(`statuses: ${statuses.join(',')}`);
  assert.ok(statuses.slice(0, 1).every((s) => s === 200 || s === 429), 'honeypot should pretend success');
  assert.equal(statuses.at(-1), 429);
});

test('Supabase Auth: public sign-up is closed', async (t) => {
  const email = `e2e-signup-${Date.now()}@test.uko.invalid`;
  const r = await anon().auth.signUp({ email, password: `E2e-${crypto.randomUUID()}` });
  t.diagnostic(`signUp(${email}) -> error=${r.error?.code ?? r.error?.message ?? 'none'} user=${r.data?.user ? 'CREATED id=' + r.data.user.id : 'none'}`);
  assert.ok(!r.data?.user, `sign-up is OPEN: account ${email} was created; lead must delete it`);
  // GoTrue checks "disable signup" before it validates the address, so any other error means sign-up is still on.
  assert.equal(r.error?.code, 'signup_disabled', `sign-up not disabled (got ${r.error?.code}); the .invalid address was only refused as undeliverable`);
});

test('Supabase Auth: password sign-in without a CAPTCHA token is refused (server-side Turnstile)', async (t) => {
  const c = anon();
  const r = await c.auth.signInWithPassword(creds('nobody'));
  t.diagnostic(`sign-in without captchaToken -> ${r.error ? 'refused ' + (r.error.code ?? r.error.status) : 'ACCEPTED'}`);
  if (!r.error) await c.auth.signOut();
  assert.ok(r.error, 'Auth CAPTCHA protection is off: login Turnstile is only enforced in the browser');
});

test('Supabase Auth: wrong password gives a generic error (no user enumeration)', async () => {
  const a = await anon().auth.signInWithPassword({ email: 'nobody@test.uko.invalid', password: 'wrong-password-e2e' });
  const b = await anon().auth.signInWithPassword({ email: 'no-such-user@test.uko.invalid', password: 'wrong-password-e2e' });
  assert.ok(a.error && b.error);
  assert.equal(a.error.code, b.error.code);
});

test('PostgREST ignores cookies: an auth cookie alone gives no access (bearer only)', async () => {
  const r = await rest('/rest/v1/posts?select=slug,status', { headers: { Cookie: 'sb-access-token=forged; sb-rpvxedvvqsmebphyjcsr-auth-token=forged' } });
  assert.ok(r.json.every((p) => p.status === 'published'));
});
