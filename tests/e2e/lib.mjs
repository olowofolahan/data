// Shared helpers for the uko security and browser tests.
// Uses ONLY the publishable key. Passwords and TOTP secrets are read from supabase/.env.test
// and are never printed.
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createClient } from '@supabase/supabase-js';
import { TOTP } from 'otpauth';

export const URL_ = 'https://rpvxedvvqsmebphyjcsr.supabase.co';
export const KEY = 'sb_publishable_6dXBMgu4Uvq8RQENugya6A_v8ZrNEoK';
export const ORIGIN = 'http://localhost:4321';
export const SITE = process.env.SITE ?? 'http://localhost:4321';

export const IDS = {
  admin: 'a0000000-0000-4000-8000-000000000001',
  a: 'a0000000-0000-4000-8000-00000000000a',
  b: 'a0000000-0000-4000-8000-00000000000b',
  nobody: 'a0000000-0000-4000-8000-0000000000ff',
};
export const USERS = {
  admin: ['admin@test.uko.invalid', 'ADMIN'],
  a: ['author-a@test.uko.invalid', 'AUTHOR_A'],
  b: ['author-b@test.uko.invalid', 'AUTHOR_B'],
  nobody: ['nobody@test.uko.invalid', 'NOBODY'],
};

let envCache;
export function env() {
  if (envCache) return envCache;
  envCache = {};
  const file = new URL('../../supabase/.env.test', import.meta.url);
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) envCache[m[1]] = m[2];
  }
  return envCache;
}
export const creds = (who) => ({ email: USERS[who][0], password: env()[`${USERS[who][1]}_PASSWORD`] });
export const totpSecret = (who) => env()[`${USERS[who][1]}_TOTP_SECRET`];

export const anon = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

// A TOTP code can be used once per 30 s window per user (Supabase answers 422 to a reused code).
// The last window used is shared between processes through a small file in the OS temp folder.
const STATE = join(tmpdir(), 'uko-e2e-totp-windows.json');
const readState = () => { try { return JSON.parse(readFileSync(STATE, 'utf8')); } catch { return {}; } };
export async function freshCode(who) {
  const secret = totpSecret(who);
  for (;;) {
    const now = Date.now();
    const w = Math.floor(now / 30000);
    const left = (w + 1) * 30000 - now;
    if (readState()[who] !== w && left > 4000) {
      writeFileSync(STATE, JSON.stringify({ ...readState(), [who]: w }));
      return new TOTP({ secret, digits: 6, period: 30, algorithm: 'SHA1' }).generate();
    }
    await new Promise((r) => setTimeout(r, left + 300));
  }
}

const cache = {};
/** Signed-in supabase-js client. aal2 = with TOTP. Cached per (who, aal). */
export async function client(who, aal = 'aal2') {
  const k = `${who}:${aal}`;
  if (cache[k]) return cache[k];
  const c = anon();
  const { error } = await c.auth.signInWithPassword(creds(who));
  if (error) throw new Error(`sign in ${who}: ${error.status} ${error.code ?? ''}`);
  if (aal === 'aal2') {
    const { data: f, error: fe } = await c.auth.mfa.listFactors();
    if (fe) throw new Error(`factors ${who}`);
    const factor = f.totp[0];
    if (!factor) throw new Error(`${who} has no verified TOTP factor`);
    for (let i = 0; ; i++) {
      const { error: ve } = await c.auth.mfa.challengeAndVerify({ factorId: factor.id, code: await freshCode(who) });
      if (!ve) break;
      // mfa_ip_address_mismatch: the sandbox proxy changed outbound IP between challenge and verify
      if (i >= 4) throw new Error(`mfa ${who}: ${ve.code ?? ve.status}`);
    }
  }
  const { data } = await c.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data.currentLevel !== aal) throw new Error(`${who} expected ${aal}, got ${data.currentLevel}`);
  cache[k] = c;
  return c;
}
export async function tokenOf(c) {
  const { data } = await c.auth.getSession();
  return data.session?.access_token;
}

/** Raw PostgREST call. token = user JWT or undefined for anon. */
export async function rest(path, { method = 'GET', token, body, headers = {} } = {}) {
  const h = { apikey: KEY, ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const res = await fetch(`${URL_}${path}`, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, text, headers: res.headers };
}

export async function callFn(name, body, { origin = ORIGIN, headers = {}, raw, method = 'POST' } = {}) {
  const h = { apikey: KEY, 'Content-Type': 'application/json', ...headers };
  if (origin) h.Origin = origin;
  const res = await fetch(`${URL_}/functions/v1/${name}`, { method, headers: h, body: method === 'GET' ? undefined : raw ?? JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, text, headers: res.headers };
}

/** Denied = error, or no rows. */
export const denied = ({ data, error }) => Boolean(error) || data === null || (Array.isArray(data) && data.length === 0);

/** Loads Playwright from the project or the preinstalled global copy. */
export function playwright() {
  const req = createRequire(import.meta.url);
  for (const p of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try { return req(p); } catch { /* try next */ }
  }
  throw new Error('playwright not found');
}

export const short = (x) => JSON.stringify(x)?.slice(0, 300);
