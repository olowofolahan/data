// Counts a press on an Amazon button. Must never block or delay navigation.
export function trackClick(productSlug: string, postSlug: string | null): void {
  // TODO: call rpc record_click({ p_product_slug, p_post_slug }) from docs/CONTRACT.md
  // with navigator.sendBeacon or fetch(..., { keepalive: true }) once Supabase is reachable.
  void productSlug;
  void postSlug;
}
