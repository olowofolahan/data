import { SUPABASE_KEY, SUPABASE_URL } from './env';

// Counts a press on an Amazon button via rpc record_click (docs/CONTRACT.md).
// keepalive lets the request finish after the page changes; errors are swallowed so navigation never waits.
export function trackClick(productSlug: string, postSlug: string | null): void {
  try {
    fetch(`${SUPABASE_URL}/rest/v1/rpc/record_click`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify({ p_product_slug: productSlug, p_post_slug: postSlug }),
    }).catch(() => {});
  } catch { /* never block */ }
}
