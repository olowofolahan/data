// Runs the 20 agreed checks in a real Chromium browser.
// Usage: node tools/check.js
const { chromium, devices } = require("playwright");
const path = require("path");
const fs = require("fs");

const ROOT = path.resolve(__dirname, "..");
const TF = (f) => path.join(__dirname, "testfiles", f);
const URL = "file://" + path.join(ROOT, "index.html");
const results = [];
function record(n, name, ok, detail) { results.push({ n, name, ok, detail }); }

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ acceptDownloads: true, ...opts });
  await ctx.setOffline(true); // check 20: everything must work with no internet
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("dialog", (d) => { errors.push("DIALOG:" + d.message()); d.dismiss(); });
  await page.goto(URL);
  return { ctx, page, errors };
}
const upload = (page, files) => page.setInputFiles("#file", files.map(TF));
const done = (page) => page.waitForFunction(() => document.getElementById("status").textContent === "", null, { timeout: 30000 });
async function itemsByDiv(page) {
  return page.$$eval("#groups details", (ds) => ds.map((d) => ({
    title: d.querySelector("summary span").textContent,
    items: [...d.querySelectorAll("li")].map((li) => ({ text: li.firstChild.textContent, meta: li.querySelector(".meta").textContent })),
  })));
}
const findItem = (groups, re) => { for (const g of groups) for (const i of g.items) if (re.test(i.text)) return { g: g.title, ...i }; return null; };
const msgs = (page) => page.$$eval("#messages .msg", (m) => m.map((x) => x.textContent));

