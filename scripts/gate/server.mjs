// Check 1 (build is current) and check 2 (answers of a real Apache with the build's .htaccess).

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Check, REPO, get, isNoindexPage, siteFiles, rel, IGNORED_PAGE } from './lib.mjs';

// ---------------------------------------------------------------- 1. build

export async function build(ctx) {
  const c = new Check('build');
  if (path.resolve(ctx.root) !== path.join(REPO, 'frontend')) {
    c.skip('nur bei frontend/');
    return [c];
  }
  const r = spawnSync(path.join(REPO, 'scripts/build'), ['--aktuell'], { encoding: 'utf8', cwd: REPO });
  const out = `${r.stdout}${r.stderr}`.trim().split('\n');
  if (r.status !== 0) {
    c.fail('scripts/build --aktuell', out.slice(-6).join(' | ').slice(0, 600));
  } else {
    c.stat = out[out.length - 1].replace(/^Built /, '');
  }
  // Scratch pages (gitignored sources) must never be part of the deployed folder.
  const probes = fs.readdirSync(ctx.root).filter((n) => IGNORED_PAGE.test(n.replace(/\.html$/, '')));
  for (const p of probes) c.fail(`frontend/${p}`, 'Probeseite im ausgelieferten Ordner (Quelle site/src/pages/probe-*.astro ist nicht eingecheckt)');
  return [c];
}

// ---------------------------------------------------------------- 2. Apache

const bad = /'unsafe-inline'|'unsafe-eval'|(^|\s)\*(\s|;|$)|(^|\s)https?:(\s|;|$)|data:\s*[^;]*script/;

