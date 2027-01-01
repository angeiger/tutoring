// Static checks on the built files and on what the Apache serves, no browser needed:
//   4 links/anchors/canonical/titles/h1/noindex, 9 JSON-LD, 10 content rules, 11 budgets (3D part).

import fs from 'node:fs';
import path from 'node:path';
import {
  Check, CONTENT_PAGES, NOINDEX_PAGES, ORIGIN, REPO, KB, attr, fmtKB, get, isNoindexPage, need, parseHtml, plain, pool,
  rel, siteFiles, textOf, textBlocks, decodeEntities, IGNORED_PAGE,
} from './lib.mjs';

const LEGAL = ['/impressum/', '/datenschutz/', '/teilnahmebedingungen/', '/widerruf/'];
const REQUIRED = [...new Set([...CONTENT_PAGES, ...LEGAL, ...NOINDEX_PAGES])];

async function loadDocs(ctx) {
  return Promise.all(ctx.pages.map(async (p) => {
    const html = fs.readFileSync(p.file, 'utf8');
    const dom = await parseHtml(html);
    return { ...p, html, dom, body: dom.querySelector('body') };
  }));
}

const text = (d) => (d.body ? textOf(d.body) : '');
const unique = (a) => [...new Set(a)];

// ---------------------------------------------------------------- 4. links & meta

const REFS = [
  ['a', 'href'], ['link', 'href'], ['script', 'src'], ['img', 'src'], ['img', 'srcset'], ['source', 'srcset'], ['source', 'src'],
  ['form', 'action'], ['iframe', 'src'], ['video', 'src'], ['audio', 'src'], ['video', 'poster'], ['object', 'data'], ['embed', 'src'],
];

function refsOf(d) {
  const out = [];
  for (const [tag, at] of REFS) {
    for (const el of d.dom.querySelectorAll(tag)) {
      const v = attr(el, at);
      if (v === null || v === '') continue;
      const rels = (attr(el, 'rel') ?? '').split(/\s+/);
      const values = at === 'srcset' ? v.split(',').map((s) => s.trim().split(/\s+/)[0]).filter(Boolean) : [v];
      for (const value of values) out.push({ tag, at, value, rel: rels });
    }
  }
  for (const el of d.dom.querySelectorAll('meta')) {
    const k = attr(el, 'property') ?? attr(el, 'name');
    if (k === 'og:image' || k === 'twitter:image') out.push({ tag: 'meta', at: 'content', value: attr(el, 'content'), rel: [], kind: k });
  }
  return out;
}

