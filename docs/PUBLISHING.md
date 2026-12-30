# Publishing and updating uko

You can follow this guide without being a programmer. Do the steps in order, one at a time.

**Golden rules:**
- Secret keys go only into the dashboards named below. Never put them in chat, email or a file in this project.
- The test project `affiliate-site-dev` holds made-up data. The live site gets its own fresh project.
- Nothing goes live until you say yes.

## What you need (all free)

| Account | What it's for |
|---|---|
| Supabase (you already have one) | The database, logins, images and form functions |
| Cloudflare | Hosting the website and the spam check (Turnstile) |
| GitHub (you already have one) | Storing the code and running the nightly backup |
| Amazon Associates | Your tracking ID, for example `uko-20` |

## Part 1: Make the live database

1. Go to supabase.com, then **New project**. Name it `uko-live` and pick the same region (East US). Choose a strong database password and keep it in a password manager.
2. Open **SQL Editor**. Paste and run each file in `supabase/migrations/` in name order, `...000001` up to the highest number. **Do not run `seed.sql`.** It contains test data only.
3. Go to **Edge Functions** and deploy the four functions in `supabase/functions/`: `contact`, `subscribe`, `confirm-subscription` and `unsubscribe`.
   - Turn **Verify JWT** off for each one. They do their own checks.
   - The easiest way is to ask me to do it. I'll wait for your yes first.
4. Go to **Edge Functions**, then **Secrets**, and add:
   - `ALLOWED_ORIGINS` = your site address, for example `https://uko.pages.dev`
   - `SITE_URL` = the same address
   - `TURNSTILE_SECRET` = your real Turnstile secret (Part 2, step 2)
5. Change the **Authentication** settings listed in `supabase/README.md` under "Dashboard settings to set by hand":
   - turn off sign-up;
   - turn on CAPTCHA with your real Turnstile secret;
   - set the minimum password length to 12;
   - set the Site URL.
6. Create your admin login:
   1. Go to **Authentication**, then **Users**, then **Invite user**, and enter your email.
   2. Accept the invite and set a password.
   3. In the **SQL Editor** run the line below, using your user ID from the Users list:
      `insert into public.profiles (id, display_name, role) values ('YOUR-USER-ID', 'Your name', 'admin');`
7. Copy the **Project URL** and the **publishable key** from **Project Settings**, then **API Keys**. Never use the secret key here.

## Part 2: Spam check (Cloudflare Turnstile)

1. In Cloudflare, go to **Turnstile**, then **Add widget**. Name it `uko` and add your site's domain, for example `uko.pages.dev`.
2. Cloudflare shows a **site key**, which is public, and a **secret key**:
   - The secret goes only into Supabase: the Edge Functions secret from Part 1, step 4, and the Auth CAPTCHA setting from Part 1, step 5.
   - The site key goes into Cloudflare in Part 3.

## Part 3: Put the website online (Cloudflare)

1. In Cloudflare, go to **Workers & Pages**, then **Create**, then **Import a repository**. Connect GitHub and pick the `data` repository.
2. Choose the branch you want to publish. Today the code is on `claude/wizardly-curie-rgf69t`. I can merge it into your main branch when you approve.
3. Use these build settings:
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Node version: 22
4. Add these **Environment variables**. All four are public values, not secrets:
   - `PUBLIC_SUPABASE_URL` = the live project URL
   - `PUBLIC_SUPABASE_PUBLISHABLE_KEY` = the live publishable key
   - `PUBLIC_TURNSTILE_SITE_KEY` = the Turnstile site key
   - `SITE_URL` = your site address
5. The website add-on asks for a storage spot named `SESSION`. If the first deploy complains about it, go to **Workers & Pages**, then **KV**, and create a namespace called `uko-session`. Then add it under the worker's **Settings**, then **Bindings**, as `SESSION`.
6. Deploy. Cloudflare gives you an address like `https://uko.<something>.workers.dev`. Make sure `ALLOWED_ORIGINS`, `SITE_URL` and the Turnstile widget domain all match it exactly.
7. HTTPS is automatic on Cloudflare.

> The first live deploy has **not** been tried yet. I'll do it with you, after your yes, and fix anything it shows.

## Part 4: Finish setting up

1. Open `https://your-address/admin/login`. Sign in, then scan the QR code with an authenticator app such as Google Authenticator, 1Password or Authy. From then on, every sign-in needs the 6-digit code.
2. Go to **Admin**, then **Settings**. Enter your Amazon tracking ID and pick your marketplace.
3. Add the categories, products (each needs its 10-character ASIN) and your first reviews.
4. Turn on backups by following `docs/BACKUP.md`. You add two GitHub secrets, `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE`, in the repository's **Settings**, then **Secrets and variables**, then **Actions**.
5. Ask a qualified professional to review `/privacy`, then fill in the [NEEDED] parts of the privacy notice, About and Disclosure pages.

## Updating the site later

| You want to... | Do this |
|---|---|
| Add or edit a review, guide, product or category | Use the admin area. Changes show straight away, with no redeploy |
| Read contact messages | Go to Admin, then Messages, and mark each one handled |
| Export your email list | Go to Admin, then Subscribers, then Export CSV |
| Add a writer | Invite them in Supabase, then give them the `author` role (Part 1, step 6, with `'author'`) |
| Change design or code | Change the files on GitHub (or ask me). Cloudflare rebuilds the site automatically when the published branch changes |
| Restore from a backup | Follow `docs/BACKUP.md`, section "Restore" |

## Keeping it healthy

- Supabase free projects **pause after 7 days with no activity**. Visitors keep the project awake. If it pauses, press **Restore** in the dashboard.
- Run `npm audit` and the Supabase **Advisors** check every month.
- Amazon closes new Associates accounts that make fewer than 3 qualifying sales in their first 180 days.
- The test project `affiliate-site-dev` can be deleted once the live site works. I'll ask before deleting anything.
