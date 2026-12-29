# Stage 1 Plan: Affiliate Review Website

Status: **waiting for your approval**

## 0. What I assumed from your answers

- **Business:** an Amazon Associates site for **clothing and accessories**. It publishes reviews, "best of" guides and style picks, and earns a commission on qualifying Amazon purchases.
- **Main visitor action:** click "Check price on Amazon". The second action is joining the email list.
- **Marketplace:** amazon.com (US) by default. Tell me if it's another one, such as amazon.co.uk.
- **Starting categories:** Women, Men, Shoes, Bags, Jewellery & Watches, Sunglasses & Hats.
- **Site name:** uko.
- **Your name and bio, Associates tracking ID:** [NEEDED]. You'll enter the tracking ID yourself in the admin area.
- **Budget:** free only. That means $0 a month, with no paid domain unless you approve one later.

## 0b. Amazon Associates rules this plan follows

| Rule | What the site does |
|---|---|
| The exact disclosure "As an Amazon Associate I earn from qualifying purchases." must appear | It appears in the footer of every page and near the top of every review and guide |
| Links must clearly go to Amazon and must not be cloaked | Buttons are plain `amazon.com/dp/ASIN?tag=...` links labelled "on Amazon". The `/go/` redirect is **dropped**. Clicks are counted with a small background call (`record_click`) when the button is pressed |
| Prices can't be shown unless they come from Amazon's API | No prices are shown. Buttons say "Check price on Amazon" |
| Amazon product images can't be copied onto your own server | Use Amazon's SiteStripe image links, or your own photos uploaded in the admin area |
| Amazon customer reviews and star ratings can't be copied | Only your own verdict is shown |
| No affiliate links in emails | Newsletter emails link to your site's pages, never to Amazon |
| The account closes if there are fewer than 3 qualifying sales in the first 180 days | Noted in the handover |

## 1. Sitemap

Public pages:

| Page | Path | Purpose |
|---|---|---|
| Home | `/` | What the site is for [NEEDED], top picks, latest reviews, email signup |
| Reviews list | `/reviews` | All published reviews, filterable by category |
| Single review | `/reviews/[slug]` | Review, pros and cons, verdict, product buttons |
| Guides list | `/guides` | "Best X for Y" guides and comparisons |
| Single guide | `/guides/[slug]` | Ranked products, comparison table, buttons |
| Category | `/category/[slug]` | Reviews and guides in one category |
| About | `/about` | Who runs the site and how products are tested [NEEDED] |
| Contact | `/contact` | Contact form |
| Affiliate disclosure | `/disclosure` | Legally required statement of how the site earns money |
| Privacy notice | `/privacy` | Draft, **marked for professional review** |
| Confirm subscription | `/subscribe/confirm` | Second step of double opt-in |
| Unsubscribe | `/unsubscribe` | One-click unsubscribe |
| Not found | `/404` | Error page |

Not pages:
- `sitemap.xml` and `robots.txt` are generated.

Admin area. These pages are for staff only, need two-step sign-in, and are hidden from search:

| Page | Path |
|---|---|
| Sign in plus authenticator code | `/admin/login` |
| Dashboard (clicks per product over the last 30 days, new messages, new subscribers) | `/admin` |
| Posts (write, edit, publish) | `/admin/posts` |
| Products and affiliate links | `/admin/products` |
| Categories | `/admin/categories` |
| Messages from the contact form | `/admin/messages` |
| Subscribers (view, export CSV) | `/admin/subscribers` |

Two roles:
- **admin** can do everything.
- **author** can write and edit their own posts and products only.

Visitors never create accounts. That removes a whole class of risk.

## 2. Features (best fit for an affiliate site)

1. Reviews and guides, written in Markdown, with a draft and publish workflow.
2. Product cards and comparison tables:
   - your verdict, pros and cons, and a fit note (for example "runs small, size up");
   - every button labelled "Check price on Amazon";
   - every link marked `rel="sponsored nofollow noopener"`.