function ids(html) {
  const s = new Set();
  for (const m of html.matchAll(/\s(?:id|name)=(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/g)) s.add(decodeEntities(m[1] ?? m[2] ?? m[3]));
  return s;
}

export async function links(ctx, docs) {
  const c = new Check('links');
  const { port, root } = ctx;
  const byPath = new Map(docs.map((d) => [d.pfad, d]));
  const pagesByPath = (p) => byPath.get(p);

  // Required pages.
  for (const p of REQUIRED) c.expect(byPath.has(p), p, 'Seite fehlt im Build');

  // --- per-page meta
  const titles = new Map();
  const descs = new Map();
  for (const d of docs) {
    const who = d.pfad;
    const noindex = isNoindexPage(d.pfad);
    const html = d.dom.querySelector('html');
    c.expect(attr(html, 'lang') === 'de', who, `<html lang> ist „${attr(html, 'lang')}“, erwartet „de“`);
    const h1s = d.dom.querySelectorAll('h1');
    c.expect(h1s.length === 1, who, `${h1s.length} × h1 (genau eine erwartet)`);
    const title = plain(d.dom.querySelector('title')?.textContent ?? '');
    if (c.expect(title !== '', who, 'title fehlt oder leer')) {
      if (!noindex) titles.set(title, [...(titles.get(title) ?? []), who]);
      if (title.length > 70) c.warn(who, `Titel hat ${title.length} Zeichen (Google kürzt ab etwa 60)`);
    }
    const metas = Object.fromEntries(d.dom.querySelectorAll('meta').map((m) => [attr(m, 'name') ?? attr(m, 'property') ?? '', attr(m, 'content')]));
    const desc = plain(metas.description ?? '');
    if (!noindex) {
      if (c.expect(desc !== '', who, 'meta description fehlt')) {
        c.expect(desc.length <= 155, who, `meta description hat ${desc.length} Zeichen (höchstens 155)`);
        descs.set(desc, [...(descs.get(desc) ?? []), who]);
      }
    }
    // robots and canonical
    const robots = (metas.robots ?? '').toLowerCase();
    const canon = d.dom.querySelectorAll('link').filter((l) => (attr(l, 'rel') ?? '').split(/\s+/).includes('canonical'));
    if (noindex) {
      c.expect(/noindex/.test(robots), who, 'noindex fehlt (meta robots)');
    } else {
      c.expect(!/noindex|none/.test(robots), who, `meta robots „${robots}“ auf indexierbarer Seite`);
      if (c.expect(canon.length === 1, who, `${canon.length} × canonical (genau 1 erwartet)`)) {
        const want = ORIGIN + d.pfad;
        c.expect(attr(canon[0], 'href') === want, who, `canonical ist „${attr(canon[0], 'href')}“, erwartet „${want}“`);
      }
      c.expect(metas['og:url'] === ORIGIN + d.pfad, who, `og:url ist „${metas['og:url']}“`);
      for (const k of ['og:title', 'og:description', 'og:image', 'og:type', 'twitter:card']) c.expect(!!metas[k], who, `${k} fehlt`);
    }
    c.expect(!!d.dom.querySelector('meta[name="viewport"]'), who, 'meta viewport fehlt');
    c.expect(d.dom.querySelectorAll('main').length === 1, who, `${d.dom.querySelectorAll('main').length} × main (genau 1 erwartet)`);
  }
  for (const [t, who] of titles) c.expect(who.length === 1, who.join(', '), `doppelter Titel „${t}“`);
  for (const [t, who] of descs) c.expect(who.length === 1, who.join(', '), `doppelte Beschreibung „${t.slice(0, 60)}…“`);

  // --- links and resources
  const checked = new Map(); // "pathname+search" -> Promise<{status, ids, location}>
  const lookup = (u) => {
    const key = u.pathname + u.search;
    if (!checked.has(key)) {
      checked.set(key, (async () => {
        if (/\.php$/.test(u.pathname)) {
          // No PHP in this Apache: the file just has to exist.
          return { status: fs.existsSync(path.join(root, u.pathname)) ? 200 : 404, ids: new Set() };
        }
        const r = await get(port, key);
        const type = r.headers['content-type'] ?? '';
        return { status: r.status, location: r.headers.location, type, ids: /html/.test(type) ? ids(r.body.toString('utf8')) : new Set() };
      })());
    }
    return checked.get(key);
  };
  const todo = [];
  const externals = new Map();
  let nRefs = 0;
  for (const d of docs) {
    for (const r of refsOf(d)) {
      nRefs++;
      let u;
      try { u = new URL(r.value, ORIGIN + (d.pfad.endsWith('.html') ? d.pfad : d.pfad)); } catch { c.fail(d.pfad, `ungültige URL „${r.value}“ in <${r.tag} ${r.at}>`); continue; }
      const where = `${d.pfad}`;
      if (u.protocol === 'mailto:' || u.protocol === 'tel:') continue;
      if (u.protocol === 'javascript:') { c.fail(where, `javascript:-Link in <${r.tag}>`); continue; }
      if (u.protocol !== 'https:' && u.protocol !== 'http:') { c.fail(where, `unerwartetes Schema „${u.protocol}“ in <${r.tag} ${r.at}>`); continue; }
      if (u.hostname === 'www.einfachchemie.de') { c.fail(where, `Link mit www: ${r.value}`); continue; }
      if (u.hostname !== 'einfachchemie.de') {
        // Canonical-like external targets in <a> are navigation only; anything the browser would load is forbidden.
        if (r.tag === 'a') { externals.set(u.href, (externals.get(u.href) ?? []).concat(d.pfad)); continue; }
        c.fail(where, `externe Ressource <${r.tag} ${r.at}> → ${u.href}`);
        continue;
      }
      if (u.protocol === 'http:') c.fail(where, `interner Link über http: ${r.value}`);
      todo.push({ d, r, u });
    }
  }
  await pool(todo, 16, async ({ d, r, u }) => {
    const res = await lookup(u);
    const label = `${d.pfad} → ${r.value}`;
    if (res.status !== 200) {
      c.fail(d.pfad, res.status >= 300 && res.status < 400
        ? `<${r.tag}> ${r.value}: Weiterleitung ${res.status} nach ${res.location} (Link direkt auf das Ziel setzen)`
        : `<${r.tag}> ${r.value}: HTTP ${res.status}`);
      return;
    }
    if (u.hash.length > 1 && r.tag === 'a') {
      const id = decodeURIComponent(u.hash.slice(1));
      if (id !== 'top' && !res.ids.has(id)) c.fail(d.pfad, `Anker fehlt: ${r.value} (kein id/name „${id}“ auf ${u.pathname})`);
    }
  });
  for (const [href, from] of externals) c.warn(unique(from).join(', '), `externer Link (Navigation, keine Ladeanfrage): ${href}`);

  // --- sitemap and robots.txt
  const robots = await get(port, '/robots.txt');
  if (c.expect(robots.status === 200, '/robots.txt', `HTTP ${robots.status}`)) {
    const txt = robots.text();
    c.expect(!/^\s*Disallow:\s*\/\s*$/im.test(txt), '/robots.txt', 'Disallow: / sperrt die ganze Seite');
    c.expect(!/^\s*Disallow:.*_astro/im.test(txt), '/robots.txt', '/_astro/ gesperrt: Google kann CSS und JS nicht laden');
    const sm = txt.match(/^\s*Sitemap:\s*(\S+)/im);
    if (c.expect(!!sm, '/robots.txt', 'Sitemap-Zeile fehlt')) {
      c.expect(sm[1] === `${ORIGIN}/sitemap-index.xml`, '/robots.txt', `Sitemap ist „${sm[1]}“, erwartet ${ORIGIN}/sitemap-index.xml`);
      const idx = await get(port, new URL(sm[1]).pathname);
      if (c.expect(idx.status === 200, new URL(sm[1]).pathname, `HTTP ${idx.status}`)) {
        const locs = [...idx.text().matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
        c.expect(locs.length > 0, 'sitemap-index.xml', 'enthält keine Sitemap');
        const urls = [];
        for (const l of locs) {
          const u = new URL(l);
          c.expect(u.origin === ORIGIN, 'sitemap-index.xml', `fremder Host in ${l}`);
          const r = await get(port, u.pathname);
          if (!c.expect(r.status === 200, u.pathname, `Sitemap-Datei HTTP ${r.status}`)) continue;
          urls.push(...[...r.text().matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
        }
        const inMap = new Set();
        for (const l of urls) {
          const u = new URL(l);
          c.expect(u.origin === ORIGIN, 'sitemap', `fremder Host in ${l}`);
          inMap.add(u.pathname);
          const d = byPath.get(u.pathname);
          if (!c.expect(!!d, 'sitemap', `${l} verweist auf eine Seite, die es nicht gibt`)) continue;
          c.expect(!isNoindexPage(u.pathname) && !/noindex/.test(d.html.match(/<meta name="robots" content="([^"]*)"/)?.[1] ?? ''), 'sitemap', `${u.pathname} steht in der Sitemap, ist aber noindex`);
        }
        for (const d of docs) if (!isNoindexPage(d.pfad)) c.expect(inMap.has(d.pfad), d.pfad, 'fehlt in der Sitemap');
      }
    }
  }
  c.stat = `${docs.length} Seiten, ${nRefs} Verweise, ${checked.size} Ziele`;
  return c;
}

// ---------------------------------------------------------------- 9. JSON-LD

const FORBIDDEN_TYPES = ['LocalBusiness', 'FAQPage', 'Review', 'AggregateRating'];

function kursPreise() {
  const { parse } = need('yaml');
  const k = parse(fs.readFileSync(path.join(REPO, 'site/src/content/kurse.yaml'), 'utf8'));
  const byName = new Map();
  byName.set(k.probestunde.name, 0);
  for (const s of k.staffel) byName.set(s.name, s.preis);
  for (const key of ['wochengruppe', 'crashkurs', 'osterkurs']) byName.set(k[key].name, k[key].preis);
  const byId = { osterkurs: k.osterkurs.name, wochengruppe: k.wochengruppe.name, crashkurs: k.crashkurs.name };
  for (const s of k.staffel) byId[s.id] = s.name;
  return { byName, byId, gruppen: k.gruppen, all: new Set(byName.values()) };
}

function* walkLd(node, pathStr = '') {
  if (Array.isArray(node)) { for (const [i, n] of node.entries()) yield* walkLd(n, `${pathStr}[${i}]`); return; }
  if (node && typeof node === 'object') {
    yield [node, pathStr];
    for (const [k, v] of Object.entries(node)) yield* walkLd(v, `${pathStr}.${k}`);
  }
}
const typesOf = (n) => [].concat(n['@type'] ?? []);

function priceVisible(t, price) {
  if (price === 0) return /kostenlos|gratis|\b0\s?(€|Euro)/i.test(t);
  return new RegExp(`(^|[^\\d.,])${price}(,00)?\\s?(€|EUR|Euro)`).test(t);
}

export async function jsonld(ctx, docs) {
  const c = new Check('jsonld');
  const kurse = kursPreise();
  let nBlocks = 0;
  let nOffers = 0;
  for (const d of docs) {
    const who = d.pfad;
    const vis = text(d);
    const blocks = d.dom.querySelectorAll('script').filter((s) => attr(s, 'type') === 'application/ld+json');
    const nodes = [];
    for (const b of blocks) {
      nBlocks++;
      let json;
      try { json = JSON.parse(decodeEntities(b.textContent)); } catch (e) { c.fail(who, `JSON-LD ist kein gültiges JSON: ${e.message}`); continue; }
      c.expect(/schema\.org/.test(String(json['@context'] ?? '')), who, '@context fehlt oder ist nicht schema.org');
      for (const [n, at] of walkLd(json['@graph'] ?? json)) nodes.push([n, at]);
    }
    const types = new Set(nodes.flatMap(([n]) => typesOf(n)));
    for (const t of FORBIDDEN_TYPES) c.expect(!types.has(t), who, `verbotener Typ ${t}`);
    for (const [n, at] of nodes) for (const k of Object.keys(n)) if (/^(aggregateRating|review|reviews)$/.test(k)) c.fail(who, `verbotene Eigenschaft ${k} (${at})`);

    const need_ = (t) => c.expect(types.has(t), who, `JSON-LD ohne ${t}`);
    const services = nodes.filter(([n]) => typesOf(n).includes('Service')).map(([n]) => n);
    if (d.pfad === '/') { need_('WebSite'); need_('Organization'); c.expect(services.length > 0, who, 'JSON-LD ohne Service mit Offer'); }
    const gruppe = kurse.gruppen.find((g) => g.pfad === d.pfad);
    if (gruppe) { need_('BreadcrumbList'); need_('Service'); }

    for (const s of services) {
      const offers = [].concat(s.offers ?? []);
      if (!c.expect(offers.length > 0, who, `Service „${s.name}“ ohne Offer`)) continue;
      c.expect(vis.includes(plain(s.name ?? '\u0000')), who, `Service „${s.name}“ steht nicht sichtbar auf der Seite`);
      for (const o of offers) {
        nOffers++;
        const price = Number(o.price);
        c.expect(Number.isFinite(price), who, `Offer bei „${s.name}“ ohne Zahl als price: ${JSON.stringify(o.price)}`);
        c.expect(o.priceCurrency === 'EUR', who, `priceCurrency ist „${o.priceCurrency}“, erwartet EUR`);
        // The service may carry a longer name than the course ("Klausur-Crashkurs Organische Chemie"), but it must start with one.
        const kname = [...kurse.byName.keys()].filter((k) => s.name === k || String(s.name).startsWith(k + ' ')).sort((a, b) => b.length - a.length)[0];
        if (kname === undefined) c.fail(who, `Service „${s.name}“ kommt in kurse.yaml nicht vor`);
        else c.expect(price === kurse.byName.get(kname), who, `Preis von „${s.name}“ ist ${o.price}, kurse.yaml sagt ${kurse.byName.get(kname)} (${kname})`);
        c.expect(priceVisible(vis, price), who, `Preis ${price} € von „${s.name}“ steht nicht sichtbar auf der Seite`);
        if (o.url) c.expect(typeof o.url === 'string' && o.url.startsWith(ORIGIN + '/'), who, `Offer-URL „${o.url}“ ist nicht absolut auf ${ORIGIN}`);
      }
    }
    if (gruppe) {
      for (const id of gruppe.angebote) {
        const name = kurse.byId[id];
        c.expect(services.some((s) => s.name === name || String(s.name).startsWith(name + ' ')), who, `Angebot „${name}“ laut kurse.yaml fehlt im JSON-LD`);
      }
    }
    // Organization: everything must also be visible.
    for (const [n] of nodes.filter(([n]) => typesOf(n).includes('Organization') && n.name && (n.email || n.founder))) {
      if (n.email) c.expect(vis.includes(n.email), who, `E-Mail-Adresse ${n.email} steht nicht sichtbar auf der Seite`);
      c.expect(/Frankfurt/.test(JSON.stringify(n.areaServed ?? '')), who, 'Organization ohne areaServed Frankfurt am Main');
      for (const f of [].concat(n.founder ?? [])) {
        c.expect(vis.includes(f.name), who, `Gründer „${f.name}“ steht nicht sichtbar auf der Seite`);
        for (const cr of [].concat(f.hasCredential ?? [])) {
          const words = [cr.name, cr.recognizedBy?.name].filter(Boolean).join(' ').split(/[\s.]+/).filter((w) => /[a-zäöüß]{4,}/i.test(w));
          const lower = vis.toLowerCase();
          const missing = words.filter((w) => !lower.includes(w.toLowerCase()));
          c.expect(missing.length === 0, who, `Abschluss „${cr.name}“ (${cr.recognizedBy?.name}) nicht sichtbar, es fehlt: ${missing.join(', ')}`);
        }
      }
      if (n.logo) {
        const u = new URL(n.logo, ORIGIN);
        c.expect(fs.existsSync(path.join(ctx.root, u.pathname)), who, `Logo ${n.logo} gibt es nicht im Build`);
      }
    }
  }
  c.stat = `${nBlocks} Blöcke, ${nOffers} Angebote`;
  return c;
}

// ---------------------------------------------------------------- 10. content rules

const NEG = /\b(nicht|kein|keine|keinen|keiner|keinem|keines|ohne|nie|niemals)\b/i;

/** The sentence around index i (split at . ! ? and line breaks). */
function sentence(t, i) {
  const a = Math.max(t.lastIndexOf('. ', i), t.lastIndexOf('! ', i), t.lastIndexOf('? ', i), t.lastIndexOf('\n', i));
  const cands = ['. ', '! ', '? ', '\n'].map((s) => t.indexOf(s, i)).filter((x) => x >= 0);
  const b = cands.length ? Math.min(...cands) : t.length;
  return t.slice(a + 1, b + 1);
}

const excerpt = (t, i, len = 70) => `…${t.slice(Math.max(0, i - 40), i + len)}…`.replace(/\s+/g, ' ');

export async function inhalt(ctx, docs) {
  const c = new Check('inhalt');
  const root = ctx.root;

  // Everything that can carry words: visible text, head texts, alt/aria texts, JSON-LD strings.
  const corpora = docs.map((d) => {
    const parts = [['Text', d.body ? textBlocks(d.body) : '']];
    parts.push(['title', plain(d.dom.querySelector('title')?.textContent ?? '')]);
    for (const m of d.dom.querySelectorAll('meta')) {
      const k = attr(m, 'name') ?? attr(m, 'property');
      if (k && /description|title|image:alt/.test(k)) parts.push([k, plain(attr(m, 'content'))]);
    }
    for (const at of ['alt', 'aria-label', 'title', 'placeholder', 'aria-description']) {
      for (const el of d.dom.querySelectorAll(`[${at}]`)) parts.push([`${el.tagName}[${at}]`, plain(attr(el, at))]);
    }
    for (const s of d.dom.querySelectorAll('script').filter((x) => attr(x, 'type') === 'application/ld+json')) {
      try { for (const [n] of walkLd(JSON.parse(decodeEntities(s.textContent)))) for (const v of Object.values(n)) if (typeof v === 'string') parts.push(['JSON-LD', plain(v)]); } catch { /* reported by the jsonld check */ }
    }
    return { d, parts };
  });

  const rules = [
    {
      name: 'Preis „ab 20 €“ ohne „pro Person, in Gruppen ab 3 Personen“ in der Nähe',
      re: /\bab 20(,00)? ?(€|Euro|EUR)/gi,
      // "Right next to it" means the same block of text (paragraph, list item, table cell, title, description).
      bad: (t, m) => {
        const from = t.lastIndexOf('\n', m.index) + 1;
        const to = t.indexOf('\n', m.index);
        const w = t.slice(from, to < 0 ? t.length : to);
        return !(/pro Person/i.test(w) && /in Gruppen ab 3 Personen/i.test(w));
      },
    },
    {
      name: 'Studierende der Chemie, Biochemie oder des Lehramts als Zielgruppe',
      re: /(bio)?chemie[- ]?(studierende|studenten|studentinnen|student:innen|studis)|(studierende|studenten|studentinnen)\s+(der|im|von|für)\s+(bio)?chemie|lehramt/gi,
      bad: () => true,
    },
    {
      name: 'Aufzeichnung oder Lernvideo als Angebot',
      re: /aufzeichn\w*|aufgezeichnet\w*|lernvideo\w*|mitschnitt\w*/gi,
      bad: (t, m) => !NEG.test(sentence(t, m.index)),
    },
  ];
  const seen = new Set();
  for (const { d, parts } of corpora) {
    for (const [src, t] of parts) {
      for (const r of rules) {
        r.re.lastIndex = 0;
        for (const m of t.matchAll(r.re)) {
          if (!r.bad(t, m)) continue;
          const key = `${d.pfad}|${r.name}|${src}|${m.index}`;
          if (seen.has(key)) continue;
          seen.add(key);
          c.fail(d.pfad, `${r.name} [${src}]: ${excerpt(t, m.index)}`);
        }
      }
    }
  }

  // File-based rules: TODO( anywhere, Jitsi anywhere, Hungen/kMeet only on their pages.
  const HUNGEN_OK = new Set(['impressum/index.html', 'datenschutz/index.html', 'widerruf/index.html', 'widerruf.php']);
  const KMEET_OK = new Set(['datenschutz/index.html']);
  let nFiles = 0;
  for (const f of siteFiles(root, (p) => /\.(html|css|js|mjs|json|xml|txt|svg|php|webmanifest)$/i.test(p))) {
    nFiles++;
    const r = rel(root, f);
    const t = fs.readFileSync(f, 'utf8');
    const plainT = r.endsWith('.html') ? decodeEntities(t) : t;
    const hit = (re, what, okSet) => {
      if (okSet?.has(r)) return;
      const m = plainT.match(re);
      if (m) c.fail(`/${r}`, `${what}: ${excerpt(plainT, m.index)}`);
    };
    hit(/TODO\(/, 'TODO-Markierung im Build');
    hit(/jitsi/i, 'Jitsi erwähnt');
    hit(/k\s?meet/i, 'kMeet außerhalb der Datenschutzerklärung', KMEET_OK);
    hit(/Hungen|Stettiner Str|35410/, 'Anschrift des Impressumservice (Hungen) außerhalb von Impressum, Datenschutz, Widerruf', HUNGEN_OK);
  }
  c.stat = `${docs.length} Seiten, ${nFiles} Dateien gelesen`;
  return c;
}

// ---------------------------------------------------------------- 11. budgets (3D part)

const JS_BUDGET_3D = 190 * KB;
const GLB_BUDGET = 900 * KB;

/** Transferred size of a file through the Apache with gzip, like a browser would get it. */
async function wire(port, rel_) {
  const r = await get(port, '/' + rel_, { headers: { 'accept-encoding': 'gzip' } });
  return { status: r.status, wire: r.wire, encoding: r.headers['content-encoding'] };
}

export async function budgetStatic(ctx, docs) {
  const c = new Check('budget');
  const { root, port } = ctx;
  const astro = path.join(root, '_astro');
  const jsFiles = fs.existsSync(astro) ? fs.readdirSync(astro).filter((f) => f.endsWith('.js')) : [];
  const jsText = new Map(jsFiles.map((f) => [f, fs.readFileSync(path.join(astro, f), 'utf8')]));

  const refsIn = (t) => jsFiles.filter((f) => t.includes(f));
  const staticImport = (t, f) => new RegExp(`(?:from|import)\\s*["'][^"']*${f.replace(/\./g, '\\.')}["']`).test(t) && !new RegExp(`import\\(\\s*["'][^"']*${f.replace(/\./g, '\\.')}["']`).test(t);

  // JS that ships with the first load: scripts in the pages plus their static imports.
  const first = new Set();
  for (const d of docs) {
    for (const el of [...d.dom.querySelectorAll('script'), ...d.dom.querySelectorAll('link')]) {
      const u = attr(el, 'src') ?? attr(el, 'href') ?? '';
      const m = u.match(/\/_astro\/([^/?#]+\.js)$/);
      if (m) first.add(m[1]);
    }
  }
  const lazy = new Set();
  const queue = [...first];
  const lazyQueue = [];
  while (queue.length) {
    const f = queue.pop();
    const t = jsText.get(f) ?? '';
    for (const g of refsIn(t)) {
      if (g === f) continue;
      if (staticImport(t, g)) { if (!first.has(g)) { first.add(g); queue.push(g); } }
      else if (!first.has(g) && !lazy.has(g)) { lazy.add(g); lazyQueue.push(g); }
    }
  }
  while (lazyQueue.length) {
    const f = lazyQueue.pop();
    const t = jsText.get(f) ?? '';
    for (const g of refsIn(t)) if (g !== f && !first.has(g) && !lazy.has(g)) { lazy.add(g); lazyQueue.push(g); }
  }
  for (const g of lazy) if (first.has(g)) lazy.delete(g);

  for (const f of first) if (/WebGLRenderer/.test(jsText.get(f) ?? '')) c.fail(`/_astro/${f}`, 'three.js steckt im JS des ersten Ladens (muss nach dem load-Ereignis nachgeladen werden)');

  let threeTotal = 0;
  const threeFiles = [];
  for (const f of lazy) {
    const w = await wire(port, `_astro/${f}`);
    threeTotal += w.wire;
    threeFiles.push(`${f} ${fmtKB(w.wire)}`);
  }
  const has3d = [...lazy].some((f) => /WebGLRenderer/.test(jsText.get(f) ?? ''));
  if (has3d) c.expect(threeTotal <= JS_BUDGET_3D, 'nachgeladenes 3D-JS', `${fmtKB(threeTotal)} komprimiert, erlaubt ${fmtKB(JS_BUDGET_3D)} (${threeFiles.join(', ')})`);

  const glbs = siteFiles(root, (p) => /\.glb$/.test(p));
  for (const f of glbs) {
    const r0 = rel(root, f);
    const w = await wire(port, r0);
    c.expect(w.status === 200, `/${r0}`, `HTTP ${w.status}`);
    c.expect(w.encoding === 'gzip', `/${r0}`, 'Modell wird nicht komprimiert ausgeliefert');
    c.expect(w.wire <= GLB_BUDGET, `/${r0}`, `${fmtKB(w.wire)} komprimiert, erlaubt ${fmtKB(GLB_BUDGET)}`);
    glbs.wire = (glbs.wire ?? 0) + w.wire;
  }
  c.stat = `3D-JS ${has3d ? fmtKB(threeTotal) : 'nicht vorhanden'}, ${glbs.length} .glb${glbs.length ? ` ${fmtKB(glbs.wire)}` : ''}`;
  return c;
}

// ---------------------------------------------------------------- entry

export async function run(ctx) {
  const docs = await loadDocs(ctx);
  const want = (id) => ctx.nur.includes(id);
  const jobs = [];
  if (want('links')) jobs.push(links(ctx, docs));
  if (want('jsonld')) jobs.push(jsonld(ctx, docs));
  if (want('inhalt')) jobs.push(inhalt(ctx, docs));
  if (want('budget')) jobs.push(budgetStatic(ctx, docs));
  const out = [];
  for (const j of jobs) {
    const t0 = performance.now();
    const c = await j;
    c.ms = performance.now() - t0;
    out.push(c);
  }
  return out;
}
