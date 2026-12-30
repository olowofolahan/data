// Row level security: anon, author A, author B, admin (aal2), admin (aal1), nobody (aal2, no profile).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { anonClient, signIn, denied, IDS } from './helpers.mjs';

let anon, A, B, admin, admin1, nobody;
const PRIVATE = ['clicks', 'subscribers', 'messages', 'rate_limits'];

before(async () => {
  anon = anonClient();
  A = await signIn('a');
  B = await signIn('b');
  admin = await signIn('admin');
  admin1 = await signIn('admin', { mfa: false });
  nobody = await signIn('nobody');
});

const one = async (c, table, slug) => (await c.from(table).select('*').eq('slug', slug)).data ?? [];

// ---------- anon ----------
test('anon sees only published posts that are already live', async () => {
  const { data, error } = await anon.from('posts').select('slug,status,published_at');
  assert.ifError(error);
  assert.ok(data.length >= 6, `expected published posts, got ${data.length}`);
  for (const p of data) {
    assert.equal(p.status, 'published');
    assert.ok(new Date(p.published_at) <= new Date());
  }
  assert.equal(data.find((p) => p.slug === 'scheduled-future-post'), undefined);
  assert.equal((await one(anon, 'posts', 'author-a-draft')).length, 0);
});

test('anon reads categories, settings, products and public_products with a safe amazon_url', async () => {
  const cats = await anon.from('categories').select('slug');
  assert.ifError(cats.error);
  assert.equal(cats.data.length, 6);
  const s = await anon.from('settings').select('amazon_tag,marketplace_domain').single();
  assert.ifError(s.error);
  assert.equal(s.data.marketplace_domain, 'www.amazon.com');
  const pp = await anon.from('public_products').select('slug,asin,amazon_url,top_pick_rank');
  assert.ifError(pp.error);
  assert.ok(pp.data.length >= 8);
  for (const p of pp.data) {
    assert.match(p.amazon_url, /^https:\/\/www\.amazon\.com\/dp\/[A-Z0-9]{10}\?tag=uko-test-20$/);
    assert.ok(p.amazon_url.includes(p.asin));
  }
  const top = await anon.from('public_products').select('slug,top_pick_rank')
    .not('top_pick_rank', 'is', null).order('top_pick_rank').limit(8);
  assert.ifError(top.error);
  assert.ok(top.data.length >= 1);
  assert.equal(top.data[0].top_pick_rank, 1);
});

test('anon sees post_products only for published posts', async () => {
  const { data, error } = await anon.from('post_products').select('post_id, posts!inner(status)');
  assert.ifError(error);
  assert.ok(data.length >= 1);
  for (const r of data) assert.equal(r.posts.status, 'published');
});

test('anon cannot read profiles or any private table', async () => {
  assert.ok(denied(await anon.from('profiles').select('*')));
  for (const t of PRIVATE) assert.ok(denied(await anon.from(t).select('*')), t);
});

test('anon cannot write anything', async () => {
  const cat = (await anon.from('categories').select('id').limit(1)).data[0];
  assert.ok((await anon.from('posts').insert({ slug: 'anon-post', type: 'review', title: 'x', category_id: cat.id })).error);
  assert.ok((await anon.from('categories').insert({ name: 'X', slug: 'x' })).error);
  assert.ok(denied(await anon.from('settings').update({ amazon_tag: 'evil-20' }).eq('id', 1).select()));
  assert.ok(denied(await anon.from('products').delete().eq('slug', 'author-a-product').select()));
  assert.ok((await anon.from('messages').insert({ name: 'x', email: 'x@x.invalid', body: 'hello there' })).error);
  assert.ok((await anon.from('clicks').insert({ product_id: IDS.a })).error);
});

test('SQL-injection-style filter values are treated as plain text', async () => {
  // Supabase's edge firewall may block the classic pattern outright (403); either way no rows leak.
  for (const v of ["' or 1=1 --", "x') or ('a'='a", 'author-a-draft\' or status=\'draft']) {
    const { data, error, status } = await anon.from('posts').select('slug').eq('slug', v);
    assert.ok(error ? status === 403 : data.length === 0, `${v}: ${status}`);
  }
  const ok = await anon.from('posts').select('slug').eq('slug', "x') or ('a'='a");
  assert.ifError(ok.error);
  assert.equal(ok.data.length, 0);
});

test('rate_limit_hit and helper functions are not callable from the browser', async () => {
  for (const c of [anon, A, admin]) {
    assert.ok((await c.rpc('rate_limit_hit', { p_key: 'x', p_max: 1000, p_window_seconds: 60 })).error);
    assert.ok((await c.rpc('is_admin')).error);
  }
});