3. Click counting when a visitor presses an Amazon button, so you can see which products and pages earn. No personal data is stored about the clicker: only the time, the product and the page.
4. An affiliate disclosure near the top of every review and guide, plus the full `/disclosure` page.
5. An email list:
   - double opt-in, so a person must confirm by email before they're added;
   - one-click unsubscribe.
   - Sending mail needs a free Resend account and **your yes** before anything is sent.
6. A contact form. Messages are stored and shown in the admin area.
7. Image upload for staff: JPEG, PNG or WebP only, 2 MB maximum.
8. Search basics:
   - page titles, descriptions and social preview tags;
   - `sitemap.xml`;
   - structured data (Article, and Product/Review only where a real review exists);
   - fast pages with no heavy scripts.
9. No payments. Affiliate sites don't take money directly, so the payments security item will be marked "not applicable".

## 2b. Design direction

- **Feel:** an editorial fashion magazine. It should be calm, image-led and trustworthy, not a discount banner site.
- **Colours:** warm off-white background, near-black text, and one accent (deep terracotta) used only for the Amazon buttons and links.
- **Type:** a self-hosted serif for headings (for example Fraunces) and the system sans-serif for body text. Self-hosting keeps the site fast and the content security policy strict.
- **Layout:**
  - large product images;
  - 2 columns of product cards on phones, 4 on desktop;
  - the disclosure is visible without scrolling on every review;
  - a sticky "Check price on Amazon" button on phones.
- **Animation:** none beyond subtle hover states. There are no charts on public pages. The admin dashboard has one simple bar chart of clicks, built following the dataviz skill.

## 3. Technology (one platform: Supabase)

| Part | Choice | Cost |
|---|---|---|
| Website | Astro (server-rendered), hosted on Cloudflare Pages or Workers | Free: 100,000 requests a day |
| Database, login, files, server functions | Supabase (Postgres, Auth with authenticator-app two-step, Storage, Edge Functions) | Free tier |
| Spam protection | Cloudflare Turnstile on login, contact and signup | Free |
| Email | Resend (optional) | Free: 3,000 a month |
| Backups | GitHub Actions nightly database dump to a private place | Free |

### Front end and back end contract

Both builders must follow `docs/CONTRACT.md` and must not change it themselves. Its main rules:

- The browser only ever holds the Supabase URL and the **publishable** key.
- Public pages read published content through row level security (RLS) policies.
- The admin area uses the signed-in staff session. RLS checks the role and requires two-step level (`aal2`) for every staff action.
- Public forms post JSON to Supabase Edge Functions: `contact`, `subscribe`, `confirm-subscription` and `unsubscribe`. Each function:
  - checks the Turnstile token;
  - validates every field;
  - applies a rate limit;
  - checks the request's `Origin` header.
- When a visitor presses an Amazon button, the page makes a background call to the database function `record_click(product_slug, post_slug)`, which counts the click. The link itself is a normal Amazon link built on the server from the ASIN and your tracking ID, and only `amazon.*` hosts are allowed.

## 4. Database outline

| Table | Main fields | Who can read | Who can write |
|---|---|---|---|
| `profiles` | id (the user), display name, role | the owner and admin | admin |
| `categories` | name, slug | everyone | admin |
| `settings` | Amazon tracking ID, marketplace | everyone | admin |
| `products` | name, slug, ASIN, image (SiteStripe URL or upload), pros, cons, fit note, created by | everyone | the author who created it, and admin |
| `posts` | author, title, slug, type (review or guide), body, excerpt, category, status, published date, SEO fields | everyone if published; drafts only to their author and admin | the author of the post, and admin |
| `post_products` | post, product, position, short note | follows the post | follows the post |
| `clicks` | product, post, time | admin | the database function only |
| `subscribers` | email, status, token hash, consent time, confirmed time | admin | Edge Functions only |
| `messages` | name, email, message, time, handled | admin | Edge Functions only (admin can mark as handled) |
| `rate_limits` | hashed key, window, count | nobody | Edge Functions only |
| Storage bucket `images` | Public read. Uploads limited to JPEG, PNG and WebP, 2 MB maximum | everyone | staff (`aal2`) |

