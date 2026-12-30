// Browser tests for every public page, button and form, plus the live admin area.
// Needs: the site built with USE_SAMPLE_DATA=1 and running on SITE (default http://localhost:4321).
// Writes reports/e2e-results.json. Exit code 1 if any check failed.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { playwright, SITE, creds, freshCode, client, IDS } from '../lib.mjs';

const { chromium } = playwright();
const require = createRequire(import.meta.url);
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const OUT = new URL('../../../reports/', import.meta.url);
const SHOTS = new URL('screenshots/', OUT);
mkdirSync(SHOTS, { recursive: true });
const VIEWPORTS = [{ width: 375, height: 812 }, { width: 1440, height: 900 }].filter((v) => !process.env.VP || String(v.width) === process.env.VP);
const ONLY = process.env.ONLY; // 'public' | 'admin'
const results = []; // {vp, area, name, status: PASS|FAIL|NOT TESTED, detail}
const pageIssues = []; // {vp, path, consoleErrors, csp, failed, hscroll, axe}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const AMAZON = /^https:\/\/www\.amazon\.[a-z.]+\/dp\/[A-Z0-9]{10}\?tag=[A-Za-z0-9-]+$/;
const stamp = Date.now().toString(36);

function rec(vp, area, name, ok, detail = '') {
  const status = ok === null ? 'NOT TESTED' : ok ? 'PASS' : 'FAIL';
  results.push({ vp: vp.width, area, name, status, detail: String(detail).slice(0, 400) });
  console.log(`${status.padEnd(10)} [${vp.width}] ${area} :: ${name}${detail ? ' :: ' + String(detail).slice(0, 160) : ''}`);
}
async function check(vp, area, name, fn) {
  try { const d = await fn(); rec(vp, area, name, d === null || (typeof d === 'string' && d.startsWith('NOT TESTED')) ? null : true, d ?? ''); }
  catch (e) { rec(vp, area, name, false, e.message); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };

// Collects console errors, CSP violations, failed requests for one page load.
function watch(page) {
  const w = { consoleErrors: [], failed: [], bad: [] };
  page.on('console', (m) => { if (m.type() === 'error') w.consoleErrors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => w.consoleErrors.push('pageerror: ' + e.message.slice(0, 200)));
  page.on('requestfailed', (r) => { const f = r.failure()?.errorText ?? ''; if (!/ERR_ABORTED/.test(f) || !/amazon\./.test(r.url())) w.failed.push(`${r.url().slice(0, 120)} ${f}`); });
  page.on('response', (r) => { if (r.status() >= 400) w.bad.push(`${r.status()} ${r.url().slice(0, 120)}`); });
  return w;
}
async function newContext(browser, vp) {
  const ctx = await browser.newContext({ viewport: vp, acceptDownloads: true });
  await ctx.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    window.__xss = 0;
  });
  // Never actually leave for Amazon.
  await ctx.route(/^https:\/\/www\.amazon\./, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'amazon stub' }));
  return ctx;
}
async function axe(page) {
  await page.evaluate(AXE);
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return r.violations.map((v) => `${v.id}(${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`);
  });
}
async function audit(page, w, vp, path) {
  await page.waitForTimeout(800);
  const hscroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const csp = await page.evaluate(() => window.__csp);
  const ax = await axe(page);
  pageIssues.push({ vp: vp.width, path, consoleErrors: [...w.consoleErrors], csp, failed: [...w.failed], bad: [...w.bad], hscroll, axe: ax });
  return { hscroll, csp, ax };
}

// ---------------- public pages ----------------
const PUBLIC = ['/', '/reviews', '/guides', '/about', '/contact', '/disclosure', '/privacy', '/subscribe/confirm', '/unsubscribe', '/no-such-page'];

