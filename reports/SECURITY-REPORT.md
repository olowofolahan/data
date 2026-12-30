# uko security report

- **Retest date:** 2026-12-30 (first run: 2026-12-29).
- **Tester:** security and testing agent.
- **Target:** dev Supabase project `rpvxedvvqsmebphyjcsr`, repo at commit `d5d1de4` (Stage 4 fixes), and the site built with `USE_SAMPLE_DATA=1` and served by `astro preview` on `localhost:4321`.
- **Rerun:** `cd tests/e2e && npm install && npm test` (or `npm run security` for the Supabase tests only). The full output of the last run is in `reports/test-run-output.txt` and the browser results are in `reports/e2e-results.json`.

## What changed since the first run

- **Edge Function secrets are now set.** `ALLOWED_ORIGINS` accepts `http://localhost:4321` and the test Turnstile secret is in place, so the function tests ran for the first time and all pass.
- **The Auth dashboard settings are still not changed.** Sign-up is still open and Auth CAPTCHA is still off.
- **Remaining limits:**
  - public pages are still tested with sample data only (container DNS limit), so they are not tested live;
  - HTTPS can't be tested until the site is deployed;
  - the backup workflow and a real restore were not run.
- **Back-end suite** (`supabase/tests`, `npm test`): 43 tests, 32 pass, 0 fail, 11 skipped. That run happened before the function secrets were set.

## Checklist

