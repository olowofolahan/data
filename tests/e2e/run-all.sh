#!/usr/bin/env bash
# Runs every uko security and browser test. From the repo root:  cd tests/e2e && npm install && npm test
set -u
cd "$(dirname "$0")"
ROOT=../..
export NODE_USE_ENV_PROXY=1
fail=0
echo "== unit: sanitiser, CSV, JSON-LD"
node --no-warnings --experimental-strip-types --test security/xss-unit.test.mjs || fail=1
echo "== live Supabase: RLS, storage, functions, auth"
node --no-warnings --test --test-concurrency=1 security/rls.test.mjs security/storage.test.mjs security/functions-auth.test.mjs || fail=1
echo "== build with sample data and start preview"
(cd "$ROOT" && USE_SAMPLE_DATA=1 npm run build >/dev/null) || { echo "build failed"; exit 1; }
(cd "$ROOT" && npx astro preview --port 4321 >/dev/null 2>&1 &)
for i in $(seq 1 30); do curl -fs -o /dev/null http://localhost:4321/ && break; sleep 1; done
echo "== headers (curl)"
bash headers.sh || fail=1
echo "== browser: public pages, forms, live admin"
node --no-warnings browser/run.mjs || fail=1
(cd "$ROOT" && npx astro preview stop >/dev/null 2>&1) || pkill -f 'astro preview' || true
exit $fail
