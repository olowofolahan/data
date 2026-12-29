// Shared test setup. Uses ONLY the publishable key from docs/CONTRACT.md.
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { TOTP } from 'otpauth';

export const URL = 'https://rpvxedvvqsmebphyjcsr.supabase.co';
export const KEY = 'sb_publishable_6dXBMgu4Uvq8RQENugya6A_v8ZrNEoK';
export const ORIGIN = 'http://localhost:4321';

export const IDS = {
  admin: 'a0000000-0000-4000-8000-000000000001',
  a: 'a0000000-0000-4000-8000-00000000000a',
  b: 'a0000000-0000-4000-8000-00000000000b',
  nobody: 'a0000000-0000-4000-8000-0000000000ff',
};

const USERS = {
  admin: ['admin@test.uko.invalid', 'ADMIN'],
  a: ['author-a@test.uko.invalid', 'AUTHOR_A'],
  b: ['author-b@test.uko.invalid', 'AUTHOR_B'],
  nobody: ['nobody@test.uko.invalid', 'NOBODY'],
};

export function loadEnv() {
  const env = {};
  const file = new globalThis.URL('../.env.test', import.meta.url);
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

export const anonClient = () =>
  createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

export function totpCode(secret) {
  return new TOTP({ secret, digits: 6, period: 30, algorithm: 'SHA1' }).generate();
}

// Signs in; with mfa=true also verifies TOTP so the session reaches aal2.
export async function signIn(who, { mfa = true } = {}) {
  const env = loadEnv();
  const [email, prefix] = USERS[who];
  const c = anonClient();
  const { error } = await c.auth.signInWithPassword({ email, password: env[`${prefix}_PASSWORD`] });
  if (error) throw new Error(`sign in ${who}: ${error.message}`);
  if (mfa) {
    const { data: f, error: fe } = await c.auth.mfa.listFactors();
    if (fe) throw fe;
    const factor = f.totp[0];
    if (!factor) throw new Error(`${who} has no verified TOTP factor; run npm run enroll`);
    const { error: ve } = await c.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: totpCode(env[`${prefix}_TOTP_SECRET`]),
    });
    if (ve) throw new Error(`mfa ${who}: ${ve.message}`);
  }
  const { data } = await c.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data.currentLevel !== (mfa ? 'aal2' : 'aal1')) throw new Error(`${who} wrong aal ${data.currentLevel}`);
  return c;
}

// Denied = an error, or no rows. Either way nothing leaks.
export function denied({ data, error }) {
  return Boolean(error) || (Array.isArray(data) && data.length === 0) || data === null;
}

export async function callFn(name, body, { origin = ORIGIN, headers = {}, raw } = {}) {
  const h = { apikey: KEY, 'Content-Type': 'application/json', ...headers };
  if (origin) h.Origin = origin;
  const res = await fetch(`${URL}/functions/v1/${name}`, {
    method: 'POST',
    headers: h,
    body: raw ?? JSON.stringify(body),
  });
  let json = null;
  const text = await res.text();
  try { json = JSON.parse(text); } catch { /* non-JSON body */ }
  return { status: res.status, json, text, headers: res.headers };
}