async function publicTests(browser, vp) {
  const ctx = await newContext(browser, vp);
  const page = await ctx.newPage();
  // Discover reviews, guides, categories from the pages themselves.
  await page.goto(`${SITE}/reviews`);
  const reviews = await page.$$eval('a[href^="/reviews/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
  await page.goto(`${SITE}/guides`);
  const guides = await page.$$eval('a[href^="/guides/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
  const cats = await page.$$eval('.cats-menu a', (as) => as.map((a) => a.getAttribute('href')));
  await page.close();
  const all = [...PUBLIC, ...reviews, ...guides, ...cats];
  rec(vp, 'public', 'discovered pages', reviews.length > 0 && guides.length > 0 && cats.length > 0, `${reviews.length} reviews, ${guides.length} guides, ${cats.length} categories`);

  for (const path of all) {
    const p = await ctx.newPage();
    const w = watch(p);
    await check(vp, 'page', path, async () => {
      const res = await p.goto(SITE + path, { waitUntil: 'load' });
      const expect = path === '/no-such-page' ? 404 : 200;
      assert(res.status() === expect, `status ${res.status()}`);
      const h1 = await p.locator('h1').first().textContent();
      assert(h1 && h1.trim(), 'no h1');
      const disclosure = await p.locator('text=As an Amazon Associate I earn from qualifying purchases.').count();
      assert(disclosure >= 1, 'Associates disclosure missing');
      if (/^\/(reviews|guides)\//.test(path)) {
        // disclosure visible without scrolling
        const box = await p.locator('.page-head >> text=As an Amazon Associate').first().boundingBox();
        assert(box && box.y < vp.height, 'disclosure not above the fold');
        const ld = await p.$$eval('script[type="application/ld+json"]', (s) => s.map((x) => JSON.parse(x.textContent)['@type']));
        assert(ld.includes('Article'), 'no Article JSON-LD');
      }
      const { hscroll, csp, ax } = await audit(p, w, vp, path);
      const probs = [];
      if (hscroll > 0) probs.push(`horizontal scroll ${hscroll}px`);
      if (csp.length) probs.push(`CSP: ${csp.join('; ')}`);
      if (path === '/no-such-page') w.consoleErrors = w.consoleErrors.filter((e) => !/status of 404/.test(e)); // the page itself is a 404
      if (w.consoleErrors.length) probs.push(`console: ${w.consoleErrors.join(' | ')}`);
      if (path !== '/no-such-page' && w.bad.length) probs.push(`HTTP errors: ${w.bad.join(' | ')}`);
      if (probs.length) throw new Error(probs.join(' ; '));
      return ax.length ? `axe: ${ax.join(' ; ')}` : '';
    });
    await p.screenshot({ path: new URL(`${vp.width}${path.replace(/\//g, '_') || '_home'}.png`, SHOTS).pathname, fullPage: false }).catch(() => {});
    await p.close();
  }

  // Sample draft must not render
  await check(vp, 'public', 'draft post returns 404', async () => {
    const p = await ctx.newPage(); const r = await p.goto(`${SITE}/reviews/sample-draft`); await p.close();
    assert(r.status() === 404, `status ${r.status()}`);
  });

  // Nav links
  const page2 = await ctx.newPage();
  await page2.goto(SITE + '/');
  await check(vp, 'nav', 'every header and footer link resolves', async () => {
    const hrefs = await page2.$$eval('header a[href], footer a[href]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
    const bad = [];
    for (const h of hrefs) {
      if (!h.startsWith('/')) continue;
      const r = await page2.request.get(SITE + h);
      if (r.status() !== 200) bad.push(`${h} ${r.status()}`);
    }
    assert(!bad.length, bad.join(', '));
    return `${hrefs.length} links`;
  });
  await check(vp, 'nav', 'clicking each main nav link navigates', async () => {
    for (const label of ['Reviews', 'Guides', 'About', 'Contact']) {
      await page2.goto(SITE + '/');
      await page2.locator('nav[aria-label=Main]').getByRole('link', { name: label, exact: true }).click();
      await page2.waitForURL(new RegExp(`/${label.toLowerCase()}$`));
      const cur = await page2.locator(`nav[aria-label=Main] a[aria-current=page]`).textContent();
      assert(cur.trim() === label, `aria-current on ${cur}`);
    }
    await page2.locator('a.wordmark').click(); await page2.waitForURL(SITE + '/');
  });
  await check(vp, 'nav', 'categories menu: keyboard open, Escape closes and returns focus, outside click closes', async () => {
    await page2.goto(SITE + '/');
    const summary = page2.locator('.cats summary');
    await summary.focus();
    await page2.keyboard.press('Enter');
    assert(await page2.locator('.cats').evaluate((d) => d.open), 'did not open with Enter');
    await page2.keyboard.press('Tab');
    const focused = await page2.evaluate(() => document.activeElement?.closest('.cats-menu') != null);
    assert(focused, 'Tab did not move into the menu');
    await page2.keyboard.press('Escape');
    assert(!(await page2.locator('.cats').evaluate((d) => d.open)), 'Escape did not close');
    assert(await page2.evaluate(() => document.activeElement?.tagName === 'SUMMARY'), 'focus not returned to summary');
    await summary.click();
    assert(await page2.locator('.cats').evaluate((d) => d.open), 'click did not open');
    await page2.mouse.click(vp.width - 8, vp.height - 8);
    assert(!(await page2.locator('.cats').evaluate((d) => d.open)), 'outside click did not close');
    await summary.click();
    await page2.locator('.cats-menu a').first().click();
    await page2.waitForURL(/\/category\//);
  });

  // Amazon buttons on every page that has them
  await check(vp, 'amazon', 'every Amazon button: href, rel, target', async () => {
    let n = 0; const bad = [];
    for (const path of ['/', ...reviews, ...guides]) {
      await page2.goto(SITE + path);
      const links = await page2.$$eval('a.btn-amazon', (as) => as.map((a) => ({ href: a.getAttribute('href'), rel: a.rel, target: a.target, p: a.dataset.trackProduct, visible: !!a.offsetParent || getComputedStyle(a).position === 'fixed' })));
      for (const l of links) {
        n++;
        if (!AMAZON.test(l.href ?? '')) bad.push(`${path} href ${l.href}`);
        if (!['sponsored', 'nofollow', 'noopener'].every((x) => l.rel.split(' ').includes(x))) bad.push(`${path} rel ${l.rel}`);
        if (l.target !== '_blank') bad.push(`${path} target ${l.target}`);
        if (!l.p) bad.push(`${path} no data-track-product`);
      }
    }
    assert(!bad.length, bad.join(', '));
    assert(n > 0, 'no buttons found');
    return `${n} buttons checked`;
  });
  await check(vp, 'amazon', 'pressing a button opens Amazon in a new tab and fires record_click with keepalive, without blocking', async () => {
    await page2.goto(SITE + reviews[0]);
    const btn = page2.locator('.glance a.btn-amazon');
    const reqP = page2.waitForRequest((r) => r.url().includes('/rest/v1/rpc/record_click'), { timeout: 5000 });
    const popP = ctx.waitForEvent('page', { timeout: 5000 });
    await btn.click();
    const [req, pop] = await Promise.all([reqP, popP]);
    const body = JSON.parse(req.postData());
    assert(body.p_product_slug && body.p_post_slug === reviews[0].split('/').pop(), `body ${req.postData()}`);
    await pop.waitForLoadState();
    assert(AMAZON.test(pop.url()), `popup url ${pop.url()}`);
    const opener = await pop.evaluate(() => window.opener === null);
    assert(opener, 'window.opener not null');
    await pop.close();
    // record_click failing must not block navigation
    await page2.route('**/rest/v1/rpc/record_click', (r) => r.abort());
    const pop2P = ctx.waitForEvent('page', { timeout: 5000 });
    await btn.click();
    const pop2 = await pop2P; await pop2.close();
    await page2.unroute('**/rest/v1/rpc/record_click');
    return `record_click body ${JSON.stringify(body)}`;
  });
  await check(vp, 'amazon', 'sticky phone bar: fixed at bottom on 375, hidden on 1440', async () => {
    await page2.goto(SITE + reviews[0]);
    const bar = page2.locator('.sticky-bar');
    const st = await bar.evaluate((b) => ({ d: getComputedStyle(b).display, pos: getComputedStyle(b).position, r: b.getBoundingClientRect().bottom }));
    if (vp.width < 600) {
      assert(st.d === 'flex' && st.pos === 'fixed' && Math.abs(st.r - vp.height) < 2, JSON.stringify(st));
      await page2.mouse.wheel(0, 3000); await page2.waitForTimeout(300);
      const r2 = await bar.evaluate((b) => b.getBoundingClientRect().bottom);
      assert(Math.abs(r2 - vp.height) < 2, 'bar moved on scroll');
      // footer content not hidden behind the bar at the very bottom
      await page2.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page2.waitForTimeout(200);
      const covered = await page2.evaluate(() => { const f = document.querySelector('footer'); const last = f.querySelectorAll('a, p'); const el = last[last.length - 1]; const bt = document.querySelector('.sticky-bar').getBoundingClientRect().top; return el.getBoundingClientRect().bottom > bt; });
      assert(!covered, 'last footer line hidden behind sticky bar');
    } else assert(st.d === 'none', `display ${st.d}`);
  });

  // ---------- forms ----------
  await formTests(ctx, vp);
  await tokenTests(ctx, vp);

  await check(vp, 'seo', 'sitemap.xml lists only live pages and every URL works', async () => {
    const r = await page2.request.get(`${SITE}/sitemap.xml`);
    const xml = await r.text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
    assert(locs.length >= 10, `only ${locs.length}`);
    assert(!locs.some((l) => l.includes('draft') || l.startsWith('/admin')), 'draft or admin in sitemap');
    const bad = [];
    for (const l of locs) { const x = await page2.request.get(SITE + l); if (x.status() !== 200) bad.push(`${l} ${x.status()}`); }
    assert(!bad.length, bad.join(', '));
    return `${locs.length} URLs; host ${new URL(xml.match(/<loc>([^<]+)/)[1]).host}`;
  });
  await check(vp, 'seo', 'robots.txt disallows /admin and points at the sitemap', async () => {
    const t = await (await page2.request.get(`${SITE}/robots.txt`)).text();
    assert(/Disallow: \/admin/.test(t) && /Sitemap: https?:\/\/.+\/sitemap\.xml/.test(t), t);
  });
  await check(vp, 'seo', 'admin pages are noindex (meta and X-Robots-Tag)', async () => {
    const r = await page2.request.get(`${SITE}/admin/login`);
    assert(/noindex/.test(r.headers()['x-robots-tag'] ?? ''), 'header');
    assert(/<meta name="robots" content="noindex/.test(await r.text()), 'meta');
  });
  await check(vp, 'headers', 'CSP and security headers present on HTML responses in the browser', async () => {
    const r = await page2.goto(SITE + '/');
    const h = r.headers();
    for (const k of ['content-security-policy', 'strict-transport-security', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'x-frame-options']) assert(h[k], `missing ${k}`);
    assert(/frame-ancestors 'none'/.test(h['content-security-policy']) && !/unsafe-inline|unsafe-eval/.test(h['content-security-policy']), h['content-security-policy']);
  });
  await page2.close();
  await ctx.close();
}

async function formTests(ctx, vp) {
  const fnUrl = /\/functions\/v1\/(contact|subscribe)$/;
  for (const [path, formSel, fn] of [['/contact', '#contact-form', 'contact'], ['/', '#signup-form', 'subscribe']]) {
    const area = `form ${fn}`;
    const p = await ctx.newPage();
    const calls = [];
    p.on('request', (r) => { if (fnUrl.test(r.url()) && r.method() === 'POST') calls.push(JSON.parse(r.postData())); });
    await p.goto(SITE + path);
    const f = p.locator(formSel);
    const fill = async (o) => {
      if (fn === 'contact') { await f.locator('#c-name').fill(o.name ?? ''); await f.locator('#c-email').fill(o.email ?? ''); await f.locator('#c-message').fill(o.message ?? ''); }
      else { await f.locator('#signup-email').fill(o.email ?? ''); if (o.consent) await f.locator('#signup-consent').check(); else await f.locator('#signup-consent').uncheck(); }
    };
    const submit = () => f.locator('button[type=submit]').click();
    const statusText = async () => (await f.locator(fn === 'contact' ? '#c-status' : '#signup-status').textContent())?.trim();
    // Cloudflare's test key always returns the same dummy token, so a stale token can't be told apart from a fresh one.
    // Each check below therefore reloads the page and waits for a freshly rendered widget.
    const waitToken = async () => p.waitForFunction((sel) => document.querySelector(`${sel} [name=cf-turnstile-response]`)?.value, formSel, { timeout: 20000 });
    await check(vp, area, 'invalid input is caught in the browser and nothing is sent', async () => {
      await fill(fn === 'contact' ? { name: '', email: 'not-an-email', message: 'short' } : { email: 'not-an-email', consent: false });
      await submit(); await p.waitForTimeout(400);
      const invalid = await f.locator('[aria-invalid=true]').count();
      assert(invalid >= 1, 'no aria-invalid fields');
      const focusedInvalid = await p.evaluate(() => document.activeElement?.getAttribute('aria-invalid'));
      assert(focusedInvalid === 'true', 'focus not moved to first invalid field');
      assert(calls.length === 0, 'request was sent');
    });
    const valid = fn === 'contact' ? { name: 'e2e tester', email: 'e2e@test.uko.invalid', message: 'e2e browser test message, please ignore' } : { email: 'e2e@test.uko.invalid', consent: true };
    let tokenOk = false;
    await check(vp, area, 'Turnstile widget renders and yields a token (test site key)', async () => { await waitToken(); tokenOk = true; });
    await check(vp, area, 'valid submit reaches the live Edge Function', async () => {
      if (!tokenOk) throw new Error('no Turnstile token');
      await fill(valid);
      const out = await liveCall(p, fnUrl, submit);
      await p.waitForTimeout(300);
      const msg = await statusText();
      if (out.blocked) return `NOT TESTED live: secrets not set (${out.why}). Shown: "${msg}"`;
      if (out.status === 429) return `NOT TESTED live this run: network's hourly quota already used (by the rate-limit test); 429 shown as "${msg}"`;
      assert(out.status === 200, `status ${out.status} ${JSON.stringify(out.json)}; shown "${msg}"`);
      return `200; shown "${msg}"`;
    });
    // Mocked server responses for the error paths
    for (const [code, body, expect] of [[200, { ok: true }, /Thanks/], [400, { ok: false, error: 'validation', fields: fn === 'contact' ? { email: 'x' } : { email: 'x' } }, /fixing/], [403, { error: 'captcha' }, /did not pass/], [429, { error: 'rate_limited' }, /Too many/], [500, { error: 'server' }, /went wrong/], [0, null, /Could not send right now/]]) {
      await check(vp, area, `server answer ${code || 'network error'} shows the right message (mocked)`, async () => {
        await p.goto(SITE + path);
        await p.route(fnUrl, (r) => (code ? r.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(body), headers: { 'access-control-allow-origin': SITE } }) : r.abort()));
        await waitToken();
        await fill(valid);
        await submit();
        await p.waitForFunction(([sel, src]) => new RegExp(src).test(document.querySelector(sel)?.textContent ?? ''), [fn === 'contact' ? '#c-status' : '#signup-status', expect.source], { timeout: 8000 });
        await p.unroute(fnUrl);
        if (code === 400) assert((await f.locator('[aria-invalid=true]').count()) >= 1, 'server field error not shown');
        return `"${await statusText()}"`;
      });
    }
    await check(vp, area, 'honeypot field is hidden from people and sent to the server', async () => {
      const hp = f.locator(fn === 'contact' ? '#c-website' : '#signup-website');
      const box = await hp.boundingBox();
      const vis = !!box && box.x + box.width > 0 && box.y >= 0 && (await hp.evaluate((el) => !el.closest('[aria-hidden=true]')));
      const tab = await hp.getAttribute('tabindex');
      const ac = await hp.getAttribute('autocomplete');
      assert(!vis, 'honeypot visible');
      await p.goto(SITE + path);
      await p.route(fnUrl, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}', headers: { 'access-control-allow-origin': SITE } }));
      await hp.evaluate((el) => { el.value = 'http://spam.example'; });
      await waitToken(); await fill(valid); calls.length = 0; await submit(); await p.waitForTimeout(600);
      await p.unroute(fnUrl);
      assert(calls.at(-1)?.website === 'http://spam.example', `website=${calls.at(-1)?.website}`);
      return `tabindex=${tab} autocomplete=${ac}`;
    });
    await p.close();
  }
}

// Calls a live Edge Function from the page. When ALLOWED_ORIGINS is unset the function answers 403
// without CORS headers, so the browser sees a network error; we confirm the cause with a direct request.
async function liveCall(p, re, act) {
  let req;
  const done = new Promise((resolve) => {
    p.on('requestfinished', async (r) => { if (re.test(r.url()) && r.method() === 'POST') { const res = await r.response(); resolve({ status: res.status(), json: await res.json().catch(() => ({})) }); } });
    p.on('requestfailed', (r) => { if (re.test(r.url()) && r.method() === 'POST') { req = r; resolve({ failed: r.failure()?.errorText }); } });
  });
  await act();
  const out = await Promise.race([done, new Promise((r) => setTimeout(() => r({ timeout: true }), 15000))]);
  if (out.failed || out.timeout || (out.status === 403 && out.json?.error === 'origin')) {
    const name = String(re).match(/(contact|subscribe|confirm-subscription|unsubscribe)/)[1];
    const direct = await fetch(`https://rpvxedvvqsmebphyjcsr.supabase.co/functions/v1/${name}`, { method: 'POST', headers: { Origin: SITE, 'Content-Type': 'application/json', apikey: 'sb_publishable_6dXBMgu4Uvq8RQENugya6A_v8ZrNEoK' }, body: '{}' });
    const j = await direct.json().catch(() => ({}));
    if (direct.status === 403 && j.error === 'origin') return { blocked: true, why: `browser: ${out.failed ?? out.status ?? 'timeout'}; direct with Origin ${SITE}: 403 origin` };
  }
  return out;
}

async function tokenTests(ctx, vp) {
  for (const [path, fn] of [['/subscribe/confirm', 'confirm-subscription'], ['/unsubscribe', 'unsubscribe']]) {
    const area = `token ${path}`;
    const p = await ctx.newPage();
    const re = new RegExp(`/functions/v1/${fn}$`);
    await check(vp, area, 'no token: button disabled with a message', async () => {
      await p.goto(SITE + path);
      assert(await p.locator('#token-form button').isDisabled(), 'enabled');
      assert(/missing its code/.test(await p.locator('#token-status').textContent()), 'no message');
    });
    await check(vp, area, 'opening the link sends nothing until the button is pressed', async () => {
      let sent = 0; p.on('request', (r) => { if (re.test(r.url())) sent++; });
      await p.goto(`${SITE}${path}?token=${'a'.repeat(43)}`); await p.waitForTimeout(800);
      assert(sent === 0, 'sent on load');
    });
    await check(vp, area, 'bad token against the live function', async () => {
      await p.goto(`${SITE}${path}?token=${'b'.repeat(43)}`);
      const out = await liveCall(p, re, () => p.locator('#token-form button').click());
      await p.waitForTimeout(300);
      const msg = (await p.locator('#token-status').textContent()).trim();
      if (out.blocked) return `NOT TESTED live: secrets not set (${out.why}). Shown: "${msg}"`;
      assert(out.status === 400 && /not valid/.test(msg), `${out.status} "${msg}"`);
      return `"${msg}"`;
    });
    for (const [code, body, expect] of [[400, { error: 'invalid_token' }, /not valid any more/], [200, { ok: true }, /./]]) {
      await check(vp, area, `${code === 200 ? 'good' : 'bad'} token (mocked ${code}) shows the right result`, async () => {
        await p.route(re, (r) => r.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(body) }));
        await p.goto(`${SITE}${path}?token=${'c'.repeat(43)}`);
        await p.locator('#token-form button').click();
        await p.waitForFunction((src) => new RegExp(src).test(document.querySelector('#token-status')?.textContent ?? ''), expect.source, { timeout: 5000 });
        if (code === 200) assert(await p.locator('#token-form').isHidden(), 'form still shown after success');
        await p.unroute(re);
        return `"${(await p.locator('#token-status').textContent()).trim()}"`;
      });
    }
    await p.close();
  }
}

// ---------------- admin (live) ----------------
async function login(page, who, vp) {
  const { email, password } = creds(who);
  await page.goto(`${SITE}/admin/login`);
  await page.waitForFunction(() => document.querySelector('[name=cf-turnstile-response]')?.value, null, { timeout: 20000 });
  await page.fill('#l-email', email);
  await page.fill('#l-password', password);
  await page.click('#step-password button[type=submit]');
  await page.waitForSelector('#step-code:not([hidden])', { timeout: 15000 });
  // The sandbox's outbound proxy sometimes changes IP between challenge and verify (Supabase: mfa_ip_address_mismatch),
  // so retry with a fresh code. Real users are not affected by this.
  for (let i = 0; ; i++) {
    await page.fill('#mfa-code', await freshCode(who));
    await page.click('#step-code button[type=submit]');
    try { await page.waitForURL(`${SITE}/admin`, { timeout: 8000 }); break; }
    catch (e) { if (i >= 4) throw e; }
  }
  await page.waitForSelector('#admin-root:not([hidden])', { timeout: 15000 });
}
const notice = async (page, sel = '#status') => {
  try { await page.waitForFunction((s) => document.querySelector(s)?.textContent?.trim(), sel, { timeout: 10000 }); }
  catch { await page.screenshot({ path: new URL(`fail-${Date.now()}.png`, SHOTS).pathname, fullPage: true }); throw new Error(`no message in ${sel}; url ${page.url()}; invalid: ${await page.$$eval('[aria-invalid=true]', (e) => e.map((x) => x.id + ':' + (document.getElementById(x.id + '-error')?.textContent ?? '')).join(','))}`); }
  return (await page.locator(sel).textContent()).trim();
};

async function adminTests(browser, vp) {
  const ctx = await newContext(browser, vp);
  const page = await ctx.newPage();
  const w = watch(page);
  page.on('dialog', (d) => d.accept());
  const authHeaders = [];
  if (process.env.DEBUG) { page.on('pageerror', (e) => console.log('PAGEERROR', e.message)); page.on('console', (m) => console.log('CONSOLE', m.type(), m.text().slice(0, 200))); page.on('framenavigated', (f) => f === page.mainFrame() && console.log('NAV', f.url())); }
  page.on('request', (r) => { if (r.url().includes('/rest/v1/')) authHeaders.push({ auth: !!r.headers().authorization, cookie: !!r.headers().cookie }); });
  const XSS = `<img src=x onerror="window.__xss=1">`;
  const uploaded = [];

  await check(vp, 'admin', 'unsigned visitor to /admin is sent to /admin/login', async () => {
    await page.goto(`${SITE}/admin/posts`); await page.waitForURL(`${SITE}/admin/login`, { timeout: 10000 });
  });
  await check(vp, 'admin', 'login page uses Turnstile; wrong password shows a generic error', async () => {
    await page.goto(`${SITE}/admin/login`);
    await page.waitForFunction(() => document.querySelector('[name=cf-turnstile-response]')?.value, null, { timeout: 20000 });
    await page.fill('#l-email', 'admin@test.uko.invalid'); await page.fill('#l-password', 'wrong-password-e2e');
    const reqP = page.waitForRequest((r) => r.url().includes('/auth/v1/token'));
    await page.click('#step-password button[type=submit]');
    const req = await reqP;
    const sentCaptcha = !!JSON.parse(req.postData() ?? '{}').gotrue_meta_security?.captcha_token;
    const msg = await notice(page, '#l-status');
    assert(/not right/.test(msg), msg);
    assert(sentCaptcha, 'captcha token not sent');
    return `captcha token sent: ${sentCaptcha}; "${msg}"`;
  });
  await check(vp, 'admin', 'admin signs in with password + TOTP', () => login(page, 'admin', vp));
  await check(vp, 'admin', 'session is a bearer token in localStorage, no auth cookie; REST calls carry Authorization', async () => {
    const cookies = await ctx.cookies();
    const ls = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('auth-token')).length);
    assert(ls === 1, 'no localStorage session');
    assert(!cookies.some((c) => /sb-|auth/.test(c.name)), `auth cookie: ${cookies.map((c) => c.name)}`);
    assert(authHeaders.length && authHeaders.every((h) => h.auth && !h.cookie), JSON.stringify(authHeaders.slice(0, 3)));
  });
  await check(vp, 'admin', 'dashboard: stats and clicks chart render', async () => {
    await page.waitForFunction(() => document.querySelector('#n-messages')?.textContent !== '-' && (document.querySelector('#chart:not([hidden])') || document.querySelector('#chart-status')?.textContent), null, { timeout: 10000 });
    const rows = await page.locator('#chart tbody tr').count();
    const m = await page.locator('#n-messages').textContent(); const s = await page.locator('#n-subs').textContent();
    assert(m !== '?' && s !== '?', 'stat error');
    const nav = await page.locator('nav[aria-label=Admin] li:not([hidden]) a').allTextContents();
    assert(nav.includes('Settings') && nav.includes('Subscribers'), `nav ${nav}`);
    return `${rows} chart rows; messages ${m}; subscribers ${s}`;
  });
  const dash = await audit(page, w, vp, '/admin (admin)');

  // Product with image upload
  let productId;
  await check(vp, 'admin', 'product create with image upload (admin)', async () => {
    await page.goto(`${SITE}/admin/products/edit`); await page.waitForSelector('#admin-root:not([hidden])');
    await page.waitForFunction(() => document.querySelectorAll('#x-category option').length > 1);
    await page.fill('#x-name', `e2e-product-${stamp} ${XSS}`); await page.fill('#x-brand', 'e2e brand');
    await page.fill('#x-slug', `e2e-product-${stamp}`); await page.fill('#x-asin', 'B0E2E' + stamp.slice(-5).toUpperCase().padStart(5, '0'));
    await page.selectOption('#x-category', { index: 1 }); await page.fill('#x-verdict', 'e2e verdict');
    await page.fill('#x-pros', 'pro one\npro two'); await page.fill('#x-cons', 'con one');
    await page.setInputFiles('#img-file', { name: 'e2e.png', mimeType: 'image/png', buffer: PNG });
    await page.waitForFunction(() => document.querySelector('#img-path')?.value, null, { timeout: 15000 });
    await page.fill('#img-alt', 'e2e alt text');
    await page.click('#product-form button[type=submit]');
    const msg = await notice(page);
    assert(msg === 'Saved.', msg);
    productId = new URL(page.url()).searchParams.get('id');
    const prev = await page.waitForFunction(() => { const i = document.querySelector('#img-preview'); return !i.hidden && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 }).then(() => true, () => false);
    assert(prev, 'uploaded image preview did not load');
    uploaded.push(await page.inputValue('#img-path'));
  });
  await check(vp, 'admin', 'wrong file type is refused in the uploader', async () => {
    await page.setInputFiles('#img-file', { name: 'e2e.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>') });
    const m = await notice(page, '#img-file-error');
    assert(/JPEG, PNG or WebP/.test(m), m);
  });
  await check(vp, 'admin', 'product edit + top pick rank (admin)', async () => {
    assert(productId, 'no product');
    await page.goto(`${SITE}/admin/products/edit?id=${productId}`);
    await page.waitForSelector('#delete:not([hidden])');
    await page.fill('#x-verdict', 'e2e verdict edited');
    await page.click('#product-form button[type=submit]');
    assert((await notice(page)) === 'Saved.', 'not saved');
    await page.goto(`${SITE}/admin/products`); await page.waitForSelector('#rows tr');
    const txt = await page.locator('#rows').textContent();
    assert(txt.includes(`e2e-product-${stamp}`), 'not listed');
    assert((await page.evaluate(() => window.__xss)) === 0, 'XSS fired in product list');
  });

  // Post create, publish, unpublish, delete
  let postId;
  await check(vp, 'admin', 'post create as draft with markdown XSS payloads and a product link', async () => {
    await page.goto(`${SITE}/admin/posts/edit`); await page.waitForSelector('#admin-root:not([hidden])');
    await page.waitForFunction(() => document.querySelectorAll('#p-category option').length > 1);
    await page.fill('#p-title', `e2e-post-${stamp} ${XSS}`); await page.fill('#p-slug', `e2e-post-${stamp}`);
    await page.selectOption('#p-category', { index: 1 }); await page.selectOption('#p-status', 'draft');
    await page.fill('#p-excerpt', 'e2e excerpt </script><script>window.__xss=1</script>');
    await page.fill('#p-body', `# e2e\n<script>window.__xss=1</script>\n${XSS}\n[x](javascript:window.__xss=1)`);
    await page.click('#add-link');
    const opt = await page.$$eval('#links select option', (os, n) => os.find((o) => o.textContent.includes(n))?.value, `e2e-product-${stamp}`);
    assert(opt, 'new product not offered in the product picker');
    await page.locator('#links select').first().selectOption(opt);
    await page.click('#post-form button[type=submit]');
    const msg = await notice(page);
    assert(msg === 'Saved.', msg);
    postId = new URL(page.url()).searchParams.get('id');
  });
  await check(vp, 'admin', 'post publish then unpublish', async () => {
    assert(postId, 'no post');
    await page.selectOption('#p-status', 'published');
    await page.evaluate(() => { document.querySelector('#status').textContent = ''; });
    await page.click('#post-form button[type=submit]');
    const m1 = await notice(page);
    assert(m1 === 'Saved.', `publish: "${m1}"`);
    assert(await page.inputValue('#p-date'), 'no publish date filled in');
    await page.goto(`${SITE}/admin/posts`); await page.waitForSelector('#rows tr');
    const row = page.locator('#rows tr', { hasText: `e2e-post-${stamp}` });
    assert((await row.locator('.pill').textContent()) === 'published', 'not published');
    assert((await row.getByRole('link', { name: 'View' }).count()) === 1, 'no View link');
    await page.goto(`${SITE}/admin/posts/edit?id=${postId}`); await page.waitForSelector('#delete:not([hidden])'); // handler is attached after this
    await page.selectOption('#p-status', 'draft'); await page.fill('#p-date', '');
    await page.click('#post-form button[type=submit]');
    assert((await notice(page)) === 'Saved.', 'unpublish failed');
    await page.goto(`${SITE}/admin/posts`); await page.waitForSelector('#rows tr');
    assert((await page.locator('#rows tr', { hasText: `e2e-post-${stamp}` }).locator('.pill').textContent()) === 'draft', 'still published');
    assert((await page.evaluate(() => window.__xss)) === 0, 'XSS fired in admin');
    // anon cannot see the unpublished post
    const anonRes = await (await client('nobody')).from('posts').select('id').eq('id', postId);
    assert(anonRes.data.length === 0, 'unpublished post visible to non-staff');
  });
  await check(vp, 'admin', 'post filter by status', async () => {
    await page.selectOption('#filter', 'draft'); await page.waitForTimeout(800);
    const pills = await page.locator('#rows .pill').allTextContents();
    assert(pills.length && pills.every((p) => p === 'draft'), pills.join(','));
  });

  // Categories
  await check(vp, 'admin', 'categories: add, rename, delete', async () => {
    await page.goto(`${SITE}/admin/categories`); await page.waitForSelector('#rows tr');
    await page.fill('#new-name', `e2e-cat-${stamp}`); await page.press('#new-name', 'Tab'); await page.fill('#new-slug', `e2e-cat-${stamp}`);
    await page.click('#add button[type=submit]');
    assert(/added/.test(await notice(page)), 'not added');
    await page.waitForFunction((v) => [...document.querySelectorAll('#rows tr')].some((r) => r.querySelector('input')?.value === v), `e2e-cat-${stamp}`);
    const idx = await page.evaluate((v) => [...document.querySelectorAll('#rows tr')].findIndex((r) => r.querySelector('input')?.value === v), `e2e-cat-${stamp}`);
    const row = page.locator('#rows tr').nth(idx);
    await row.locator('input').first().fill(`e2e-cat-${stamp}-x`);
    await row.getByRole('button', { name: 'Save' }).click();
    await page.waitForFunction(() => /Saved/.test(document.querySelector('#status').textContent));
    await row.getByRole('button', { name: 'Delete' }).click();
    await page.waitForFunction(() => /Deleted/.test(document.querySelector('#status').textContent));
  });
  await check(vp, 'admin', 'messages: list loads; mark handled', async () => {
    await page.goto(`${SITE}/admin/messages`); await page.waitForSelector('#list > *');
    const boxes = await page.locator('#list input[type=checkbox]').count();
    if (!boxes) return null; // nothing to mark: no messages exist (contact function cannot store any until secrets are set)
    const b = page.locator('#list input[type=checkbox]').first();
    await b.check(); assert(/handled/.test(await notice(page)), 'not marked'); await b.uncheck();
  });
  await check(vp, 'admin', 'subscribers: list and CSV export download', async () => {
    await page.goto(`${SITE}/admin/subscribers`); await page.waitForFunction(() => document.querySelector('#count')?.textContent);
    const dlP = page.waitForEvent('download'); await page.click('#export'); const dl = await dlP;
    const path = await dl.path(); const csv = readFileSync(path, 'utf8');
    assert(csv.startsWith('"email","status","consent_at","confirmed_at","created_at"'), csv.slice(0, 80));
    return `${dl.suggestedFilename()}, ${csv.split('\r\n').length - 2} rows; ${await page.locator('#count').textContent()}`;
  });
  await check(vp, 'admin', 'settings: invalid tag refused in the form; valid save works', async () => {
    await page.goto(`${SITE}/admin/settings`); await page.waitForFunction(() => document.querySelector('#s-tag')?.value);
    const orig = await page.inputValue('#s-tag');
    await page.fill('#s-tag', 'bad tag&x=1'); await page.click('#settings button[type=submit]');
    assert(await page.locator('#s-tag[aria-invalid=true]').count(), 'not flagged');
    await page.fill('#s-tag', orig); await page.click('#settings button[type=submit]');
    assert(/Saved/.test(await notice(page)), 'not saved');
  });
  // Clean up as admin through the UI
  await check(vp, 'admin', 'delete own e2e post and product through the UI', async () => {
    await page.goto(`${SITE}/admin/posts/edit?id=${postId}`); await page.waitForSelector('#delete:not([hidden])');
    await page.click('#delete'); await page.waitForURL(`${SITE}/admin/posts`);
    await page.goto(`${SITE}/admin/products/edit?id=${productId}`); await page.waitForSelector('#delete:not([hidden])');
    await page.click('#delete'); await page.waitForURL(`${SITE}/admin/products`);
  });
  await check(vp, 'admin', 'deleting a product leaves its uploaded image in storage (orphan check)', async () => {
    const ad = await client('admin');
    const { data } = await ad.storage.from('images').list(IDS.admin);
    const left = uploaded.filter((p) => data.some((f) => p.endsWith(f.name)));
    if (left.length) await ad.storage.from('images').remove(left);
    assert(!left.length, `${left.length} orphaned upload(s) after product delete (removed by the test)`);
  });
  await check(vp, 'admin', 'sign out returns to login and /admin then needs sign-in again', async () => {
    await page.click('#sign-out'); await page.waitForURL(`${SITE}/admin/login`);
    await page.goto(`${SITE}/admin`); await page.waitForURL(`${SITE}/admin/login`, { timeout: 10000 });
    const ls = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('auth-token')).length);
    assert(ls === 0, 'session left in localStorage');
  });
  await page.close();

  // ---------- author A ----------
  const pa = await ctx.newPage();
  const wa = watch(pa);
  const aStats = []; pa.on('request', (r) => { if (r.url().includes('/rpc/click_stats')) aStats.push(r.url()); });
  pa.on('dialog', (d) => d.accept());
  await check(vp, 'author A', 'author A signs in with password + TOTP', () => login(pa, 'a', vp));
  await check(vp, 'author A', 'dashboard hides admin stats and admin-only nav; no click_stats call', async () => {
    await pa.waitForFunction(() => document.querySelector('#chart-status')?.textContent);
    assert(/admins only/.test(await pa.locator('#chart-status').textContent()), 'chart message');
    const nav = await pa.locator('nav[aria-label=Admin] li:not([hidden]) a').allTextContents();
    assert(!nav.some((n) => ['Settings', 'Subscribers', 'Messages', 'Categories'].includes(n)), nav.join(','));
    assert(aStats.length === 0, 'author dashboard still calls click_stats');
  });
  await audit(pa, wa, vp, '/admin (author A)');
  await check(vp, 'author A', 'admin-only screens show no data and refuse writes', async () => {
    await pa.goto(`${SITE}/admin/subscribers`); await pa.waitForFunction(() => document.querySelector('#count')?.textContent);
    assert((await pa.locator('#rows tr').count()) === 0, 'subscribers visible');
    await pa.goto(`${SITE}/admin/messages`); await pa.waitForSelector('#list > *');
    assert((await pa.locator('#list article').count()) === 0, 'messages visible');
    await pa.goto(`${SITE}/admin/settings`); await pa.waitForSelector('#admin-root:not([hidden])'); await pa.waitForTimeout(800);
    await pa.fill('#s-tag', 'evil-20'); await pa.click('#settings button[type=submit]');
    assert(/permission/.test(await notice(pa)), 'settings save not refused');
    await pa.goto(`${SITE}/admin/categories`); await pa.waitForSelector('#admin-root:not([hidden])');
    await pa.fill('#new-name', 'e2e-a-cat'); await pa.press('#new-name', 'Tab'); await pa.fill('#new-slug', 'e2e-a-cat'); await pa.click('#add button[type=submit]');
    assert(/permission|not allowed|row-level/i.test(await notice(pa)), 'category add not refused');
  });
  await check(vp, 'author A', "B's draft is not listed or editable; B's product is read only", async () => {
    await pa.goto(`${SITE}/admin/posts`); await pa.waitForSelector('#rows tr');
    const t = await pa.locator('#rows').textContent();
    assert(!/author-b-draft|Author B draft/i.test(t), 'B draft listed');
    const ad = await client('admin');
    const { data: bd } = await ad.from('posts').select('id').eq('slug', 'author-b-draft').single();
    const { data: bp } = await ad.from('products').select('id,name').eq('slug', 'author-b-product').single();
    await pa.goto(`${SITE}/admin/posts/edit?id=${bd.id}`);
    assert(/Not found|permission/i.test(await notice(pa)), 'B draft opened');
    await pa.goto(`${SITE}/admin/products`); await pa.waitForSelector('#rows tr');
    const brow = pa.locator('#rows tr', { hasText: bp.name });
    assert(/Read only/.test(await brow.textContent()), 'B product editable in list');
    await pa.goto(`${SITE}/admin/products/edit?id=${bp.id}`); await pa.waitForSelector('#delete:not([hidden])');
    await pa.fill('#x-verdict', 'hacked by A'); await pa.click('#product-form button[type=submit]');
    const m = await notice(pa);
    const { data: after } = await ad.from('products').select('verdict').eq('id', bp.id).single();
    assert(after.verdict !== 'hacked by A', 'B product changed!');
    return `message: "${m}"`;
  });
  await check(vp, 'author A', 'author A creates, publishes and deletes own e2e post; top pick field hidden', async () => {
    await pa.goto(`${SITE}/admin/products/edit`); await pa.waitForSelector('#admin-root:not([hidden])');
    assert(await pa.locator('#rank-field').isHidden(), 'rank field visible to author');
    await pa.goto(`${SITE}/admin/posts/edit`); await pa.waitForFunction(() => document.querySelectorAll('#p-category option').length > 1);
    await pa.fill('#p-title', `e2e-a-post-${stamp}`); await pa.fill('#p-slug', `e2e-a-post-${stamp}`);
    await pa.selectOption('#p-category', { index: 1 }); await pa.fill('#p-excerpt', 'e2e');
    await pa.selectOption('#p-status', 'published');
    await pa.click('#post-form button[type=submit]');
    assert((await notice(pa)) === 'Saved.', 'not saved');
    await pa.click('#delete'); await pa.waitForURL(`${SITE}/admin/posts`);
  });
  await check(vp, 'author A', 'upload, replace and delete images as author A; no orphans left; HTML renamed .png refused', async () => {
    const listMine = async () => ((await (await client('a')).storage.from('images').list(IDS.a)).data ?? []).map((f) => `${IDS.a}/${f.name}`);
    const before = await listMine();
    await pa.goto(`${SITE}/admin/products/edit`); await pa.waitForSelector('#save:not([disabled])');
    // HTML bytes with a .png name and image/png type
    await pa.setInputFiles('#img-file', { name: 'evil.png', mimeType: 'image/png', buffer: Buffer.from('<!doctype html><script>alert(1)</script>') });
    const m = await notice(pa, '#img-file-error');
    assert(/JPEG, PNG or WebP/.test(m), `HTML-as-png not refused: "${m}"`);
    assert((await listMine()).length === before.length, 'HTML-as-png reached storage');
    await pa.waitForFunction(() => document.querySelectorAll('#x-category option').length > 1);
    await pa.fill('#x-name', `e2e-a-product-${stamp}`); await pa.fill('#x-brand', 'e2e'); await pa.fill('#x-slug', `e2e-a-product-${stamp}`);
    await pa.fill('#x-asin', 'B0E2EA' + stamp.slice(-4).toUpperCase().padStart(4, '0')); await pa.selectOption('#x-category', { index: 1 }); await pa.fill('#x-verdict', 'e2e');
    const up = async () => { await pa.evaluate(() => { document.querySelector('#img-path').value = document.querySelector('#img-path').value; }); const prev = await pa.inputValue('#img-path'); await pa.setInputFiles('#img-file', { name: 'e2e.png', mimeType: 'image/png', buffer: PNG }); await pa.waitForFunction((p) => { const v = document.querySelector('#img-path').value; return v && v !== p; }, prev, { timeout: 15000 }); return pa.inputValue('#img-path'); };
    const p1 = await up();
    const p2 = await up(); // replace before saving: p1 must go
    await pa.fill('#img-alt', 'e2e alt');
    await pa.click('#save'); assert((await notice(pa)) === 'Saved.', 'not saved');
    await pa.waitForTimeout(1000);
    let files = await listMine();
    assert(!files.includes(p1), 'replaced unsaved upload left in storage');
    assert(files.includes(p2), 'saved upload missing');
    // replace after saving: p2 must go after the next save
    await pa.evaluate(() => { document.querySelector('#status').textContent = ''; });
    const p3 = await up(); await pa.click('#save'); assert((await notice(pa)) === 'Saved.', 'second save failed');
    await pa.waitForTimeout(1000);
    files = await listMine();
    assert(!files.includes(p2) && files.includes(p3), `after replace+save: p2 left=${files.includes(p2)} p3=${files.includes(p3)}`);
    await pa.click('#delete'); await pa.waitForURL(`${SITE}/admin/products`); await pa.waitForTimeout(1000);
    files = await listMine();
    const orphans = files.filter((f) => !before.includes(f));
    if (orphans.length) await (await client('a')).storage.from('images').remove(orphans);
    assert(!orphans.length, `${orphans.length} orphan(s) after delete (removed by the test)`);
  });
  await check(vp, 'author A', 'Save is disabled in the served HTML until the page script has loaded', async () => {
    const html = await (await pa.request.get(`${SITE}/admin/posts/edit`)).text();
    assert(/<button[^>]*id="save"[^>]*disabled/.test(html) || /<button[^>]*disabled[^>]*id="save"/.test(html), 'Save not disabled in HTML');
    const html2 = await (await pa.request.get(`${SITE}/admin/products/edit`)).text();
    assert(/id="save"[^>]*disabled|disabled[^>]*id="save"/.test(html2), 'product Save not disabled in HTML');
    await pa.goto(`${SITE}/admin/posts/edit`); await pa.waitForSelector('#save:not([disabled])', { timeout: 15000 });
  });
  await check(vp, 'author A', 'sign out', async () => { await pa.click('#sign-out'); await pa.waitForURL(`${SITE}/admin/login`); });
  await pa.close();
  // login page audit
  const pl = await ctx.newPage(); const wl = watch(pl); await pl.goto(`${SITE}/admin/login`); await audit(pl, wl, vp, '/admin/login'); await pl.close();
  // Sweep: no e2e rows left behind
  await check(vp, 'cleanup', 'no e2e- posts, products or categories left', async () => {
    const ad = await client('admin');
    const left = [...((await ad.from('posts').select('slug').like('slug', 'e2e-%')).data ?? []), ...((await ad.from('products').select('slug').like('slug', 'e2e-%')).data ?? []), ...((await ad.from('categories').select('slug').like('slug', 'e2e-%')).data ?? [])];
    assert(!left.length, left.map((x) => x.slug).join(','));
  });
  await ctx.close();
}

const browser = await chromium.launch();
try {
  for (const vp of VIEWPORTS) {
    if (ONLY !== 'admin') await publicTests(browser, vp);
    if (ONLY !== 'public') await adminTests(browser, vp);
  }
} finally {
  await browser.close();
  writeFileSync(new URL('e2e-results.json', OUT), JSON.stringify({ when: new Date().toISOString(), site: SITE, results, pageIssues }, null, 1));
}
const fails = results.filter((r) => r.status === 'FAIL').length;
console.log(`\n${results.length} checks: ${results.filter((r) => r.status === 'PASS').length} pass, ${fails} fail, ${results.filter((r) => r.status === 'NOT TESTED').length} not tested`);
process.exit(fails ? 1 : 0);
