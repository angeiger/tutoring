// One shared Chromium (headless shell) with a few tabs at a time.
// Fills checks 3 (browser), 6 (axe, touch targets, zoom), 8 (no JavaScript) and the first-load part of 11 (budgets).
//
// Per page and viewport (mobile 360×740 with touch, desktop 1440×900):
//   load → settle → CLS → scroll through → console/CSP/hosts/cookies/storage/overflow → axe (light, then dark contrast)
//   → touch targets (mobile) → resizes to 768 and 640 px (desktop) for overflow and 200 % zoom.
// Per page and viewport without JavaScript: scroll through, every text node must be rendered and uncut.

import path from 'node:path';
import {
  Check, CONTENT_PAGES, CHROME_SHELL, KB, VIEWPORTS, fmtKB, need, pool, sleep, isNoindexPage,
} from './lib.mjs';

const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
const BUDGET_FIRST_LOAD = 350 * KB;
const BUDGET_FIRST_JS = 25 * KB;
const CLS_MAX = 0.05;
const TOUCH_MIN = 44;

// ---------------------------------------------------------------- code that runs inside the page

/** Installed before any page script: layout shifts and CSP violations. */
const INIT = () => {
  window.__gate = { shifts: [], csp: [] };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__gate.shifts.push({ v: e.value, t: e.startTime, input: e.hadRecentInput });
    }).observe({ type: 'layout-shift', buffered: true });
  } catch { /* no layout-shift support */ }
  document.addEventListener('securitypolicyviolation', (e) => window.__gate.csp.push(`${e.violatedDirective} → ${e.blockedURI || 'inline'}`));
};

/**
 * Largest session window of layout shifts (gap < 1 s, window < 5 s), like the web-vitals library. Shifts flagged
 * `hadRecentInput` are counted too: nobody clicks in the lab, and headless Chromium flags early shifts as input-caused.
 */
function cls(shifts) {
  let best = 0;
  let cur = 0;
  let start = 0;
  let last = 0;
  for (const s of shifts) {
    if (cur && (s.t - last > 1000 || s.t - start > 5000)) { best = Math.max(best, cur); cur = 0; }
    if (!cur) start = s.t;
    cur += s.v;
    last = s.t;
  }
  return Math.max(best, cur);
}

const describeFn = `
  const describe = (el) => {
    const t = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('alt') || el.getAttribute('value') || '').replace(/\\s+/g, ' ').trim().slice(0, 30);
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\\s+/)[0] : '';
    return el.localName + (el.id ? '#' + el.id : cls ? '.' + cls : '') + (t ? ' „' + t + '“' : '');
  };`;

const overflowFn = new Function('vw', `
  ${describeFn}
  const wide = Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0);
  if (wide <= vw) return { wide, offenders: [] };
  const offenders = [];
  const found = [];
  for (const el of document.body.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.right <= vw + 1) continue;
    if (found.some((f) => f.contains(el))) continue;
    let clipped = false;
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(hidden|clip|auto|scroll)/.test(cs.overflowX) && p.getBoundingClientRect().right <= vw + 1) { clipped = true; break; }
    }
    if (!clipped) { found.push(el); offenders.push(describe(el) + ' (rechts bei ' + Math.round(r.right) + ')'); }
    if (offenders.length >= 4) break;
  }
  return { wide, offenders };
`);

const storageFn = async () => {
  const out = { cookie: document.cookie, local: 0, session: 0, idb: 0, caches: 0, sw: 0 };
  try { out.local = localStorage.length; } catch { out.local = 'blockiert'; }
  try { out.session = sessionStorage.length; } catch { out.session = 'blockiert'; }
  try { if (indexedDB.databases) out.idb = (await indexedDB.databases()).length; } catch { /* ignore */ }
  try { out.caches = (await caches.keys()).length; } catch { /* ignore */ }
  try { out.sw = (await navigator.serviceWorker.getRegistrations()).length; } catch { /* ignore */ }
  return out;
};

