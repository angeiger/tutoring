// Check 7: Lighthouse, mobile preset (simulated slow 4G, 4× CPU), one page after the other.
// Limits from chapter 8 of the protocol. Values that just miss are measured twice more and the median counts.

import fs from 'node:fs';
import path from 'node:path';
import { Check, CHROME_SHELL, CONTENT_PAGES, need, needEsm, tmpBase } from './lib.mjs';

const LIMITS = { performance: 95, accessibility: 100, 'best-practices': 95, seo: 100, lcp: 2.0, cls: 0.05 };
// A miss within these margins is "narrow": performance, best practices, LCP and CLS fluctuate between runs.
const NARROW = { performance: 90, 'best-practices': 90, lcp: 2.5, cls: 0.1 };

const range = (a) => (Math.min(...a) === Math.max(...a) ? String(a[0]) : `${Math.min(...a)}–${Math.max(...a)}`);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

function metrics(lhr) {
  const sc = (k) => Math.round((lhr.categories[k]?.score ?? 0) * 100);
  return {
    performance: sc('performance'), accessibility: sc('accessibility'), 'best-practices': sc('best-practices'), seo: sc('seo'),
    lcp: lhr.audits['largest-contentful-paint'].numericValue / 1000,
    cls: lhr.audits['cumulative-layout-shift'].numericValue,
    tbt: lhr.audits['total-blocking-time'].numericValue,
    fcp: lhr.audits['first-contentful-paint'].numericValue / 1000,
  };
}

function misses(m) {
  const out = [];
  if (m.performance < LIMITS.performance) out.push(['performance', m.performance < LIMITS.performance && m.performance >= NARROW.performance]);
  if (m.accessibility < LIMITS.accessibility) out.push(['accessibility', false]);
  if (m['best-practices'] < LIMITS['best-practices']) out.push(['best-practices', m['best-practices'] >= NARROW['best-practices']]);
  if (m.seo < LIMITS.seo) out.push(['seo', false]);
  if (m.lcp > LIMITS.lcp) out.push(['lcp', m.lcp <= NARROW.lcp]);
  if (m.cls > LIMITS.cls) out.push(['cls', m.cls <= NARROW.cls]);
  return out;
}

/** Failing audits of the categories, short. */
function culprits(lhr, cats) {
  const out = [];
  for (const k of cats) {
    for (const ref of lhr.categories[k].auditRefs) {
      const a = lhr.audits[ref.id];
      if (a.score === null || a.score === undefined || a.score >= 0.9 || a.scoreDisplayMode === 'notApplicable' || a.scoreDisplayMode === 'informative' || a.scoreDisplayMode === 'manual') continue;
      if (k === 'performance' && ref.weight === 0 && !(a.details?.type === 'opportunity')) continue;
      const items = a.details?.items?.slice(0, 2).map((i) => i.node?.snippet ?? i.url ?? i.source?.url ?? i.description ?? '').filter(Boolean).join(' ; ');
      out.push(`${a.id}${a.displayValue ? ` (${a.displayValue})` : ''}${items ? `: ${items.slice(0, 140)}` : ''}`);
    }
  }
  return out;
}

export async function run(ctx) {
  const c = new Check('lighthouse');
  if (!CHROME_SHELL) { c.fail('Chromium', 'chrome-headless-shell nicht gefunden'); return [c]; }
  const lighthouse = (await needEsm('lighthouse/core/index.js')).default;
  const { launch } = await needEsm('chrome-launcher/dist/index.js');
  const profile = fs.mkdtempSync(path.join(tmpBase(), 'lh-profile-'));
  const chrome = await launch({
    chromePath: CHROME_SHELL,
    userDataDir: profile,
    chromeFlags: ['--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    logLevel: 'silent',
  });
  const table = [];
  process.on('exit', () => { try { process.kill(chrome.pid, 'SIGKILL'); } catch { /* gone */ } });
  try {
    // EC_GATE_LH_PAGES=/,/x/ limits the run (used by the self-test).
    const only = process.env.EC_GATE_LH_PAGES?.split(',');
    const pages = CONTENT_PAGES.filter((p) => (!only || only.includes(p)) && ctx.pages.some((x) => x.pfad === p));
    for (const p of CONTENT_PAGES) if ((!only || only.includes(p)) && !pages.includes(p)) c.fail(p, 'Seite fehlt im Build, kein Lighthouse-Lauf');
    const once = async (pfad) => {
      const r = await lighthouse(`http://127.0.0.1:${ctx.port}${pfad}`, {
        port: chrome.port, logLevel: 'error', output: 'json', disableStorageReset: false,
        onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
      });
      return r.lhr;
    };
    for (const pfad of pages) {
      let lhr = await once(pfad);
      let m = metrics(lhr);
      const runs = [m];
      const first = misses(m);
      let repeated = false;
      if (first.length && first.every(([, narrow]) => narrow)) {
        repeated = true;
        for (let i = 0; i < 2; i++) runs.push(metrics(await once(pfad)));
        m = Object.fromEntries(Object.keys(m).map((k) => [k, median(runs.map((r) => r[k]))]));
      }
      const final = misses(m);
      const cats = [...new Set(final.map(([k]) => k).filter((k) => ['performance', 'accessibility', 'best-practices', 'seo'].includes(k)).concat(final.some(([k]) => k === 'lcp' || k === 'cls') ? ['performance'] : []))];
      const why = final.length ? culprits(lhr, cats).slice(0, 6) : [];
      for (const [k] of final) {
        const val = k === 'lcp' ? `${m.lcp.toFixed(2)} s (erlaubt ≤ ${LIMITS.lcp})` : k === 'cls' ? `${m.cls.toFixed(3)} (erlaubt ≤ ${LIMITS.cls})` : `${m[k]} (verlangt ≥ ${LIMITS[k]})`;
        c.fail(pfad, `${k} ${val}${repeated ? ', Median aus 3 Läufen ' + runs.map((r) => (k === 'lcp' ? r.lcp.toFixed(2) : k === 'cls' ? r.cls.toFixed(3) : r[k])).join('/') : ''}`);
      }
      for (const w of why) c.fail(pfad, `  Ursache: ${w}`);
      table.push({ pfad, ...m, runs: runs.length });
      lhr = null;
    }
  } finally {
    await chrome.kill();
    fs.rmSync(profile, { recursive: true, force: true });
  }
  const worst = (k, f) => f(...table.map((t) => t[k]));
  c.table = table;
  c.stat = table.length
    ? `Leistung ${range(table.map((t) => t.performance))}, Barrierefreiheit ${worst('accessibility', Math.min)}, Best Practices ${worst('best-practices', Math.min)}, SEO ${worst('seo', Math.min)}, LCP ≤ ${worst('lcp', Math.max).toFixed(2)} s, CLS ≤ ${worst('cls', Math.max).toFixed(3)}`
    : 'keine Seite gemessen';
  const out = c.toJSON();
  out.tabelle = table.map((t) => ({ ...t, lcp: +t.lcp.toFixed(2), cls: +t.cls.toFixed(4), tbt: Math.round(t.tbt), fcp: +t.fcp.toFixed(2) }));
  return [out];
}
