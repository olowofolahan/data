// Row shapes from docs/CONTRACT.md. Only the columns the public site reads.
export interface Category { id: string; name: string; slug: string; sort: number }

export interface PublicProduct {
  id: string; slug: string; name: string; brand: string; asin: string;
  image_url: string | null; image_path: string | null; image_alt: string;
  verdict: string; pros: string[]; cons: string[]; fit_note: string | null;
  category_id: string; top_pick_rank: number | null; created_at: string; updated_at: string;
  amazon_url: string; // built in SQL by the public_products view; never built in the browser
}

export interface Post {
  id: string; slug: string; type: 'review' | 'guide'; title: string; excerpt: string;
  body_md: string; hero_image_url: string | null; hero_image_path: string | null; hero_image_alt: string;
  category_id: string; author_id: string; status: 'draft' | 'published';
  published_at: string | null; seo_title: string | null; seo_description: string | null;
  created_at: string; updated_at: string;
}

export interface PostProduct { post_id: string; product_id: string; position: number; note: string | null }
