// Regression test for the live stage (A and B): layout, scrolling, fallbacks, accessibility.
//   node scripts/test-szene.mjs [folder, default frontend] [path, default /]
// Needs no GPU: drawing is switched off, because only page behaviour is checked here. Takes about 30 s,
// longer while something else keeps the processor busy.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(repo, 'site/package.json'));
const { chromium } = require('playwright');
const dir = path.resolve(process.argv[2] ?? path.join(repo, 'frontend'));
const seite = process.argv[3] ?? '/';
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.webp': 'image/webp', '.png': 'image/png' };
const csp = readFileSync(path.join(repo, 'site/public/.htaccess'), 'utf8').match(/Content-Security-Policy\s+"([^"]+)"/)?.[1].replace(/;?\s*upgrade-insecure-requests/, '');

const server = createServer(async (q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  try {
    const b = await readFile(path.join(dir, p));
    r.writeHead(200, { 'content-type': TYP[path.extname(p)] ?? 'application/octet-stream', ...(csp ? { 'content-security-policy': csp } : {}) });
    r.end(b);
  } catch { r.writeHead(404); r.end(); }
}).listen(0, '127.0.0.1');
await new Promise((f) => server.once('listening', f));
const basis = `http://127.0.0.1:${server.address().port}${seite}`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

let fehler = 0;
const melde = (ok, name, info = '') => { if (!ok) fehler++; console.log(`${ok ? 'ok    ' : 'FEHLER'} ${name}${info !== '' ? `  (${info})` : ''}`); };
const warte = (s, ms) => s.waitForTimeout(ms);
/** True as soon as the condition holds in the page, false if it still does not after 20 s. */
const bis = (s, f, arg) => s.waitForFunction(f, arg, { timeout: 20000, polling: 100 }).then(() => true, () => false);
/** Waits until neither the page nor the smoothed scene moves any more. */
const ruhe = (s) => s.evaluate(async () => {
  const lage = () => `${scrollY} ${document.querySelector('[data-reise]').style.cssText}`;
  for (let gleich = 0, alt = '', n = 0; gleich < 5 && n < 200; n++) {
    await new Promise((f) => setTimeout(f, 60)); await new Promise((f) => requestAnimationFrame(f));
    const neu = lage(); gleich = neu === alt ? gleich + 1 : 0; alt = neu;
  }
});
const logoSichtbar = (s) => bis(s, () => getComputedStyle(document.querySelector('.ebene--logo .ebene__text')).opacity === '1');

