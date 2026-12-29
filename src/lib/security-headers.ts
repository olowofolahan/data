// Keep in sync with public/_headers (static assets are served from there, pages from middleware).
const SUPABASE = 'https://rpvxedvvqsmebphyjcsr.supabase.co';
const TURNSTILE = 'https://challenges.cloudflare.com';

export const securityHeaders: Record<string, string> = {
  'Content-Security-Policy': [
    "default-src 'self'",
    `script-src 'self' ${TURNSTILE}`,
    `frame-src ${TURNSTILE}`,
    `connect-src 'self' ${SUPABASE}`,
    `img-src 'self' data: https://m.media-amazon.com https://images-na.ssl-images-amazon.com ${SUPABASE}`,
    "style-src 'self'",
    "font-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'X-Frame-Options': 'DENY',
};
