# uko browser test report

- **Date:** 2026-12-29
- **Browser:** Chromium (Playwright), headless, at 375×812 and 1440×900.
- **Site:** `npm run build` with `USE_SAMPLE_DATA=1`, then `astro preview` on `localhost:4321`.
- **Admin:** tested live against the dev Supabase project with the real test accounts (admin, author A) and TOTP from `otpauth`.
- **Rerun:** `cd tests/e2e && npm install && npm test`. Results are in `reports/e2e-results.json`, the full output in `reports/test-run-output.txt`, and one screenshot per public page and width in `reports/screenshots/`.

## Summary

| | Count |
|---|---|
| Browser checks run | 178 (89 per width) |
| PASS | 165 |
| FAIL | 3 |
| NOT TESTED | 10 |

The 3 failures:
- the sticky phone bar hides the `© 2026 uko` footer line at 375 (one failure);
- deleting a product leaves its uploaded image in storage (one failure at each width).

The 10 NOT TESTED:
- 8 are live form or token calls: the Edge Function secrets aren't set, so every call gets 403 origin;
- 2 are "messages: mark handled", because there are no messages to mark (no message can be stored until the contact function's secrets are set).

**Not tested live:** the public pages. Server-rendered pages can't reach Supabase from the local Cloudflare runtime because of a container DNS limit, so every public page was tested with the sample data only. Reading live published posts through RLS was tested directly against the API instead (see `SECURITY-REPORT.md` row 1b).

## Console errors, CSP, horizontal scroll, failed requests, accessibility

These were checked on 22 public pages and 3 admin pages at each width (50 page audits in all).

| Check | Result |
|---|---|
| CSP violations (`securitypolicyviolation` listener on every page) | **0** |
| Horizontal scroll (`scrollWidth - innerWidth > 0`) | **0** pages |
| axe-core 4.x (WCAG 2.0/2.1/2.2 A and AA tags) | **0 violations** on every audited page |
| Console errors on public pages | 0, apart from the expected `404` resource error on `/no-such-page` |
| Console errors on admin pages | Expected and caused by the tests: the deliberate wrong-password attempt (400), MFA retries when the sandbox proxy changed IP (`422 mfa_ip_address_mismatch`), and author A's dashboard calling `click_stats` (403, handled in the UI; see security finding 15) |
| Failed requests | Only Turnstile's own `challenge-platform` frame requests aborted on navigation (normal), and Amazon links, which the tests intentionally stub |
| Amazon click tracking | `record_click` fires on press with `p_product_slug` and `p_post_slug`. The Amazon tab opens with `window.opener === null`. With `record_click` forced to fail, the tab still opens (it doesn't block) |

## Pages

| Page | 375×812 | 1440×900 | Notes |
|---|---|---|---|
| `/` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/reviews` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/guides` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/about` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/contact` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/disclosure` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/privacy` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/subscribe/confirm` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/unsubscribe` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/no-such-page` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/reviews/sample-review-linen-shirt` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/reviews/sample-review-leather-tote` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/reviews/sample-review-white-trainer` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/guides/sample-guide-work-bags` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/guides/sample-guide-summer-hats` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/guides/sample-guide-everyday-watches` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/category/women` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/category/men` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/category/shoes` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/category/bags` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/category/jewellery-watches` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |
| `/category/sunglasses-hats` | PASS | PASS | status, h1, disclosure, console, CSP, scroll, axe clean |

## Features, buttons and forms

| Area | Check | 375×812 | 1440×900 | Notes |
|---|---|---|---|---|
| public | discovered pages | PASS | PASS | 3 reviews, 3 guides, 6 categories |
| public | draft post returns 404 | PASS | PASS |  |
| nav | every header and footer link resolves | PASS | PASS | 13 links |
| nav | clicking each main nav link navigates | PASS | PASS |  |
| nav | categories menu: keyboard open, Escape closes and returns focus, outside click closes | PASS | PASS |  |
| amazon | every Amazon button: href, rel, target | PASS | PASS | 20 buttons checked |
| amazon | pressing a button opens Amazon in a new tab and fires record_click with keepalive, without blocking | PASS | PASS | record_click body {"p_product_slug":"sample-linen-shirt","p_post_slug":"sample-review-linen-shirt"} |
| amazon | sticky phone bar: fixed at bottom on 375, hidden on 1440 | **FAIL** | PASS | last footer line hidden behind sticky bar |
| form contact | invalid input is caught in the browser and nothing is sent | PASS | PASS |  |
| form contact | Turnstile widget renders and yields a token (test site key) | PASS | PASS |  |
| form contact | valid submit reaches the live Edge Function | NOT TESTED | NOT TESTED | NOT TESTED live: secrets not set (browser: net::ERR_FAILED; direct with Origin http://localhost:4321: 403 origin). Shown: "Could not reach the server. Check your connecti |
| form contact | server answer 200 shows the right message (mocked) | PASS | PASS | "Thanks, your message has been sent." |
| form contact | server answer 400 shows the right message (mocked) | PASS | PASS | "Some details need fixing. Check the highlighted fields and try again." |
| form contact | server answer 403 shows the right message (mocked) | PASS | PASS | "The spam check did not pass. Please complete it again and resend." |
| form contact | server answer 429 shows the right message (mocked) | PASS | PASS | "Too many attempts from your connection. Please wait an hour and try again." |
| form contact | server answer 500 shows the right message (mocked) | PASS | PASS | "Something went wrong on our side. Please try again later." |
| form contact | server answer network error shows the right message (mocked) | PASS | PASS | "Could not reach the server. Check your connection and try again." |
| form contact | honeypot field is hidden from people and sent to the server | PASS | PASS | tabindex=-1 autocomplete=off |
| form subscribe | invalid input is caught in the browser and nothing is sent | PASS | PASS |  |
| form subscribe | Turnstile widget renders and yields a token (test site key) | PASS | PASS |  |
| form subscribe | valid submit reaches the live Edge Function | NOT TESTED | NOT TESTED | NOT TESTED live: secrets not set (browser: net::ERR_FAILED; direct with Origin http://localhost:4321: 403 origin). Shown: "Could not reach the server. Check your connecti |
| form subscribe | server answer 200 shows the right message (mocked) | PASS | PASS | "Thanks. Check your inbox for an email asking you to confirm. You are only added once you click the link in it." |
| form subscribe | server answer 400 shows the right message (mocked) | PASS | PASS | "Some details need fixing. Check the highlighted fields and try again." |
| form subscribe | server answer 403 shows the right message (mocked) | PASS | PASS | "The spam check did not pass. Please complete it again and resend." |
| form subscribe | server answer 429 shows the right message (mocked) | PASS | PASS | "Too many attempts from your connection. Please wait an hour and try again." |
| form subscribe | server answer 500 shows the right message (mocked) | PASS | PASS | "Something went wrong on our side. Please try again later." |
| form subscribe | server answer network error shows the right message (mocked) | PASS | PASS | "Could not reach the server. Check your connection and try again." |
| form subscribe | honeypot field is hidden from people and sent to the server | PASS | PASS | tabindex=-1 autocomplete=off |
| token /subscribe/confirm | no token: button disabled with a message | PASS | PASS |  |
| token /subscribe/confirm | opening the link sends nothing until the button is pressed | PASS | PASS |  |
| token /subscribe/confirm | bad token against the live function | NOT TESTED | NOT TESTED | NOT TESTED live: secrets not set (browser: net::ERR_FAILED; direct with Origin http://localhost:4321: 403 origin). Shown: "Could not reach the server. Check your connecti |
| token /subscribe/confirm | bad token (mocked 400) shows the right result | PASS | PASS | "This link is not valid any more. It may have been used already or copied only in part." |
| token /subscribe/confirm | good token (mocked 200) shows the right result | PASS | PASS | "Done. You are on the list, and every email has a link to unsubscribe." |
| token /unsubscribe | no token: button disabled with a message | PASS | PASS |  |
| token /unsubscribe | opening the link sends nothing until the button is pressed | PASS | PASS |  |
| token /unsubscribe | bad token against the live function | NOT TESTED | NOT TESTED | NOT TESTED live: secrets not set (browser: net::ERR_FAILED; direct with Origin http://localhost:4321: 403 origin). Shown: "Could not reach the server. Check your connecti |
| token /unsubscribe | bad token (mocked 400) shows the right result | PASS | PASS | "This link is not valid any more. It may have been used already or copied only in part." |
| token /unsubscribe | good token (mocked 200) shows the right result | PASS | PASS | "You are unsubscribed. You will not get any more emails from uko." |
| seo | sitemap.xml lists only live pages and every URL works | PASS | PASS | 19 URLs; host uko.pages.dev |
| seo | robots.txt disallows /admin and points at the sitemap | PASS | PASS |  |
| seo | admin pages are noindex (meta and X-Robots-Tag) | PASS | PASS |  |
| headers | CSP and security headers present on HTML responses in the browser | PASS | PASS |  |
| admin | unsigned visitor to /admin is sent to /admin/login | PASS | PASS |  |
| admin | login page uses Turnstile; wrong password shows a generic error | PASS | PASS | captcha token sent: true; "Email or password is not right, or the spam check failed. Please try again." |
| admin | admin signs in with password + TOTP | PASS | PASS |  |
| admin | session is a bearer token in localStorage, no auth cookie; REST calls carry Authorization | PASS | PASS |  |
| admin | dashboard: stats and clicks chart render | PASS | PASS | 2 chart rows; messages 0; subscribers 0 |
| admin | product create with image upload (admin) | PASS | PASS |  |
| admin | wrong file type is refused in the uploader | PASS | PASS |  |
| admin | product edit + top pick rank (admin) | PASS | PASS |  |
| admin | post create as draft with markdown XSS payloads and a product link | PASS | PASS |  |
| admin | post publish then unpublish | PASS | PASS |  |
| admin | post filter by status | PASS | PASS |  |
| admin | categories: add, rename, delete | PASS | PASS |  |
| admin | messages: list loads; mark handled | NOT TESTED | NOT TESTED |  |
| admin | subscribers: list and CSV export download | PASS | PASS | uko-subscribers-2026-12-29.csv, 0 rows; 0 total, 0 confirmed |
| admin | settings: invalid tag refused in the form; valid save works | PASS | PASS |  |
| admin | delete own e2e post and product through the UI | PASS | PASS |  |
| admin | deleting a product leaves its uploaded image in storage (orphan check) | **FAIL** | **FAIL** | 1 orphaned upload(s) after product delete (removed by the test) |
| admin | sign out returns to login and /admin then needs sign-in again | PASS | PASS |  |
| author A | author A signs in with password + TOTP | PASS | PASS |  |
| author A | dashboard hides admin stats and admin-only nav; clicks refused | PASS | PASS |  |
| author A | admin-only screens show no data and refuse writes | PASS | PASS |  |
| author A | B's draft is not listed or editable; B's product is read only | PASS | PASS | message: "Not found, or you do not have access to it." |
| author A | author A creates, publishes and deletes own e2e post; top pick field hidden | PASS | PASS |  |
| author A | sign out | PASS | PASS |  |
| cleanup | no e2e- posts, products or categories left | PASS | PASS |  |

## Not covered, and why

- **Live contact, signup, confirm and unsubscribe success paths:** not tested, secrets not set. The browser shows "Could not reach the server" because the 403 has no CORS headers (security finding 11). The UI paths for 200, 400, 403 captcha, 429, 500 and network error were tested with mocked replies.
- **Messages "mark handled":** not tested, because there are no messages. Admin has no insert grant on `messages` and only the contact function can create one.
- **Subscribers CSV with real rows:** the export downloaded with only the header row, because there are no subscribers. Formula escaping was unit-tested on the real `src/lib/csv.ts`.
- **Public pages against live Supabase data:** not tested live (DNS limit, above).
