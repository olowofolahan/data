// RLS, grants, RPCs, mass assignment and PostgREST tricks against the dev project.
// Run: npm run security   (from tests/e2e)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { anon, client, tokenOf, rest, IDS, denied } from '../lib.mjs';

const ALL = ['profiles', 'settings', 'categories', 'products', 'posts', 'post_products', 'clicks', 'subscribers', 'messages', 'rate_limits', 'public_products'];
const SECRET = ['profiles', 'clicks', 'subscribers', 'messages', 'rate_limits'];
let ids = {};
let tok = {};
const created = []; // [who, table, id] to delete afterwards

before(async () => {
  // Look up seeded row ids as admin (read only).
  const ad = await client('admin');
  const { data: posts } = await ad.from('posts').select('id,slug,author_id');
  const { data: products } = await ad.from('products').select('id,slug,created_by');
  const { data: cats } = await ad.from('categories').select('id').limit(1);
  const p = (s) => posts.find((x) => x.slug === s)?.id;
  const pr = (s) => products.find((x) => x.slug === s)?.id;
  ids = {
    aDraft: p('author-a-draft'), bDraft: p('author-b-draft'), bPub: p('author-b-published-guide'), aPub: p('author-a-published-review'),
    future: p('scheduled-future-post'), aProd: pr('author-a-product'), bProd: pr('author-b-product'), cat: cats[0].id,
  };
  for (const k of Object.keys(ids)) assert.ok(ids[k], `seed row missing: ${k}`);
  for (const who of ['admin', 'a', 'b', 'nobody']) tok[who] = await tokenOf(await client(who));
  tok.aAal1 = await tokenOf(await client('a', 'aal1'));
  tok.adminAal1 = await tokenOf(await client('admin', 'aal1'));
});

after(async () => {
  for (const [who, table, id] of created.reverse()) await (await client(who)).from(table).delete().eq('id', id);
});

// ---------- signed-out visitor ----------
test('anon: secret tables are refused (REST)', async () => {
  for (const t of SECRET) {
    const r = await rest(`/rest/v1/${t}?select=*`);
    assert.ok(r.status === 401 || (r.status === 200 && r.json.length === 0), `${t}: ${r.status} ${r.text.slice(0, 80)}`);
  }
});

test('anon: only live published posts; no drafts, no future posts, also via or= filters', async () => {
  const r = await rest('/rest/v1/posts?select=slug,status,published_at');
  assert.equal(r.status, 200);
  assert.ok(r.json.every((p) => p.status === 'published' && Date.parse(p.published_at) <= Date.now()));
  for (const q of ['or=(status.eq.draft,status.eq.published)', `id=eq.${ids.bDraft}`, `or=(id.eq.${ids.future},id.eq.${ids.bDraft})`, 'status=neq.published', 'published_at=gt.now()']) {
    const x = await rest(`/rest/v1/posts?select=slug,status&${q}`);
    assert.ok(x.status >= 400 || x.json.every((p) => p.status === 'published' && p.slug !== 'scheduled-future-post'), `${q}: ${x.text}`);
  }
});

test('anon: embedded relations do not leak profiles, drafts or clicks', async () => {
  for (const q of ['/rest/v1/posts?select=*,profiles(*)', '/rest/v1/products?select=*,profiles(*)', '/rest/v1/products?select=*,clicks(*)',
    '/rest/v1/post_products?select=*,posts(*)', '/rest/v1/categories?select=*,posts(*)', '/rest/v1/products?select=*,post_products(*,posts(slug,status))']) {
    const r = await rest(q);
    const body = r.text;
    assert.ok(!/author-[ab]-draft|"role"|Test Author|"display_name"/.test(body), `${q} leaked: ${body.slice(0, 200)}`);
    if (r.status === 200 && q.includes('clicks')) assert.ok(r.json.every((p) => (p.clicks ?? []).length === 0), 'clicks leaked');
  }
  // post_products rows for the draft must be invisible even with !inner
  const r = await rest(`/rest/v1/post_products?select=post_id,posts!inner(status)&post_id=eq.${ids.bDraft}`);
  assert.ok(r.status >= 400 || r.json.length === 0, r.text);
});

