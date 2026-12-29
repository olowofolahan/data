# Backups and restore

Supabase's free plan makes no backups you can download. This project runs its own: every night at 03:17 UTC a GitHub Action copies the database, locks the copy with a passphrase and keeps it for 30 days.

What is in a backup:
- all site content: posts, products, categories, settings, click counts
- contact messages and email subscribers
- staff logins (the `auth` tables), so admins and authors can still sign in after a restore

What is NOT in a backup:
- **uploaded image files.** The database only stores their names. See "Images" below.
- rate-limit counters and short-lived sign-in sessions (not needed)

## 1. One-time setup (about 10 minutes)

You need two values. Neither ever goes in chat or in a file in the project.

**A. The database address (`SUPABASE_DB_URL`)**
1. Open your project in the Supabase dashboard and click **Connect** at the top.
2. Choose **Session pooler** (GitHub's machines can't reach the "Direct" address).
3. Copy the URI. It looks like `postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-<region>.pooler.supabase.com:5432/postgres`.
4. Replace `[YOUR-PASSWORD]` with your database password. If you don't know it, reset it under **Project Settings > Database**.

**B. A backup passphrase (`BACKUP_PASSPHRASE`)**
Make up a long passphrase (at least 5 random words). **Store it in your password manager.** If you lose it, every backup becomes unreadable. Nobody, including GitHub or Supabase, can recover it.

**Add both to GitHub**
1. On GitHub, open the repository, then **Settings > Secrets and variables > Actions**.
2. Click **New repository secret**. Name: `SUPABASE_DB_URL`. Value: the address from step A. Save.
3. Click **New repository secret** again. Name: `BACKUP_PASSPHRASE`. Value: your passphrase. Save.

Keep the repository **private**. Backups are encrypted, but there's no reason to publish them.

## 2. Run a backup now

1. On GitHub, open the **Actions** tab.
2. Click **Database backup** on the left, then **Run workflow**.
3. After a minute or two you get a green tick. Click the run; the file `uko-db-backup-<number>` is listed under **Artifacts**.

If the run fails with "Secret ... is not set", go back to section 1.
GitHub emails you when a scheduled run fails. Read those emails.

## 3. Restore

Use this if data was deleted or damaged, or the project was lost. It restores into a **new, empty** Supabase project, so the broken one stays untouched until you're sure.

You need a computer with `psql` 17 and `gpg` installed (on a Mac: `brew install postgresql@17 gnupg`; on Windows use WSL).

1. **Download** the backup: Actions tab > pick a run > Artifacts > `uko-db-backup-<number>`. You get a zip; unzip it to get `uko-backup.tar.gz.gpg`.
2. **Decrypt** it (it asks for your passphrase):
   ```
   gpg -o uko-backup.tar.gz -d uko-backup.tar.gz.gpg
   mkdir restore && tar xzf uko-backup.tar.gz -C restore
   ```
   You now have `restore/data.sql`, `restore/schema.sql` and `restore/CREATED_AT`.
3. **Create a new Supabase project** (free) in the dashboard. Note its database password.
4. **Build the empty tables** from the project's migrations. In the new project open **SQL Editor**, then paste and run each file in `supabase/migrations/` **in filename order** (000001, 000002, ...). Do not run `supabase/seed.sql`; that file is fake test data.
5. **Load the data.** Get the new project's Session pooler address (as in section 1A), then run:
   ```
   psql "<NEW_DB_URL>" -v ON_ERROR_STOP=1 -c "delete from public.settings"
   psql "<NEW_DB_URL>" -v ON_ERROR_STOP=1 --single-transaction \
     -c "set session_replication_role = replica" -f restore/data.sql
   ```
   The first command clears the empty settings row the migrations made, so the backed-up one can go in. If anything fails, the second command changes nothing (single transaction), so you can fix the problem and run it again.
6. **Check it worked** (in the new project's SQL Editor):
   ```
   select (select count(*) from public.posts) posts, (select count(*) from public.products) products,
          (select count(*) from public.subscribers) subscribers, (select count(*) from auth.users) logins;
   ```
   The numbers should match the old site (the dashboard's Table Editor shows them).
7. **Finish setting up the new project:** redo the Edge Function secrets and dashboard settings listed in `supabase/README.md`, deploy the Edge Functions, then change `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_PUBLISHABLE_KEY` on your hosting to the new project's values (see `docs/PUBLISHING.md`).
8. Staff sign in with their old passwords. Their authenticator app still works (the 2-step factors are restored).

## 4. Test a restore (do this once now, then every 3 months)

A backup you have never restored is a hope, not a backup.
1. Run a backup (section 2).
2. Follow section 3 into a **throwaway** free project.
3. Compare the counts in step 6 with the live project. Sign in to `/admin` against the throwaway project if you like.
4. Delete the throwaway project (Project Settings > General > Delete project). Free accounts allow only 2 active projects.
5. Write the date in the table below.

| Date tested | Backup used | Result |
|---|---|---|
| [NEEDED] | | |

The restore steps above were checked on 2026-12-29 against a local PostgreSQL 16 database with stand-ins for Supabase's own tables: migrations built every table with row level security on, the data loaded, and the counts matched. That is not a substitute for your own test against a real Supabase project.

## Images

Uploaded images live in Supabase Storage, not in the database, so the nightly job doesn't copy them. Most product images are Amazon SiteStripe links, which need no backup. For your own uploads: in the dashboard open **Storage > images**, and download the folders now and then. After a restore, upload them to the new project's `images` bucket with the same folder and file names.
