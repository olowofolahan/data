-- uko DEV SEED. Every row here is made-up test data. Do NOT run on the live project.
-- Test logins are created without passwords; run `npm run setup-users` in supabase/tests
-- to generate passwords (saved only to supabase/.env.test) and the SQL that sets them.

-- Test users (emails on the reserved .invalid domain so nothing can ever be delivered)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, '', now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from (values
  ('a0000000-0000-4000-8000-000000000001'::uuid, 'admin@test.uko.invalid'),
  ('a0000000-0000-4000-8000-00000000000a'::uuid, 'author-a@test.uko.invalid'),
  ('a0000000-0000-4000-8000-00000000000b'::uuid, 'author-b@test.uko.invalid'),
  ('a0000000-0000-4000-8000-0000000000ff'::uuid, 'nobody@test.uko.invalid')
) as u (id, email)
on conflict (id) do nothing;

insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@test.uko.invalid'
on conflict do nothing;

-- nobody@ deliberately has NO profile.
insert into public.profiles (id, display_name, role) values
  ('a0000000-0000-4000-8000-000000000001', 'Test Admin', 'admin'),
  ('a0000000-0000-4000-8000-00000000000a', 'Test Author A', 'author'),
  ('a0000000-0000-4000-8000-00000000000b', 'Test Author B', 'author')
on conflict (id) do nothing;

insert into public.settings (id, amazon_tag, marketplace_domain) values (1, 'uko-test-20', 'www.amazon.com')
on conflict (id) do update set amazon_tag = excluded.amazon_tag, marketplace_domain = excluded.marketplace_domain;

insert into public.categories (id, name, slug, sort) values
  ('c0000000-0000-4000-8000-000000000001', 'Women', 'women', 1),
  ('c0000000-0000-4000-8000-000000000002', 'Men', 'men', 2),
  ('c0000000-0000-4000-8000-000000000003', 'Shoes', 'shoes', 3),
  ('c0000000-0000-4000-8000-000000000004', 'Bags', 'bags', 4),
  ('c0000000-0000-4000-8000-000000000005', 'Jewellery & Watches', 'jewellery-watches', 5),
  ('c0000000-0000-4000-8000-000000000006', 'Sunglasses & Hats', 'sunglasses-hats', 6)
on conflict (id) do nothing;

insert into public.products (id, slug, name, brand, asin, image_alt, verdict, pros, cons, fit_note,
                             category_id, top_pick_rank, created_by) values
  ('b0000000-0000-4000-8000-000000000001', 'test-white-leather-trainer', 'Test White Leather Trainer', 'Example Brand',
   'B0TEST0001', 'White leather trainer, side view', '[FAKE TEST DATA] A clean everyday trainer.',
   '{"Plain design","Cushioned insole"}', '{"Marks easily"}', 'Runs half a size large.',
   'c0000000-0000-4000-8000-000000000003', 1, 'a0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000002', 'test-linen-shirt', 'Test Linen Shirt', 'Example Brand',
   'B0TEST0002', 'Light blue linen shirt on a hanger', '[FAKE TEST DATA] Breathable and easy to wear.',
   '{"Breathable"}', '{"Creases"}', 'True to size.',
   'c0000000-0000-4000-8000-000000000002', 2, 'a0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000003', 'test-canvas-tote', 'Test Canvas Tote', 'Sample Goods',
   'B0TEST0003', 'Natural canvas tote bag', '[FAKE TEST DATA] Roomy and sturdy.',
   '{"Inner pocket","Long handles"}', '{"No zip"}', null,
   'c0000000-0000-4000-8000-000000000004', 3, 'a0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000004', 'test-minimal-watch', 'Test Minimal Watch', 'Sample Time',
   'B0TEST0004', 'Watch with a plain white dial and tan strap', '[FAKE TEST DATA] Simple and readable.',
   '{"Easy to read"}', '{"Strap is stiff at first"}', null,
   'c0000000-0000-4000-8000-000000000005', 4, 'a0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000005', 'test-wrap-dress', 'Test Wrap Dress', 'Example Brand',
   'B0TEST0005', 'Green wrap dress on a mannequin', '[FAKE TEST DATA] Flattering wrap cut.',
   '{"Adjustable fit"}', '{"Thin fabric"}', 'Size down if between sizes.',
   'c0000000-0000-4000-8000-000000000001', null, 'a0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000006', 'test-bucket-hat', 'Test Bucket Hat', 'Sample Goods',
   'B0TEST0006', 'Beige cotton bucket hat', '[FAKE TEST DATA] Packable sun hat.',
   '{"Packs flat"}', '{"One size only"}', null,
   'c0000000-0000-4000-8000-000000000006', null, 'a0000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000007', 'author-a-product', 'Test Aviator Sunglasses', 'Sample Optics',
   'B0TEST0007', 'Gold-frame aviator sunglasses', '[FAKE TEST DATA] Light frame, good lenses.',
   '{"Light"}', '{"Case is flimsy"}', null,
   'c0000000-0000-4000-8000-000000000006', null, 'a0000000-0000-4000-8000-00000000000a'),
  ('b0000000-0000-4000-8000-000000000008', 'author-b-product', 'Test Leather Belt', 'Example Brand',
   'B0TEST0008', 'Brown leather belt with brass buckle', '[FAKE TEST DATA] Solid everyday belt.',
   '{"Thick leather"}', '{"Few sizes"}', 'Order one size up from your waist size.',
   'c0000000-0000-4000-8000-000000000002', null, 'a0000000-0000-4000-8000-00000000000b')
