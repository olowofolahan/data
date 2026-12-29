-- uko: the single settings row must exist so the admin can edit it (the tag is entered in the admin area).
insert into public.settings (id) values (1) on conflict (id) do nothing;
