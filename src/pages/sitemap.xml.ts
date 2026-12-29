import type { APIRoute } from 'astro';
import { getCategories, listPosts } from '../lib/content';

const STATIC = ['/', '/reviews', '/guides', '/about', '/contact', '/disclosure', '/privacy'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export const GET: APIRoute = async ({ site }) => {
  const [posts, categories] = await Promise.all([listPosts(), getCategories()]);
  const urls: { loc: string; lastmod?: string }[] = [
    ...STATIC.map((loc) => ({ loc })),
    ...categories.map((c) => ({ loc: `/category/${c.slug}` })),
    ...posts.map((p) => ({ loc: `/${p.type === 'review' ? 'reviews' : 'guides'}/${p.slug}`, lastmod: p.updated_at })),
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${esc(new URL(u.loc, site).href)}</loc>${u.lastmod ? `<lastmod>${u.lastmod.slice(0, 10)}</lastmod>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
