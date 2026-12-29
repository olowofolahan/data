-- uko: images bucket. Public read by URL; staff (aal2) write only inside their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Path must be {auth.uid()}/{uuid}.{jpg|png|webp}
create policy images_staff_select on storage.objects for select to authenticated
  using (bucket_id = 'images' and ((select private.is_admin())
         or ((select private.is_staff()) and (storage.foldername(name))[1] = (select auth.uid())::text)));

create policy images_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and (select private.is_staff())
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$');

create policy images_staff_update on storage.objects for update to authenticated
  using (bucket_id = 'images' and (select private.is_staff())
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'images' and (select private.is_staff())
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$');

create policy images_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'images' and ((select private.is_admin())
         or ((select private.is_staff()) and (storage.foldername(name))[1] = (select auth.uid())::text)));
