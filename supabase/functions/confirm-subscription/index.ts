// POST {token} -> confirms a pending subscription if the token is known and under 48 hours old.
import { admin, json, serve, sha256, token, underRateLimit } from '../_shared/http.ts';

serve(async (body, req, origin) => {
  const t = token(body.token);
  if (!t) return json(400, { error: 'invalid_token' }, origin);
  if (!(await underRateLimit(req, 'confirm', 30))) return json(429, { error: 'rate_limited' }, origin);

  const { data, error } = await admin().from('subscribers')
    .update({ status: 'confirmed', confirmed_at: new Date().toISOString(), confirm_token_hash: null, confirm_expires_at: null })
    .eq('confirm_token_hash', await sha256(t))
    .eq('status', 'pending')
    .gt('confirm_expires_at', new Date().toISOString())
    .select('id');
  if (error) throw new Error('update failed');
  return data.length ? json(200, { ok: true }, origin) : json(400, { error: 'invalid_token' }, origin);
});
