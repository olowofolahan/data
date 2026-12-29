// Browser-only helpers for the admin area. RLS is the real guard; these checks only steer the UI.
import { createClient, type User } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './env';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY); // session kept in localStorage, sent as a bearer token

export interface Staff { user: User; role: 'admin' | 'author' | null }

let staff: Promise<Staff> | undefined;

export function requireStaff(): Promise<Staff> {
  staff ??= (async () => {
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    const { data: { user } } = await sb.auth.getUser();
    if (!user || aal?.currentLevel !== 'aal2') {
      location.replace('/admin/login');
      return new Promise<Staff>(() => {}); // page is leaving
    }
    const { data } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle();
    return { user, role: (data?.role as Staff['role']) ?? null };
  })();
  return staff;
}

// Builds DOM nodes. Strings become text nodes, so database content is never parsed as HTML.
type Child = Node | string | number | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v as EventListener);
    else if (k in node && k !== 'list') (node as any)[k] = v;
    else node.setAttribute(k, String(v));
  }
  for (const c of children) if (c != null && c !== false) node.append(typeof c === 'number' ? String(c) : c);
  return node;
}

// Turns Supabase/PostgREST errors into a short, polite line.
export function friendly(error: { message?: string; code?: string } | null | undefined): string {
  if (!error) return '';
  if (error.code === '42501' || /row-level security|permission denied/i.test(error.message ?? '')) {
    return 'You do not have permission to do that. Only the owner of an item, or an admin, can change it.';
  }
  if (error.code === '23505') return 'That slug or value is already in use. Choose another.';
  if (error.code === '23514') return 'One of the values is not allowed. Check the format and try again.';
  if (error.code === 'PGRST116') return 'Not found, or you do not have access to it.';
  return `Could not complete that: ${error.message ?? 'unknown error'}`;
}

// An update blocked by RLS returns no error and no rows; treat that as a permission problem.
export function writeError(res: { error: { message?: string; code?: string } | null; data: unknown[] | null }): string | null {
  if (res.error) return friendly(res.error);
  return res.data?.length ? null : friendly({ code: '42501' });
}

export function notice(el: HTMLElement, ok: boolean, text: string): void {
  el.className = `notice ${ok ? 'ok' : 'bad'}`;
  el.textContent = text;
}

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

export const byId = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;

// Reads the file's first bytes, so a renamed file cannot pass as an image.
export function sniffImage(b: Uint8Array): { mime: string; ext: string } | null {
  const at = (i: number, ...v: number[]) => v.every((x, j) => b[i + j] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return { mime: 'image/jpeg', ext: 'jpg' };
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { mime: 'image/png', ext: 'png' };
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return { mime: 'image/webp', ext: 'webp' };
  return null;
}

// Uploads to images/{uid}/{uuid}.{ext}. The bucket enforces type and size too; this check only saves a round trip.
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export async function uploadImage(file: File): Promise<{ path?: string; error?: string }> {
  const kind = sniffImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!TYPES.includes(file.type) || !kind) return { error: 'Use a JPEG, PNG or WebP image.' };
  if (file.size > 2 * 1024 * 1024) return { error: 'The image must be 2 MB or smaller.' };
  const { user } = await requireStaff();
  const path = `${user.id}/${crypto.randomUUID()}.${kind.ext}`;
  // Re-wrap so the multipart part carries the sniffed type, not the browser's guess.
  const body = new Blob([file], { type: kind.mime });
  const { error } = await sb.storage.from('images').upload(path, body, { contentType: kind.mime, upsert: false });
  return error ? { error: friendly(error) } : { path };
}

// Deletes an uploaded image the signed-in user owns. Failures (e.g. 403) are ignored: a leftover file is harmless.
export async function removeOwnImage(path: string | null | undefined): Promise<void> {
  if (!path) return;
  const { user } = await requireStaff();
  if (!path.startsWith(`${user.id}/`)) return;
  try { await sb.storage.from('images').remove([path]); } catch { /* ignore */ }
}

// SiteStripe image URLs only (the CSP blocks any other image host anyway).
export const isAmazonImage = (u: string) => {
  try { const x = new URL(u); return x.protocol === 'https:' && ['m.media-amazon.com', 'images-na.ssl-images-amazon.com'].includes(x.hostname); }
  catch { return false; }
};
