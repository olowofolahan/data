# uko

uko is an Amazon Associates review site for clothing and accessories. The website uses Astro, hosted on Cloudflare, with Supabase for the database, logins, images and form functions.

> This repository also holds two older files, `cholesterol.sav` and `wbc.sav`, that have nothing to do with the website. They were left untouched.

| Where | What |
|---|---|
| `src/`, `public/` | The website: pages, admin area, styles |
| `supabase/` | Database setup (migrations), access rules, form functions, test data, back-end tests |
| `tests/e2e/` | Security and browser tests |
| `reports/` | Latest security and test reports |
| `docs/PLAN.md` | The approved plan |
| `docs/CONTRACT.md` | How the front end and back end connect |
| `docs/PUBLISHING.md` | **Plain-language guide to publishing and updating** |
| `docs/BACKUP.md` | Backups and restore steps |

## Run it locally

You need Node 22.

```
npm install
cp .env.example .env
npm run build
npx astro preview        # http://localhost:4321
```

Then build with `USE_SAMPLE_DATA=1 npm run build` to use made-up content without Supabase.

**Tests:**
- `cd supabase/tests && npm install && npm test`
- `cd tests/e2e && npm install && npm test`

Only the **publishable** Supabase key ever belongs in this project. Secret keys live in the Supabase and Cloudflare dashboards.
