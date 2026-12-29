// Enrolls a TOTP factor for each test user and saves the secret to supabase/.env.test only.
import { readFileSync, writeFileSync } from 'node:fs';
import { anonClient, totpCode, loadEnv } from './helpers.mjs';

const envFile = new URL('../.env.test', import.meta.url);
const users = { ADMIN: 'admin', AUTHOR_A: 'author-a', AUTHOR_B: 'author-b', NOBODY: 'nobody' };
const env = loadEnv();

for (const [prefix, local] of Object.entries(users)) {
  if (env[`${prefix}_TOTP_SECRET`]) { console.log(`${local}: already enrolled`); continue; }
  const c = anonClient();
  const { error } = await c.auth.signInWithPassword({ email: `${local}@test.uko.invalid`, password: env[`${prefix}_PASSWORD`] });
  if (error) throw new Error(`${local}: ${error.message}`);
  const { data: list } = await c.auth.mfa.listFactors();
  for (const f of list.all) await c.auth.mfa.unenroll({ factorId: f.id }); // clear stale factors
  const { data, error: ee } = await c.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'test' });
  if (ee) throw new Error(`${local}: ${ee.message}`);
  const secret = data.totp.secret;
  const { error: ve } = await c.auth.mfa.challengeAndVerify({ factorId: data.id, code: totpCode(secret) });
  if (ve) throw new Error(`${local}: ${ve.message}`);
  writeFileSync(envFile, readFileSync(envFile, 'utf8').trimEnd() + `\n${prefix}_TOTP_SECRET=${secret}\n`, { mode: 0o600 });
  console.log(`${local}: enrolled`);
}