test('anon: every write on every table is refused', async () => {
  for (const t of ALL) {
    const ins = await rest(`/rest/v1/${t}`, { method: 'POST', body: { id: 999 }, headers: { Prefer: 'return=representation' } });
    assert.ok(ins.status >= 400, `insert ${t}: ${ins.status}`);
    const up = await rest(`/rest/v1/${t}?id=not.is.null`, { method: 'PATCH', body: { id: null }, headers: { Prefer: 'return=representation' } });
    assert.ok(up.status >= 400 || up.json?.length === 0, `update ${t}: ${up.status} ${up.text.slice(0, 80)}`);
    const del = await rest(`/rest/v1/${t}?id=not.is.null`, { method: 'DELETE', headers: { Prefer: 'return=representation' } });
    assert.ok(del.status >= 400 || del.json?.length === 0, `delete ${t}: ${del.status}`);
  }
});

test('anon: RPCs: click_stats and rate_limit_hit refused, record_click works and ignores unknown slugs', async () => {
  assert.ok((await rest('/rest/v1/rpc/click_stats', { method: 'POST', body: { p_days: 30 } })).status >= 400);
  assert.ok((await rest('/rest/v1/rpc/rate_limit_hit', { method: 'POST', body: { p_key: 'x', p_max: 1, p_window_seconds: 60 } })).status >= 400);
  assert.ok((await rest('/rest/v1/rpc/is_admin', { method: 'POST', body: {} })).status >= 400);
  assert.equal((await rest('/rest/v1/rpc/record_click', { method: 'POST', body: { p_product_slug: 'no-such-product', p_post_slug: null } })).status, 204);
  const sqli = await rest('/rest/v1/rpc/record_click', { method: 'POST', body: { p_product_slug: "x' or '1'='1", p_post_slug: "'; drop table posts; --" } });
  assert.equal(sqli.status, 204);
  assert.equal((await rest('/rest/v1/posts?select=id&limit=1')).status, 200, 'posts still there');
  // record_click with a draft post slug must not attach the draft
  assert.equal((await rest('/rest/v1/rpc/record_click', { method: 'POST', body: { p_product_slug: 'author-b-product', p_post_slug: 'author-b-draft' } })).status, 204);
});

test('anon: private schema is not exposed; graphql is off', async () => {
  assert.equal((await rest('/rest/v1/rpc/is_admin', { method: 'POST', body: {}, headers: { 'Content-Profile': 'private' } })).status, 406);
  assert.ok(/not enabled|errors/.test((await rest('/graphql/v1', { method: 'POST', body: { query: '{__typename}' } })).text));
});

test('PostgREST filter injection is parameterised (no SQL injection)', async () => {
  for (const q of ["slug=eq.' or 1=1--", 'slug=like.*', "or=(slug.eq.x,status.eq.draft)", 'select=*,body_md::text', "order=published_at;drop table posts"]) {
    const r = await rest(`/rest/v1/posts?${q}`);
    assert.ok(r.status >= 400 || r.json.every((p) => !p.status || p.status === 'published'), `${q}: ${r.status}`);
  }
});

