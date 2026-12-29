# uko security and browser tests

Owned by the security and testing agent. Results go to `reports/`.

## Run everything (one command)

```
cd tests/e2e
npm install
npm test
```

`npm test` runs `run-all.sh`, which:
1. runs the unit checks of the real `src/lib/markdown.ts` and `src/lib/csv.ts` (sanitiser, CSV formula escaping, JSON-LD escaping);
2. runs the live Supabase tests (RLS, grants, RPCs, mass assignment, PostgREST tricks, storage, Edge Functions, Auth settings);
3. builds the site with `USE_SAMPLE_DATA=1` and starts `astro preview` on port 4321;
4. checks the security headers on every route with curl (`headers.sh`);
5. runs the browser tests at 375x812 and 1440x900 (`browser/run.mjs`): every public page, nav, categories menu, Amazon buttons, sticky bar, forms, token pages, sitemap, robots, axe-core, console errors, CSP violations, horizontal scroll, and the live admin area as admin and author A;
6. stops the preview server.

Browser results are written to `reports/e2e-results.json` and screenshots to `reports/screenshots/`.

## Run parts

| What | Command (from `tests/e2e`) |
|---|---|
| Supabase security tests only | `npm run security` |
| Unit checks only | `node --experimental-strip-types --test security/xss-unit.test.mjs` |
| Browser, public pages only (preview must be running) | `ONLY=public npm run browser` |
| Browser, live admin only (preview must be running) | `ONLY=admin npm run browser` |
| Headers only (preview must be running) | `bash headers.sh` |

## Needs

- Node 22.6 or later (type stripping for the unit checks).
- Root `npm install` done (the unit checks import `marked` and `sanitize-html` from it).
- Playwright with Chromium. The tests use the project copy if installed, otherwise the preinstalled `/opt/node-tools/node_modules/playwright`.
- `supabase/.env.test` with the test passwords and TOTP secrets (git-ignored). The tests never print them.
- Outbound HTTPS through the environment proxy: scripts set `NODE_USE_ENV_PROXY=1`.

## What the tests change, and clean up

- They create rows and files named `e2e-...` as the same user that deletes them afterwards (posts, products, a category, image uploads).
- The settings test briefly writes bad values to `settings` as admin and always writes the original row back.
- `record_click` is called a few times with sample slugs (unknown slugs are ignored by the database).
- Edge Function tests that need the function secrets are skipped with "not tested: secrets not set" while `ALLOWED_ORIGINS` is unset. Once secrets are set, the rate-limit test sends 7 honeypot requests to `contact` and uses up this network's contact quota for an hour (run `supabase/tests/reset-rate-limits.sql` afterwards).

## Known environment limits

- Server-rendered public pages cannot reach Supabase from the local Cloudflare runtime (container DNS), so public pages are tested with sample data only. Public pages against live data are "not tested live".
- The sandbox proxy sometimes changes outbound IP between the TOTP challenge and verify (Supabase answers `mfa_ip_address_mismatch`); the login helpers retry with a fresh code. A TOTP code can only be used once, so the helpers keep the last 30-second window used per account in the OS temp folder.