| # | Item | Result | Evidence (test or command, and what was observed) |
|---|---|---|---|
| 1a | RLS is on and forced for every table; the view runs as the caller | PASS | Read-only SQL: all 10 public tables `rls=true force=true`; `public_products` is `security_invoker` (recreated in migration 000006, still `security_invoker`). |
| 1b | Signed-out visitor | PASS | `rls.test.mjs` "anon: …" tests 1–7 all `ok`. Secret tables (`profiles`, `clicks`, `subscribers`, `messages`, `rate_limits`) return `401 42501`. Only live published posts are returned, also with `or=`, `id=eq.<draft>`, `neq` and `gt.now()` filters. Embedded relations leak nothing, every write to all 11 relations is refused, admin RPCs are refused, the `private` schema returns `406`, and GraphQL is off. |
| 1c | User A vs user B | PASS | "author A/B cannot see …'s draft" and "cannot change or delete …", run both ways (A→B and B→A), all `ok`. In the browser, A opening B's draft gets "Not found", and saving B's product leaves it unchanged (checked as admin). |
| 1d | No-profile user, and aal1 sessions | PASS | "nobody (no profile)", "author A at aal1" and "admin at aal1" all `ok`. |
| 1e | Mass assignment | PASS | "mass assignment…" `ok`: `author_id`, `created_by`, `top_pick_rank` and `role` can't be changed by authors. |
| 1f | Storage ownership | PASS | `storage.test.mjs`: A can't write into B's folder, overwrite, move, delete or list B's files; visitors, `nobody` and aal1 sessions can't upload. All `ok`. |
| 2a | Only the publishable key in the browser and build | PASS | grep of `.cloudflare/output` finds only `sb_publishable_6dXB…` (plus supabase-js doc comments that mention `service_role`). |
| 2b | No secret keys in code or git history | PASS | gitleaks (built from source) `git --redact` over **12 commits** found 4 hits, all the publishable key: `.env.example:4`, `supabase/tests/helpers.mjs:7`, `tests/e2e/lib.mjs:12`, `tests/e2e/browser/run.mjs:340`. `supabase/.env.test` is git-ignored and was never committed. |
| 3a | SQL injection | PASS | "PostgREST filter injection is parameterised" `ok`; `record_click` with SQL payloads returns 204 and tables are intact. |
| 3b | XSS (markdown, names, alt text, JSON-LD, CSV) | PASS | `xss-unit.test.mjs` 5/5: the 20 markdown payloads are stripped; JSON-LD escaping holds; CSV now prefixes leading spaces and control characters before `=+-@` (new test). Admin pages with `<img onerror>` records never ran the payload. The CSP has no `unsafe-inline`. |
| 3c | Database checks on input | PASS | ASIN, image URL and path checks `ok`. **The marketplace allowlist now refuses `www.amazon.evil` and `www.amazon.evil.com`** ("settings: tag and marketplace host injection" `ok`; live constraint `CHECK (private.is_amazon_marketplace(...))`). |
| 3d | Edge Function validation on the server | PASS | `functions-auth.test.mjs` tests 3–5 `ok`: GET → 405, `text/plain` → 415, 20 KB → 413, bad JSON and arrays → 400. Empty or CR/LF names, bad emails, short or long messages, non-string names, and subscribe without consent → `400 validation`. 6 bad tokens on confirm and unsubscribe → `400 invalid_token`. |
| 3e | Forged requests | PASS | Test 1 `ok`, plus a direct probe of every function with: `https://evil.example`, `null`, an empty Origin, no Origin header, `http://localhost:4321.evil.example` and `https://uko.pages.dev`. All return `403 origin` with no `Access-Control-Allow-Origin`. `http://localhost:4321` is accepted and echoed (test 2 `ok`). Staff writes use bearer tokens only: no auth cookies, and every `/rest/v1` call carries `Authorization`. |
| 4a | Permissions enforced on the server | PASS | Rows 1b–1f. Author A on admin-only screens sees no data and every save is refused (browser, both widths). |
| 4b | Staff use two-step sign-in | PASS | RLS requires `aal2`; every aal1 session is refused; the browser login goes password → TOTP for admin and author A at both widths. |
| 5a | Login: Turnstile and rate limits | FAIL | "password sign-in without a CAPTCHA token" → still **ACCEPTED**. The page sends a token, but Supabase Auth doesn't check it (dashboard setting not changed yet). |
| 5b | Public sign-up closed | FAIL | `signUp('e2e-signup-…@test.uko.invalid')` → `over_email_send_rate_limit`. Supabase got as far as trying to send the confirmation email, so **sign-up is open**. No account was created (`auth.users` still holds 4 users, no `e2e%`). |
| 5c | Public forms: honeypot, rate limit, Turnstile | PASS | Test 6 `ok`: an empty Turnstile token gets `403 captcha`. Test 7 `ok`: the honeypot pretends success; statuses were `200,200,200,429,429,429,429` (the hourly quota of 5 also counted calls from earlier runs). Live browser submits: contact `200 "Thanks, your message has been sent."` and subscribe `200` (in the 375 retest before the final run). In the final run they got 429 because test 7 had used the quota, so they show as NOT TESTED in `e2e-results.json`. Confirm and unsubscribe with a bad token show "This link is not valid any more" live. |
| 5d | Upload type and size limits | PASS | Bucket: SVG, `text/html` and files over 2 MB are refused. **Admin UI: HTML bytes named `.png` are now refused** ("upload, replace and delete images as author A…" PASS at both widths: "Use a JPEG, PNG or WebP image", nothing stored). Residual: a direct API upload of HTML as `image/png` is still stored (finding 4). |
| 6a | Security headers and CSP | PASS | `headers.sh` on 15 routes: all PASS. The browser test found 0 CSP violations, 0 axe violations and 0 horizontal scroll on 25 audited pages × 2 widths. |
| 6b | HTTPS | NOT TESTED | Can only be tested once the site is deployed. HSTS is already sent. |
| 6c | Open redirect | PASS | No redirect endpoint. Every Amazon button href matches `^https://www\.amazon\.[a-z.]+/dp/…\?tag=…$`, and the host is now allowlisted in the database. |
| 7 | Payments via a provider; no card storage | PASS (N/A) | There is no payment feature, and grep finds no card fields. |
| 8a | Collect only what is needed | PASS | Unchanged. The new click limiter stores only salted SHA-256 network keys in `rate_limits`; the salt is in `private.app_salt`, readable by `postgres` only. |
| 8b | Draft privacy notice marked for review | PASS | `/privacy` banner "Draft: needs review by a qualified professional before launch." |
| 9a | Dependencies checked | PASS | `npm audit`: 0 vulnerabilities in the root, `supabase/tests` and `tests/e2e`. Functions now pin `npm:@supabase/supabase-js@2.121.0` (redeployed, versions 2–3). The workflow pins `actions/upload-artifact@ea165f8…` (v4.6.2). |
| 9b | Supabase security advisor run; serious findings fixed | PASS | `get_advisors security` (2026-12-30): no ERROR. WARN: `record_click` SECURITY DEFINER for anon and authenticated (intended); leaked password protection off. INFO: `rate_limits` has no policy (intended). Performance: 2 INFO "unused index". |
| 10a | Backup plan and restore steps written down | PASS | `docs/BACKUP.md` and `backup.yml` reviewed (unchanged apart from the pinned action). |
| 10b | Backup and restore actually run | NOT TESTED | No GitHub Actions secrets and no second project here. |

Totals: 25 PASS, 2 FAIL and 2 NOT TESTED, over 29 rows. In the first run this was 23 PASS, 2 FAIL and 4 NOT TESTED.

## Findings: retest status

