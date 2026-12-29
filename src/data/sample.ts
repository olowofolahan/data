// FAKE TEST DATA. Every brand, product, ASIN and post below is made up for layout work.
// Nothing here is a real review. Replace by reading Supabase in src/lib/content.ts.
import type { Category, Post, PostProduct, PublicProduct } from '../lib/types';

const T = '2026-01-01T00:00:00Z';
const amazon = (asin: string) => `https://www.amazon.com/dp/${asin}?tag=uko-test-20`;

export const categories: Category[] = [
  ['women', 'Women'], ['men', 'Men'], ['shoes', 'Shoes'], ['bags', 'Bags'],
  ['jewellery-watches', 'Jewellery & Watches'], ['sunglasses-hats', 'Sunglasses & Hats'],
].map(([slug, name], i) => ({ id: `cat-${slug}`, slug, name, sort: i + 1 }));

const product = (n: number, slug: string, cat: string, name: string, verdict: string, fit_note: string | null = null): PublicProduct => {
  const asin = `B0TEST${String(n).padStart(4, '0')}`;
  return {
    id: `prod-${n}`, slug, name, brand: `Test Brand ${String.fromCharCode(64 + n)}`, asin,
    image_url: null, image_path: null, image_alt: `${name}, placeholder image`,
    verdict, pros: [], cons: [], fit_note, category_id: `cat-${cat}`,
    created_at: T, updated_at: T, amazon_url: amazon(asin),
  };
};

export const products: PublicProduct[] = [
  product(1, 'sample-linen-shirt', 'men', 'Sample linen shirt', 'Test verdict: soft from the first wear.', 'Runs small, size up'),
  product(2, 'sample-leather-tote', 'bags', 'Sample leather tote', 'Test verdict: fits a laptop and lunch.'),
  product(3, 'sample-white-trainer', 'shoes', 'Sample white trainer', 'Test verdict: easy to clean.', 'True to size'),
  product(4, 'sample-steel-watch', 'jewellery-watches', 'Sample steel watch', 'Test verdict: plain dial, easy to read.'),
  product(5, 'sample-wrap-dress', 'women', 'Sample wrap dress', 'Test verdict: works for office and evening.', 'Long in the body'),
  product(6, 'sample-bucket-hat', 'sunglasses-hats', 'Sample bucket hat', 'Test verdict: packs flat.'),
];

const post = (n: number, slug: string, type: Post['type'], cat: string, title: string, excerpt: string, day: number): Post => ({
  id: `post-${n}`, slug, type, title, excerpt, body_md: 'Sample body text.',
  hero_image_url: null, hero_image_path: null, hero_image_alt: `${title}, placeholder image`,
  category_id: `cat-${cat}`, author_id: 'author-test-a', status: 'published',
  published_at: `2026-01-${String(day).padStart(2, '0')}T09:00:00Z`,
  seo_title: null, seo_description: null, created_at: T, updated_at: T,
});

export const posts: Post[] = [
  post(1, 'sample-review-linen-shirt', 'review', 'men', 'Sample review: a linen shirt for warm days', 'Placeholder excerpt for a review. Real text comes from the admin area.', 20),
  post(2, 'sample-review-leather-tote', 'review', 'bags', 'Sample review: a leather tote for work', 'Placeholder excerpt for a review. Real text comes from the admin area.', 18),
  post(3, 'sample-review-white-trainer', 'review', 'shoes', 'Sample review: white trainers', 'Placeholder excerpt for a review. Real text comes from the admin area.', 15),
  post(4, 'sample-guide-work-bags', 'guide', 'bags', 'Sample guide: bags for the commute', 'Placeholder excerpt for a guide. Real text comes from the admin area.', 12),
  post(5, 'sample-guide-summer-hats', 'guide', 'sunglasses-hats', 'Sample guide: hats for summer', 'Placeholder excerpt for a guide. Real text comes from the admin area.', 10),
  post(6, 'sample-guide-everyday-watches', 'guide', 'jewellery-watches', 'Sample guide: everyday watches', 'Placeholder excerpt for a guide. Real text comes from the admin area.', 8),
  { ...post(7, 'sample-draft', 'review', 'women', 'Sample draft (must never show)', 'Draft.', 1), status: 'draft', published_at: null },
];

export const postProducts: PostProduct[] = [
  { post_id: 'post-1', product_id: 'prod-1', position: 1, note: null },
  { post_id: 'post-2', product_id: 'prod-2', position: 1, note: null },
  { post_id: 'post-3', product_id: 'prod-3', position: 1, note: null },
];

// Products featured on the home page, in order. Later this can be a settings column or a flag.
export const topPickSlugs = ['sample-linen-shirt', 'sample-leather-tote', 'sample-white-trainer', 'sample-steel-watch'];
