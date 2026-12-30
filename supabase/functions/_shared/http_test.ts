// Run: deno test supabase/functions/_shared/http_test.ts
import { assertEquals } from 'jsr:@std/assert@1.0.19';
import { email, ipBucket, text, token } from './http.ts';

Deno.test('ipBucket groups IPv4 by /24 and IPv6 by /64', () => {
  assertEquals(ipBucket('160.79.106.85'), '160.79.106.0/24');
  assertEquals(ipBucket('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2::/64');
  assertEquals(ipBucket('unknown'), 'unknown');
});

Deno.test('validators reject wrong types, control characters and bad formats', () => {
  assertEquals(text({ $ne: 1 }, 1, 10), null);
  assertEquals(text('a\u0000b', 1, 10), null);
  assertEquals(text('two\nlines', 1, 20), null);
  assertEquals(text('two\nlines', 1, 20, true), 'two\nlines');
  assertEquals(email('a@b.co'), 'a@b.co');
  assertEquals(email('a@b'), null);
  assertEquals(email('<x>@y.com'), null);
  assertEquals(token('A'.repeat(43)), 'A'.repeat(43));
  assertEquals(token("' or 1=1 --"), null);
});