| # | Sev | Finding | Status on 2026-12-30 | Evidence | Fix owner |
|---|---|---|---|---|---|
| 1 | Medium | Supabase Auth doesn't check the Turnstile token on login | **Still failing** | sign-in with no `captchaToken` → ACCEPTED. The README now lists the dashboard step, but it hasn't been done. | back-end / owner (dashboard: Auth > Bot and Abuse Protection) |
| 2 | Medium | Public sign-up is open | **Still failing** | `signUp` → `over_email_send_rate_limit` (it reached the email step). No user was created. | back-end / owner (dashboard: disable sign-up) |
| 3 | Low | `marketplace_domain` accepted non-Amazon hosts | **Fixed** | `settings` updates to `www.amazon.evil` and `www.amazon.evil.com` are refused (the test restores the row in a `finally` block; the live row is `uko-test-20 www.amazon.com`). The admin settings field is a `<select>` with the same 22 hosts. | — |
| 4 | Low | HTML bytes accepted as `image/png` | **Fixed in the UI; residual in the API** | Admin UI as author A: an HTML file named `evil.png` is refused before upload. A direct storage API call (`storage.test.mjs`) still stores HTML as `image/png`, served without `nosniff`. Only signed-in staff (aal2) can do this, in their own folder. | back-end (optional: an Edge Function or storage hook to check magic bytes) |
| 5 | Low | Orphaned uploads after delete or replace | **Fixed** | As author A: upload p1 → replace with p2 before saving → p1 removed; save → replace with p3 and save → p2 removed; delete product → p3 removed, no new files left. Admin deleting own product: no orphan (both widths). Residual (info): `removeOwnImage` only deletes files in the signed-in user's folder, so an admin deleting an author's product leaves that author's file behind. | front-end (info) |
| 6 | Low | Leaked-password protection off | **Not fixed (needs a paid plan)** | Advisor WARN. | back-end / owner |
| 7 | Low | `record_click` had no rate limit | **Fixed** | New test "record_click flood limit" `ok`: 12 calls in a row on one product → all `204`, at most 5 rows added. The `uko-prune-clicks` pg_cron job is active (`23 4 * * *`). | — |
| 8 | Info | Advisor: `record_click` SECURITY DEFINER | Unchanged (intended) | Now plpgsql with `search_path=''`; it writes only to `clicks` and `rate_limits`. | — |
| 9 | Low | Sticky bar covered the footer line on phones | **Fixed** | Browser "sticky phone bar" PASS at 375: the last footer line is above the bar. Info: `body:has(.sticky-bar)` also adds 72 px of padding at 1440, where the bar is hidden (harmless). | — |
| 10 | Low | Admin forms submitted natively before load | **Fixed** | The served HTML has `<button … id="save" disabled>` on the post and product editors; it is enabled after load (browser test PASS). A preventDefault handler is attached first. | — |
| 11 | Info | Origin-rejection wording | **Fixed** | A network error now shows "Could not send right now. Please try again later." (mocked test PASS). | — |
| 12 | Low | Unpinned supabase-js and GitHub action | **Fixed** | `_shared/http.ts:3` `@2.121.0`; `backup.yml:67` pinned to a SHA. | — |
| 13 | Info | Backup notes | Unchanged | — | — |
| 14 | Info | Astro server-island key in the server bundle | Unchanged | Only matters if server islands are used. | front-end |
| 15 | Info | Author dashboard called `click_stats` | **Fixed** | Browser: there was no `/rpc/click_stats` request for author A at either width. | — |
| 16 | Info | Design notes (public products, authors publish, PLAN wording) | PLAN wording **fixed** (`24cfd75`); the rest unchanged by design | — | lead |
| 17 | Info | SECURITY DEFINER functions bypass the guard triggers | **Documented** | A comment in migration 000006 and a note in `supabase/README.md`. | — |
| 18 | Info | CSV leading space before `=` | **Fixed** | Unit test: `' =1+1'`, `'  +1'`, `\u0001=1`, `\n@SUM(A1)` and `\t-1` are all prefixed with `'`. | — |
| 19 | Info (new) | The new signup success text says "you're on the list. We'll email you to confirm your address once the newsletter starts", but the row is `pending` until it is confirmed (double opt-in). The wording is accurate only while no email is sent. Confirm it with the owner. | New | `src/components/SignupForm.astro` | front-end / lead |

Open items: 2 medium (both dashboard settings), and 2 low (leaked-password protection; direct-API content sniffing). Everything else is fixed or informational.

## Test data created and cleaned up

- `e2e-` posts, products and categories: 0 left. Storage objects: 0.
- `settings` is back to `uko-test-20` / `www.amazon.com`.
- The live contact and subscribe tests created 2 messages and 1 subscriber, all `e2e@test.uko.invalid`. All three were deleted as admin through the API, leaving 0 messages and 0 subscribers.
- The sign-up test created no Auth user.
- `record_click` calls added a few dev rows to `clicks`, which the flood limit capped.
- The contact quota for this network is used up for the current hour. Run `supabase/tests/reset-rate-limits.sql` if needed.
