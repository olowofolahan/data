// The only module pages use to read content. Swap the bodies to Supabase queries later;
// the signatures stay the same so pages do not change.
// shortcut: reads fake data from src/data/sample.ts, switch to supabase-js once the project is reachable.
import * as sample from '../data/sample';
import type { Category, Post, PublicProduct } from './types';

export const usingSampleData = true;

const SUPABASE_URL = import.meta.env.PUBLIC_SUPABASE_URL ?? 'https://rpvxedvvqsmebphyjcsr.supabase.co';
const storageUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/images/${path}`;

// Mirrors the anon RLS rule: published and not scheduled in the future.
const isLive = (p: Post) => p.status === 'published' && !!p.published_at && Date.parse(p.published_at) <= Date.now();
const newestFirst = (a: Post, b: Post) => Date.parse(b.published_at!) - Date.parse(a.published_at!);
const livePosts = (type: Post['type'], limit: number) =>
  sample.posts.filter((p) => p.type === type && isLive(p)).sort(newestFirst).slice(0, limit);

export async function getCategories(): Promise<Category[]> {
  return [...sample.categories].sort((a, b) => a.sort - b.sort);
}

export async function getLatestReviews(limit = 3): Promise<Post[]> {
  return livePosts('review', limit);
}

export async function getFeaturedGuides(limit = 3): Promise<Post[]> {
  return livePosts('guide', limit);
}

export async function getTopPicks(limit = 4): Promise<PublicProduct[]> {
  return sample.topPickSlugs
    .map((slug) => sample.products.find((p) => p.slug === slug))
    .filter((p): p is PublicProduct => !!p)
    .slice(0, limit);
}

const placeholderFor = (categoryId: string) => `/img/ph-${categoryId.replace(/^cat-/, '')}.svg`;

export function productImage(p: PublicProduct): string {
  return p.image_url ?? (p.image_path ? storageUrl(p.image_path) : placeholderFor(p.category_id));
}

export function postImage(p: Post): string {
  return p.hero_image_url ?? (p.hero_image_path ? storageUrl(p.hero_image_path) : placeholderFor(p.category_id));
}
