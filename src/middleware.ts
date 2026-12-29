import { defineMiddleware } from 'astro:middleware';
import { securityHeaders } from './lib/security-headers';

export const onRequest = defineMiddleware(async (_ctx, next) => {
  const res = await next();
  for (const [k, v] of Object.entries(securityHeaders)) res.headers.set(k, v);
  return res;
});
