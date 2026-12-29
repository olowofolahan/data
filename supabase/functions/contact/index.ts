// POST {name, email, message, turnstileToken, website} -> stores a message for the admin inbox.
import { admin, captchaOk, email, json, serve, text, underRateLimit, validationError } from '../_shared/http.ts';

serve(async (body, req, origin) => {
  const name = text(body.name, 1, 100);
  const mail = email(body.email);
  const message = text(body.message, 10, 5000, true);
  const fields: Record<string, string> = {};
  if (!name) fields.name = 'Enter your name (up to 100 characters).';
  if (!mail) fields.email = 'Enter a valid email address.';
  if (!message) fields.message = 'Write a message of 10 to 5000 characters.';
  if (Object.keys(fields).length) return validationError(fields, origin);

  if (!(await underRateLimit(req, 'contact', 5))) return json(429, { error: 'rate_limited' }, origin);
  if (body.website) return json(200, { ok: true }, origin); // honeypot: pretend success, store nothing
  if (!(await captchaOk(body.turnstileToken, req))) return json(403, { error: 'captcha' }, origin);

  const { error } = await admin().from('messages').insert({ name, email: mail, body: message });
  if (error) throw new Error('insert failed');
  return json(200, { ok: true }, origin);
});