// ---------- record_click / click_stats ----------
test('record_click counts known slugs for anon and ignores unknown ones', async () => {
  const count = async () => (await admin.from('clicks').select('*', { count: 'exact', head: true })).count;
  const before = await count();
  assert.ifError((await anon.rpc('record_click', { p_product_slug: 'author-a-product', p_post_slug: 'author-a-published-review' })).error);
  assert.ifError((await anon.rpc('record_click', { p_product_slug: 'no-such-product', p_post_slug: null })).error);
  assert.ifError((await anon.rpc('record_click', { p_product_slug: "x'; drop table clicks; --", p_post_slug: 'author-a-draft' })).error);
  assert.equal(await count(), before + 1);
  // A draft post slug is not attached to a click.
  assert.ifError((await anon.rpc('record_click', { p_product_slug: 'author-a-product', p_post_slug: 'author-a-draft' })).error);
  const last = (await admin.from('clicks').select('post_id').order('id', { ascending: false }).limit(1)).data[0];
  assert.equal(last.post_id, null);
});

test('record_click ignores floods of the same product from one network', async () => {
  const count = async () => (await admin.from('clicks').select('*', { count: 'exact', head: true })
    .eq('product_id', 'b0000000-0000-4000-8000-000000000006')).count;
  const before = await count();
  for (let i = 0; i < 9; i++) {
    assert.ifError((await anon.rpc('record_click', { p_product_slug: 'test-bucket-hat', p_post_slug: null })).error);
  }
  const added = (await count()) - before;
  assert.ok(added <= 5, `added ${added}`);
});

test('click_stats works for admin aal2 and clamps p_days', async () => {
  for (const d of [30, 0, -5, 100000]) {
    const { data, error } = await admin.rpc('click_stats', { p_days: d });
    assert.ifError(error);
    assert.ok(Array.isArray(data));
  }
  const { data } = await admin.rpc('click_stats', { p_days: 30 });
  const row = data.find((r) => r.product_slug === 'author-a-product');
  assert.ok(row && Number(row.clicks) >= 1 && row.product_name);
});

test('click_stats is denied to anon, authors, aal1 admin and nobody', async () => {
  for (const [who, c] of [['anon', anon], ['A', A], ['admin1', admin1], ['nobody', nobody]]) {
    assert.ok((await c.rpc('click_stats', { p_days: 30 })).error, who);
  }
});

// ---------- authors ----------
test('A reads own draft but never B\'s draft', async () => {
  assert.equal((await one(A, 'posts', 'author-a-draft')).length, 1);
  assert.equal((await one(A, 'posts', 'author-b-draft')).length, 0);
  assert.equal((await one(B, 'posts', 'author-a-draft')).length, 0);
  assert.equal((await one(A, 'posts', 'author-b-published-guide')).length, 1);
  assert.equal((await one(A, 'posts', 'scheduled-future-post')).length, 0);
});

test('A cannot update or delete B\'s posts', async () => {
  for (const slug of ['author-b-published-guide', 'author-b-draft']) {
    assert.ok(denied(await A.from('posts').update({ title: 'hacked' }).eq('slug', slug).select()));
    assert.ok(denied(await A.from('posts').delete().eq('slug', slug).select()));
    const [p] = await one(admin, 'posts', slug);
    assert.ok(p, `${slug} still exists`);
    assert.notEqual(p.title, 'hacked');
  }
});

test('A cannot update or delete B\'s products', async () => {
  assert.ok(denied(await A.from('products').update({ name: 'hacked' }).eq('slug', 'author-b-product').select()));
  assert.ok(denied(await A.from('products').delete().eq('slug', 'author-b-product').select()));
  const [p] = await one(admin, 'products', 'author-b-product');
  assert.ok(p);
  assert.notEqual(p.name, 'hacked');
});

test('A cannot attach products to B\'s post', async () => {
  const [bPost] = await one(admin, 'posts', 'author-b-draft');
  const [aProd] = await one(A, 'products', 'author-a-product');
  assert.ok((await A.from('post_products').insert({ post_id: bPost.id, product_id: aProd.id, position: 9 })).error);
});

test('A cannot create or move a post into B\'s name', async () => {
  const [cat] = (await A.from('categories').select('id').limit(1)).data;
  assert.ok((await A.from('posts').insert({ slug: 'a-as-b', type: 'review', title: 'x', category_id: cat.id, author_id: IDS.b })).error);
  assert.ok((await A.from('posts').update({ author_id: IDS.b }).eq('slug', 'author-a-draft').select()).error);
  assert.ok((await A.from('products').update({ created_by: IDS.b }).eq('slug', 'author-a-product').select()).error);
  assert.equal((await one(admin, 'posts', 'author-a-draft'))[0].author_id, IDS.a);
});

test('A cannot change own role or top_pick_rank', async () => {
  assert.ok(denied(await A.from('profiles').update({ role: 'admin' }).eq('id', IDS.a).select()));
  assert.equal((await admin.from('profiles').select('role').eq('id', IDS.a).single()).data.role, 'author');
  assert.ok((await A.from('products').update({ top_pick_rank: 1 }).eq('slug', 'author-a-product').select()).error);
  const [cat] = (await A.from('categories').select('id').limit(1)).data;
  assert.ok((await A.from('products').insert({
    slug: 'a-top-pick', name: 'x', brand: 'x', asin: 'B0TEST0099', category_id: cat.id, top_pick_rank: 1,
  })).error);
  assert.equal((await one(admin, 'products', 'author-a-product'))[0].top_pick_rank, null);
});