// ---------- no-profile user (signed in, aal2, but not staff) ----------
test('nobody (no profile): reads like anon, writes nothing', async () => {
  const c = await client('nobody');
  for (const t of SECRET) { const r = await c.from(t).select('*'); assert.ok(denied(r), `${t} ${JSON.stringify(r.data)}`); }
  const p = await c.from('posts').select('slug,status'); assert.ok(p.data.every((x) => x.status === 'published'));
  assert.ok(denied(await c.from('posts').insert({ slug: 'e2e-nobody', type: 'review', title: 'x', category_id: ids.cat }).select()));
  assert.ok(denied(await c.from('products').insert({ slug: 'e2e-nobody', name: 'x', asin: 'B0E2E00001', category_id: ids.cat }).select()));
  assert.ok(denied(await c.from('profiles').insert({ id: IDS.nobody, display_name: 'x', role: 'admin' }).select()), 'self-promotion');
  assert.ok(denied(await c.from('posts').update({ title: 'x' }).eq('id', ids.aPub).select()));
  assert.ok((await c.rpc('click_stats', { p_days: 30 })).error);
});

// ---------- aal1 (password only) ----------
test('author A at aal1: no staff access (drafts hidden, writes refused)', async () => {
  const r = await rest(`/rest/v1/posts?select=slug&id=eq.${ids.aDraft}`, { token: tok.aAal1 });
  assert.equal(r.json.length, 0, 'own draft visible at aal1');
  const u = await rest(`/rest/v1/posts?id=eq.${ids.aPub}`, { method: 'PATCH', token: tok.aAal1, body: { title: 'aal1 edit' }, headers: { Prefer: 'return=representation' } });
  assert.ok(u.status >= 400 || u.json.length === 0, u.text);
  const i = await rest('/rest/v1/products', { method: 'POST', token: tok.aAal1, body: { slug: 'e2e-aal1', name: 'x', asin: 'B0E2E00002', category_id: ids.cat }, headers: { Prefer: 'return=representation' } });
  assert.ok(i.status >= 400, i.text);
});

test('admin at aal1: no admin access', async () => {
  for (const t of ['subscribers', 'messages', 'clicks']) {
    const r = await rest(`/rest/v1/${t}?select=*`, { token: tok.adminAal1 });
    assert.ok(r.status >= 400 || r.json.length === 0, `${t}: ${r.text.slice(0, 80)}`);
  }
  const s = await rest('/rest/v1/settings?id=eq.1', { method: 'PATCH', token: tok.adminAal1, body: { amazon_tag: 'evil-20' }, headers: { Prefer: 'return=representation' } });
  assert.ok(s.status >= 400 || s.json.length === 0, s.text);
  assert.ok((await rest('/rest/v1/rpc/click_stats', { method: 'POST', token: tok.adminAal1, body: { p_days: 30 } })).status >= 400);
});

// ---------- author A vs author B (aal2) ----------
for (const [me, other] of [['a', 'b'], ['b', 'a']]) {
  test(`author ${me.toUpperCase()} cannot see ${other.toUpperCase()}'s draft (id, slug, or=, embed)`, async () => {
    const c = await client(me);
    const draft = other === 'b' ? ids.bDraft : ids.aDraft;
    const slug = `author-${other}-draft`;
    assert.equal((await c.from('posts').select('id').eq('id', draft)).data.length, 0);
    assert.equal((await c.from('posts').select('id').eq('slug', slug)).data.length, 0);
    assert.equal((await c.from('posts').select('id').or(`slug.eq.${slug},status.eq.draft`)).data.filter((p) => p.id === draft).length, 0);
    assert.equal((await c.from('post_products').select('post_id').eq('post_id', draft)).data.length, 0);
    const mine = other === 'b' ? ids.aDraft : ids.bDraft;
    assert.equal((await c.from('posts').select('id').eq('id', mine)).data.length, 1, 'own draft should be visible');
  });

  test(`author ${me.toUpperCase()} cannot change or delete ${other.toUpperCase()}'s posts, products or links`, async () => {
    const c = await client(me);
    const pub = other === 'b' ? ids.bPub : ids.aPub;
    const draft = other === 'b' ? ids.bDraft : ids.aDraft;
    const prod = other === 'b' ? ids.bProd : ids.aProd;
    for (const id of [pub, draft]) {
      assert.ok(denied(await c.from('posts').update({ title: 'hacked' }).eq('id', id).select()), 'update post');
      assert.ok(denied(await c.from('posts').delete().eq('id', id).select()), 'delete post');
      assert.ok(denied(await c.from('post_products').insert({ post_id: id, product_id: prod }).select()), 'link into other post');
      assert.ok(denied(await c.from('post_products').delete().eq('post_id', id).select()), 'unlink other post');
    }
    assert.ok(denied(await c.from('products').update({ name: 'hacked' }).eq('id', prod).select()), 'update product');
    assert.ok(denied(await c.from('products').delete().eq('id', prod).select()), 'delete product');
    // upsert over the other author's row
    const ups = await rest('/rest/v1/posts?on_conflict=id', { method: 'POST', token: tok[me], body: { id: pub, slug: 'hacked', type: 'review', title: 'hacked', category_id: ids.cat, author_id: me === 'a' ? IDS.a : IDS.b }, headers: { Prefer: 'resolution=merge-duplicates,return=representation' } });
    assert.ok(ups.status >= 400, `upsert: ${ups.status} ${ups.text.slice(0, 100)}`);
  });
}

