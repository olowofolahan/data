-- uko: role helpers, guard triggers, row level security and grants.

-- Helpers live in a schema the API does not expose, so they cannot be called as RPCs.
create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- Staff = has a profile row AND signed in with two steps (aal2).
create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
     and exists (select 1 from public.profiles p where p.id = auth.uid());
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
     and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
$$;

revoke all on function private.is_staff(), private.is_admin() from public;
grant execute on function private.is_staff(), private.is_admin() to anon, authenticated;

-- True for the dashboard SQL editor, migrations and the service role (Edge Functions).
create function private.is_trusted_backend() returns boolean
language sql stable set search_path = '' as $$
  select current_user in ('postgres', 'supabase_admin', 'service_role');
$$;
revoke all on function private.is_trusted_backend() from public;
grant execute on function private.is_trusted_backend() to anon, authenticated;

-- Guards: RLS decides which rows; these stop non-admins changing ownership, roles or top picks.
create function private.guard_posts() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  if private.is_trusted_backend() or private.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' and new.author_id is distinct from auth.uid() then
    raise exception 'not allowed: author_id' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.author_id is distinct from old.author_id then
    raise exception 'not allowed: author_id' using errcode = '42501';
  end if;
  return new;
end $$;

create function private.guard_products() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted_backend() or private.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' and (new.created_by is distinct from auth.uid() or new.top_pick_rank is not null) then
    raise exception 'not allowed: created_by or top_pick_rank' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (new.created_by is distinct from old.created_by
                           or new.top_pick_rank is distinct from old.top_pick_rank) then
    raise exception 'not allowed: created_by or top_pick_rank' using errcode = '42501';
  end if;
  return new;
end $$;

create function private.guard_profiles() returns trigger
language plpgsql set search_path = '' as $$
begin
  if private.is_trusted_backend() or private.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' or new.role is distinct from old.role or new.id is distinct from old.id then
    raise exception 'not allowed: role' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger posts_guard before insert or update on public.posts for each row execute function private.guard_posts();
create trigger products_guard before insert or update on public.products for each row execute function private.guard_products();
create trigger profiles_guard before insert or update on public.profiles for each row execute function private.guard_profiles();

-- Row level security everywhere, forced so even the table owner goes through policies
-- (postgres and service_role keep BYPASSRLS for migrations and Edge Functions).
do $$
declare t text;
begin
  foreach t in array array['profiles','settings','categories','products','posts','post_products',
                           'clicks','subscribers','messages','rate_limits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- Grants: start from nothing, then add only what the site uses.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant select on public.categories, public.settings, public.products, public.posts, public.post_products to anon, authenticated;
grant insert, update, delete on public.categories, public.settings, public.products, public.posts, public.post_products to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select on public.clicks to authenticated;
grant select, delete on public.subscribers to authenticated;
grant select, delete on public.messages to authenticated;
grant update (handled) on public.messages to authenticated;
-- rate_limits: no grants at all; only the service role touches it.

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy profiles_admin_insert on public.profiles for insert to authenticated
  with check ((select private.is_admin()));
create policy profiles_admin_update on public.profiles for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy profiles_admin_delete on public.profiles for delete to authenticated
  using ((select private.is_admin()));

-- settings and categories: everyone reads, admin writes
create policy settings_read on public.settings for select to anon, authenticated using (true);
create policy settings_admin_insert on public.settings for insert to authenticated with check ((select private.is_admin()));
create policy settings_admin_update on public.settings for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy settings_admin_delete on public.settings for delete to authenticated using ((select private.is_admin()));

create policy categories_read on public.categories for select to anon, authenticated using (true);
create policy categories_admin_insert on public.categories for insert to authenticated with check ((select private.is_admin()));
create policy categories_admin_update on public.categories for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy categories_admin_delete on public.categories for delete to authenticated using ((select private.is_admin()));

-- products: everyone reads; staff write their own; admin writes all
create policy products_read on public.products for select to anon, authenticated using (true);
create policy products_insert on public.products for insert to authenticated
  with check ((select private.is_admin()) or ((select private.is_staff()) and created_by = (select auth.uid())));
create policy products_update on public.products for update to authenticated
  using ((select private.is_admin()) or ((select private.is_staff()) and created_by = (select auth.uid())))
  with check ((select private.is_admin()) or ((select private.is_staff()) and created_by = (select auth.uid())));
create policy products_delete on public.products for delete to authenticated
  using ((select private.is_admin()) or ((select private.is_staff()) and created_by = (select auth.uid())));

-- posts: anyone reads live published posts; staff read/write their own; admin all
create policy posts_read on public.posts for select to anon, authenticated
  using ((status = 'published' and published_at <= now())
         or (select private.is_admin())
         or ((select private.is_staff()) and author_id = (select auth.uid())));
create policy posts_insert on public.posts for insert to authenticated
  with check ((select private.is_admin()) or ((select private.is_staff()) and author_id = (select auth.uid())));
create policy posts_update on public.posts for update to authenticated
  using ((select private.is_admin()) or ((select private.is_staff()) and author_id = (select auth.uid())))
  with check ((select private.is_admin()) or ((select private.is_staff()) and author_id = (select auth.uid())));
create policy posts_delete on public.posts for delete to authenticated
  using ((select private.is_admin()) or ((select private.is_staff()) and author_id = (select auth.uid())));

-- post_products follow their post
create policy post_products_read on public.post_products for select to anon, authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));  -- posts RLS applies inside
create policy post_products_insert on public.post_products for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id
              and ((select private.is_admin()) or ((select private.is_staff()) and p.author_id = (select auth.uid())))));
create policy post_products_update on public.post_products for update to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id
         and ((select private.is_admin()) or ((select private.is_staff()) and p.author_id = (select auth.uid())))))
  with check (exists (select 1 from public.posts p where p.id = post_id
              and ((select private.is_admin()) or ((select private.is_staff()) and p.author_id = (select auth.uid())))));
create policy post_products_delete on public.post_products for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id
         and ((select private.is_admin()) or ((select private.is_staff()) and p.author_id = (select auth.uid())))));

-- admin-only data
create policy clicks_admin_read on public.clicks for select to authenticated using ((select private.is_admin()));
create policy subscribers_admin_read on public.subscribers for select to authenticated using ((select private.is_admin()));
create policy subscribers_admin_delete on public.subscribers for delete to authenticated using ((select private.is_admin()));
create policy messages_admin_read on public.messages for select to authenticated using ((select private.is_admin()));
create policy messages_admin_update on public.messages for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy messages_admin_delete on public.messages for delete to authenticated using ((select private.is_admin()));
-- rate_limits: RLS on with no policies = no access except the service role.