const touchFn = new Function('min', `
  ${describeFn}
  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=checkbox], [role=radio], [role=menuitem], [tabindex]:not([tabindex="-1"])';
  const vw = document.documentElement.clientWidth;
  const bad = [];
  let n = 0;
  const seen = new Set();
  const visible = (el) => el.checkVisibility({ checkVisibilityCSS: true });
  for (const el of document.querySelectorAll(sel)) {
    if (el.closest('[aria-hidden="true"], [inert]') && el.tabIndex === -1) continue;
    if (el.localName === 'input' && el.type === 'hidden') continue;
    if (!visible(el)) continue;
    let r = el.getBoundingClientRect();
    const skipLike = r.width <= 1 || r.height <= 1 || r.right <= 0 || r.left >= vw;
    let focusedFor = false;
    if (skipLike && el.tabIndex >= 0) {
      // Visually hidden until focused (skip link): measure the focused state.
      el.focus({ preventScroll: true });
      r = el.getBoundingClientRect();
      focusedFor = true;
      if (document.activeElement === el) el.blur();
    }
    if (r.width === 0 && r.height === 0) continue;
    // Inline links inside running text are exempt (WCAG 2.5.8 "inline" exception).
    if (el.localName === 'a' && getComputedStyle(el).display === 'inline') {
      const block = el.closest('p, li, dd, dt, td, th, figcaption, blockquote, summary, h1, h2, h3, h4, h5, h6, div');
      const own = el.textContent.replace(/\\s+/g, ' ').trim();
      const all = block ? block.textContent.replace(/\\s+/g, ' ').trim() : own;
      if (all.length - own.length > 3) continue;
    }
    // A label makes checkbox/radio targets as large as the label.
    let w = r.width, h = r.height;
    if (el.labels) for (const l of el.labels) { const lr = l.getBoundingClientRect(); w = Math.max(w, lr.width); h = Math.max(h, lr.height); }
    const key = describe(el);
    n++;
    if (w < min - 0.5 || h < min - 0.5) {
      if (seen.has(key)) continue;
      seen.add(key);
      bad.push(key + ' – ' + Math.round(w) + '×' + Math.round(h) + ' px' + (focusedFor ? ' (fokussiert)' : ''));
    }
  }
  return { n, bad };
`);

