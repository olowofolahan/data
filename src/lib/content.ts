// The only module pages use to read content. Reads Supabase as the anon role (RLS decides
// what is visible). Set USE_SAMPLE_DATA=1 at build time to use the fake data in src/data/sample.ts.
import { createClient } from '@supabase/supabase-js';
import * as sample from '../data/sample';
import { SUPABASE_KEY, SUPABASE_URL, storageUrl } from './env';
import type { Category, Post, PublicProduct } from './types';

export const usingSampleData = import.meta.env.USE_SAMPLE_DATA === '1';

export type LinkedProduct = PublicProduct & { position: number; note: string | null };
export type PostSummary = Omit<Post, 'body_md'>;

const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const POST_LIST = 'id,slug,type,title,excerpt,hero_image_url,hero_image_path,hero_image_alt,category_id,author_id,status,published_at,seo_title,seo_description,created_at,updated_at';

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(`Supabase: ${res.error.message}`);
  return res.data as T;
}

// Sample mode mirrors the anon RLS rule: published and not scheduled in the future.
const isLive = (p: Post) => p.status === 'published' && !!p.published_at && Date.parse(p.published_at) <= Date.now();
const newestFirst = (a: PostSummary, b: PostSummary) => Date.parse(b.published_at!) - Date.parse(a.published_at!);
const samplePosts = () => sample.posts.filter(isLive).sort(newestFirst);

export async function getCategories(): Promise<Category[]> {
  if (usingSampleData) return [...sample.categories].sort((a, b) => a.sort - b.sort);
  return must(await db.from('categories').select('id,name,slug,sort').order('sort'));
}

export async function getCategory(slug: string): Promise<Category | null> {
  return (await getCategories()).find((c) => c.slug === slug) ?? null;
}

export async function listPosts(opts: { type?: Post['type']; categoryId?: string; limit?: number } = {}): Promise<PostSummary[]> {
  if (usingSampleData) {
    return samplePosts()
      .filter((p) => (!opts.type || p.type === opts.type) && (!opts.categoryId || p.category_id === opts.categoryId))
      .slice(0, opts.limit ?? 1000);
  }
  let q = db.from('posts').select(POST_LIST).eq('status', 'published').order('published_at', { ascending: false });
  if (opts.type) q = q.eq('type', opts.type);
  if (opts.categoryId) q = q.eq('category_id', opts.categoryId);
  if (opts.limit) q = q.limit(opts.limit);
  return must(await q) as PostSummary[];
}

export const getLatestReviews = (limit = 3) => listPosts({ type: 'review', limit });
export const getFeaturedGuides = (limit = 3) => listPosts({ type: 'guide', limit });

export async function getTopPicks(limit = 8): Promise<PublicProduct[]> {
  if (usingSampleData) {
    return sample.products.filter((p) => p.top_pick_rank != null).sort((a, b) => a.top_pick_rank! - b.top_pick_rank!).slice(0, limit);
  }
  return must(await db.from('public_products').select('*').not('top_pick_rank', 'is', null).order('top_pick_rank').limit(limit)) as PublicProduct[];
}

export async function getPost(type: Post['type'], slug: string): Promise<{ post: Post; products: LinkedProduct[] } | null> {
  if (usingSampleData) {
    const post = samplePosts().find((p) => p.type === type && p.slug === slug);
    if (!post) return null;
    const products = sample.postProducts
      .filter((l) => l.post_id === post.id)
      .map((l) => ({ ...sample.products.find((p) => p.id === l.product_id)!, position: l.position, note: l.note }));
    return { post, products: products.sort((a, b) => a.position - b.position) };
  }
  const post = must(await db.from('posts').select('*').eq('type', type).eq('slug', slug).eq('status', 'published').maybeSingle()) as Post | null;
  if (!post) return null;
  const links = must(await db.from('post_products').select('product_id,position,note').eq('post_id', post.id)) as { product_id: string; position: number; note: string | null }[];
  if (!links.length) return { post, products: [] };
  const rows = must(await db.from('public_products').select('*').in('id', links.map((l) => l.product_id))) as PublicProduct[];
  const products = links
    .map((l) => { const p = rows.find((r) => r.id === l.product_id); return p && { ...p, position: l.position, note: l.note }; })
    .filter((p): p is LinkedProduct => !!p)
    .sort((a, b) => a.position - b.position);
  return { post, products };
}

const KNOWN = new Set(sample.categories.map((c) => c.slug));
// Local drawing per category until real photos exist; unknown categories get a plain one.
export const categoryImage = (categorySlug?: string) => (categorySlug && KNOWN.has(categorySlug) ? `/img/ph-${categorySlug}.svg` : '/img/ph-generic.svg');

export function productImage(p: PublicProduct, categorySlug?: string): string {
  return p.image_url ?? (p.image_path ? storageUrl(p.image_path) : categoryImage(categorySlug ?? p.category_id.replace(/^cat-/, '')));
}

export function postImage(p: PostSummary, categorySlug?: string): string {
  return p.hero_image_url ?? (p.hero_image_path ? storageUrl(p.hero_image_path) : categoryImage(categorySlug ?? p.category_id.replace(/^cat-/, '')));
}
