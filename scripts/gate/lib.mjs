// Shared helpers for the acceptance gate (scripts/pruefen).
// Everything here is plain Node; the tools (playwright, axe, html-validate, lighthouse) come from site/node_modules.

import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const SITE = path.join(REPO, 'site');
export const KB = 1024;

// ---------------------------------------------------------------- checks

/** The twelve checks of the gate in report order. `id` is what --nur / --ohne accept. */
export const CHECKS = [
  { nr: 1, id: 'build', name: 'Build aktuell' },
  { nr: 2, id: 'apache', name: 'Apache, Header, CSP' },
  { nr: 3, id: 'browser', name: 'Browser: CSP, Konsole, Hosts, Cookies, Überlauf, CLS' },
  { nr: 4, id: 'links', name: 'Links, Anker, Canonical, Titel, h1, noindex' },
  { nr: 5, id: 'html', name: 'HTML-Validierung' },
  { nr: 6, id: 'axe', name: 'axe, Touch-Ziele, Zoom 200 %' },
  { nr: 7, id: 'lighthouse', name: 'Lighthouse mobil' },
  { nr: 8, id: 'nojs', name: 'Ohne JavaScript vollständig' },
  { nr: 9, id: 'jsonld', name: 'JSON-LD' },
  { nr: 10, id: 'inhalt', name: 'Inhaltsregeln' },
  { nr: 11, id: 'budget', name: 'Größenbudgets' },
  { nr: 12, id: 'formular', name: 'Formulartests' },
];
export const CHECK_IDS = CHECKS.map((c) => c.id);

/** Collects the findings of one check. status: fehler > warnung > ok. */
export class Check {
  constructor(id) {
    this.id = id;
    this.fails = [];
    this.warns = [];
    this.stat = '';
    this.skipped = null;
    this.ms = 0;
  }
  fail(datei, text) { this.fails.push({ datei, text }); }
  warn(datei, text) { this.warns.push({ datei, text }); }
  skip(why) { this.skipped = why; }
  /** Asserts `cond`; records a failure otherwise. */
  expect(cond, datei, text) { if (!cond) this.fail(datei, text); return cond; }
  toJSON() {
    const status = this.skipped ? 'übersprungen' : this.fails.length ? 'fehler' : this.warns.length ? 'warnung' : 'ok';
    return { id: this.id, status, stat: this.skipped || this.stat, fehler: this.fails, warnungen: this.warns, ms: Math.round(this.ms) };
  }
}

/** Merges partial results of the same check (e.g. the budget check is filled by two workers). */
export function mergeResults(list) {
  const order = { fehler: 3, warnung: 2, ok: 1, 'übersprungen': 0 };
  const byId = new Map();
  for (const r of list) {
    const old = byId.get(r.id);
    if (!old) { byId.set(r.id, { ...r }); continue; }
    if (order[r.status] > order[old.status]) old.status = r.status;
    old.fehler = [...old.fehler, ...r.fehler];
    old.warnungen = [...old.warnungen, ...r.warnungen];
    old.stat = [old.stat, r.stat].filter(Boolean).join('; ');
    old.ms = Math.max(old.ms, r.ms);
  }
  return [...byId.values()];
}

// ---------------------------------------------------------------- tool loading

const siteRequire = createRequire(path.join(SITE, 'package.json'));
/** CommonJS-capable packages from site/node_modules. */
export const need = (name) => siteRequire(name);
/** ESM-only files from site/node_modules, addressed by path inside it. */
export const needEsm = (rel) => import(pathToFileURL(path.join(SITE, 'node_modules', rel)).href);

// ---------------------------------------------------------------- temp dir

export function tmpBase() {
  const base = process.env.EC_GATE_TMP || path.join(os.tmpdir(), 'einfachchemie-gate');
  fs.mkdirSync(base, { recursive: true });
  return base;
}

// ---------------------------------------------------------------- pages

/** Pages that are never part of the deployed site (ignored by every check). */
export const IGNORED_PAGE = /^probe-/;

/** Pages that must carry noindex, and only those. */
export const NOINDEX_PAGES = ['/danke/', '/404.html', '/formular-fehler/', '/widerruf/bestaetigen/', '/widerruf/gesendet/'];

/** The five content pages for Lighthouse and the price/JSON-LD checks. */
export const CONTENT_PAGES = ['/', '/chemie-abitur-hessen/', '/chemie-nachhilfe-pharmazie/', '/chemie-nachhilfe-medizin/', '/chemie-nachhilfe-biologie/'];

export const ORIGIN = 'https://einfachchemie.de';