(async () => {
  const browser = await chromium.launch();

  // ---------- Desktop, sample set ----------
  let { ctx, page, errors } = await newPage(browser, { viewport: { width: 1280, height: 900 } });

  // 18: empty state
  {
    const emptyVisible = await page.isVisible("#empty");
    const resultsHidden = !(await page.isVisible("#results"));
    const sampleBtn = await page.isVisible("#sample");
    const csvDisabled = await page.isDisabled("#csv");
    const anyMsg = (await msgs(page)).length;
    record(18, "Empty state explains & offers sample", emptyVisible && resultsHidden && sampleBtn && csvDisabled && anyMsg === 0 && errors.length === 0,
      { emptyVisible, resultsHidden, sampleBtn, csvDisabled, anyMsg, errors });
  }

  await upload(page, ["sample-set.pdf"]); await done(page);
  let groups = await itemsByDiv(page);
  // 1
  {
    const titles = groups.map((g) => g.title);
    const need = ["03", "08", "09", "22", "23", "26"];
    const missing = need.filter((d) => !titles.some((t) => t.startsWith("Div " + d)));
    record(1, "Finds the expected divisions", missing.length === 0, { titles, missing });
  }
  // 2
  {
    const exp = [[/2x2 ACT ceiling/, "09"], [/Rooftop unit RTU-1/, "23"], [/Water heater WH-1/, "22"],
      [/200A panelboard/, "26"], [/#5 rebar @ 12 in\. o\.c\./, "03"], [/Hollow metal door frame/, "08"]];
    const bad = exp.map(([re, d]) => { const f = findItem(groups, re); return f && f.g.startsWith("Div " + d) ? null : { re: String(re), want: d, got: f && f.g }; }).filter(Boolean);
    record(2, "Correct placement of 6 known items", bad.length === 0, bad);
  }
  // 3
  {
    const all = groups.flatMap((g) => g.items);
    const bad = all.filter((i) => !/Sheet \S+/.test(i.meta) || !/page \d/.test(i.meta));
    const assigned = groups.filter((g) => g.title.startsWith("Div")).flatMap((g) => g.items);
    const noMatchBy = assigned.filter((i) => !/keyword "|by sheet/.test(i.meta));
    const rebar = findItem(groups, /rebar/);
    record(3, "Every line shows sheet, page and match reason", all.length > 0 && bad.length === 0 && noMatchBy.length === 0 && /S-201/.test(rebar.meta) && /keyword "rebar"/.test(rebar.meta),
      { bad, noMatchBy, rebar });
  }
  // 4
  {
    const f = findItem(groups, /Coordinate final locations with owner/);
    record(4, "Sheet-prefix fallback (E-501 → 26, marked by sheet)", !!f && f.g.startsWith("Div 26") && /by sheet E-501/.test(f.meta), f);
  }
  // 5
  {
    const f = findItem(groups, /Owner to furnish and hang artwork/);
    record(5, "Unmatched text kept in Unassigned", !!f && /^Unassigned/.test(f.g), f);
  }
  // 6
  {
    const all = groups.flatMap((g) => g.items).filter((i) => /Verify all dimensions in field/.test(i.text));
    const f = findItem(groups, /Verify all dimensions in field/);
    const ok = all.length === 1 && ["A-101", "S-201", "E-501"].every((s) => all[0].meta.includes(s)) && /^Unassigned/.test(f.g);
    record(6, "Repeated note listed once with all sheets (general note → Unassigned)", ok, { all, group: f && f.g });
  }
  // 8 CSV
  let csvText;
  {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#csv")]);
    const p = await dl.path(); csvText = fs.readFileSync(p, "utf8").replace(/^\ufeff/, "");
    const rows = parseCsv(csvText).filter((r) => r.length > 1 || r[0] !== "");
    const header = rows[0].join("|");
    const onScreen = groups.filter((g) => g.title.startsWith("Div")).reduce((n, g) => n + g.items.length, 0);
    const widths = new Set(rows.map((r) => r.length));
    const gyp = rows.find((r) => /Type X gypsum board, both sides/.test(r[2]));
    const ok = header === "Division|Trade|Scope item|Sheet(s)|Page(s)|Matched by" && rows.length - 1 === onScreen &&
      widths.size === 1 && gyp && gyp[2] === '5/8" Type X gypsum board, both sides, full height to deck' && gyp[0] === "09";
    record(8, "CSV columns, row count, commas/quotes intact", ok, { header, csvRows: rows.length - 1, onScreen, widths: [...widths], gyp, file: dl.suggestedFilename() });
  }
  // 9 filter
  {
    await page.fill("#filter", "door");
    const g2 = await itemsByDiv(page);
    const all = g2.flatMap((g) => g.items);
    const summary = await page.textContent("#summary");
    const ok = all.length > 0 && all.every((i) => /door/i.test(i.text + i.meta)) && /matching “door”/.test(summary) &&
      parseInt(summary) === g2.filter((g) => g.title.startsWith("Div")).reduce((n, g) => n + g.items.length, 0);
    await page.fill("#filter", "");
    const restored = (await itemsByDiv(page)).flatMap((g) => g.items).length === groups.flatMap((g) => g.items).length;
    record(9, "Search filters items and updates counts", ok && restored, { shown: all.map((i) => i.text), summary, restored });
  }
  // 16 script-looking text
  {
    await upload(page, ["script-text.pdf"]); await done(page);
    const g3 = await itemsByDiv(page);
    const txt = g3.flatMap((g) => g.items).map((i) => i.text);
    const injected = await page.$$eval("#groups script, #groups img", (e) => e.length);
    const dialogs = errors.filter((e) => e.startsWith("DIALOG"));
    record(16, "Script-like text shown as plain text", txt.some((t) => t.includes("<script>alert(1)</script>")) && injected === 0 && dialogs.length === 0, { txt, injected, dialogs });
  }
  // 12, 13, 14, 15 bad input: must keep the earlier results
  await upload(page, ["sample-set.pdf"]); await done(page);
  const before = JSON.stringify(await itemsByDiv(page));
  for (const [n, name, file, re] of [
    [12, "Non-PDF (jpg) rejected clearly", "photo.jpg", /not a PDF/i],
    [12, "Non-PDF (renamed .txt) rejected clearly", "renamed-text.pdf", /not a PDF/i],
    [13, "Corrupt PDF handled", "corrupt.pdf", /couldn't read this file/i],
    [14, "Scanned PDF explained, no fake success", "scanned.pdf", /no readable text found.*scan/i],
    [15, "Password PDF explained", "password.pdf", /password/i],
  ]) {
    await upload(page, [file]); await done(page);
    const m = await msgs(page);
    const kept = JSON.stringify(await itemsByDiv(page)) === before;
    const stillWorks = await page.isEnabled("#sample");
    record(n, name, m.length === 1 && re.test(m[0]) && kept && stillWorks && errors.filter((e) => !e.startsWith("DIALOG")).length === 0, { m, kept, errors });
  }
  // 7 multiple files
  {
    await upload(page, ["part1-arch-struct.pdf", "part2-mep.pdf"]); await done(page);
    const g = await itemsByDiv(page);
    const sheets = new Set(g.flatMap((x) => x.items).flatMap((i) => (i.meta.match(/[ASMPE]-\d{3}/g) || [])));
    const sameAsSingle = JSON.stringify(g.map((x) => [x.title, x.items.map((i) => i.text).sort()])) ===
      JSON.stringify(JSON.parse(before).map((x) => [x.title, x.items.map((i) => i.text).sort()]));
    record(7, "Two PDFs combine into one result", ["A-101", "S-201", "M-301", "P-401", "E-501"].every((s) => sheets.has(s)) && sameAsSingle, { sheets: [...sheets], sameAsSingle });
  }
  // 17 large set + progress
  {
    const seen = new Set();
    const poll = setInterval(async () => { try { seen.add(await page.textContent("#status")); } catch {} }, 50);
    const t0 = Date.now();
    await upload(page, ["big-60-pages.pdf"]); await done(page);
    const secs = (Date.now() - t0) / 1000; clearInterval(poll);
    const progress = [...seen].filter((s) => /page \d+ of 60/.test(s));
    const n = (await itemsByDiv(page)).flatMap((g) => g.items).length;
    record(17, "60-page set < 15 s with progress", secs < 15 && progress.length >= 2 && n > 0, { secs, progressSamples: progress.slice(0, 3), items: n });
  }
  // 19 no-match PDF
  {
    await upload(page, ["no-match.pdf"]); await done(page);
    const summary = await page.textContent("#summary");
    const g = await itemsByDiv(page);
    const un = g.find((x) => /^Unassigned/.test(x.title));
    const unOpen = await page.$eval("details.unassigned", (d) => d.open).catch(() => false);
    const csvDisabled = await page.isDisabled("#csv");
    record(19, "No-match PDF: clear message, Unassigned offered, CSV disabled",
      /No scope items recognised/.test(summary) && un && un.items.length >= 2 && unOpen && csvDisabled && g.length === 1, { summary, un, unOpen, csvDisabled });
  }
  // 20 offline: the whole run above was offline; confirm the sample button also works and no request left the device
  {
    const requests = [];
    page.on("request", (r) => { if (!r.url().startsWith("file:") && !r.url().startsWith("blob:") && !r.url().startsWith("data:")) requests.push(r.url()); });
    await page.click("#sample"); await done(page);
    const n = (await itemsByDiv(page)).flatMap((g) => g.items).length;
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8") + fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
    const remote = html.match(/(src|href)=["']https?:/g) || [];
    record(20, "Works offline, no network requests", n > 0 && requests.length === 0 && remote.length === 0 && errors.length === 0, { n, requests, remote, errors });
  }
  await ctx.close();

  // ---------- Phone ----------
  ({ ctx, page, errors } = await newPage(browser, { ...devices["iPhone 13"] }));
  {
    const sideScrollEmpty = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await page.tap("#sample"); await done(page);
    const vw = await page.evaluate(() => window.innerWidth);
    const sideScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    const fontPx = await page.$eval("#groups li", (e) => parseFloat(getComputedStyle(e).fontSize));
    const tapTargets = await page.$$eval("label.btn, button, summary, #filter", (els) => els.map((e) => ({ t: e.textContent.trim().slice(0, 30) || e.id, h: e.getBoundingClientRect().height })));
    const small = tapTargets.filter((t) => t.h < 44);
    const sum = page.locator("#groups summary").first();
    const det = page.locator("#groups details").first();
    await sum.tap(); const closed = !(await det.evaluate((d) => d.open));
    await sum.tap(); const reopened = await det.evaluate((d) => d.open);
    await page.screenshot({ path: path.join(__dirname, "phone-screenshot.png"), fullPage: false });
    record(10, "Phone layout: no side scroll, readable, 44px taps, collapsible", vw <= 400 && !sideScrollEmpty && !sideScroll && fontPx >= 16 && small.length === 0 && closed && reopened,
      { vw, sideScrollEmpty, sideScroll, fontPx, small, closed, reopened });
  }
  {
    await upload(page, ["sample-set.pdf"]); await done(page);
    const n = (await itemsByDiv(page)).filter((g) => g.title.startsWith("Div")).reduce((a, g) => a + g.items.length, 0);
    await page.locator("#filter").tap(); await page.keyboard.type("panel");
    const filtered = (await itemsByDiv(page)).flatMap((g) => g.items).map((i) => i.text);
    await page.fill("#filter", "");
    const [dl] = await Promise.all([page.waitForEvent("download"), page.tap("#csv")]);
    const rows = parseCsv(fs.readFileSync(await dl.path(), "utf8").replace(/^\ufeff/, "")).filter((r) => r.length > 1);
    record(11, "Phone: upload → search → CSV download works", n > 0 && rows.length - 1 === n && filtered.length >= 1 && filtered.every((t) => /panel/i.test(t)) && errors.length === 0,
      { n, csvRows: rows.length - 1, filtered, errors });
  }
  await ctx.close();
  await browser.close();

  results.sort((a, b) => a.n - b.n);
  let pass = 0;
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  #${r.n} ${r.name}`);
    if (!r.ok) console.log("      " + JSON.stringify(r.detail).slice(0, 1500));
    else pass++;
  }
  const uniq = new Set(results.map((r) => r.n));
  console.log(`\n${pass}/${results.length} assertions passed, covering checks: ${[...uniq].sort((a, b) => a - b).join(",")}`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });

function parseCsv(s) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
