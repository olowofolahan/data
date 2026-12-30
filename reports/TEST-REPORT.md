# uko browser test report

- **Retest date:** 2026-12-30, commit `d5d1de4`.
- **Browser:** Chromium (Playwright), headless, at 375×812 and 1440×900.
- **Site:** built with `USE_SAMPLE_DATA=1`, served by `astro preview` on `localhost:4321`.
- **Admin:** tested live against the dev Supabase project as admin and author A, with TOTP.
- **Rerun:** `cd tests/e2e && npm install && npm test`. Results are in `reports/e2e-results.json`, the full output in `reports/test-run-output.txt`, and screenshots in `reports/screenshots/`.

## Summary

| | Count |
|---|---|
| Checks | 182 (91 per width) |
| PASS | 179 |
| FAIL | 0 |
| NOT TESTED | 3 |

**Previous failures, now fixed:**
- the sticky bar no longer covers the footer at 375;
- no orphaned image is left after a product is deleted.

**New checks this round:**
- author A upload, replace and delete with no orphans;
- an HTML file renamed `.png` is refused in the uploader;
- Save is disabled until the editor has loaded;
- the author dashboard makes no `click_stats` call;
- messages "mark handled" (now testable, because live contact messages exist);
- live contact, subscribe, confirm and unsubscribe calls.

**The 3 NOT TESTED:**
- live "valid submit" for contact (both widths) and subscribe (1440) got `429` in the final run, because the security suite's rate-limit test had just used this network's hourly quota. The same live submits returned `200` in the 375 retest run immediately before the final run ("Thanks, your message has been sent." and the subscribe success text);
- confirm and unsubscribe with a bad token passed live at both widths.

**Not tested live:** public pages (container DNS limit). They were tested with sample data.

## Console errors, CSP, horizontal scroll, accessibility

