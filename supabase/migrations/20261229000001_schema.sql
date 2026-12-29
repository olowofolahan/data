-- uko: tables, constraints, indexes, updated_at triggers.
create extension if not exists citext with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  role text not null check (role in ('admin', 'author')),
  created_at timestamptz not null default now()
);

create table public.settings (
  id int primary key default 1 check (id = 1),
  amazon_tag text check (amazon_tag ~ '^[a-zA-Z0-9-]{3,40}$'),
  marketplace_domain text not null default 'www.amazon.com'
    check (marketplace_domain ~ '^www\.amazon\.[a-z.]{2,10}$'),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  slug text not null unique check (char_length(slug) <= 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort int not null default 0
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (char_length(slug) <= 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 200),
  brand text not null default '' check (char_length(brand) <= 100),
  asin text not null check (asin ~ '^[A-Z0-9]{10}$'),
  image_url text check (char_length(image_url) <= 2048 and image_url ~ '^https://'),
  image_path text check (image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  image_alt text not null default '' check (char_length(image_alt) <= 300),
  verdict text not null default '' check (char_length(verdict) <= 2000),
  pros text[] not null default '{}' check (cardinality(pros) <= 12 and char_length(array_to_string(pros, '')) <= 3000),
  cons text[] not null default '{}' check (cardinality(cons) <= 12 and char_length(array_to_string(cons, '')) <= 3000),
  fit_note text check (char_length(fit_note) <= 500),
  category_id uuid not null references public.categories (id) on delete restrict,
  top_pick_rank int check (top_pick_rank between 1 and 100),
  created_by uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (char_length(slug) <= 100 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  type text not null check (type in ('review', 'guide')),
  title text not null check (char_length(title) between 1 and 200),
  excerpt text not null default '' check (char_length(excerpt) <= 500),
  body_md text not null default '' check (char_length(body_md) <= 100000),
  hero_image_url text check (char_length(hero_image_url) <= 2048 and hero_image_url ~ '^https://'),
  hero_image_path text check (hero_image_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  hero_image_alt text not null default '' check (char_length(hero_image_alt) <= 300),
  category_id uuid not null references public.categories (id) on delete restrict,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  seo_title text check (char_length(seo_title) <= 120),
  seo_description text check (char_length(seo_description) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or published_at is not null)
);

create table public.post_products (
  post_id uuid not null references public.posts (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  position int not null default 0 check (position between 0 and 100),
  note text check (char_length(note) <= 300),
  primary key (post_id, product_id)
);

create table public.clicks (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.products (id) on delete cascade,
  post_id uuid references public.posts (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.subscribers (
  id uuid primary key default gen_random_uuid(),
  email extensions.citext not null unique check (char_length(email) <= 254),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'unsubscribed')),
  confirm_token_hash text unique,
  confirm_expires_at timestamptz,
  unsubscribe_token_hash text unique,
  consent_at timestamptz not null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) <= 254),
  body text not null check (char_length(body) between 10 and 5000),
  handled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count int not null default 0,
  primary key (key, window_start)
);

-- Indexes: foreign keys and the public site's hot queries.
create index products_category_id_idx on public.products (category_id);
create index products_created_by_idx on public.products (created_by);
create index products_top_pick_idx on public.products (top_pick_rank) where top_pick_rank is not null;
create index posts_category_id_idx on public.posts (category_id);
create index posts_author_id_idx on public.posts (author_id);
create index posts_published_idx on public.posts (published_at desc) where status = 'published';
create index post_products_product_id_idx on public.post_products (product_id);
create index clicks_product_id_idx on public.clicks (product_id);
create index clicks_post_id_idx on public.clicks (post_id);
create index clicks_created_at_idx on public.clicks (created_at);
create index messages_created_at_idx on public.messages (created_at desc);
create index rate_limits_window_idx on public.rate_limits (window_start);

-- updated_at
create function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger settings_updated_at before update on public.settings for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products for each row execute function public.set_updated_at();
create trigger posts_updated_at before update on public.posts for each row execute function public.set_updated_at();
