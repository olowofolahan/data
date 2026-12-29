-- uko: public_products view, click RPCs, rate-limit helper for Edge Functions.

-- Amazon link is built here, never in the browser. Only amazon.* hosts and safe tags get through.
create view public.public_products with (security_invoker = true) as
select p.id, p.slug, p.name, p.brand, p.asin, p.image_url, p.image_path, p.image_alt,
       p.verdict, p.pros, p.cons, p.fit_note, p.category_id, p.top_pick_rank,
       p.created_at, p.updated_at,
       case when s.marketplace_domain ~ '^www\.amazon\.[a-z.]{2,10}$' and p.asin ~ '^[A-Z0-9]{10}$' then
         'https://' || s.marketplace_domain || '/dp/' || p.asin
         || case when s.amazon_tag ~ '^[a-zA-Z0-9-]{3,40}$' then '?tag=' || s.amazon_tag else '' end
       end as amazon_url
from public.products p
left join public.settings s on s.id = 1;

grant select on public.public_products to anon, authenticated;

-- Counts a click. Unknown slugs are ignored; a draft or future post is not attached.
create function public.record_click(p_product_slug text, p_post_slug text default null) returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.clicks (product_id, post_id)
  select p.id,
         (select po.id from public.posts po
           where po.slug = p_post_slug and po.status = 'published' and po.published_at <= now())
  from public.products p
  where p.slug = p_product_slug;
$$;
revoke all on function public.record_click(text, text) from public;
grant execute on function public.record_click(text, text) to anon, authenticated;

-- Dashboard data. Runs as the caller (RLS on clicks applies) and refuses non-admins outright.
create function public.click_stats(p_days int)
returns table (product_slug text, product_name text, clicks bigint)
language plpgsql stable set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
    select p.slug, p.name, count(*)::bigint
    from public.clicks c
    join public.products p on p.id = c.product_id
    where c.created_at >= now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365))
    group by p.slug, p.name
    order by 3 desc, 1;
end $$;
revoke all on function public.click_stats(int) from public;
grant execute on function public.click_stats(int) to authenticated;

-- Fixed-window counter used by Edge Functions (service role only). Returns true when allowed.
create function public.rate_limit_hit(p_key text, p_max int, p_window_seconds int) returns boolean
language plpgsql volatile set search_path = '' as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n int;
begin
  insert into public.rate_limits as r (key, window_start, count) values (p_key, w, 1)
  on conflict (key, window_start) do update set count = r.count + 1
  returning r.count into n;
  delete from public.rate_limits where window_start < now() - interval '2 days';
  return n <= p_max;
end $$;
revoke all on function public.rate_limit_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int) to service_role;
grant usage on schema private to service_role;
grant execute on all functions in schema private to service_role;
