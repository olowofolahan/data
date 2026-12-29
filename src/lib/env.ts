// Browser-safe values only (see docs/CONTRACT.md). Inlined at build time.
export const SUPABASE_URL: string = import.meta.env.PUBLIC_SUPABASE_URL ?? 'https://rpvxedvvqsmebphyjcsr.supabase.co';
export const SUPABASE_KEY: string = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_6dXBMgu4Uvq8RQENugya6A_v8ZrNEoK';
export const TURNSTILE_SITE_KEY: string = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY ?? '1x00000000000000000000AA';
export const storageUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/images/${path}`;
