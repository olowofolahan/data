// Shared guard rails for uko's public Edge Functions.
// Order in every function: origin -> method -> content type -> size -> JSON -> validate -> rate limit -> honeypot -> captcha.
import { createClient } from 'npm:@supabase/supabase-js@2.121.0';

const MAX_BODY = 10 * 1024;

export type Json = Record<string, unknown>;

const allowedOrigins = () =>
  (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

function corsHeaders(origin: string): HeadersInit {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

export function json(status: number, body: Json, origin?: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(origin ? corsHeaders(origin) : { Vary: 'Origin' }),
    },
  });
}

export const admin = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default;
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function clientIp(req: Request): string {
  // Supabase's edge (Cloudflare) sets cf-connecting-ip and overwrites client-sent copies.
  // Probed 2026-12: x-forwarded-for's last hop is an internal proxy, so it is only a fallback.
  return req.headers.get('cf-connecting-ip')?.trim() ||
    (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
}

// Rate-limit by network, not single address: IPv4 /24, IPv6 /64 (one user often holds a whole /64).
export function ipBucket(ip: string): string {
  if (ip.includes(':')) return ip.split(':').slice(0, 4).join(':') + '::/64';
  const m = ip.match(/^(\d+)\.(\d+)\.(\d+)\.\d+$/);
  return m ? `${m[1]}.${m[2]}.${m[3]}.0/24` : ip;
}

/** Returns true if this request is within `max` per hour for this function and IP. */
export async function underRateLimit(req: Request, fn: string, max: number): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  // The daily salt mixes in a server-only secret, so stored keys can't be reversed to IPs.
  const key = await sha256(`${fn}|${ipBucket(clientIp(req))}|${day}|${serviceKey()}`);
  const { data, error } = await admin().rpc('rate_limit_hit', { p_key: key, p_max: max, p_window_seconds: 3600 });
  if (error) throw new Error('rate limit check failed');
  return data === true;
}

export async function captchaOk(token: unknown, req: Request): Promise<boolean> {
  if (typeof token !== 'string' || token.length === 0 || token.length > 2048) return false;
  const secret = Deno.env.get('TURNSTILE_SECRET');
  if (!secret) return false;
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  const ip = clientIp(req);
  if (ip !== 'unknown') form.append('remoteip', ip);
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const out = await res.json();
    return out.success === true;
  } catch {
    return false;
  }
}

/** Runs the shared checks, then hands the parsed body to `handle`. */
export function serve(handle: (body: Json, req: Request, origin: string) => Promise<Response>) {
  Deno.serve(async (req) => {
    const origin = req.headers.get('origin') ?? '';
    if (!allowedOrigins().includes(origin)) return json(403, { error: 'origin' });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (req.method !== 'POST') return json(405, { error: 'method' }, origin);
    if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
      return json(415, { error: 'content_type' }, origin);
    }
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return json(413, { error: 'too_large' }, origin);

    try {
      const raw = await readCapped(req);
      if (raw === null) return json(413, { error: 'too_large' }, origin);
      let body: unknown;
      try { body = JSON.parse(raw); } catch { body = null; }
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return json(400, { ok: false, error: 'validation', fields: { body: 'invalid' } }, origin);
      }
      return await handle(body as Json, req, origin);
    } catch (e) {
      console.error('unhandled', e instanceof Error ? e.message : 'unknown');
      return json(500, { error: 'server' }, origin);
    }
  });
}

async function readCapped(req: Request): Promise<string | null> {
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let o = 0;
  for (const c of chunks) { all.set(c, o); o += c.byteLength; }
  return new TextDecoder().decode(all);
}

// ---------- validation ----------
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;

export function text(v: unknown, min: number, max: number, multiline = false): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (s.length < min || s.length > max) return null;
  if (CONTROL.test(s) || (!multiline && /[\r\n]/.test(s))) return null;
  return s;
}

export function email(v: unknown): string | null {
  const s = text(v, 3, 254);
  return s && EMAIL.test(s) ? s : null;
}

export function token(v: unknown): string | null {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{40,64}$/.test(v) ? v : null;
}

export const validationError = (fields: Record<string, string>, origin: string) =>
  json(400, { ok: false, error: 'validation', fields }, origin);
