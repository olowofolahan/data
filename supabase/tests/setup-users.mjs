// Gives the seeded test users random passwords. Passwords go ONLY to supabase/.env.test.
// Prints SQL containing bcrypt hashes (not passwords) to run in the SQL editor of the DEV project.
// Usage: node setup-users.mjs > /some/private/path/set-passwords.sql
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';

const envFile = new URL('../.env.test', import.meta.url);
const keep = existsSync(envFile)
  ? readFileSync(envFile, 'utf8').split('\n').filter((l) => l.includes('_TOTP_SECRET='))
  : [];
const users = { ADMIN: 'admin', AUTHOR_A: 'author-a', AUTHOR_B: 'author-b', NOBODY: 'nobody' };
const lines = ['# Test accounts for the DEV project only. Never commit this file.'];
const sql = [];
for (const [prefix, local] of Object.entries(users)) {
  const pw = randomBytes(18).toString('base64url');
  lines.push(`${prefix}_PASSWORD=${pw}`);
  sql.push(`update auth.users set encrypted_password = '${bcrypt.hashSync(pw, 10)}' where email = '${local}@test.uko.invalid';`);
}
writeFileSync(envFile, [...lines, ...keep, ''].join('\n'), { mode: 0o600 });
console.log(sql.join('\n'));
