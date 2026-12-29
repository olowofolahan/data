// Storage bucket `images`: type/size limits and folder ownership.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { anonClient, signIn, IDS, URL } from './helpers.mjs';

let anon, A, B, admin1, nobody;
// 1x1 PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const up = (c, path, body = PNG, contentType = 'image/png') =>
  c.storage.from('images').upload(path, body, { contentType, upsert: false });

before(async () => {
  anon = anonClient();
  A = await signIn('a');
  B = await signIn('b');
  admin1 = await signIn('admin', { mfa: false });
  nobody = await signIn('nobody');
});

test('author uploads an image to own folder; it is publicly readable; owner can delete it', async () => {
  const path = `${IDS.a}/${randomUUID()}.png`;
  assert.ifError((await up(A, path)).error);
  const res = await fetch(`${URL}/storage/v1/object/public/images/${path}`);
  assert.equal(res.status, 200);
  // B cannot delete or overwrite A's file
  await B.storage.from('images').remove([path]);
  assert.equal((await fetch(`${URL}/storage/v1/object/public/images/${path}`)).status, 200);
  assert.ok((await B.storage.from('images').update(path, PNG, { contentType: 'image/png' })).error);
  const del = await A.storage.from('images').remove([path]);
  assert.ifError(del.error);
  assert.equal(del.data.length, 1);
});

test('author cannot upload into another user\'s folder', async () => {
  assert.ok((await up(A, `${IDS.b}/${randomUUID()}.png`)).error);
});

test('wrong type, bad name and oversize uploads are rejected', async () => {
  assert.ok((await up(A, `${IDS.a}/${randomUUID()}.png`, Buffer.from('<svg/>'), 'image/svg+xml')).error, 'svg');
  assert.ok((await up(A, `${IDS.a}/${randomUUID()}.html`, Buffer.from('<p>x</p>'), 'text/html')).error, 'html');
  assert.ok((await up(A, `${IDS.a}/not-a-uuid.png`)).error, 'name');
  const big = Buffer.alloc(2 * 1024 * 1024 + 1, 1);
  assert.ok((await up(A, `${IDS.a}/${randomUUID()}.jpg`, big, 'image/jpeg')).error, 'size');
});

test('anon, aal1 admin and profile-less users cannot upload', async () => {
  assert.ok((await up(anon, `${IDS.a}/${randomUUID()}.png`)).error, 'anon');
  assert.ok((await up(admin1, `${IDS.admin}/${randomUUID()}.png`)).error, 'aal1');
  assert.ok((await up(nobody, `${IDS.nobody}/${randomUUID()}.png`)).error, 'nobody');
});

test('anon cannot list bucket contents, owner can', async () => {
  const path = `${IDS.a}/${randomUUID()}.png`;
  assert.ifError((await up(A, path)).error);
  assert.equal(((await anon.storage.from('images').list(IDS.a)).data ?? []).length, 0);
  assert.ok(((await A.storage.from('images').list(IDS.a)).data ?? []).length >= 1);
  assert.ifError((await A.storage.from('images').remove([path])).error);
});