/** All HTML pages of a build folder: { pfad: '/x/', file, rel }. */
export function findPages(root) {
  const pages = [];
  const ignored = [];
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (e.name === '_astro' || e.name.startsWith('.')) continue;
        walk(path.join(dir, e.name), r);
      } else if (e.name.endsWith('.html')) {
        const pfad = e.name === 'index.html' ? `/${rel ? rel + '/' : ''}` : `/${r}`;
        const top = r.split('/')[0].replace(/\.html$/, '');
        (IGNORED_PAGE.test(top) ? ignored : pages).push({ pfad, file: path.join(dir, e.name), rel: r });
      }
    }
  };
  walk(root, '');
  pages.sort((a, b) => a.pfad.localeCompare(b.pfad));
  return { pages, ignored };
}

export const isNoindexPage = (pfad) => NOINDEX_PAGES.includes(pfad) || pfad === '/404/';

/** Page path to a name for messages, e.g. '/' -> 'index', '/x/' -> 'x'. */
export const pageLabel = (pfad) => (pfad === '/' ? '/' : pfad);

// ---------------------------------------------------------------- HTML helpers

const ENTITIES = { nbsp: '\u00a0', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", shy: '\u00ad', ndash: '–', mdash: '—', hellip: '…', euro: '€', laquo: '«', raquo: '»', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', times: '×', thinsp: '\u2009', zwnj: '\u200c', middot: '·', minus: '−', uuml: 'ü', ouml: 'ö', auml: 'ä', Uuml: 'Ü', Ouml: 'Ö', Auml: 'Ä', szlig: 'ß' };

export function decodeEntities(s) {
  return String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

/** Text for comparisons: entities decoded, soft hyphens gone, all spaces plain, whitespace collapsed. */
export function plain(s) {
  return decodeEntities(s).replace(/\u00ad/g, '').replace(/[\u00a0\u202f\u2009\u2002\u2003]/g, ' ').replace(/\s+/g, ' ').trim();
}

let hvInstance = null;
/** html-validate's parser gives us a DOM without a browser; the entities stay raw, so read through attr()/textOf(). */
export async function parseHtml(source) {
  if (!hvInstance) {
    const { HtmlValidate, StaticConfigLoader } = need('html-validate');
    hvInstance = new HtmlValidate(new StaticConfigLoader({ extends: ['html-validate:recommended'] }));
  }
  const parser = await hvInstance.getParserFor(source);
  return parser.parseHtml(source);
}
/** Decoded attribute value, or null when the element or the attribute is missing. */
export const attr = (el, name) => {
  const v = el ? el.getAttributeValue(name) : null;
  return v === null || v === undefined ? null : decodeEntities(v);
};
const SKIP_TEXT = new Set(['script', 'style', 'noscript', 'template']);
/** Visible text of an element: skips script/style/noscript/template. */
export function textOf(el) {
  return textBlocks(el).replace(/\n+/g, ' ').replace(/ +/g, ' ').trim();
}
const BLOCK = new Set(['p', 'div', 'li', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article', 'header', 'footer', 'nav', 'main', 'aside', 'table', 'tr', 'td', 'th', 'dt', 'dd', 'dl', 'figure', 'figcaption', 'blockquote', 'details', 'summary', 'form', 'label', 'button', 'caption', 'pre']);
/** Like textOf, but block elements start a new line, so a sentence never runs across two paragraphs. */
export function textBlocks(el) {
  let out = '';
  const walk = (n) => {
    if (n.nodeType === 3) { out += decodeEntities(n.textContent).replace(/\u00ad/g, '').replace(/[\u00a0\u202f\u2009\u2002\u2003]/g, ' ').replace(/\s+/g, ' '); return; }
    if (n.nodeType !== 1 || SKIP_TEXT.has(n.tagName)) return;
    if (n.tagName === 'br') { out += ' '; return; }
    const block = BLOCK.has(n.tagName);
    if (block) out += '\n';
    for (const c of n.childNodes) walk(c);
    if (block) out += '\n';
  };
  walk(el);
  return out.split('\n').map((l) => l.replace(/ +/g, ' ').trim()).filter(Boolean).join('\n');
}

// ---------------------------------------------------------------- files

const TEXT_EXT = /\.(html|css|js|mjs|json|xml|txt|svg|php|webmanifest|md|map)$/i;
export function walkFiles(root, filter = () => true) {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (filter(p, e)) out.push(p);
    }
  };
  walk(root);
  return out;
}
export const textFiles = (root) => walkFiles(root, (p) => TEXT_EXT.test(p));
export const rel = (root, p) => path.relative(root, p).split(path.sep).join('/');

/** Files of the build that belong to the deployed site, minus ignored probe pages. */
export function siteFiles(root, filter = () => true) {
  return walkFiles(root, (p) => {
    const r = rel(root, p);
    return !IGNORED_PAGE.test(r.split('/')[0].replace(/\.html$/, '')) && !/^_astro\/probe-/.test(r) && filter(p);
  });
}

// ---------------------------------------------------------------- HTTP

const agent = new http.Agent({ keepAlive: true, maxSockets: 16 });
/**
 * GET against the local Apache. The body is not decompressed: `wire` is the number of bytes that travelled,
 * `body` is what arrived (compressed if the server compressed it).
 */
export function get(port, pathname, { headers = {}, method = 'GET' } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: pathname, method, headers, agent }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks);
        resolve({ status: res.statusCode, headers: res.headers, body, wire: body.length, text: () => body.toString('utf8') });
      });
    });
    req.on('error', reject);
    req.setTimeout(15000, () => req.destroy(new Error(`timeout: ${pathname}`)));
    req.end();
  });
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
    s.on('error', reject);
  });
}