test('A can read own profile only', async () => {
  const { data } = await A.from('profiles').select('id');
  assert.deepEqual(data.map((r) => r.id), [IDS.a]);
});

test('A cannot read private tables or change settings and categories', async () => {
  for (const t of PRIVATE) assert.ok(denied(await A.from(t).select('*')), t);
  assert.ok(denied(await A.from('settings').update({ amazon_tag: 'evil-20' }).eq('id', 1).select()));
  assert.ok((await A.from('categories').insert({ name: 'Evil', slug: 'evil' })).error);
});

test('A can edit own post and create/delete own product', async () => {
  const upd = await A.from('posts').update({ excerpt: 'Edited by A in test' }).eq('slug', 'author-a-draft').select();
  assert.ifError(upd.error);
  assert.equal(upd.data.length, 1);
  const [cat] = (await A.from('categories').select('id').limit(1)).data;
  const ins = await A.from('products').insert({
    slug: 'a-temp-product', name: 'Temp', brand: 'Test', asin: 'B0TEST0098', category_id: cat.id,
  }).select().single();
  assert.ifError(ins.error);
  assert.equal(ins.data.created_by, IDS.a);
  const del = await A.from('products').delete().eq('id', ins.data.id).select();
  assert.ifError(del.error);
  assert.equal(del.data.length, 1);
});

test('database rejects bad ASIN, slug and tag values', async () => {
  const [cat] = (await A.from('categories').select('id').limit(1)).data;
  assert.ok((await A.from('products').insert({ slug: 'bad-asin', name: 'x', brand: 'x', asin: 'short', category_id: cat.id })).error);
  assert.ok((await A.from('products').insert({ slug: 'Bad Slug!', name: 'x', brand: 'x', asin: 'B0TEST0097', category_id: cat.id })).error);
  assert.ok((await admin.from('settings').update({ marketplace_domain: 'evil.example.com' }).eq('id', 1).select()).error);
  assert.ok((await admin.from('settings').update({ amazon_tag: 'x"><script>' }).eq('id', 1).select()).error);
});

test('marketplace_domain only accepts real Amazon marketplaces', async (t) => {
  t.after(() => admin.from('settings').update({ marketplace_domain: 'www.amazon.com' }).eq('id', 1));
  for (const bad of ['www.amazon.evil', 'www.amazon.evil.com', 'www.amazon.co.uk.evil.com', 'amazon.com']) {
    assert.ok((await admin.from('settings').update({ marketplace_domain: bad }).eq('id', 1).select()).error, bad);
  }
  for (const good of ['www.amazon.co.uk', 'www.amazon.com.au', 'www.amazon.com']) {
    const r = await admin.from('settings').update({ marketplace_domain: good }).eq('id', 1).select();
    assert.ifError(r.error);
    const p = (await anon.from('public_products').select('amazon_url').limit(1)).data[0];
    assert.ok(p.amazon_url.startsWith(`https://${good}/dp/`), good);
  }
});

// ---------- admin ----------
test('admin aal2 reads drafts and private tables and manages top picks', async () => {
  assert.equal((await one(admin, 'posts', 'author-b-draft')).length, 1);
  for (const t of ['clicks', 'subscribers', 'messages']) assert.ifError((await admin.from(t).select('*').limit(1)).error, t);
  const set = await admin.from('products').update({ top_pick_rank: 8 }).eq('slug', 'author-b-product').select();
  assert.ifError(set.error);
  assert.equal(set.data[0].top_pick_rank, 8);
  assert.ifError((await admin.from('products').update({ top_pick_rank: null }).eq('slug', 'author-b-product')).error);
});

test('admin at aal1 gets nothing beyond anon', async () => {
  assert.equal((await one(admin1, 'posts', 'author-b-draft')).length, 0);
  for (const t of PRIVATE) assert.ok(denied(await admin1.from(t).select('*')), t);
  assert.ok(denied(await admin1.from('settings').update({ amazon_tag: 'evil-20' }).eq('id', 1).select()));
  assert.ok(denied(await admin1.from('profiles').select('*').neq('id', IDS.admin)));
});

test('signed-in user without a profile gets nothing beyond anon, even at aal2', async () => {
  assert.equal((await one(nobody, 'posts', 'author-a-draft')).length, 0);
  for (const t of PRIVATE) assert.ok(denied(await nobody.from(t).select('*')), t);
  const [cat] = (await nobody.from('categories').select('id').limit(1)).data;
  assert.ok((await nobody.from('posts').insert({ slug: 'nobody-post', type: 'review', title: 'x', category_id: cat.id })).error);
  assert.ok((await nobody.from('products').insert({ slug: 'nobody-prod', name: 'x', brand: 'x', asin: 'B0TEST0096', category_id: cat.id })).error);
  assert.ok((await nobody.from('profiles').insert({ id: IDS.nobody, display_name: 'me', role: 'admin' })).error);
});