export async function apache(ctx) {
  const c = new Check('apache');
  const { port, pages } = ctx;
  const htaccess = path.join(ctx.root, '.htaccess');
  if (!c.expect(fs.existsSync(htaccess), '.htaccess', 'fehlt im Build (site/public/.htaccess wird nicht mitgebaut)')) return [c];

  const A = { 'accept-encoding': 'gzip' };
  const cspOf = (h) => String(h['content-security-policy'] ?? '');
  let csp0 = null;
  let n = 0;

  // Every HTML page.
  for (const p of pages) {
    const r = await get(port, p.pfad, { headers: A });
    n++;
    const who = p.pfad;
    if (!c.expect(r.status === (p.pfad === '/404.html' ? 200 : 200), who, `HTTP ${r.status}`)) continue;
    const h = r.headers;
    c.expect(/^text\/html;\s*charset=utf-8$/i.test(h['content-type'] ?? ''), who, `Content-Type ist „${h['content-type']}“`);
    const csp = cspOf(h);
    c.expect(csp !== '', who, 'Header Content-Security-Policy fehlt');
    if (csp) { csp0 ??= csp; c.expect(csp === csp0, who, 'CSP weicht von der der anderen Seiten ab'); }
    c.expect(h['content-encoding'] === 'gzip', who, `HTML nicht komprimiert (Content-Encoding: ${h['content-encoding'] ?? 'keins'})`);
    c.expect(/no-cache/.test(h['cache-control'] ?? ''), who, `HTML braucht Cache-Control: no-cache (ist: ${h['cache-control'] ?? 'leer'})`);
    c.expect(h['x-content-type-options'] === 'nosniff', who, 'X-Content-Type-Options: nosniff fehlt');
    c.expect(!!h['referrer-policy'], who, 'Referrer-Policy fehlt');
    c.expect(!!h['permissions-policy'], who, 'Permissions-Policy fehlt');
    c.expect(!h['set-cookie'], who, `Set-Cookie: ${h['set-cookie']}`);
    const robots = String(h['x-robots-tag'] ?? '');
    c.expect(isNoindexPage(p.pfad) || !/noindex|none/i.test(robots), who, `X-Robots-Tag: ${robots} auf indexierbarer Seite`);
  }

  // CSP content, once.
  if (csp0) {
    const dirs = Object.fromEntries(csp0.split(';').map((s) => s.trim()).filter(Boolean).map((s) => { const [k, ...v] = s.split(/\s+/); return [k, v.join(' ')]; }));
    c.expect(dirs['default-src'] === "'self'", 'CSP', `default-src ist „${dirs['default-src']}“, erwartet 'self'`);
    for (const k of ['script-src', 'style-src', 'img-src']) c.expect(!dirs[k] || !bad.test(dirs[k]), 'CSP', `${k} ist zu offen: ${dirs[k]}`);
    for (const k of ['frame-ancestors', 'form-action', 'base-uri']) c.expect(!!dirs[k], 'CSP', `${k} fehlt`);
    c.expect(!bad.test(csp0), 'CSP', `enthält unsichere Quellen: ${csp0}`);
  }

  // Static assets: type, compression, caching.
  const assets = siteFiles(ctx.root, (p) => /\/_astro\/[^/]+\.(css|js|woff2|avif|webp|jpg|png|svg|glb)$/.test(p) || /\/(favicon\.svg|robots\.txt|sitemap-[^/]+\.xml)$/.test(p));
  const want = { css: /^text\/css/, js: /^text\/javascript/, woff2: /^font\/woff2/, svg: /^image\/svg\+xml/, avif: /^image\/avif/, webp: /^image\/webp/, jpg: /^image\/jpeg/, png: /^image\/png/, glb: /^model\/gltf-binary/, xml: /^(application|text)\/xml/, txt: /^text\/plain/ };
  const packed = new Set(['css', 'js', 'svg', 'xml', 'txt', 'glb']);
  const seen = new Set();
  for (const f of assets) {
    const r0 = rel(ctx.root, f);
    const ext = r0.split('.').pop();
    const key = `${ext}:${r0.startsWith('_astro/')}`;
    if (seen.has(key) && seen.size > 12) continue; // a sample per type is enough, apart from the first files
    seen.add(key);
    const r = await get(port, '/' + r0, { headers: A });
    n++;
    const who = '/' + r0;
    if (!c.expect(r.status === 200, who, `HTTP ${r.status}`)) continue;
    c.expect(want[ext]?.test(r.headers['content-type'] ?? ''), who, `Content-Type ist „${r.headers['content-type']}“`);
    if (packed.has(ext) && fs.statSync(f).size > 200) c.expect(r.headers['content-encoding'] === 'gzip', who, 'nicht komprimiert');
    if (r0.startsWith('_astro/')) c.expect(/max-age=31536000/.test(r.headers['cache-control'] ?? '') && /immutable/.test(r.headers['cache-control'] ?? ''), who, `Cache-Control ist „${r.headers['cache-control'] ?? 'leer'}“, erwartet ein Jahr, immutable`);
    c.expect(!r.headers['set-cookie'], who, 'Set-Cookie');
  }

  // Redirects and protection.
  const www = await get(port, '/impressum/?a=b', { headers: { host: 'www.einfachchemie.de' } });
  c.expect(www.status === 301 && www.headers.location === 'https://einfachchemie.de/impressum/?a=b', 'www-Weiterleitung', `www → ohne www: ${www.status} ${www.headers.location ?? ''}`);
  for (const p of ['/.htaccess', '/.git/config', '/.env']) {
    const r = await get(port, p);
    c.expect(r.status === 403 || r.status === 404, p, `versteckte Datei liefert HTTP ${r.status}`);
  }
  const wkOk = await get(port, '/.well-known/x');
  c.expect(wkOk.status === 404, '/.well-known/x', `sollte normal 404 liefern, nicht gesperrt (${wkOk.status})`);
  const astroDir = await get(port, '/_astro/');
  c.expect(astroDir.status === 403 || astroDir.status === 404, '/_astro/', `Verzeichnisliste öffentlich (HTTP ${astroDir.status})`);
  const slash = await get(port, '/impressum');
  c.expect(slash.status === 301 && /\/impressum\/$/.test(slash.headers.location ?? ''), '/impressum', `ohne Schrägstrich: ${slash.status} ${slash.headers.location ?? ''}`);
  const nf = await get(port, '/gibt-es-nicht/');
  c.expect(nf.status === 404, '/gibt-es-nicht/', `HTTP ${nf.status}, erwartet 404`);
  const nfText = nf.body.toString('utf8');
  if (c.expect(/lang="de"/.test(nfText) && /<h1/.test(nfText), '/gibt-es-nicht/', 'ErrorDocument zeigt nicht die eigene 404-Seite (404.html fehlt oder ist leer)')) {
    c.expect(/noindex/.test(nfText), '/gibt-es-nicht/', '404-Seite ohne noindex');
  }

  c.stat = `${n} Antworten geprüft, ${csp0 ? 'CSP aktiv' : 'keine CSP'}`;
  return [c];
}

/** Called by the orchestrator after all workers are done: Apache's own complaints and unexpected 404/5xx. */
export function apacheLog(c, srv) {
  const problems = srv.errorLog().split('\n').filter((l) => /\[(alert|crit|emerg|core:error|core:alert)\]|\.htaccess|Invalid command|not allowed here/i.test(l));
  for (const l of problems.slice(0, 5)) c.fail('Apache error.log', l.slice(0, 300));
  const lines = srv.accessLog().split('\n').filter(Boolean);
  for (const l of lines.filter((x) => /^5\d\d /.test(x)).slice(0, 5)) c.fail('Apache access.log', `HTTP 5xx: ${l}`);
  const intended = /^(404|403) (GET|HEAD) (\/gibt-es-nicht\/|\/\.well-known\/x|\/\.git\/config|\/\.env|\/\.htaccess|\/_astro\/|\/\.well-known\/acme-challenge\/x) /;
  const missing = [...new Set(lines.filter((x) => /^404 /.test(x) && !intended.test(x)).map((x) => x.replace(/ HTTP\/\d\.\d$/, '')))];
  for (const l of missing.slice(0, 8)) c.warn('Apache access.log', `Anfrage ergab 404: ${l}`);
}
