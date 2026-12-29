#!/usr/bin/env bash
# Checks the security headers on every route of the running preview (default http://localhost:4321).
SITE=${SITE:-http://localhost:4321}
fail=0
for p in / /reviews /guides /about /contact /disclosure /privacy /subscribe/confirm /unsubscribe /no-such-page /sitemap.xml /robots.txt /admin /admin/login /favicon.svg; do
  h=$(curl -s -D - -o /dev/null "$SITE$p" | tr -d '\r')
  miss=""
  for k in content-security-policy strict-transport-security x-content-type-options referrer-policy permissions-policy x-frame-options; do
    echo "$h" | grep -qi "^$k:" || miss="$miss $k"
  done
  case $p in /admin*) echo "$h" | grep -qi '^x-robots-tag: noindex' || miss="$miss x-robots-tag";; esac
  if [ -n "$miss" ]; then echo "FAIL $p missing:$miss"; fail=1; else echo "PASS $p $(echo "$h" | head -1)"; fi
done
exit $fail
