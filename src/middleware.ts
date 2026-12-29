import { defineMiddleware } from 'astro:middleware';
import { securityHeaders } from './lib/security-headers';

export const onRequest = defineMiddleware(async (ctx, next) => {
  const res = await next();
  for (const [k, v] of Object.entries(securityHeaders)) res.headers.set(k, v);
  if (ctx.url.pathname.startsWith('/admin')) res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return res;
});