test('mass assignment: author cannot set author_id, created_by, top_pick_rank, role, or another author', async () => {
  const c = await client('a');
  // insert as B
  assert.ok(denied(await c.from('posts').insert({ slug: 'e2e-mass-1', type: 'review', title: 'e2e', category_id: ids.cat, author_id: IDS.b }).select()), 'post author_id=B');
  assert.ok(denied(await c.from('products').insert({ slug: 'e2e-mass-1', name: 'e2e', asin: 'B0E2E00003', category_id: ids.cat, created_by: IDS.b }).select()), 'product created_by=B');
  assert.ok(denied(await c.from('products').insert({ slug: 'e2e-mass-2', name: 'e2e', asin: 'B0E2E00004', category_id: ids.cat, top_pick_rank: 1 }).select()), 'top_pick_rank');
  // own rows: create, then try to give them away / promote
  const post = await c.from('posts').insert({ slug: 'e2e-mass-own', type: 'review', title: 'e2e own', category_id: ids.cat }).select('id,author_id').single();
  assert.ifError(post.error); created.push(['a', 'posts', post.data.id]);
  assert.equal(post.data.author_id, IDS.a, 'default author_id');
  assert.ok((await c.from('posts').update({ author_id: IDS.b }).eq('id', post.data.id).select()).error, 'give post to B');
  const prod = await c.from('products').insert({ slug: 'e2e-mass-own', name: 'e2e own', asin: 'B0E2E00005', category_id: ids.cat }).select('id').single();
  assert.ifError(prod.error); created.push(['a', 'products', prod.data.id]);
  assert.ok((await c.from('products').update({ created_by: IDS.b }).eq('id', prod.data.id).select()).error, 'give product to B');
  assert.ok((await c.from('products').update({ top_pick_rank: 1 }).eq('id', prod.data.id).select()).error, 'top pick');
  // profile role
  assert.ok(denied(await c.from('profiles').update({ role: 'admin' }).eq('id', IDS.a).select()), 'role=admin');
  assert.ok(denied(await c.from('profiles').insert({ id: IDS.nobody, display_name: 'x', role: 'admin' }).select()), 'make nobody admin');
  const prof = await c.from('profiles').select('id,role');
  assert.deepEqual(prof.data.map((p) => p.id), [IDS.a], 'author sees only own profile');
});

