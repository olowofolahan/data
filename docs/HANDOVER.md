# uko handover (Stage 5)

## What you're getting

| Item | Where |
|---|---|
| Full source code | This repository, branch `claude/wizardly-curie-rgf69t` |
| Database setup files | `supabase/migrations/` (build from scratch), `supabase/functions/`, `supabase/README.md` |
| Plain-language publishing and updating guide | `docs/PUBLISHING.md` |
| Backups and restore steps | `docs/BACKUP.md`, `.github/workflows/backup.yml` |
| Security report: every checklist item with its evidence | `reports/SECURITY-REPORT.md` |
| Page and feature test report at 375px and 1440px | `reports/TEST-REPORT.md` |
| Tests you can rerun | `supabase/tests/`, `tests/e2e/` |

## Security checklist summary (from the last retest)

The result is 25 PASS, 2 FAIL and 2 NOT TESTED. The full evidence is in `reports/SECURITY-REPORT.md`.

| Item | Result |
|---|---|
| RLS on every table: signed-out visitor, user A and user B | PASS |
| Only the publishable key in the browser and in git history | PASS |
| Server-side input checks: SQL injection, XSS and forged requests | PASS |
| Permissions on the server; staff use two-step sign-in | PASS |
| Public form spam protection, rate limits and upload limits | PASS |
| **Login CAPTCHA enforced by Supabase** | **FAIL**: a dashboard setting you still need to switch on |
| **Public sign-up closed** | **FAIL**: a dashboard setting you still need to switch off |
| Security headers and content security policy | PASS |
| HTTPS | NOT TESTED: can only be checked once the site is deployed |
| Payments | N/A: the site has no payments |
| Minimal data and a draft privacy notice | PASS (the notice still needs professional review) |
| Dependencies and the Supabase advisor | PASS |
| Backup plan written down | PASS |
| Backup actually run and restored | NOT TESTED: needs your GitHub secrets |

## Unfinished or still risky

1. **Two Supabase settings (the 2 FAILs).**
   - In **Authentication**, go to **Sign In / Providers**, then **Email**, and turn off "Allow new users to sign up".
   - In **Authentication**, go to **Attack Protection**, turn on CAPTCHA and choose Turnstile.
   - Until both are done, anyone can create an empty account, which uses your email quota but gives no data access. Login spam is also only checked in the browser.
2. **Not deployed yet.** The live Cloudflare deploy, HTTPS and the live server-rendered pages haven't been tried, because the test workspace couldn't run them against Supabase. We'll test them together on the first deploy.
3. **The backup has never run.** Add the two GitHub secrets from `docs/BACKUP.md`, run it once, and test a restore. Uploaded images aren't in the database backup.
4. **No emails are sent yet.** Signup confirmations and newsletters need an email service (Resend's free tier), and that needs your approval. Until then, signups stay "pending".
5. **Content [NEEDED]:**
   - real products, reviews and photos;
   - your Amazon tracking ID;
   - owner name and bio (About);
   - the editorial policy;
   - privacy notice details: legal name, address, retention periods, legal bases and date;
   - the final domain;
   - a 1200x630 social image.
6. **Privacy notice needs professional review** before launch.
7. **Smaller risks you can accept:**
   - **Uploads:** a staff member using the storage API directly, not the admin screen, could upload a non-image labelled as an image.
   - **Leftover images:** when an admin deletes an author's product, the author's image stays in storage.
   - **Passwords:** leaked-password checking needs a paid Supabase plan. The 12-character minimum is used instead.
   - **Free-tier pausing:** Supabase free projects pause after 7 days without visitors.
   - **Author permissions:** authors can publish without admin review, and can attach any product to their own posts.
8. **Amazon rules:** you need 3 qualifying sales within 180 days, and no Amazon links in emails. Live prices need Amazon's API, which unlocks only after sales.

## Ideas not built (outside the brief)

- On-site search.
- Price-drop alerts.
- An automatic broken-link checker for Amazon links.
- Newsletter campaign sending.
- An admin review step before authors publish.
- Live prices through Amazon's Product Advertising API.
- Multiple languages.
- Image backups.
- A custom domain (about $10 a year).