| Check | Result |
|---|---|
| CSP violations | **0** on 50 page audits (22 public and 3 admin pages × 2 widths) |
| Horizontal scroll | **0** pages |
| axe-core (WCAG 2.0/2.1/2.2 A and AA) | **0 violations** |
| Console errors, public pages | 0, apart from the expected 404 resource error on `/no-such-page` |
| Console errors, admin | Only ones the tests cause: the deliberate wrong-password attempt (400), and MFA retries when the sandbox proxy changed IP (422 `mfa_ip_address_mismatch`). The author dashboard's 403 from `click_stats` is gone |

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
| amazon | sticky phone bar: fixed at bottom on 375, hidden on 1440 | PASS | PASS |  |
| form contact | invalid input is caught in the browser and nothing is sent | PASS | PASS |  |
| form contact | Turnstile widget renders and yields a token (test site key) | PASS | PASS |  |
| form contact | valid submit reaches the live Edge Function | NOT TESTED | NOT TESTED | NOT TESTED live this run: network's hourly quota already used (by the rate-limit test); 429 shown as "Too many attempts from your connection. Please wait an hour and try  |
| form contact | server answer 200 shows the right message (mocked) | PASS | PASS | "Thanks, your message has been sent." |
| form contact | server answer 400 shows the right message (mocked) | PASS | PASS | "Some details need fixing. Check the highlighted fields and try again." |
| form contact | server answer 403 shows the right message (mocked) | PASS | PASS | "The spam check did not pass. Please complete it again and resend." |
| form contact | server answer 429 shows the right message (mocked) | PASS | PASS | "Too many attempts from your connection. Please wait an hour and try again." |
| form contact | server answer 500 shows the right message (mocked) | PASS | PASS | "Something went wrong on our side. Please try again later." |
| form contact | server answer network error shows the right message (mocked) | PASS | PASS | "Could not send right now. Please try again later." |
| form contact | honeypot field is hidden from people and sent to the server | PASS | PASS | tabindex=-1 autocomplete=off |
| form subscribe | invalid input is caught in the browser and nothing is sent | PASS | PASS |  |
| form subscribe | Turnstile widget renders and yields a token (test site key) | PASS | PASS |  |
| form subscribe | valid submit reaches the live Edge Function | PASS | NOT TESTED | 200; shown "Thanks, you're on the list. We'll email you to confirm your address once the newsletter starts." |
| form subscribe | server answer 200 shows the right message (mocked) | PASS | PASS | "Thanks, you're on the list. We'll email you to confirm your address once the newsletter starts." |
| form subscribe | server answer 400 shows the right message (mocked) | PASS | PASS | "Some details need fixing. Check the highlighted fields and try again." |
| form subscribe | server answer 403 shows the right message (mocked) | PASS | PASS | "The spam check did not pass. Please complete it again and resend." |
| form subscribe | server answer 429 shows the right message (mocked) | PASS | PASS | "Too many attempts from your connection. Please wait an hour and try again." |
| form subscribe | server answer 500 shows the right message (mocked) | PASS | PASS | "Something went wrong on our side. Please try again later." |
| form subscribe | server answer network error shows the right message (mocked) | PASS | PASS | "Could not send right now. Please try again later." |
| form subscribe | honeypot field is hidden from people and sent to the server | PASS | PASS | tabindex=-1 autocomplete=off |
| token /subscribe/confirm | no token: button disabled with a message | PASS | PASS |  |
| token /subscribe/confirm | opening the link sends nothing until the button is pressed | PASS | PASS |  |
| token /subscribe/confirm | bad token against the live function | PASS | PASS | "This link is not valid any more. It may have been used already or copied only in part." |
| token /subscribe/confirm | bad token (mocked 400) shows the right result | PASS | PASS | "This link is not valid any more. It may have been used already or copied only in part." |
| token /subscribe/confirm | good token (mocked 200) shows the right result | PASS | PASS | "Done. You are on the list, and every email has a link to unsubscribe." |
| token /unsubscribe | no token: button disabled with a message | PASS | PASS |  |
| token /unsubscribe | opening the link sends nothing until the button is pressed | PASS | PASS |  |
| token /unsubscribe | bad token against the live function | PASS | PASS | "This link is not valid any more. It may have been used already or copied only in part." |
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
| admin | dashboard: stats and clicks chart render | PASS | PASS | 3 chart rows; messages 2; subscribers 1 |
| admin | product create with image upload (admin) | PASS | PASS |  |
| admin | wrong file type is refused in the uploader | PASS | PASS |  |
| admin | product edit + top pick rank (admin) | PASS | PASS |  |
| admin | post create as draft with markdown XSS payloads and a product link | PASS | PASS |  |
| admin | post publish then unpublish | PASS | PASS |  |
| admin | post filter by status | PASS | PASS |  |
| admin | categories: add, rename, delete | PASS | PASS |  |
| admin | messages: list loads; mark handled | PASS | PASS |  |
| admin | subscribers: list and CSV export download | PASS | PASS | uko-subscribers-2026-12-30.csv, 1 rows; 1 total, 0 confirmed |
| admin | settings: invalid tag refused in the form; valid save works | PASS | PASS |  |
| admin | delete own e2e post and product through the UI | PASS | PASS |  |
| admin | deleting a product leaves its uploaded image in storage (orphan check) | PASS | PASS |  |
| admin | sign out returns to login and /admin then needs sign-in again | PASS | PASS |  |
| author A | author A signs in with password + TOTP | PASS | PASS |  |
| author A | dashboard hides admin stats and admin-only nav; no click_stats call | PASS | PASS |  |
| author A | admin-only screens show no data and refuse writes | PASS | PASS |  |
| author A | B's draft is not listed or editable; B's product is read only | PASS | PASS | message: "Not found, or you do not have access to it." |
| author A | author A creates, publishes and deletes own e2e post; top pick field hidden | PASS | PASS |  |
| author A | upload, replace and delete images as author A; no orphans left; HTML renamed .png refused | PASS | PASS |  |
| author A | Save is disabled in the served HTML until the page script has loaded | PASS | PASS |  |
| author A | sign out | PASS | PASS |  |
| cleanup | no e2e- posts, products or categories left | PASS | PASS |  |
