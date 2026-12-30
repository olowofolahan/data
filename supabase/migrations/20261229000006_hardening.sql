-- uko: security review fixes (#3 marketplace allowlist, #7 click flood limit + pruning).
-- REMINDER for future migrations: SECURITY DEFINER functions run as postgres, which
-- private.is_trusted_backend() trusts, so they skip the ownership/role guard triggers.
-- Never write to posts, products or profiles from a SECURITY DEFINER function. See supabase/README.md.

-- #3: only real Amazon storefronts. Keep in sync with the admin settings <select>.
create function private.is_amazon_marketplace(d text) returns boolean
language sql immutable set search_path = '' as $$
  select d in ('www.amazon.com', 'www.amazon.co.uk', 'www.amazon.ca', 'www.amazon.de', 'www.amazon.fr',
               'www.amazon.it', 'www.amazon.es', 'www.amazon.nl', 'www.amazon.se', 'www.amazon.pl',
               'www.amazon.com.be', 'www.amazon.ie', 'www.amazon.co.jp', 'www.amazon.com.au', 'www.amazon.in',
               'www.amazon.com.mx', 'www.amazon.com.br', 'www.amazon.sg', 'www.amazon.ae', 'www.amazon.sa',
               'www.amazon.eg', 'www.amazon.com.tr');
$$;
grant execute on function private.is_amazon_marketplace(text) to anon, authenticated, service_role;

update public.settings set marketplace_domain = 'www.amazon.com'
  where not private.is_amazon_marketplace(marketplace_domain);
alter table public.settings drop constraint if exists settings_marketplace_domain_check;
alter table public.settings add constraint settings_marketplace_domain_check
  check (private.is_amazon_marketplace(marketplace_domain));

create or replace view public.public_products with (security_invoker = true) as
select p.id, p.slug, p.name, p.brand, p.asin, p.image_url, p.image_path, p.image_alt,
       p.verdict, p.pros, p.cons, p.fit_note, p.category_id, p.top_pick_rank,
       p.created_at, p.updated_at,
       case when private.is_amazon_marketplace(s.marketplace_domain) and p.asin ~ '^[A-Z0-9]{10}$' then
         'https://' || s.marketplace_domain || '/dp/' || p.asin
         || case when s.amazon_tag ~ '^[a-zA-Z0-9-]{3,40}$' then '?tag=' || s.amazon_tag else '' end
       end as amazon_url
from public.products p
left join public.settings s on s.id = 1;

-- #7: per network (IPv4 /24, IPv6 /64), at most 5 counted clicks per product per minute
-- and 60 per minute overall. Keys are salted hashes, so no IP is stored.
create table private.app_salt (id int primary key default 1 check (id = 1), salt text not null);
insert into private.app_salt (salt) values (encode(extensions.gen_random_bytes(32), 'hex'));
revoke all on private.app_salt from public, anon, authenticated;

create or replace function public.record_click(p_product_slug text, p_post_slug text default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  ip text := coalesce(h ->> 'cf-connecting-ip', split_part(h ->> 'x-forwarded-for', ',', 1), '');
  net text;
  pid uuid;
  k text;
begin
  select id into pid from public.products where slug = p_product_slug;
  if pid is null then return; end if;

  begin
    net := network(set_masklen(trim(ip)::inet, case when family(trim(ip)::inet) = 4 then 24 else 64 end))::text;
  exception when others then
    net := 'unknown';
  end;
  k := net || '|' || current_date::text || '|' || (select salt from private.app_salt);

  if not public.rate_limit_hit(encode(extensions.digest('click|' || pid::text || '|' || k, 'sha256'), 'hex'), 5, 60)
     or not public.rate_limit_hit(encode(extensions.digest('clickall|' || k, 'sha256'), 'hex'), 60, 60) then
    return;
  end if;

  insert into public.clicks (product_id, post_id)
  values (pid, (select po.id from public.posts po
                 where po.slug = p_post_slug and po.status = 'published' and po.published_at <= now()));
end $$;
revoke all on function public.record_click(text, text) from public;
grant execute on function public.record_click(text, text) to anon, authenticated;

-- Prune: clicks older than 13 months, every night. (Run by hand if pg_cron is ever unavailable:
--   delete from public.clicks where created_at < now() - interval '13 months';)
create extension if not exists pg_cron;
select cron.schedule('uko-prune-clicks', '23 4 * * *',
  $$delete from public.clicks where created_at < now() - interval '13 months'$$);
