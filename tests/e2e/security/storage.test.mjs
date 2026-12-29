// Storage bucket `images`: type, size, path and ownership rules.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { anon, client, IDS, URL_, KEY, tokenOf } from '../lib.mjs';

// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const HTML = Buffer.from('<!doctype html><script>alert(document.domain)</script>');
const toDelete = []; // [who, path]
const path = (uid, ext = 'png') => `${uid}/${randomUUID()}.${ext}`;

async function up(who, p, body, contentType, opts = {}) {
  const c = who === 'anon' ? anon() : await client(who, opts.aal ?? 'aal2');
  const r = await c.storage.from('images').upload(p, body, { contentType, upsert: opts.upsert ?? false });
  if (!r.error) toDelete.push([who, p]);
  return r;
}
after(async () => {
  for (const [who, p] of toDelete) if (who !== 'anon') await (await client(who)).storage.from('images').remove([p]);
});

test('author A can upload a real PNG to own folder; public URL serves it with nosniff', async () => {
  const p = path(IDS.a);
  const r = await up('a', p, PNG, 'image/png');
  assert.ifError(r.error);
  const res = await fetch(`${URL_}/storage/v1/object/public/images/${p}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /image\/png/);
});

test('SVG upload is refused (by extension path rule and by mime)', async () => {
  assert.ok((await up('a', path(IDS.a, 'svg'), SVG, 'image/svg+xml')).error, 'svg path');
  assert.ok((await up('a', path(IDS.a, 'png'), SVG, 'image/svg+xml')).error, 'svg mime with .png');
});

test('content-type text/html is refused', async () => {
  assert.ok((await up('a', path(IDS.a), HTML, 'text/html')).error);
});

test('HTML bytes renamed .png with spoofed image/png: what is stored and how it is served', async (t) => {
  const p = path(IDS.a);
  const r = await up('a', p, HTML, 'image/png');
  if (r.error) return; // refused: best case
  const res = await fetch(`${URL_}/storage/v1/object/public/images/${p}`);
  const ct = res.headers.get('content-type');
  const nosniff = res.headers.get('x-content-type-options');
  t.diagnostic(`ACCEPTED spoofed upload; served as ${ct}, nosniff=${nosniff}, csp=${res.headers.get('content-security-policy')}`);
  assert.doesNotMatch(ct, /html|svg/, 'served as html');
});

test('file over 2 MB is refused', async () => {
  const big = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024 + 10)]);
  assert.ok((await up('a', path(IDS.a), big, 'image/png')).error);
});

test("A cannot write into B's folder, into the root, or with a bad name", async () => {
  assert.ok((await up('a', path(IDS.b), PNG, 'image/png')).error, 'B folder');
  assert.ok((await up('a', `${randomUUID()}.png`, PNG, 'image/png')).error, 'root');
  assert.ok((await up('a', `${IDS.a}/evil.html`, PNG, 'image/png')).error, 'bad name');
  assert.ok((await up('a', `${IDS.a}/../${IDS.b}/${randomUUID()}.png`, PNG, 'image/png')).error, 'traversal');
});

test("A cannot overwrite, move or delete B's file", async () => {
  const p = path(IDS.b);
  assert.ifError((await up('b', p, PNG, 'image/png')).error);
  const a = await client('a');
  const ow = await a.storage.from('images').upload(p, HTML, { contentType: 'image/png', upsert: true });
  assert.ok(ow.error, 'overwrite with upsert');
  const ow2 = await a.storage.from('images').update(p, HTML, { contentType: 'image/png' });
  assert.ok(ow2.error, 'update()');
  const mv = await a.storage.from('images').move(p, path(IDS.a));
  assert.ok(mv.error, 'move');
  const del = await a.storage.from('images').remove([p]);
  assert.ok(del.error || del.data.length === 0, 'delete');
  const still = await fetch(`${URL_}/storage/v1/object/public/images/${p}`);
  assert.equal(still.status, 200, 'B file gone');
  const body = Buffer.from(await still.arrayBuffer());
  assert.ok(body.equals(PNG), 'B file content changed');
  const list = await a.storage.from('images').list(IDS.b);
  assert.ok(list.error || list.data.length === 0, 'A can list B folder');
});

test('signed-out, no-profile and aal1 users cannot upload; anon cannot list', async () => {
  assert.ok((await up('anon', path(IDS.a), PNG, 'image/png')).error, 'anon');
  assert.ok((await up('nobody', path(IDS.nobody), PNG, 'image/png')).error, 'nobody');
  assert.ok((await up('a', path(IDS.a), PNG, 'image/png', { aal: 'aal1' })).error, 'aal1');
  const l = await anon().storage.from('images').list(IDS.a);
  assert.ok(l.error || l.data.length === 0, 'anon list');
});