/** No-JS walk: for the text nodes currently in the viewport, is the text rendered and not cut? */
const textStateFn = new Function(`
  ${describeFn}
  const vh = window.innerHeight, vw = document.documentElement.clientWidth;
  const skipTag = /^(script|style|noscript|template|title|head|meta|link)$/;
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const ok = [], bad = [];
  const done = (window.__gateDone = window.__gateDone || new Set());
  let i = -1;
  for (let node = w.nextNode(); node; node = w.nextNode()) {
    i++;
    if (done.has(i) || !node.textContent.trim()) continue;
    const p = node.parentElement;
    if (!p || skipTag.test(p.localName) || p.closest('noscript, template, script, style, select, datalist')) continue; // options have no box of their own
    const det = p.closest('details');
    if (det && !det.open && !(p.closest('summary') && p.closest('summary').parentElement === det)) { done.add(i); ok.push([i, 'zu', node.textContent.trim().slice(0, 60)]); continue; }
    // Visually hidden on purpose (screen-reader-only pattern: tiny, absolutely positioned, clipped).
    const pcs = getComputedStyle(p);
    const sr = (e) => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return c.position === 'absolute' && r.width <= 2 && r.height <= 2 && (c.clip !== 'auto' || c.clipPath !== 'none' || c.overflow === 'hidden'); };
    let srOnly = false;
    for (let e = p; e && e !== document.body; e = e.parentElement) if (sr(e)) srOnly = true;
    if (srOnly) { done.add(i); ok.push([i, 'sr']); continue; }
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    if (!rects.length) { bad.push([i, 'kein sichtbarer Platz', describe(p), node.textContent.trim().slice(0, 60)]); continue; }
    const top = Math.min(...rects.map((r) => r.top)), bottom = Math.max(...rects.map((r) => r.bottom));
    if (bottom < 0 || top > vh) continue; // not in this step
    let reason = null;
    let op = 1;
    for (let e = p; e && !reason; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none') reason = 'display:none bei ' + describe(e);
      else if (e === p && (cs.visibility !== 'visible')) reason = 'visibility:' + cs.visibility;
      else if (cs.contentVisibility === 'hidden') reason = 'content-visibility:hidden bei ' + describe(e);
      op *= parseFloat(cs.opacity);
    }
    if (!reason && op < 0.05) reason = 'opacity ' + op.toFixed(2);
    if (!reason && parseFloat(getComputedStyle(p).fontSize) < 1) reason = 'Schriftgröße 0';
    if (!reason) {
      const minL = Math.min(...rects.map((r) => r.left)), maxR = Math.max(...rects.map((r) => r.right));
      let doneX = false, doneY = false;
      for (let e = p; e && e !== document.documentElement && !reason; e = e.parentElement) {
        const cs = getComputedStyle(e);
        const er = e.getBoundingClientRect();
        // A scroll container ends the search on its axis: what is inside can be scrolled to.
        if (!doneY) {
          if (/(auto|scroll)/.test(cs.overflowY) && e !== document.body) doneY = true;
          else if (/(hidden|clip)/.test(cs.overflowY) && (top < er.top - 2 || bottom > er.bottom + 2)) reason = 'abgeschnitten (overflow-y) bei ' + describe(e);
        }
        if (!doneX && !reason) {
          if (/(auto|scroll)/.test(cs.overflowX) && e !== document.body) doneX = true;
          else if (/(hidden|clip)/.test(cs.overflowX) && (minL < er.left - 2 || maxR > er.right + 2)) reason = 'abgeschnitten (overflow-x) bei ' + describe(e);
        }
      }
      if (!reason && maxR > vw + 2) {
        let scroller = false;
        for (let e = p; e; e = e.parentElement) if (/(auto|scroll)/.test(getComputedStyle(e).overflowX)) scroller = true;
        if (!scroller) reason = 'ragt rechts aus dem Bild (' + Math.round(maxR) + ' > ' + vw + ')';
      }
    }
    if (reason) bad.push([i, reason, describe(p), node.textContent.trim().slice(0, 60)]); else { done.add(i); ok.push([i, 'ok', node.textContent.trim().slice(0, 60)]); }
  }
  return { ok, bad };
`);

/** Same words, different typography: ignores word joiners, non-breaking characters and the final full stop. */
const plain = (t) => t.replace(/[\u2060\u200b\u00ad]/g, '').replace(/\u2011/g, '-').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
/** Hints that only make sense while the live scene runs. Everything else must be readable without JavaScript. */
const SCENE_ONLY = new Set(['Dein Cursor ist jetzt eine Ladung']);

const wordsFn = () => {
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const p = n.parentElement;
    if (!p || p.closest('script, style, noscript, template')) continue;
    out.push(n.textContent);
  }
  return out.join(' ');
};

const formsFn = new Function(`
  ${describeFn}
  const out = [];
  for (const f of document.querySelectorAll('form')) {
    const fields = [...f.querySelectorAll('input, select, textarea, button')].filter((e) => !(e.localName === 'input' && e.type === 'hidden'));
    const hidden = [];
    let visible = 0, submit = 0;
    for (const e of fields) {
      const trap = e.closest('[aria-hidden="true"]') || e.tabIndex === -1 && e.getAttribute('autocomplete') === 'off';
      const r = e.getBoundingClientRect();
      const shown = e.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) && (r.width > 0 && r.height > 0 || (e.labels && [...e.labels].some((l) => l.getBoundingClientRect().width > 0)));
      if (e.type === 'submit' || e.localName === 'button') { if (shown) submit++; }
      if (trap) continue;
      if (shown) visible++; else hidden.push(describe(e));
    }
    out.push({ action: f.getAttribute('action'), visible, submit, hidden });
  }
  return out;
`);