on conflict (id) do nothing;

insert into public.posts (id, slug, type, title, excerpt, body_md, hero_image_alt, category_id, author_id,
                          status, published_at) values
  ('d0000000-0000-4000-8000-000000000001', 'best-white-trainers-test', 'guide', 'Best White Trainers (test guide)',
   '[FAKE TEST DATA] A sample guide.', E'## Our picks\n\nThis is **fake** test content.', '',
   'c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'published', now() - interval '10 days'),
  ('d0000000-0000-4000-8000-000000000002', 'linen-shirt-review-test', 'review', 'Test Linen Shirt Review',
   '[FAKE TEST DATA] A sample review.', E'Fake review text.\n\n- point one\n- point two', '',
   'c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'published', now() - interval '8 days'),
  ('d0000000-0000-4000-8000-000000000003', 'canvas-tote-review-test', 'review', 'Test Canvas Tote Review',
   '[FAKE TEST DATA] A sample review.', 'Fake review text.', '',
   'c0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', 'published', now() - interval '6 days'),
  ('d0000000-0000-4000-8000-000000000004', 'minimal-watches-guide-test', 'guide', 'Minimal Watches (test guide)',
   '[FAKE TEST DATA] A sample guide.', 'Fake guide text.', '',
   'c0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001', 'published', now() - interval '4 days'),
  ('d0000000-0000-4000-8000-00000000000a', 'author-a-published-review', 'review', 'Author A Sunglasses Review (test)',
   '[FAKE TEST DATA] Published by author A.', 'Fake review text by A.', '',
   'c0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-00000000000a', 'published', now() - interval '3 days'),
  ('d0000000-0000-4000-8000-00000000000b', 'author-a-draft', 'review', 'Author A Draft (test)',
   '[FAKE TEST DATA] Draft by author A.', 'Draft text by A.', '',
   'c0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-00000000000a', 'draft', null),
  ('d0000000-0000-4000-8000-00000000000c', 'author-b-published-guide', 'guide', 'Author B Belts Guide (test)',
   '[FAKE TEST DATA] Published by author B.', 'Fake guide text by B.', '',
   'c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000b', 'published', now() - interval '2 days'),
  ('d0000000-0000-4000-8000-00000000000d', 'author-b-draft', 'review', 'Author B Draft (test)',
   '[FAKE TEST DATA] Draft by author B.', 'Draft text by B.', '',
   'c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000b', 'draft', null),
  ('d0000000-0000-4000-8000-00000000000e', 'scheduled-future-post', 'guide', 'Scheduled Post (test)',
   '[FAKE TEST DATA] Published in the future, so hidden until then.', 'Not live yet.', '',
   'c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'published', now() + interval '30 days')
on conflict (id) do nothing;

insert into public.post_products (post_id, product_id, position, note) values
  ('d0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001', 1, 'Best overall (fake)'),
  ('d0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 1, null),
  ('d0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000003', 1, null),
  ('d0000000-0000-4000-8000-000000000004', 'b0000000-0000-4000-8000-000000000004', 1, null),
  ('d0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-000000000007', 1, null),
  ('d0000000-0000-4000-8000-00000000000b', 'b0000000-0000-4000-8000-000000000007', 1, null),
  ('d0000000-0000-4000-8000-00000000000c', 'b0000000-0000-4000-8000-000000000008', 1, null),
  ('d0000000-0000-4000-8000-00000000000d', 'b0000000-0000-4000-8000-000000000008', 1, null)
on conflict do nothing;