async function oeffne(offen, { w = 1280, h = 800, stufe = 'b', hash = '', glb = true, bereit = true } = {}) {
  const c = await browser.newContext({ viewport: { width: w, height: h } });
  offen.push(c);
  const s = await c.newPage();
  s.meldungen = [];
  s.on('pageerror', (e) => s.meldungen.push(e.message));
  s.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) s.meldungen.push(m.text()); });
  await s.addInitScript(() => {
    for (const n of ['drawArrays', 'drawElements']) WebGL2RenderingContext.prototype[n] = () => {};
    Object.defineProperty(window, 'devicePixelRatio', { get: () => 0.1 }); // a tiny canvas keeps the software renderer quick
    window.cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  if (!glb) await s.route('**/*.glb', (r) => r.abort());
  await s.goto(`${basis}?stufe=${stufe}${hash}`, { waitUntil: 'load' });
  if (bereit) await s.waitForSelector('.reise--bereit', { timeout: 40000 });
  // The wandering light behind the cloud is the most expensive thing to draw without a GPU.
  await s.evaluate(() => document.getAnimations().forEach((a) => a.cancel()));
  return s;
}
const stufe = (s) => s.evaluate(() => document.documentElement.dataset.stufe);
/** Scrolls to progress p inside the atom section and waits until the smoothing has settled. */
const fahre = async (s, p) => { await s.evaluate((p) => { const a = document.querySelector('[data-atom]'); const o = a.getBoundingClientRect().top + scrollY; scrollTo({ top: o + p * (a.offsetHeight - document.querySelector('.szene').offsetHeight), behavior: 'instant' }); }, p); await ruhe(s); };
const fortschritt = (s) => s.evaluate(() => { const a = document.querySelector('[data-atom]'); const o = a.getBoundingClientRect().top + scrollY; return (scrollY - o) / (a.offsetHeight - document.querySelector('.szene').offsetHeight); });
const verliereKontext = async (s) => { await s.evaluate(() => document.querySelector('.szene canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()); await s.waitForFunction(() => document.documentElement.dataset.stufe === 'c', null, { timeout: 5000 }); await warte(s, 200); };

const pruefungen = {
  async 'Bühne endet vor den Kursen, Kopfzeile ist dort deckend'(auf) {
    const s = await auf();
    for (const id of ['kurse', 'fragen']) {
      await s.evaluate((id) => { location.hash = id; }, id);
      await bis(s, (id) => Math.abs(document.getElementById(id).getBoundingClientRect().top) < 200, id);
      await ruhe(s);
      const r = await s.evaluate((id) => {
        const h = document.getElementById(id).querySelector('h2') ?? document.getElementById(id);
        const k = h.getBoundingClientRect();
        const t = document.elementFromPoint(k.left + 20, k.top + k.height / 2);
        return { frei: h === t || h.contains(t), szene: document.querySelector('.szene').getBoundingClientRect().bottom <= document.querySelector('[data-kopf]').getBoundingClientRect().bottom + 20, kopf: getComputedStyle(document.querySelector('[data-kopf]')).backgroundColor };
      }, id);
      melde(r.frei, `#${id}: Überschrift liegt frei`);
      melde(r.szene, `#${id}: Bühne endet unter der Kopfzeile`);
      melde(!/, 0\)$|transparent/.test(r.kopf), `#${id}: Kopfzeile deckend`, r.kopf);
    }
    await fahre(s, 0.6); await fahre(s, 1.06);
    melde(await bis(s, () => document.querySelector('[data-kopf]').classList.contains('papier')), 'Kopfzeile wird hell, sobald Papier darunter liegt');
    melde((await stufe(s)) === 'b', 'erzwungene Stufe bleibt, auch auf langsamen Rechnern', await stufe(s));
    melde(s.meldungen.length === 0, 'keine Skript- oder CSP-Fehler', s.meldungen.join(' | '));
  },
  async 'Atomtexte bleiben für Screenreader vorhanden'(auf) {
    const s = await auf();
    const baum = await s.locator('body').ariaSnapshot();
    const titel = await s.$$eval('.ebene h2, .ebene h3', (l) => l.map((e) => e.textContent.replace(/\u2060/g, '').trim()));
    const fehlt = titel.filter((t) => !baum.replace(/\u2060/g, '').includes(t));
    melde(titel.length === 8 && fehlt.length === 0, 'alle acht Ebenen im Zugänglichkeitsbaum', fehlt.join(', ') || titel.length);
    await s.evaluate(() => document.querySelector('.ebene--logo a').focus({ preventScroll: false }));
    melde(await logoSichtbar(s), 'fokussierter Logo-Knopf wird sichtbar');
  },
  async 'Zu niedrige Fenster bekommen Standbilder'(auf) {
    for (const [w, h, soll] of [[740, 360, 'c'], [640, 400, 'c'], [320, 568, 'c'], [360, 740, 'b'], [1280, 500, 'b']]) {
      const s = await auf({ w, h, bereit: false });
      await warte(s, 300);
      const ist = await stufe(s);
      melde(ist === soll, `${w}×${h} → Stufe ${soll.toUpperCase()}`, ist);
      await s.context().close();
    }
  },
  async 'Rückfall auf Standbilder behält den Ort'(auf) {
    for (const id of ['kurse', 'fragen']) {
      const s = await auf({ w: 390, h: 800 });
      await s.evaluate((id) => document.getElementById(id).scrollIntoView({ behavior: 'instant' }), id);
      await warte(s, 500);
      const y = () => s.evaluate((id) => document.getElementById(id).getBoundingClientRect().top, id);
      const vorher = await y(); await verliereKontext(s); const nachher = await y();
      melde(Math.abs(nachher - vorher) < 4, `#${id} bleibt stehen`, `${Math.round(nachher - vorher)} px`);
      await s.context().close();
    }
    const s = await auf({ w: 390, h: 800 });
    await fahre(s, 0.47); await verliereKontext(s);
    melde(await s.evaluate(() => { const r = document.querySelector('[data-ebene="s-orbital"]').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 80; }), '2s-Ebene bleibt im Bild');
  },
  async 'Skala und Anker'(auf) {
    const s = await auf();
    await fahre(s, 0.3);
    await s.click('.szenenskala [data-zu="logo"]');
    const sichtbar = await logoSichtbar(s); await ruhe(s);
    const p = await fortschritt(s);
    melde(p > 0.97 && p <= 1, 'Marke „Ein Fach: Chemie“ führt bis ans Ende', p.toFixed(3));
    melde(sichtbar, 'Text und Knopf sichtbar');
    await s.setViewportSize({ width: 1900, height: 800 }); await ruhe(s);
    const r = await s.evaluate(() => { const g = (n) => parseFloat(document.querySelector('.reise').style.getPropertyValue(n)); return { radius: g('--papier-radius'), soll: Math.hypot(Math.max(g('--mitte-x'), innerWidth - g('--mitte-x')), Math.max(g('--mitte-y'), innerHeight - g('--mitte-y'))) }; });
    melde(r.radius >= r.soll * 0.95, 'Papier wächst mit dem Fenster', `${Math.round(r.radius)} von ${Math.round(r.soll)} px`);
  },
  async 'Deep Links'(auf) {
    for (const id of ['kern', 'p-orbitale']) {
      const t = await auf({ hash: `#ebene-${id}` }); 
      melde(await bis(t, (id) => document.querySelector(`[data-ebene="${id}"]`).classList.contains('ist-aktiv'), id), `Deep Link #ebene-${id}`);
      await t.context().close();
    }
    const k = await auf({ hash: '#100%' });
    melde(k.meldungen.length === 0, 'kaputter Anker stört nicht', k.meldungen.join(' | '));
  },
  async 'Drehen behält die Ebene'(auf) {
    const s = await auf({ w: 768, h: 1024 });
    await fahre(s, 0.7);
    await s.setViewportSize({ width: 1024, height: 768 }); await ruhe(s);
    const p = await fortschritt(s);
    melde(Math.abs(p - 0.7) < 0.03, 'Fortschritt nach dem Drehen', p.toFixed(3));
  },
  async 'Umschalten verschiebt das Layout nicht'(auf) {
    for (const [w, h] of [[360, 740], [768, 1024], [1440, 900]]) {
      const s = await auf({ w, h }); await ruhe(s);
      const c = await s.evaluate(() => window.cls);
      melde(c <= 0.05, `CLS bei ${w}×${h}`, c.toFixed(3));
      const u = await s.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      melde(u <= 0, `kein seitlicher Überlauf bei ${w}×${h}`, u);
      await s.context().close();
    }
  },
  async 'Fehlendes Modell und reduzierte Bewegung'(auf) {
    const s = await auf({ glb: false, bereit: false });
    await s.waitForFunction(() => document.documentElement.dataset.stufe === 'c', null, { timeout: 40000 }).catch(() => {});
    melde((await stufe(s)) === 'c' && !(await s.$('.reise--live')), 'ohne Modell zurück auf Standbilder');
    const r = await auf(); await r.emulateMedia({ reducedMotion: 'reduce' });
    melde(await bis(r, () => document.documentElement.dataset.stufe === 'c'), '„Bewegung reduzieren“ wirkt sofort');
  },
};

const beginn = Date.now();
const liste = Object.entries(pruefungen);
// Two at a time: quick, and still gentle on a small machine.
await Promise.all([0, 1].map(async () => {
  for (let e; (e = liste.shift());) {
    const t = Date.now();
    const offen = [];
    try { await e[1]((o) => oeffne(offen, o)); if (process.env.ZEIT) console.log(`       ${e[0]}: ${Date.now() - t} ms`); } catch (x) { melde(false, e[0], String(x.message).split('\n')[0]); }
    // An open page keeps drawing and slows down the others.
    await Promise.all(offen.map((c) => c.close().catch(() => {})));
  }
}));
await browser.close();
server.close();
console.log(`\n${fehler ? `${fehler} Fehler` : 'alles bestanden'}, ${((Date.now() - beginn) / 1000).toFixed(0)} s`);
process.exit(fehler ? 1 : 0);