The **user A and user B test** uses two author accounts. Author A must never read B's drafts, or edit or delete B's posts or products. A signed-out visitor must never see drafts, clicks, subscribers or messages.

## 5. Security plan (maps to your checklist)

| Item | How |
|---|---|
| RLS on every exposed table | Turned on for all tables. Tests run as a signed-out visitor, author A, author B and admin, using made-up data. |
| Only the publishable key in the browser | The secret key lives only in Supabase Edge Function secrets, which you enter yourself in the dashboard. A secret scanner (gitleaks) runs over the code and the full git history. |
| Server-side input checks; SQL injection, XSS and forged requests | Schema validation in every function. Only parameterised queries. Markdown is cleaned on output. A strict content security policy. Staff actions send a bearer token rather than a cookie, so forged requests have nothing to borrow; public forms also check `Origin`. |
| Server-side permissions; admin two-step sign-in | RLS requires `aal2` for staff. Every read and write is checked by the database (RLS) on the server. The admin pages only redirect signed-out users for convenience, so hiding a button is never the protection. |
| Rate limits and spam protection; upload limits | Supabase Auth limits plus Turnstile CAPTCHA on login. Per-IP limits on each form, stored as a hash. Bucket rules for file type and size. |
| HTTPS and headers | Cloudflare forces HTTPS. A `_headers` file sets CSP, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy and frame-ancestors 'none'. |
| Payments | Not applicable: there is no checkout. |
| Collect the minimum; privacy notice | Only name, email and message for contact, and email for the list. No tracking cookies, so no cookie banner is needed. A draft privacy notice is marked for review. |
| Dependencies; Supabase advisor | `npm audit` and the Supabase security advisor. Serious findings get fixed. |
| Backups | A nightly `pg_dump` workflow plus written restore steps in `docs/BACKUP.md`. The free tier has no automatic backups, so this matters. |

## 6. Monthly costs

| Item | Monthly cost |
|---|---|
| Cloudflare Pages/Workers, Turnstile | $0 |
| Supabase free tier | $0 |
| Resend free tier | $0 |
| GitHub Actions for backups | $0 |
| **Total** | **$0** |

Limits to know about:
- **Supabase free projects pause after 7 days without activity.** A site with visitors stays awake.
- The free tier gives 500 MB of database and 1 GB of file storage.
- The site uses a free `*.pages.dev` address. A custom domain costs about $10 a year and needs your yes.

## 7. Team and file ownership

| Agent | Owns (only this agent edits) | Done means |
|---|---|---|
| Front-end | `src/**`, `public/**`, `astro.config.mjs`, `package.json`, `package-lock.json`, `tsconfig.json` | All pages work at 375px and 1440px with no console errors, meet the accessibility standard (WCAG 2.2 AA), and the copy has been through the humanizer with no em dashes |
| Back-end | `supabase/**` (migrations, policies, functions, seed with fake data, database tests), `.github/workflows/backup.yml`, `docs/BACKUP.md` | Every table has RLS; database and function tests pass; the contract is met |
| Security and testing | `tests/e2e/**`, `reports/**` | A written report covering every security item (pass, fail or not tested, with evidence) and every page, button and form tested in a browser |
| Lead (me) | `docs/PLAN.md`, `docs/CONTRACT.md`, `docs/PUBLISHING.md`, `README.md` | Combining the work and the handover |

## 8. Approvals I'll ask for later

1. **Creating a free Supabase project** (`affiliate-site-dev`) for testing with fake data. Docker doesn't run in this workspace, so I can't use a local copy.
2. Creating Cloudflare and Resend accounts. These are yours to create. I'll tell you where to enter keys, and I'll never ask for them in chat.
3. Publishing the site.

## 9. Ideas not in this build

- On-site search.
- Price-drop alerts.
- An automatic broken-link checker for affiliate links.
- Multiple languages.
- A/B testing of buttons.
- Newsletter campaign sending.
- Live prices through Amazon's Product Advertising API (only available after you've made 3 sales).
