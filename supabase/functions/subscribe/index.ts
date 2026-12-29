// POST {email, consent:true, turnstileToken, website} -> double opt-in. Same answer for new and known emails.
import { admin, captchaOk, email, json, randomToken, serve, sha256, underRateLimit, validationError } from '../_shared/http.ts';

serve(async (body, req, origin) => {
  const mail = email(body.email)?.toLowerCase();
  const fields: Record<string, string> = {};
  if (!mail) fields.email = 'Enter a valid email address.';
  if (body.consent !== true) fields.consent = 'Tick the box to agree to receive emails.';
  if (!mail || Object.keys(fields).length) return validationError(fields, origin);

  if (!(await underRateLimit(req, 'subscribe', 5))) return json(429, { error: 'rate_limited' }, origin);
  if (body.website) return json(200, { ok: true }, origin);
  if (!(await captchaOk(body.turnstileToken, req))) return json(403, { error: 'captcha' }, origin);

  const db = admin();
  const { data: existing, error: readErr } = await db.from('subscribers').select('id,status').eq('email', mail).maybeSingle();
  if (readErr) throw new Error('read failed');
  if (existing?.status === 'confirmed') return json(200, { ok: true }, origin); // nothing to do; reveal nothing

  const confirm = randomToken();
  const unsubscribe = randomToken();
  const row = {
    email: mail,
    status: 'pending',
    consent_at: new Date().toISOString(),
    confirm_token_hash: await sha256(confirm),
    confirm_expires_at: new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
    unsubscribe_token_hash: await sha256(unsubscribe),
  };
  const { error } = existing
    ? await db.from('subscribers').update(row).eq('id', existing.id)
    : await db.from('subscribers').insert(row);
  if (error && error.code !== '23505') throw new Error('write failed'); // 23505: lost a race, already there

  await sendConfirmation(mail, confirm, unsubscribe);
  return json(200, { ok: true }, origin);
});

async function sendConfirmation(to: string, confirm: string, unsubscribe: string) {
  const key = Deno.env.get('RESEND_API_KEY');
  const site = Deno.env.get('SITE_URL');
  const from = Deno.env.get('EMAIL_FROM');
  if (!key || !site || !from) {
    console.log('email skipped');
    return;
  }
  const confirmUrl = `${site}/subscribe/confirm?token=${confirm}`;
  const unsubUrl = `${site}/unsubscribe?token=${unsubscribe}`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from, to, subject: 'Please confirm your uko subscription',
      text: `Confirm your subscription (link works for 48 hours):\n${confirmUrl}\n\nNot you? Ignore this email.\nUnsubscribe any time: ${unsubUrl}`,
    }),
  });
  if (!res.ok) console.error('email failed', res.status);
}