test('author: admin-only data and RPCs refused', async () => {
  const c = await client('a');
  for (const t of ['clicks', 'subscribers', 'messages', 'rate_limits']) assert.ok(denied(await c.from(t).select('*')), t);
  assert.ok(denied(await c.from('settings').update({ amazon_tag: 'evil-20' }).eq('id', 1).select()), 'settings');
  assert.ok(denied(await c.from('categories').insert({ name: 'e2e', slug: 'e2e-cat' }).select()), 'categories');
  assert.ok(denied(await c.from('categories').update({ name: 'x' }).eq('id', ids.cat).select()), 'categories update');
  assert.ok(denied(await c.from('messages').update({ handled: true }).not('id', 'is', null).select()), 'messages');
  assert.ok((await c.rpc('click_stats', { p_days: 30 })).error, 'click_stats');
  assert.ok((await c.rpc('rate_limit_hit', { p_key: 'x', p_max: 1, p_window_seconds: 60 })).error, 'rate_limit_hit');
});

test('admin (aal2): can read admin data and click_stats; settings tag injection is rejected by the database', async () => {
  const c = await client('admin');
  assert.ifError((await c.from('subscribers').select('id')).error);
  assert.ifError((await c.from('messages').select('id')).error);
  assert.ifError((await c.rpc('click_stats', { p_days: 30 })).error);
  // amazon_url is always an amazon host with a safe tag
  const { data } = await c.from('public_products').select('amazon_url');
  for (const p of data) assert.match(p.amazon_url, /^https:\/\/www\.amazon\.[a-z.]+\/dp\/[A-Z0-9]{10}(\?tag=[A-Za-z0-9-]+)?$/);
});

test('settings: tag and marketplace host injection rejected by the database (restored afterwards)', async () => {
  const c = await client('admin');
  const { data: orig } = await c.from('settings').select('amazon_tag,marketplace_domain').eq('id', 1).single();
  const accepted = [];
  try {
    for (const bad of [{ amazon_tag: 'x&evil=1' }, { amazon_tag: 'x"><script>' }, { marketplace_domain: 'evil.com' },
      { marketplace_domain: 'www.amazon.com.evil.com/' }, { marketplace_domain: 'www.amazon.evil' }, { marketplace_domain: 'www.amazon.evil.com' }]) {
      const r = await c.from('settings').update(bad).eq('id', 1).select();
      if (!r.error) accepted.push(bad);
    }
  } finally {
    await c.from('settings').update(orig).eq('id', 1);
  }
  assert.deepEqual(accepted, [], `accepted: ${JSON.stringify(accepted)}`);
});

test('products: ASIN and image_url checks reject injection', async () => {
  const c = await client('a');
  for (const bad of [{ asin: 'B0E2E/../x' }, { asin: 'b0e2e00006' }, { image_url: 'javascript:alert(1)' }, { image_url: 'http://evil.example/x.png' }, { image_path: '../../etc/passwd' }]) {
    const r = await c.from('products').insert({ slug: 'e2e-bad-input', name: 'e2e', asin: 'B0E2E00006', category_id: ids.cat, ...bad }).select();
    if (!r.error) created.push(['a', 'products', r.data[0].id]);
    assert.ok(r.error, `accepted ${JSON.stringify(bad)}`);
  }
  const p = await c.from('posts').insert({ slug: 'e2e-bad-hero', type: 'review', title: 'x', category_id: ids.cat, hero_image_url: 'javascript:alert(1)' }).select();
  if (!p.error) created.push(['a', 'posts', p.data[0].id]);
  assert.ok(p.error, 'hero javascript: accepted');
});

test('record_click flood limit: at most 5 counted per product per minute per network', async () => {
  const ad = await client('admin');
  const { data: prod } = await ad.from('products').select('id').eq('slug', 'author-a-product').single();
  const count = async () => (await ad.from('clicks').select('id', { count: 'exact', head: true }).eq('product_id', prod.id)).count;
  const before = await count();
  const st = [];
  for (let i = 0; i < 12; i++) st.push((await rest('/rest/v1/rpc/record_click', { method: 'POST', body: { p_product_slug: 'author-a-product', p_post_slug: null } })).status);
  const added = (await count()) - before;
  assert.ok(st.every((x) => x === 204), `statuses ${st}`);
  assert.ok(added <= 5, `12 calls added ${added} clicks`);
});
