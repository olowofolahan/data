// Browser helpers for the public forms: Turnstile and the Edge Functions in docs/CONTRACT.md.
import { SUPABASE_KEY, SUPABASE_URL, TURNSTILE_SITE_KEY } from './env';

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
      getResponse: (id?: string) => string | undefined;
    };
  }
}

let scriptLoad: Promise<void> | undefined;
function loadScript(): Promise<void> {
  // Loaded from our bundle (not an inline tag) and rendered explicitly so the CSP needs no 'unsafe-inline'.
  scriptLoad ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('turnstile'));
    document.head.append(s);
  });
  return scriptLoad;
}

export interface Captcha { token: () => string; reset: () => void }

export async function mountTurnstile(el: HTMLElement): Promise<Captcha> {
  await loadScript();
  const ts = window.turnstile!;
  const render = () => ts.render(el, { sitekey: TURNSTILE_SITE_KEY, theme: 'light' });
  let id = render();
  // A fresh widget per use: tokens are single-use, and reset() logs postMessage errors in Chromium.
  return { token: () => ts.getResponse(id) ?? '', reset: () => { ts.remove(id); id = render(); } };
}

export async function callFunction(name: string, body: unknown): Promise<{ status: number; data: Record<string, any> }> {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  } catch {
    return { status: 0, data: {} };
  }
}

export function errorMessage(status: number, data: Record<string, any>): string {
  if (status === 400 && data.error === 'invalid_token') return 'This link is not valid any more. It may have been used already or copied only in part.';
  if (status === 400) return 'Some details need fixing. Check the highlighted fields and try again.';
  if (status === 403 && data.error === 'captcha') return 'The spam check did not pass. Please complete it again and resend.';
  if (status === 403) return 'This form can only be sent from the uko website.';
  if (status === 429) return 'Too many attempts from your connection. Please wait an hour and try again.';
  if (status === 0) return 'Could not reach the server. Check your connection and try again.';
  return 'Something went wrong on our side. Please try again later.';
}

// Marks a field invalid and shows its message element (id `${input.id}-error`).
export function setFieldError(input: HTMLElement, message: string | null): void {
  const box = document.getElementById(`${input.id}-error`);
  input.setAttribute('aria-invalid', String(!!message));
  if (box) { box.textContent = message ?? ''; box.hidden = !message; }
}

export function showNotice(el: HTMLElement, ok: boolean, text: string): void {
  el.className = `notice ${ok ? 'ok' : 'bad'}`;
  el.textContent = text;
}
