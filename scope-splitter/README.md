# Scope Splitter

Reads text-based PDF drawings in the browser, pulls out note/callout lines and
sorts them into CSI MasterFormat divisions. Download the result as CSV.

- **Use:** open `index.html` in a browser (double-click works). Nothing is uploaded; works offline.
- **How it sorts:** keyword rules in `rules.js` (longest keyword wins). If no keyword
  matches, the sheet discipline is used (E- → 26, M- → 23, P- → 22 …) only when every
  sheet the line appears on agrees. Everything else goes to **Unassigned** for review.
- **Limits:** scanned/image-only PDFs have no text and are rejected with a message.
  Keyword rules are a first pass: always check against the drawings.
- **Tests:** `python3 tools/make_samples.py` (makes fake drawings), then `node tools/check.js`
  (runs the 20 agreed checks in Chromium, desktop + iPhone emulation, offline).

Bundled: pdf.js 3.11.174 (Apache-2.0, `vendor/`), run with `isEvalSupported: false`.