// ---------------------------------------------------------------- helpers in Node

async function settle(page) {
  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 200))))));
}

// Without JavaScript requestAnimationFrame never fires, so that mode waits for a fixed time instead.
const raf2 = (page, noJs = false) => (noJs ? sleep(90) : page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));

/**
 * Scrolls from top to bottom and back. With JavaScript the whole loop runs inside the page (no round trips);
 * without it (`noJs`) Node drives the steps and calls `each` after each one.
 */
async function scrollThrough(page, each, noJs = false) {
  if (!noJs) {
    await page.evaluate(async () => {
      const vh = window.innerHeight;
      const height = () => document.documentElement.scrollHeight;
      const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (let y = 0, n = 0; y < height() && n < 80; y += vh * 0.9, n++) { window.scrollTo(0, Math.min(y, Math.max(0, height() - vh))); await frame(); }
      window.scrollTo(0, height());
      await frame();
      window.scrollTo(0, 0);
      await frame();
    });
    return;
  }
  const { h, vh } = await page.evaluate(() => ({ h: document.documentElement.scrollHeight, vh: window.innerHeight }));
  const step = Math.max(200, Math.floor(vh * 0.8));
  const positions = [];
  for (let y = 0; y < h + step && positions.length < 80; y += step) positions.push(Math.min(y, Math.max(0, h - vh)));
  for (const y of positions) {
    await page.evaluate((yy) => window.scrollTo(0, yy), y);
    await sleep(60);
    await each(y);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

const words = (t) => new Set((t.toLowerCase().match(/\p{L}[\p{L}\p{N}-]*|\p{N}+(?:[.,]\p{N}+)*/gu) ?? []));

// ---------------------------------------------------------------- main

/** EC_GATE_DEBUG=1 prints how long each step of a page visit takes. */
const DEBUG = !!process.env.EC_GATE_DEBUG;
function stopwatch(who) {
  let last = performance.now();
  return (step) => { if (DEBUG) { const n = performance.now(); console.error(`    ${who} ${step}: ${Math.round(n - last)} ms`); last = n; } };
}

export async function run(ctx) {
  const want = (id) => ctx.nur.includes(id);
  const cBrowser = new Check('browser');
  const cAxe = new Check('axe');
  const cNojs = new Check('nojs');
  const cBudget = new Check('budget');
  if (!CHROME_SHELL) {
    for (const c of [cBrowser, cAxe, cNojs, cBudget]) c.fail('Chromium', 'chrome-headless-shell nicht gefunden (~/.cache/ms-playwright/chromium_headless_shell-*)');
    return [cBrowser, cAxe, cNojs, cBudget].filter((c) => want(c.id));
  }
  const { chromium } = need('playwright');
  const AxeBuilder = need('@axe-core/playwright').default ?? need('@axe-core/playwright').AxeBuilder;
  const base = `http://127.0.0.1:${ctx.port}`;
  const isLocal = (u) => { try { const x = new URL(u); return x.protocol === 'data:' || x.protocol === 'blob:' || (x.hostname === '127.0.0.1' && x.port === String(ctx.port)); } catch { return false; } };

  const browser = await chromium.launch({
    executablePath: CHROME_SHELL,
    args: ['--disable-dev-shm-usage', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  });
  const doBrowser = want('browser');
  const doAxe = want('axe');
  const doNojs = want('nojs');
  const doBudget = want('budget');
  const needJsPass = doBrowser || doAxe || doBudget || doNojs; // nojs compares against the JS text
  const jsText = new Map(); // `${pfad}|${vp}` -> text with JS
  const noJsText = new Map();
  const perPage = [];
  const firstLoads = [];
  const contexts = [];
  const sawCookies = new Set();

  try {
    const mk = async (vp, extra = {}) => {
      const c = await browser.newContext({ viewport: VIEWPORTS[vp], deviceScaleFactor: vp === 'mobil' ? 2 : 1, isMobile: vp === 'mobil', hasTouch: vp === 'mobil', locale: 'de-DE', ...extra });
      c.setDefaultTimeout(20000);
      contexts.push(c);
      return c;
    };
    const ctxs = {
      mobil: await mk('mobil'),
      desktop: await mk('desktop'),
      'nojs-mobil': await mk('mobil', { javaScriptEnabled: false }),
      'nojs-desktop': await mk('desktop', { javaScriptEnabled: false }),
    };

    // ---------------- with JavaScript
    async function visitJs(p, vp) {
      const page = await ctxs[vp].newPage();
      const who = `${p.pfad} [${vp}]`;
      const st = { console: [], errors: [], requests: [], failed: [], bad: [] };
      page.on('console', (m) => { if (m.type() === 'error') st.console.push(`error: ${m.text()}`); else if (m.type() === 'warning') st.console.push(`warning: ${m.text()}`); });
      page.on('pageerror', (e) => st.errors.push(e.message));
      page.on('request', (r) => { if (!isLocal(r.url())) st.requests.push(r.url()); });
      page.on('requestfailed', (r) => { if (isLocal(r.url())) st.failed.push(`${r.url().replace(base, '')} (${r.failure()?.errorText})`); });
      page.on('response', (r) => { if (r.status() >= 400 && isLocal(r.url())) st.bad.push(`${r.url().replace(base, '')} → HTTP ${r.status()}`); });
      await page.addInitScript(INIT);

      // Budgets: raw protocol numbers of the mobile load, cache off so shared files count every time.
      let net = null;
      if (doBudget && vp === 'mobil') {
        const cdp = await ctxs[vp].newCDPSession(page);
        await cdp.send('Network.enable');
        await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
        await cdp.send('Page.enable');
        net = { reqs: new Map(), load: null };
        cdp.on('Network.requestWillBeSent', (e) => { if (!net.reqs.has(e.requestId)) net.reqs.set(e.requestId, { url: e.request.url, t: e.timestamp, type: e.type, size: 0 }); });
        cdp.on('Network.responseReceived', (e) => { const r = net.reqs.get(e.requestId); if (r) r.type = e.type; });
        cdp.on('Network.loadingFinished', (e) => { const r = net.reqs.get(e.requestId); if (r) r.size = e.encodedDataLength; });
        cdp.on('Page.loadEventFired', (e) => { net.load ??= e.timestamp; });
      }

      const lap = stopwatch(who);
      const resp = await page.goto(base + p.pfad, { waitUntil: 'load' });
      lap('goto');
      if (p.pfad !== '/404.html' && resp.status() !== 200) st.bad.push(`Seite selbst → HTTP ${resp.status()}`);
      await settle(page);
      lap('settle');
      const clsLoad = cls(await page.evaluate(() => window.__gate.shifts));
      await sleep(250);
      if (net) {
        const { reqs, load } = net;
        const first = [...reqs.values()].filter((r) => !r.url.startsWith('data:') && r.t <= (load ?? Infinity));
        const sum = (f) => first.filter(f).reduce((a, r) => a + r.size, 0);
        firstLoads.push({ pfad: p.pfad, total: sum(() => true), js: sum((r) => r.type === 'Script'), css: sum((r) => r.type === 'Stylesheet'), font: sum((r) => r.type === 'Font'), img: sum((r) => r.type === 'Image'), doc: sum((r) => r.type === 'Document'), n: first.length });
      }
      await scrollThrough(page);
      lap('scroll');
      const shifts = await page.evaluate(() => window.__gate.shifts);
      const clsAll = cls(shifts);
      jsText.set(`${p.pfad}|${vp}`, await page.evaluate(wordsFn));
      const gate = await page.evaluate(() => window.__gate);
      const store = await page.evaluate(storageFn);
      const vpw = VIEWPORTS[vp].width;
      let ovBase = { wide: 0, offenders: [] };

      if (doBrowser) {
        for (const m of st.console) (m.startsWith('error') ? cBrowser.fail : cBrowser.warn).call(cBrowser, who, `Konsole ${m}`.slice(0, 300));
        for (const m of st.errors) cBrowser.fail(who, `JavaScript-Fehler: ${m}`.slice(0, 300));
        for (const m of gate.csp) cBrowser.fail(who, `CSP-Verstoß: ${m}`);
        for (const u of new Set(st.requests)) cBrowser.fail(who, `Anfrage an fremden Host: ${u}`);
        for (const m of st.failed) cBrowser.fail(who, `Anfrage fehlgeschlagen: ${m}`);
        for (const m of st.bad) cBrowser.fail(who, `Antwort: ${m}`);
        if (store.cookie) cBrowser.fail(who, `document.cookie ist nicht leer: ${store.cookie.slice(0, 80)}`);
        if (store.local) cBrowser.fail(who, `localStorage hat ${store.local} Einträge`);
        if (store.session) cBrowser.fail(who, `sessionStorage hat ${store.session} Einträge`);
        if (store.idb) cBrowser.fail(who, `IndexedDB: ${store.idb} Datenbank(en)`);
        if (store.caches) cBrowser.fail(who, `CacheStorage: ${store.caches} Einträge`);
        if (store.sw) cBrowser.fail(who, `Service Worker registriert: ${store.sw}`);
        cBrowser.expect(clsLoad <= CLS_MAX, who, `CLS beim Laden ${clsLoad.toFixed(3)} (erlaubt ${CLS_MAX})`);
        cBrowser.expect(clsAll <= CLS_MAX, who, `CLS mit Scrollen ${clsAll.toFixed(3)} (erlaubt ${CLS_MAX})`);
        const ov = await page.evaluate(overflowFn, vpw);
        ovBase = ov;
        cBrowser.expect(ov.offenders.length === 0 && ov.wide <= vpw, who, `waagerechter Überlauf: Seite ${ov.wide} px breit bei ${vpw} px${ov.offenders.length ? ' – ' + ov.offenders.join('; ') : ''}`);
        perPage.push({ pfad: p.pfad, vp, cls: Math.max(clsLoad, clsAll) });
      }

      lap('checks');
      // Everything that folds (mobile menu, FAQ) is opened now, so axe and the touch targets see all of it.
      const nOpened = await page.evaluate(() => { const d = [...document.querySelectorAll('details:not([open])')]; d.forEach((x) => { x.open = true; }); return d.length; });
      if (nOpened && doBrowser) {
        await raf2(page);
        const ov2 = await page.evaluate(overflowFn, vpw);
        cBrowser.expect(ov2.wide <= vpw || (ov2.wide === ovBase.wide && ov2.offenders.every((o) => ovBase.offenders.includes(o))), who, `bei geöffnetem Menü/Details: waagerechter Überlauf, Seite ${ov2.wide} px breit bei ${vpw} px${ov2.offenders.length ? ' – ' + ov2.offenders.join('; ') : ''}`);
      }
      if (doAxe) {
        const res = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        for (const v of res.violations) {
          const nodes = v.nodes.slice(0, 3).map((n) => n.target.join(' ') + (n.failureSummary ? ` [${n.failureSummary.split('\n').slice(1, 2).join('').trim().slice(0, 100)}]` : '')).join(' | ');
          cAxe.fail(who, `axe ${v.id} (${v.impact}, ${v.nodes.length}×): ${v.help} – ${nodes}`.slice(0, 500));
        }
        lap('axe');
        if (vp === 'mobil') {
          // Dark mode (mobile layout only, it shows all content): only colour contrast depends on the scheme.
          await page.emulateMedia({ colorScheme: 'dark' });
          await raf2(page);
          await sleep(100);
          const dark = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
          for (const v of dark.violations) {
            const nodes = v.nodes.slice(0, 3).map((n) => n.target.join(' ') + (n.any[0]?.message ? ` [${n.any[0].message.slice(0, 90)}]` : '')).join(' | ');
            cAxe.fail(`${who} dunkel`, `axe ${v.id} (${v.nodes.length}×): ${v.help} – ${nodes}`.slice(0, 500));
          }
          lap('axe dark');
          await page.emulateMedia({ colorScheme: null });
          const t = await page.evaluate(touchFn, TOUCH_MIN);
          for (const b of t.bad) cAxe.fail(who, `Touch-Ziel unter ${TOUCH_MIN} px: ${b}`);
          cAxe.touch = (cAxe.touch ?? 0) + t.n;
        }
      }

      if (vp === 'desktop' && (doBrowser || doAxe)) {
        for (const [w, h, label, c] of [[768, 1024, 'Breite 768 px', cBrowser], [1280, 800, 'Breite 1280 px', cBrowser], [640, 360, 'Zoom 200 % (640 px breit)', cAxe]]) {
          if (c === cBrowser && !doBrowser) continue;
          if (c === cAxe && !doAxe) continue;
          await page.setViewportSize({ width: w, height: h });
          await raf2(page);
          await sleep(120);
          const ov = await page.evaluate(overflowFn, w);
          c.expect(ov.offenders.length === 0 && ov.wide <= w, who, `${label}: waagerechter Überlauf, Seite ${ov.wide} px breit${ov.offenders.length ? ' – ' + ov.offenders.join('; ') : ''}`);
        }
      }
      await page.close();
    }

    // ---------------- without JavaScript
    async function visitNoJs(p, vp) {
      const page = await ctxs[`nojs-${vp}`].newPage();
      const who = `${p.pfad} [${vp}, ohne JS]`;
      await page.goto(base + p.pfad, { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      await sleep(150);
      const okSet = new Set();
      const okTexts = new Set();
      const badMap = new Map();
      let closed = 0;
      await scrollThrough(page, async () => {
        const r = await page.evaluate(textStateFn);
        for (const [i, k, t] of r.ok) { okSet.add(i); if (k === 'zu') closed++; if (t) okTexts.add(t); }
        for (const [i, reason, el, snippet] of r.bad) badMap.set(i, { reason, el, snippet });
      }, true);
      // Hidden on purpose is fine when the same text is rendered elsewhere (desktop nav vs. mobile menu).
      const shown = new Set([...okTexts].map(plain));
      const unresolved = [...badMap.entries()].filter(([i, b]) => !okSet.has(i) && !shown.has(plain(b.snippet)) && !SCENE_ONLY.has(plain(b.snippet)));
      const byReason = new Map();
      for (const [, b] of unresolved) {
        const k = `${b.reason} | ${b.el}`;
        const o = byReason.get(k) ?? { n: 0, snippet: b.snippet };
        o.n++;
        byReason.set(k, o);
      }
      for (const [k, o] of [...byReason].slice(0, 8)) cNojs.fail(who, `Text nicht sichtbar (${o.n}×): ${k} – „${o.snippet}“`);
      if (byReason.size > 8) cNojs.fail(who, `… und ${byReason.size - 8} weitere Stellen`);
      noJsText.set(`${p.pfad}|${vp}`, await page.evaluate(wordsFn));
      const forms = await page.evaluate(formsFn);
      for (const f of forms) {
        cNojs.expect(f.visible > 0 && f.submit > 0, who, `Formular ${f.action ?? ''}: ${f.visible} sichtbare Felder, ${f.submit} Absende-Knöpfe`);
        for (const h of f.hidden) cNojs.fail(who, `Formularfeld nicht sichtbar: ${h}`);
      }
      if (CONTENT_PAGES.includes(p.pfad)) cNojs.expect(forms.length > 0, who, 'kein Formular (Anfrage) auf der Seite');
      await page.close();
      return closed;
    }

    const tasks = [];
    for (const p of ctx.pages) {
      if (needJsPass) { tasks.push(() => visitJs(p, 'mobil')); tasks.push(() => visitJs(p, 'desktop')); }
      if (doNojs) { tasks.push(() => visitNoJs(p, 'mobil')); tasks.push(() => visitNoJs(p, 'desktop')); }
    }
    await pool(tasks, 4, async (t) => {
      try { await t(); } catch (e) {
        const msg = `Lauf abgebrochen: ${String(e && e.message || e).split('\n')[0].slice(0, 250)}`;
        for (const c of [cBrowser, cAxe, cNojs, cBudget]) if (want(c.id)) c.fail('Browserlauf', msg);
      }
    });

    // Cookies of the whole run (the jar is per context).
    if (doBrowser) {
      for (const [name, c] of Object.entries(ctxs)) {
        for (const ck of await c.cookies()) { const k = `${ck.name}@${name}`; if (!sawCookies.has(k)) { sawCookies.add(k); cBrowser.fail(name, `Cookie gesetzt: ${ck.name} (${ck.domain})`); } }
      }
    }

    // Without-JS text must contain everything the JS version shows.
    if (doNojs) {
      for (const p of ctx.pages) for (const vp of ['mobil', 'desktop']) {
        const a = jsText.get(`${p.pfad}|${vp}`);
        const b = noJsText.get(`${p.pfad}|${vp}`);
        if (a === undefined || b === undefined) continue;
        const wa = words(a), wb = words(b);
        const missing = [...wa].filter((w) => !wb.has(w));
        cNojs.expect(missing.length === 0, `${p.pfad} [${vp}]`, `Text nur mit JavaScript (${missing.length} Wörter): ${missing.slice(0, 12).join(', ')}`);
        cNojs.expect(wb.size > 0.9 * wa.size && wb.size >= 20, `${p.pfad} [${vp}]`, `ohne JavaScript nur ${wb.size} verschiedene Wörter, mit JavaScript ${wa.size}`);
      }
    }

    // Budgets (first load).
    if (doBudget) {
      for (const f of firstLoads) {
        cBudget.expect(f.total <= BUDGET_FIRST_LOAD, f.pfad, `erstes Laden ${fmtKB(f.total)} (erlaubt ${fmtKB(BUDGET_FIRST_LOAD)}): HTML ${fmtKB(f.doc)}, CSS ${fmtKB(f.css)}, JS ${fmtKB(f.js)}, Schriften ${fmtKB(f.font)}, Bilder ${fmtKB(f.img)}`);
        cBudget.expect(f.js <= BUDGET_FIRST_JS, f.pfad, `JS beim ersten Laden ${fmtKB(f.js)} (erlaubt ${fmtKB(BUDGET_FIRST_JS)})`);
      }
      const max = firstLoads.reduce((a, f) => (f.total > a.total ? f : a), { total: 0 });
      const maxJs = Math.max(0, ...firstLoads.map((f) => f.js));
      cBudget.stat = `erstes Laden höchstens ${fmtKB(max.total)} (${max.pfad ?? '–'}), JS höchstens ${fmtKB(maxJs)}`;
    }
  } finally {
    for (const c of contexts) await c.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const nMob = ctx.pages.length;
  cBrowser.stat = `${nMob} Seiten × 2 Breiten, CLS höchstens ${Math.max(0, ...perPage.map((x) => x.cls)).toFixed(3)}`;
  cAxe.stat = `${nMob} Seiten × 2 Breiten, ${cAxe.touch ?? 0} Touch-Ziele gemessen`;
  cNojs.stat = `${nMob} Seiten × 2 Breiten`;
  return [cBrowser, cAxe, cNojs, cBudget].filter((c) => want(c.id));
}