// ---------------------------------------------------------------- Apache

const APACHE = '/usr/sbin/apache2';
const MODULES = ['mpm_event', 'authz_core', 'authz_host', 'mime', 'dir', 'alias', 'headers', 'rewrite', 'deflate', 'filter', 'autoindex', 'setenvif', 'env'];

/**
 * A real Apache 2.4 without root: high port, throw-away configuration, AllowOverride All, so the .htaccess of the
 * build (CSP, caching, compression, redirects) is what answers. The build folder is only read.
 */
export async function startApache(docroot, tmp) {
  if (!fs.existsSync(APACHE)) throw new Error('apache2 binary missing (apt: apache2-bin)');
  const root = fs.mkdtempSync(path.join(tmp, 'apache-'));
  fs.mkdirSync(path.join(root, 'run'));
  const port = await freePort();
  const conf = path.join(root, 'httpd.conf');
  const lines = [
    `ServerRoot "${root}"`, `Listen 127.0.0.1:${port}`, 'ServerName localhost', `PidFile "${root}/apache.pid"`,
    `DefaultRuntimeDir "${root}/run"`, `ErrorLog "${root}/error.log"`, 'LogLevel warn',
    ...MODULES.map((m) => `LoadModule ${m}_module /usr/lib/apache2/modules/mod_${m}.so`),
    'TypesConfig /etc/mime.types',
    'LogFormat "%>s %r" short', `CustomLog "${root}/access.log" short`,
    '<IfModule mpm_event_module>\n  StartServers 1\n  ServerLimit 2\n  ThreadLimit 32\n  ThreadsPerChild 16\n  MinSpareThreads 8\n  MaxSpareThreads 16\n  MaxRequestWorkers 32\n</IfModule>',
    `DocumentRoot "${docroot}"`,
    '<Directory "/">\n  AllowOverride None\n  Require all denied\n</Directory>',
    `<Directory "${docroot}">\n  AllowOverride All\n  Require all granted\n</Directory>`,
    `Mutex file:${root}/run`,
  ];
  fs.writeFileSync(conf, lines.join('\n') + '\n');
  const syntax = spawnSync(APACHE, ['-t', '-f', conf], { encoding: 'utf8' });
  if (syntax.status !== 0) throw new Error(`apache -t failed: ${syntax.stderr}`);
  const child = spawn(APACHE, ['-D', 'FOREGROUND', '-f', conf], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  process.on('exit', () => { try { child.kill('SIGKILL'); } catch { /* gone */ } });
  const srv = {
    port, root, conf, pid: child.pid,
    errorLog: () => { try { return fs.readFileSync(path.join(root, 'error.log'), 'utf8'); } catch { return ''; } },
    accessLog: () => { try { return fs.readFileSync(path.join(root, 'access.log'), 'utf8'); } catch { return ''; } },
    stderr: () => stderr,
    async stop() {
      if (child.exitCode !== null) return;
      const done = new Promise((r) => child.once('exit', r));
      child.kill('SIGTERM');
      await Promise.race([done, sleep(4000)]);
      if (child.exitCode === null) child.kill('SIGKILL');
    },
  };
  for (let i = 0; i < 100; i++) {
    try { await get(port, '/'); return srv; } catch { await sleep(50); }
  }
  await srv.stop();
  throw new Error(`apache did not start: ${stderr}\n${srv.errorLog()}`);
}

// ---------------------------------------------------------------- browser

export const CHROME_SHELL = (() => {
  const base = path.join(os.homedir(), '.cache/ms-playwright');
  try {
    const dirs = fs.readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().reverse();
    for (const d of dirs) {
      const p = path.join(base, d, 'chrome-headless-shell-linux64/chrome-headless-shell');
      if (fs.existsSync(p)) return p;
    }
  } catch { /* none */ }
  return null;
})();

export const VIEWPORTS = {
  mobil: { width: 360, height: 740 },
  desktop: { width: 1440, height: 900 },
};

/** Runs `fn(item)` over `items` with at most `n` in flight. */
export async function pool(items, n, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }));
  return results;
}

export const fmtKB = (bytes) => `${(bytes / KB).toFixed(1).replace('.', ',')} KB`;
