#!/usr/bin/env node
/**
 * Tests for the PHP form handlers and the .htaccess.
 *
 *   node scripts/test-formular.mjs [--pages DIR] [--keep]
 *
 * Part 1 starts several `php -S` servers in throw-away copies of the layout
 *   <tmp>/frontend   (site/public/*.php + the three template pages)
 *   <tmp>/backend    (copy of backend/, so the repository is never written to)
 * and exercises anfrage.php and widerruf.php over HTTP.
 * Part 2 starts a real Apache (no root, high port) on a throw-away tree and checks
 * site/public/.htaccess.
 * Both parts and all servers run at the same time. Everything created lives under one
 * temporary directory that is removed at the end.
 *
 * --pages DIR   take the template pages formular-fehler/, widerruf/bestaetigen/ and
 *               widerruf/gesendet/ from DIR (a finished Astro build). Without it the
 *               repository's frontend/ is used if it has them, otherwise small stubs.
 * --keep        keep the temporary directory (for debugging).
 *
 * Only example.com / example.org addresses are used. Needs PHP 8.1+ and, for part 2,
 * the apache2 binary (apache2-bin) with its modules.
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const KEEP = args.includes('--keep');
const pagesArg = args.includes('--pages') ? path.resolve(args[args.indexOf('--pages') + 1]) : null;
const SCRATCH = process.env.EC_TEST_TMP || '/tmp/claude-1000/s/552648500086/scratchpad/php';
fs.mkdirSync(SCRATCH, { recursive: true });
const TMP = fs.mkdtempSync(path.join(SCRATCH, 'run-'));
const MAIL = 'kontakt@einfachchemie.de';

// ---------------------------------------------------------------- tiny test framework

const results = { pass: 0, fail: 0, failures: [] };
class Group {
  constructor(name) { this.name = name; this.lines = []; this.pass = 0; this.fail = 0; }
  check(label, cond, detail = '') {
    if (cond) { this.pass++; results.pass++; }
    else {
      this.fail++; results.fail++;
      const msg = `  FAIL [${this.name}] ${label}${detail ? '\n       ' + String(detail).slice(0, 600).replace(/\n/g, '\n       ') : ''}`;
      this.lines.push(msg); results.failures.push(msg);
    }
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); });
    s.on('error', reject);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** HTTP request with full control over Host and headers; never follows redirects, never decompresses. */
function request({ port, method = 'GET', url = '/', headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: url, headers, agent: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks);
        resolve({ status: res.statusCode, headers: res.headers, raw, text: raw.toString('utf8'), setCookie: res.headers['set-cookie'] });
      });
    });
    req.on('error', reject);
    req.setTimeout(10000, () => req.destroy(new Error('timeout ' + method + ' ' + url)));
    if (body !== null) req.write(body);
    req.end();
  });
}

// ---------------------------------------------------------------- PHP layouts and servers

const STUB = {
  'formular-fehler': '<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Fehler</title></head><body><header>STUB-KOPF</header><main><h1>Das hat nicht geklappt</h1><!--FEHLER--><p>STUB-DEFAULT-FEHLER</p><!--/FEHLER--></main></body></html>',
  'widerruf/bestaetigen': '<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Bestätigen</title></head><body><header>STUB-KOPF</header><main><h1>Widerruf bestätigen</h1><form method="post" action="/widerruf.php"><input type="hidden" name="schritt" value="2"><!--ZUSAMMENFASSUNG--><p>STUB-DEFAULT-ZUSAMMENFASSUNG</p><!--/ZUSAMMENFASSUNG--><!--FELDER--><button type="submit">Widerruf bestätigen</button></form></main></body></html>',
  'widerruf/gesendet': '<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Bestätigung</title></head><body><header>STUB-KOPF</header><main><h1><!--UEBERSCHRIFT-->Bestätigung deines Widerrufs<!--/UEBERSCHRIFT--></h1><!--EINGANG--><p>STUB-DEFAULT-EINGANG Hier erscheint die Bestätigung, sobald du einen Widerruf abgeschickt hast.</p><!--/EINGANG--><!--HINWEIS--><!--/HINWEIS--></main></body></html>',
};
const TEMPLATE_DIRS = Object.keys(STUB);

function findPages() {
  for (const dir of [pagesArg, path.join(REPO, 'frontend')]) {
    if (dir && TEMPLATE_DIRS.every((t) => fs.existsSync(path.join(dir, t, 'index.html')))) return dir;
  }
  return null;
}
const PAGES = findPages();

const servers = [];
/**
 * opts: templates 'pages'|'none', dev (true|false), local (config.local.php override),
 *       sendmail ('capture'|'fail'|null), readonlyBackend, tmpdirMode ('own'|'readonly'|null)
 */
async function startPhp(name, opts = {}) {
  const root = path.join(TMP, name);
  const front = path.join(root, 'frontend');
  const back = path.join(root, 'backend');
  fs.mkdirSync(front, { recursive: true });
  fs.mkdirSync(back, { recursive: true });
  for (const f of ['anfrage.php', 'widerruf.php']) fs.copyFileSync(path.join(REPO, 'site/public', f), path.join(front, f));
  for (const f of ['bootstrap.php', 'config.php']) fs.copyFileSync(path.join(REPO, 'backend', f), path.join(back, f));
  fs.cpSync(path.join(REPO, 'backend/lib'), path.join(back, 'lib'), { recursive: true });
  if (opts.templates !== 'none') {
    for (const t of TEMPLATE_DIRS) {
      fs.mkdirSync(path.join(front, t), { recursive: true });
      if (PAGES) fs.copyFileSync(path.join(PAGES, t, 'index.html'), path.join(front, t, 'index.html'));
      else fs.writeFileSync(path.join(front, t, 'index.html'), STUB[t]);
    }
  }
  if (opts.localRaw) fs.writeFileSync(path.join(back, 'config.local.php'), opts.localRaw);
  if (opts.breakLib) fs.appendFileSync(path.join(back, 'lib/util.php'), '\nthis is not php {{{\n');
  if (opts.local) fs.writeFileSync(path.join(back, 'config.local.php'), `<?php return json_decode(${JSON.stringify(JSON.stringify(opts.local))}, true);\n`);

  const mailDir = path.join(root, 'mails');
  const sendmail = path.join(root, 'sendmail.sh');
  fs.mkdirSync(mailDir, { recursive: true });
  fs.writeFileSync(sendmail, `#!/bin/sh\nf="${mailDir}/$(date +%s%N).eml"\nprintf '%s' "$*" > "$f.args"\ncat > "$f"\n`, { mode: 0o755 });

  const phpTmp = path.join(root, 'phptmp');
  fs.mkdirSync(phpTmp, { recursive: true });
  const logFile = path.join(root, 'php-errors.log');
  const port = await freePort();
  const ini = ['-d', 'error_reporting=-1', '-d', 'log_errors=1', '-d', `error_log=${logFile}`, '-d', 'display_errors=0'];
  if (opts.sendmail === 'capture') ini.push('-d', `sendmail_path=${sendmail}`);
  if (opts.sendmail === 'fail') ini.push('-d', 'sendmail_path=/bin/false');
  for (const x of opts.ini || []) ini.push('-d', x);
  const env = { ...process.env, PHP_CLI_SERVER_WORKERS: String(opts.workers || 2), TMPDIR: phpTmp };
  if (opts.dev === null) delete env.EINFACHCHEMIE_DEV; else env.EINFACHCHEMIE_DEV = opts.dev ? '1' : '0';
  if (opts.tmpdirMode === 'readonly') fs.chmodSync(phpTmp, 0o555);
  if (opts.readonlyBackend) fs.chmodSync(back, 0o555);
  const child = spawn('php', [...ini, '-S', `127.0.0.1:${port}`, '-t', front], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  const srv = { name, port, root, front, back, mailDir, phpTmp, logFile, child, stderr: () => stderr, opts };
  servers.push(srv);
  for (let i = 0; i < 100; i++) {
    try { await request({ port, url: '/nonexistent-probe' }); return srv; } catch { await sleep(50); }
  }
  throw new Error(`php -S for ${name} did not start: ${stderr}`);
}

function phpErrors(srv) {
  try { return fs.readFileSync(srv.logFile, 'utf8'); } catch { return ''; }
}
const unexpectedPhpErrors = (srv) => phpErrors(srv).split('\n').filter((l) => l.trim() && !l.includes('einfachchemie:')).join('\n');

const form = (obj) => Object.entries(obj).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [`${k}[]`, x]) : [[k, v]]))
  .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

function poster(srv, g) {
  const post = async (file, fields, extra = {}) => {
    const body = typeof fields === 'string' ? fields : form(fields);
    const r = await request({ port: srv.port, method: 'POST', url: '/' + file, body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body), ...extra } });
    g.check(`${file}: no cookie is ever set`, !r.setCookie);
    return r;
  };
  const get = async (url, method = 'GET') => {
    const r = await request({ port: srv.port, method, url });
    g.check(`${method} ${url}: no cookie is ever set`, !r.setCookie);
    return r;
  };
  return { post, get };
}

const VALID = { name: 'Erika Beispiel', email: 'erika@example.com', rolle: 'oberstufe', interesse: 'probestunde', ort: 'online', plz: '', nachricht: 'Ich brauche Hilfe bei Estern.', gefunden: 'flyer', src: 'flyer-riedberg', website: '', t: '15000' };
const mailLog = (srv) => { try { return fs.readFileSync(path.join(srv.back, 'dev-mail.log'), 'utf8'); } catch { return ''; } };
const mailCount = (srv) => (mailLog(srv).match(/^=== /gm) || []).length;
const captured = (srv) => fs.readdirSync(srv.mailDir).filter((f) => f.endsWith('.eml')).sort().map((f) => fs.readFileSync(path.join(srv.mailDir, f), 'utf8'));

/** Decode =?UTF-8?B?...?= words (folded with CRLF + space) to text. */
function decodeWords(s) {
  return s.replace(/\r\n[ \t]+/g, ' ').replace(/=\?UTF-8\?B\?([^?]+)\?=(\s+(?==\?UTF-8\?B\?))?/gi, (_, b) => Buffer.from(b, 'base64').toString('utf8'));
}
function decodeQP(s) {
  const joined = s.replace(/=\r?\n/g, '');
  return Buffer.from(joined.replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
}
function parseMail(raw) {
  const i = raw.indexOf('\r\n\r\n');
  const j = raw.indexOf('\n\n');
  const cut = i >= 0 && (j < 0 || i < j) ? [i, 4] : [j, 2];
  const head = raw.slice(0, cut[0]);
  const bodyRaw = raw.slice(cut[0] + cut[1]);
  const headers = {};
  for (const line of head.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const k = line.indexOf(':');
    if (k > 0) headers[line.slice(0, k).toLowerCase()] = (headers[line.slice(0, k).toLowerCase()] ?? []).concat(line.slice(k + 1).trim());
  }
  return { head, headers, bodyRaw, body: decodeQP(bodyRaw) };
}

const berlinStrings = (t0, t1) => {
  const out = new Set();
  for (let t = t0 - 1500; t <= t1 + 1500; t += 500) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    out.add(`${p.day}.${p.month}.${p.year}, ${p.hour}:${p.minute}:${p.second} Uhr`);
  }
  return [...out];
};

// ---------------------------------------------------------------- group: enquiry (dev mode, generous limits)

async function groupEnquiry() {
  const g = new Group('anfrage');
  const srv = await startPhp('a-main', { dev: true, templates: 'pages', local: { rate: { anfrage: { max: 1000, window: 3600 }, widerruf: { max: 1000, window: 3600 } } } });
  const { post, get } = poster(srv, g);
  const fresh = async (fields, extra) => {
    const before = mailCount(srv);
    const r = await post('anfrage.php', { ...VALID, ...fields }, extra);
    return { r, sent: mailCount(srv) - before };
  };
  const refused = async (label, fields, status = 422) => {
    const { r, sent } = await fresh(fields);
    g.check(`${label} → ${status}, nothing sent`, r.status === status && sent === 0, `status ${r.status}, sent ${sent}`);
    return r;
  };

  // template contract
  const tpl = fs.readFileSync(path.join(srv.front, 'formular-fehler/index.html'), 'utf8');
  g.check('template formular-fehler has the FEHLER marker', tpl.includes('<!--FEHLER-->'));
  const defaultFehler = (tpl.match(/<!--FEHLER-->([\s\S]*?)<!--\/FEHLER-->/) || [])[1] ?? '';
  g.check('template formular-fehler has a default text between the markers', defaultFehler.trim().length > 10);
  const direct = await get('/formular-fehler/');
  g.check('formular-fehler opened directly: 200 with default text', direct.status === 200 && direct.text.includes(defaultFehler.trim()));

  // valid
  let { r, sent } = await fresh({});
  g.check('valid enquiry → 303 /danke/, one mail', r.status === 303 && r.headers.location === '/danke/' && sent === 1, `${r.status} ${r.headers.location} sent ${sent}`);
  const log = mailLog(srv);
  for (const s of ['To: ' + MAIL, 'Subject: Anfrage: Kostenlose Probestunde – Erika Beispiel', 'Reply-To: erika@example.com', 'Erika Beispiel', 'Schüler:in Oberstufe', 'online', 'Flyer/Aushang', 'flyer-riedberg', 'Ich brauche Hilfe bei Estern.']) {
    g.check(`dev log contains "${s}"`, log.includes(s));
  }
  g.check('dev log has a Berlin time stamp', /Eingang: +\d\d\.\d\d\.\d{4}, \d\d:\d\d:\d\d Uhr \((?:MESZ|MEZ)\)/.test(log));

  ({ r, sent } = await post('anfrage.php', { name: 'Nur Pflicht', email: 'pflicht@example.org', rolle: 'sonstiges' }).then((x) => ({ r: x, sent: 0 })));
  g.check('only required fields (no t: JavaScript off) → 303', r.status === 303 && r.headers.location === '/danke/');
  g.check('optional fields show as dashes', /Interesse: +–/.test(mailLog(srv)));

  // Missing / invalid required fields
  for (const f of ['name', 'email', 'rolle']) await refused(`missing ${f}`, { [f]: '' });
  await refused('name only spaces', { name: '   \u00a0 ' });
  for (const bad of ['keine-mail', 'a@b', 'a b@example.com', '@example.com', 'a@@example.com', '<x@example.com>', '"x y"@example.com', 'x@example.com,y@example.org', 'x@example.com;y@example.org', 'a'.repeat(250) + '@example.com']) await refused(`invalid e-mail ${bad.slice(0, 30)}`, { email: bad });
  {
    const before2 = mailLog(srv).length;
    const x = await fresh({ email: "o'brien@example.com" });
    g.check("enquiry: o'brien@example.com accepted and used as Reply-To", x.r.status === 303 && mailLog(srv).slice(before2).includes("Reply-To: o'brien@example.com"));
    await refused("apostrophe in the domain part is refused", { email: "obrien@exa'mple.com" });
  }
  await refused('name too long (101)', { name: 'x'.repeat(101) });
  g.check('name of 100 characters is fine', (await fresh({ name: 'ä'.repeat(100) })).r.status === 303);

  // Choice fields: whitelist
  for (const [f, bad] of [['rolle', 'hacker'], ['rolle', 'Oberstufe'], ['interesse', 'gratis-laptop'], ['interesse', 'probestunde\r\nBcc: x@example.org'], ['ort', 'mars'], ['gefunden', 'tv']]) await refused(`invalid ${f}="${bad.replace(/\r\n/g, '⏎')}"`, { [f]: bad });
  for (const f of ['name', 'email', 'rolle', 'interesse', 'ort', 'gefunden', 'nachricht', 'plz', 'src', 't']) {
    const x = await post('anfrage.php', form(VALID) + `&${f}[]=a&${f}[]=b`);
    const strict = ['name', 'email', 'rolle', 'interesse', 'ort', 'gefunden'].includes(f);
    g.check(`array value for ${f} → ${strict ? '422' : 'no 5xx'}`, strict ? x.status === 422 : x.status < 500, `status ${x.status}`);
  }
  for (const v of ['oberstufe', 'pharmazie', 'medizin', 'biologie', 'elternteil', 'sonstiges']) g.check(`rolle=${v} accepted`, (await fresh({ rolle: v })).r.status === 303);
  for (const v of ['probestunde', 'einzelstunde', 'wochengruppe', 'crashkurs', 'osterkurs', 'frage']) g.check(`interesse=${v} accepted`, (await fresh({ interesse: v })).r.status === 303);
  for (const v of ['online', 'frankfurt', 'hausbesuch', 'egal']) g.check(`ort=${v} accepted`, (await fresh({ ort: v })).r.status === 303);

  // PLZ
  await refused('PLZ with letters at Hausbesuch', { ort: 'hausbesuch', plz: '6O311' });
  await refused('PLZ with 4 digits at Hausbesuch', { ort: 'hausbesuch', plz: '6031' });
  let before = mailLog(srv).length;
  await fresh({ ort: 'hausbesuch', plz: '60311' });
  g.check('PLZ is mailed for Hausbesuch', /PLZ: +60311/.test(mailLog(srv).slice(before)));
  before = mailLog(srv).length;
  ({ r } = await fresh({ ort: 'online', plz: 'kaputt' }));
  g.check('stale invalid PLZ is ignored when not Hausbesuch (303)', r.status === 303);
  g.check('PLZ is not mailed when not Hausbesuch', /PLZ: +–/.test(mailLog(srv).slice(before)));

  // Message length
  g.check('message with 2000 characters accepted', (await fresh({ nachricht: 'a'.repeat(2000) })).r.status === 303);
  await refused('message with 2001 characters', { nachricht: 'a'.repeat(2001) });
  g.check('1000 × "a" + CRLF = 2000 characters accepted', (await fresh({ nachricht: 'a\r\n'.repeat(1000).replace(/\r\n$/, '') })).r.status === 303);
  g.check('2000 emoji (code points, not bytes) accepted', (await fresh({ nachricht: '😀'.repeat(2000) })).r.status === 303);
  await refused('2001 emoji', { nachricht: '😀'.repeat(2001) });
  {
    const body = 'name=%FF%FEx&email=a%40example.com&rolle=oberstufe';
    const x = await post('anfrage.php', body);
    g.check('invalid UTF-8 in name → 422', x.status === 422, `status ${x.status}`);
  }

  // Umlauts, emoji, line breaks
  before = mailLog(srv).length;
  ({ r } = await fresh({ name: 'Jörg Müßler-Öztürk', nachricht: 'Grüße aus Köln: Ölsäure & Äthanol – „Zitat“ 😀\nZweite Zeile' }));
  const added = mailLog(srv).slice(before);
  g.check('umlauts, typographic quotes, emoji and line breaks survive', r.status === 303 && added.includes('Jörg Müßler-Öztürk') && added.includes('Ölsäure & Äthanol – „Zitat“ 😀\nZweite Zeile'), added);

  // XSS: stored as text only; error page never echoes input
  before = mailLog(srv).length;
  ({ r } = await fresh({ name: '<script>alert(1)</script>', nachricht: '"><img src=x onerror=alert(1)>' }));
  g.check('XSS attempt in fields is accepted as plain text (mail only)', r.status === 303 && mailLog(srv).slice(before).includes('<script>alert(1)</script>'));
  r = await refused('XSS attempt in an invalid select', { rolle: '"><script>alert(1)</script>', name: '<script>alert(2)</script>' });
  g.check('error page does not echo the input', !r.text.includes('alert(') && !r.text.includes('<script>alert'));

  // Honeypot
  before = mailCount(srv);
  ({ r } = await fresh({ website: 'http://spam.example.com' }));
  g.check('honeypot filled → 303 /danke/ but nothing sent', r.status === 303 && r.headers.location === '/danke/' && mailCount(srv) === before);
  r = await post('anfrage.php', { ...VALID, website: 'x', name: '', email: 'kaputt' });
  g.check('honeypot wins over validation (bots learn nothing)', r.status === 303 && mailCount(srv) === before);

  // Too fast
  await refused('t = 0', { t: '0' });
  await refused('t = 1000 (1 s)', { t: '1000' });
  await refused('t = 2999', { t: '2999' });
  g.check('t = 3000 accepted', (await fresh({ t: '3000' })).r.status === 303);
  await refused('t = abc', { t: 'abc' });
  await refused('t = -5000', { t: '-5000' });
  await refused('t = 1e9', { t: '1e9' });
  r = await refused('too fast', { t: '500' });
  g.check('too-fast page says what to do', /Moment|noch einmal/.test(r.text));
  {
    const x = await post('anfrage.php', form({ ...VALID }).replace(/&t=[^&]*/, ''));
    g.check('missing t (JavaScript off) accepted', x.status === 303);
  }

  // Header injection
  for (const [label, fields] of [
    ['CRLF in name', { name: 'Eve\r\nBcc: evil@example.org' }],
    ['LF in name', { name: 'Eve\nBcc: evil@example.org' }],
    ['CR in name', { name: 'Eve\rBcc: evil@example.org' }],
    ['URL-encoded %0d%0a in name', { name: 'Eve%0d%0aBcc: evil@example.org' }],
    ['CRLF in e-mail', { email: 'eve@example.com\r\nBcc: evil@example.org' }],
    ['LF in e-mail', { email: 'eve@example.com\nCc: evil@example.org' }],
    ['Unicode line separator in name', { name: 'Eve\u2028Bcc: evil@example.org' }],
    ['NUL in name', { name: 'Eve\u0000Bcc' }],
  ]) {
    if (label.includes('%0d')) { // double-encoded: literal text, must not become a header either
      const b4 = mailLog(srv);
      const x = await fresh(fields);
      g.check(`${label}: literal text, no header line created`, !/^Bcc:/m.test(mailLog(srv).slice(b4.length)) || x.r.status === 303);
      continue;
    }
    await refused(label, fields);
  }
  before = mailLog(srv).length;
  await fresh({ nachricht: 'Hallo\r\nBcc: evil@example.org\r\nSubject: hijack' });
  const headPart = mailLog(srv).slice(before).split('\n\n')[0];
  g.check('CRLF inside the message stays in the body (no extra header)', !/Bcc:/i.test(headPart) && !/hijack/.test(headPart));
  g.check('no Bcc/Cc line in any logged header block', !/^(Bcc|Cc):/m.test(mailLog(srv).split(/^=== /m).map((e) => e.split('\n\n')[0]).join('\n')));

  // src
  for (const [val, expected] of [['flyer-riedberg', 'flyer-riedberg'], ['FLYER-Riedberg', 'flyer-riedberg'], ['a'.repeat(40), 'a'.repeat(40)], ['a'.repeat(41), '–'], ['flyer riedberg', '–'], ['<script>', '–'], ['../etc', '–'], ['ä', '–']]) {
    before = mailLog(srv).length;
    ({ r } = await fresh({ src: val }));
    const m = mailLog(srv).slice(before).match(/src: +(\S+)/);
    g.check(`src "${val.slice(0, 20)}" → ${expected === '–' ? 'dropped, enquiry still sent' : 'kept'}`, r.status === 303 && m && m[1] === expected, `${r.status} ${m && m[1]}`);
  }

  // Methods
  for (const method of ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS']) {
    r = await request({ port: srv.port, method, url: '/anfrage.php' });
    g.check(`${method} /anfrage.php → 405 with Allow: POST`, r.status === 405 && /POST/.test(r.headers.allow || ''), `${r.status} ${r.headers.allow}`);
  }
  r = await get('/anfrage.php');
  g.check('405 page names the mail address', r.text.includes(MAIL));

  // Error page shape
  r = await refused('error page: empty form', { name: '', email: '', rolle: '' });
  g.check('error page: all three problems listed', /Namen/.test(r.text) && /E-Mail/.test(r.text) && /wer du bist/.test(r.text));
  g.check('error page: html utf-8, no-store, noindex header', /text\/html; charset=utf-8/.test(r.headers['content-type']) && /no-store/.test(r.headers['cache-control']) && /noindex/.test(r.headers['x-robots-tag']));
  g.check('error page: template zone replaced, default text gone', r.text.includes('<html') && !r.text.includes('<!--FEHLER-->') && !r.text.includes(defaultFehler.trim()));
  g.check('error page: names the mail address and links back', r.text.includes(`mailto:${MAIL}`) && r.text.includes('href="/#anfrage"'));
  g.check('error page: still the site template (keeps its chrome)', PAGES ? r.text.includes('<main') : r.text.includes('STUB-KOPF'));

  // Rate limiting must not have touched these (limit 1000); nothing was stored except the mail log
  g.check('nothing but the rate-limit file and dev log written under backend/', fs.readdirSync(srv.back).every((f) => ['bootstrap.php', 'config.php', 'config.local.php', 'lib', 'data', 'dev-mail.log'].includes(f)));
  g.check('no stray PHP warnings or notices', unexpectedPhpErrors(srv) === '', unexpectedPhpErrors(srv));

  await withdrawalTests(srv, g, { post, get });
  g.check('no stray PHP warnings or notices (after withdrawal tests)', unexpectedPhpErrors(srv) === '', unexpectedPhpErrors(srv));
  return g;
}

// ---------------------------------------------------------------- withdrawal (runs inside the main server)

async function withdrawalTests(srv, g, { post, get }) {
  const W = { name: 'Max Muster', vertrag: 'Probe-Kurs vom 3. Mai', email: 'max@example.org', website: '' };
  const tplB = fs.readFileSync(path.join(srv.front, 'widerruf/bestaetigen/index.html'), 'utf8');
  const tplG = fs.readFileSync(path.join(srv.front, 'widerruf/gesendet/index.html'), 'utf8');
  for (const m of ['<!--ZUSAMMENFASSUNG-->', '<!--FELDER-->']) g.check(`template bestaetigen has ${m}`, tplB.includes(m));
  for (const m of ['<!--UEBERSCHRIFT-->', '<!--EINGANG-->', '<!--HINWEIS-->']) g.check(`template gesendet has ${m}`, tplG.includes(m));
  g.check('template bestaetigen: form posts schritt=2 and has the exact button text', /name="schritt"[^>]*value="2"|value="2"[^>]*name="schritt"/.test(tplB) && />\s*Widerruf bestätigen\s*</.test(tplB));
  for (const p of ['/widerruf/bestaetigen/', '/widerruf/gesendet/']) {
    const d = await get(p);
    g.check(`${p} opened directly: 200 and sensible (has h1, no raw marker text)`, d.status === 200 && /<h1/.test(d.text) && !/undefined|\[object/.test(d.text));
  }

  const mailHint = (r) => r.text.includes(MAIL) && /noch nicht gesendet/.test(r.text);
  const countBefore = () => mailCount(srv);

  // method
  let r = await get('/widerruf.php');
  g.check('GET /widerruf.php → 405 + mail address', r.status === 405 && r.text.includes(MAIL));

  // step 1 refusals: clear message, nothing sent
  for (const [label, f, expect] of [
    ['missing name', { name: '' }, 422], ['missing vertrag', { vertrag: '' }, 422], ['missing e-mail', { email: '' }, 422],
    ['invalid e-mail', { email: 'nope' }, 422], ['CRLF in name', { name: 'A\r\nBcc: e@example.org' }, 422],
    ['CRLF in e-mail', { email: 'a@example.com\r\nBcc: e@example.org' }, 422], ['CRLF in vertrag', { vertrag: 'x\r\ny' }, 422],
    ['link in name', { name: 'Gewinne auf http://spam.example.com' }, 422], ['www in vertrag', { vertrag: 'www.spam.example.com' }, 422],
    ['vertrag too long', { vertrag: 'v'.repeat(201) }, 422], ['name too long', { name: 'n'.repeat(101) }, 422],
    ['honeypot (must not be silent)', { website: 'bot' }, 422],
  ]) {
    const b = countBefore();
    r = await post('widerruf.php', { schritt: '1', ...W, ...f });
    g.check(`step 1 ${label} → ${expect}, clear message with mail address, nothing sent`, r.status === expect && mailHint(r) && countBefore() === b, `${r.status} ${mailHint(r)}`);
  }
  r = await post('widerruf.php', { ...W });
  g.check('missing schritt → 422 with mail address', r.status === 422 && mailHint(r));
  r = await post('widerruf.php', { schritt: '3', ...W });
  g.check('schritt=3 → 422 with mail address', r.status === 422 && mailHint(r));
  r = await post('widerruf.php', `schritt=1&name[]=a&vertrag=x&email=a%40example.com`);
  g.check('array value does not crash → 422', r.status === 422 && mailHint(r), `${r.status}`);

  // step 1 valid
  const b0 = countBefore();
  r = await post('widerruf.php', { schritt: '1', ...W });
  g.check('step 1 valid → 200 summary page, no mail yet', r.status === 200 && countBefore() === b0);
  g.check('step 1 page: summary shows the three values', r.text.includes('Max Muster') && r.text.includes('Probe-Kurs vom 3. Mai') && r.text.includes('max@example.org'));
  g.check('step 1 page: hidden fields and exact button', /type="hidden" name="token"/.test(r.text) && r.text.includes('Widerruf bestätigen</button>') && !r.text.includes('STUB-DEFAULT'));
  g.check('step 1 page: no-store + noindex', /no-store/.test(r.headers['cache-control']) && /noindex/.test(r.headers['x-robots-tag']));
  g.check('step 1 page: no reason asked for', !/\b(Grund|Gründe|Begründ)/i.test(r.text.replace(/<[^>]*>/g, ' ')));
  const token = (r.text.match(/name="token" value="([^"]+)"/) || [])[1];
  g.check('token has the shape <time>.<64 hex>', /^\d+\.[0-9a-f]{64}$/.test(token || ''), token);
  const secretPath = path.join(srv.back, 'data', 'secret.key');
  g.check('secret was generated in backend/data/ (mode 0600, 64+ hex)', fs.existsSync(secretPath) && (fs.statSync(secretPath).mode & 0o777) === 0o600 && /^[0-9a-f]{64,}$/.test(fs.readFileSync(secretPath, 'utf8').trim()));

  // XSS in step 1 summary
  const xss = { name: '"><script>alert(1)</script>', vertrag: "'><img src=x onerror=alert(2)>", email: 'x@example.com' };
  r = await post('widerruf.php', { schritt: '1', ...xss });
  g.check('step 1: XSS in name/vertrag is escaped in text and attributes', r.status === 200 && !r.text.includes('<script>alert') && !r.text.includes('<img src=x') && r.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;') && !/value="[^"]*"><script/.test(r.text), r.text.slice(0, 400));
  const xssToken = (r.text.match(/name="token" value="([^"]+)"/) || [])[1];

  const step2 = (fields) => post('widerruf.php', { schritt: '2', ...W, ...fields });

  // forged / broken tokens
  const secret = fs.readFileSync(secretPath, 'utf8').trim();
  const sign = (issued, f = W) => `${issued}.${crypto.createHmac('sha256', secret).update(JSON.stringify(['widerruf-1', issued, f.name, f.vertrag, f.email])).digest('hex')}`;
  const now = Math.floor(Date.now() / 1000);
  const badTokens = [
    ['missing token', undefined], ['empty token', ''], ['garbage token', 'abc'], ['wrong signature (random hex)', `${now - 10}.${crypto.randomBytes(32).toString('hex')}`],
    ['signature of zeros', `${now - 10}.${'0'.repeat(64)}`], ['time changed, old signature', token ? `${now - 10}.${token.split('.')[1]}` : 'x'],
    ['uppercase hex', token ? token.toUpperCase() : 'x'], ['token with trailing junk', `${token}x`], ['negative time', `-5.${'a'.repeat(64)}`],
  ];
  for (const [label, t] of badTokens) {
    const f = t === undefined ? {} : { token: t };
    const b = countBefore();
    r = await step2(f);
    g.check(`step 2 ${label} → 422, mail address named, nothing sent`, r.status === 422 && mailHint(r) && countBefore() === b, `${r.status}`);
  }
  r = await post('widerruf.php', 'schritt=2&name=Max%20Muster&vertrag=x&email=max%40example.org&token[]=1');
  g.check('step 2 token as array → 422, no crash', r.status === 422 && mailHint(r));

  // tampering: valid token, changed field
  for (const [label, f] of [['name', { name: 'Anna Anders' }], ['vertrag', { vertrag: 'Anderer Vertrag' }], ['e-mail', { email: 'other@example.com' }]]) {
    const b = countBefore();
    r = await step2({ token: sign(now - 10), ...f });
    g.check(`step 2 changed ${label} with a token for other data → 422, nothing sent`, r.status === 422 && mailHint(r) && countBefore() === b, `${r.status}`);
  }
  g.check('token from step 1 of XSS data does not fit W data', (await step2({ token: xssToken })).status === 422);

  // expired / early / future (forged with the real secret: valid signature, wrong time)
  for (const [label, issued, expectText] of [['expired (1 h + 1 s)', now - 3601, /abgelaufen/], ['expired (2 h)', now - 7200, /abgelaufen/], ['issued 1 h in the future', now + 3600, /abgelaufen/], ['issued 30 s in the future (clock skew, too early)', Math.floor(Date.now() / 1000) + 30, /noch nicht gültig/]]) {
    const b = countBefore();
    r = await step2({ token: sign(issued) });
    g.check(`step 2 token ${label} → 422 with matching text, nothing sent`, r.status === 422 && mailHint(r) && expectText.test(r.text) && countBefore() === b, `${r.status}`);
  }
  g.check('token valid for 59 minutes (boundary) is accepted', await (async () => { const x = await step2({ token: sign(now - 3599) }); return x.status === 200; })());

  // the real flow: token from step 1, used immediately (no waiting time for a legal right)
  const t0 = Date.now();
  const b1 = countBefore();
  r = await step2({ token });
  const t1 = Date.now();
  g.check('step 2 with the token from step 1 (immediately) → 200', r.status === 200, `${r.status} ${r.text.slice(0, 200)}`);
  g.check('step 2 sent exactly two mails', countBefore() - b1 === 2, `${countBefore() - b1}`);
  const zeit = (r.text.match(/(\d\d\.\d\d\.\d{4}, \d\d:\d\d:\d\d Uhr) \((MESZ|MEZ)\)/) || []);
  g.check('result page shows date and time in Europe/Berlin', berlinStrings(t0, t1).includes(zeit[1]), `${zeit[0]} vs ${berlinStrings(t0, t1)[0]}`);
  g.check('result page: zone default gone, h1 present', !r.text.includes('STUB-DEFAULT') && /<h1/.test(r.text));
  const entries = mailLog(srv).split(/^=== /m).filter(Boolean).slice(-2);
  g.check('mail 1 goes to the business with name, vertrag, e-mail and time', /To: kontakt@einfachchemie\.de/.test(entries[0]) && /Subject: Widerruf – Max Muster/.test(entries[0]) && /Reply-To: max@example\.org/.test(entries[0]) && entries[0].includes('Probe-Kurs vom 3. Mai') && /Eingang: +\d\d\.\d\d\.\d{4}, \d\d:\d\d:\d\d Uhr \((?:MESZ|MEZ)\)/.test(entries[0]), entries[0]);
  g.check('mail 2 is the confirmation to the given address with content and time', /To: max@example\.org/.test(entries[1]) && entries[1].includes('Probe-Kurs vom 3. Mai') && /Eingang: +\d\d\.\d\d\.\d{4}, \d\d:\d\d:\d\d Uhr/.test(entries[1]) && /Hallo Max Muster/.test(entries[1]) && /Reply-To: kontakt@einfachchemie\.de/.test(entries[1]), entries[1]);
  const confirmText = (e) => e.split('\n\n').slice(1).join('\n\n').replace(/Max Muster|Probe-Kurs vom 3\. Mai|max@example\.org|\d\d\.\d\d\.\d{4}, \d\d:\d\d:\d\d Uhr \((?:MESZ|MEZ)\)/g, '#');
  g.check('confirmation text is fixed (only name, contract, e-mail, time vary)', /^Hallo #,\n\ndein Widerruf ist bei uns eingegangen\./.test(confirmText(entries[1])) && /\nName: +#\nVertrag: +#\nE-Mail: +#\nEingang: +#\n/.test(confirmText(entries[1])), confirmText(entries[1]));
  g.check('confirmation restates the declaration: name, contract, e-mail and time each on their own line', /^Name: +Max Muster$/m.test(entries[1]) && /^Vertrag: +Probe-Kurs vom 3\. Mai$/m.test(entries[1]) && /^E-Mail: +max@example\.org$/m.test(entries[1]) && /^Eingang: +\d\d\.\d\d\.\d{4}, \d\d:\d\d:\d\d Uhr \((?:MESZ|MEZ)\)$/m.test(entries[1]), entries[1]);

  // --- review fixes
  g.check('result page announces the confirmation mail only because it was sent', /schicke ich dir per E-Mail/.test(r.text) && !/konnte nicht gesendet werden/.test(r.text));
  g.check('result page: heading and sentence come from the PHP zones', /<h1[^>]*>Dein Widerruf ist eingegangen<\/h1>/.test(r.text) && /Eingegangen am <strong[^>]*>\d\d\.\d\d\.\d{4}/.test(r.text) && !r.text.includes('Hier erscheint die Bestätigung'));
  const direct = await get('/widerruf/gesendet/');
  const main = (direct.text.match(/<main[\s\S]*<\/main>/) || [''])[0].replace(/<[^>]*>/g, ' ');
  g.check('gesendet opened directly: claims no receipt, shows the default text', direct.status === 200 && /Hier erscheint die Bestätigung, sobald du einen Widerruf abgeschickt hast\./.test(main) && !/eingegangen/i.test(main) && !/E-Mail/.test(main), main.replace(/\s+/g, ' ').slice(0, 300));
  g.check('gesendet <title> does not claim receipt either', !/eingegangen/i.test((direct.text.match(/<title>.*?<\/title>/) || [''])[0]));

  // back links: step 1 errors may use history.back(), step 2 errors must be plain links
  r = await post('widerruf.php', { schritt: '1', ...W, email: 'kaputt' });
  g.check('step 1 error: back link uses history (data-zurueck)', r.status === 422 && /data-zurueck/.test(r.text));
  for (const [label, f] of [['invalid token', { token: 'abc' }], ['expired token', { token: sign(now - 7200) }], ['validation error', { token: token, email: 'kaputt' }]]) {
    r = await step2(f);
    g.check(`step 2 error (${label}): back link is a normal link to /widerruf/#widerrufen`, r.status === 422 && !/data-zurueck/.test(r.text) && /href="\/widerruf\/#widerrufen"/.test(r.text), r.text.slice(0, 200));
  }

  // link filter for name and contract: dates and abbreviations pass, URLs and domains with a path do not
  for (const ok of ['3.5./4.5.2027', 'u.a./Ost', 'einfachchemie.de vom 1.5.', 'Osterkurs 2.4.–5.4.', 'Kurs Pharmazie, z.B. Crashkurs/Woche 2']) {
    r = await post('widerruf.php', { schritt: '1', ...W, vertrag: ok });
    g.check(`contract "${ok}" passes the link filter`, r.status === 200, `${r.status}`);
  }
  for (const bad of ['einfachchemie.de/x', 'spam.example.com/a', 'a.de/', 'http://x.example.org', 'WWW.example.org', 'bit.ly/abc', 'shop.example.co.uk/gewinn']) {
    for (const field of ['vertrag', 'name']) {
      r = await post('widerruf.php', { schritt: '1', ...W, [field]: bad });
      g.check(`${field} "${bad}" is refused (no links)`, r.status === 422 && mailHint(r), `${r.status}`);
    }
  }

  // apostrophe in addresses
  r = await post('widerruf.php', { schritt: '1', ...W, email: "o'brien@example.org" });
  g.check("withdrawal: o'brien@example.org accepted in step 1", r.status === 200 && r.text.includes('o&#039;brien@example.org'), `${r.status}`);
  const apTok = (r.text.match(/name="token" value="([^"]+)"/) || [])[1];
  const bAp = countBefore();
  r = await step2({ token: apTok, email: "o'brien@example.org" });
  const apLog = mailLog(srv).split(/^=== /m).filter(Boolean).slice(-2);
  g.check("withdrawal: o'brien@example.org gets the confirmation", r.status === 200 && countBefore() - bAp === 2 && apLog[1].includes("To: o'brien@example.org") && apLog[0].includes("Reply-To: o'brien@example.org"), apLog.join('|').slice(0, 300));

  // secret.key heals itself (empty, truncated, missing)
  for (const [label, content] of [['empty', ''], ['truncated', 'abc123'], ['garbage with newline', 'x\n']]) {
    fs.writeFileSync(secretPath, content);
    r = await post('widerruf.php', { schritt: '1', ...W });
    const healed = fs.readFileSync(secretPath, 'utf8').trim();
    const tk = (r.text.match(/name="token" value="([^"]+)"/) || [])[1];
    const s2 = await step2({ token: tk });
    g.check(`secret.key ${label}: healed (64 hex, mode 0600), token from step 1 works in step 2`, r.status === 200 && /^[0-9a-f]{64}$/.test(healed) && (fs.statSync(secretPath).mode & 0o777) === 0o600 && s2.status === 200, `${r.status} ${s2.status} ${healed.slice(0, 10)}`);
  }
  g.check('no temporary key files left behind', fs.readdirSync(path.join(srv.back, 'data')).every((f) => !f.endsWith('.tmp')));
}

// ---------------------------------------------------------------- group: rate limit (default limits)

async function groupRate() {
  const g = new Group('ratenbegrenzung');
  const srv = await startPhp('b-rate', { dev: true, templates: 'pages', local: { rate: { widerruf: { max: 2, window: 3600 } } } });
  const { post } = poster(srv, g);
  // Failures and bots do not use up the allowance
  for (let i = 0; i < 3; i++) await post('anfrage.php', { ...VALID, rolle: 'kaputt' });
  await post('anfrage.php', { ...VALID, website: 'bot' });
  await post('anfrage.php', { ...VALID, t: '100' });
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await post('anfrage.php', { ...VALID })).status);
  g.check('default limit: 5 valid enquiries pass, the 6th is refused', codes.slice(0, 5).every((c) => c === 303) && codes[5] === 429, codes.join(','));
  let r = await post('anfrage.php', { ...VALID });
  g.check('429 page: Retry-After, mail address, friendly text', r.status === 429 && r.headers['retry-after'] === '3600' && r.text.includes(MAIL));
  g.check('only 5 mails were produced', mailCount(srv) === 5, `${mailCount(srv)}`);
  r = await post('anfrage.php', { ...VALID, website: 'bot' });
  g.check('bots (honeypot) are still answered normally while limited', r.status === 303);
  r = await post('anfrage.php', { ...VALID, rolle: 'kaputt' });
  g.check('validation errors are reported before the limit', r.status === 422);

  // stored data: hashed, no plain IP
  const rl = fs.readFileSync(path.join(srv.back, 'data', 'ratelimit.json'), 'utf8');
  g.check('rate-limit file holds no plain IP address and no e-mail', !rl.includes('127.0.0.1') && !rl.includes('example') && /"salt":"[0-9a-f]{32}"/.test(rl));
  // salt rotates daily: simulate yesterday's file
  const file = path.join(srv.back, 'data', 'ratelimit.json');
  const st = JSON.parse(rl);
  const oldSalt = st.salt;
  st.day = '20200101';
  fs.writeFileSync(file, JSON.stringify(st));
  r = await post('anfrage.php', { ...VALID });
  const st2 = JSON.parse(fs.readFileSync(file, 'utf8'));
  g.check('a new day starts with a new salt and an empty counter', r.status === 303 && st2.salt !== oldSalt && Object.keys(st2.hits).length === 1, JSON.stringify(st2));
  fs.writeFileSync(file, '{ this is not json');
  r = await post('anfrage.php', { ...VALID });
  g.check('corrupt rate-limit file is survived', r.status === 303);

  // withdrawal: its own, independent bucket; refusal is clear
  const W = { name: 'Max Muster', vertrag: 'Kurs', email: 'max@example.org' };
  const wcodes = [];
  for (let i = 0; i < 3; i++) {
    const s1 = await post('widerruf.php', { schritt: '1', ...W });
    const token = (s1.text.match(/name="token" value="([^"]+)"/) || [])[1];
    const s2 = await post('widerruf.php', { schritt: '2', ...W, token });
    wcodes.push(s2.status);
    if (i === 2) g.check('withdrawal limit refusal is clear: not sent, mail address named', s2.status === 429 && /noch nicht gesendet/.test(s2.text) && s2.text.includes(MAIL) && s2.headers['retry-after'] === '3600');
  }
  g.check('withdrawal bucket is separate from enquiries and limited to its own max (2 here)', wcodes.join(',') === '200,200,429', wcodes.join(','));

  // Housekeeping: hashes older than one hour disappear on every call of the script, even a GET.
  const today = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const day = `${today.year}${today.month}${today.day}`;
  const nowS = Math.floor(Date.now() / 1000);
  fs.writeFileSync(file, JSON.stringify({ day, salt: 'a'.repeat(32), hits: { oldhash: [nowS - 7200], olderhash: [nowS - 3601], freshhash: [nowS - 600], mixed: [nowS - 9000, nowS - 100] } }));
  r = await request({ port: srv.port, url: '/anfrage.php' });
  const kept = JSON.parse(fs.readFileSync(file, 'utf8'));
  g.check('hashes older than 1 h are deleted on any call (even GET → 405)', r.status === 405 && !('oldhash' in kept.hits) && !('olderhash' in kept.hits) && kept.hits.freshhash && JSON.stringify(kept.hits.mixed) === JSON.stringify([nowS - 100]), JSON.stringify(kept));
  fs.writeFileSync(file, JSON.stringify({ day, salt: 'b'.repeat(32), hits: { oldhash: [nowS - 7200] } }));
  r = await request({ port: srv.port, url: '/widerruf.php' });
  g.check('when nothing is left the file is empty (no hash, no salt)', r.status === 405 && fs.existsSync(file) && fs.statSync(file).size === 0);
  fs.rmSync(file);
  r = await request({ port: srv.port, url: '/anfrage.php' });
  g.check('cleanup does not create a file when there is none', r.status === 405 && !fs.existsSync(file));
  g.check('no stray PHP warnings or notices', unexpectedPhpErrors(srv) === '', unexpectedPhpErrors(srv));
  return g;
}

// ---------------------------------------------------------------- group: real mail() path

async function groupLiveMail() {
  const g = new Group('mail()');
  const srv = await startPhp('c-live', { dev: false, sendmail: 'capture', templates: 'pages', local: { rate: { anfrage: { max: 1000, window: 3600 }, widerruf: { max: 1000, window: 3600 } } } });
  const { post } = poster(srv, g);
  let r = await post('anfrage.php', { ...VALID, name: 'Jörg Müßler-Öztürk-Ünlüoğlu-Wolfeschlegelsteinhausenbergerdorff-Überlange Namen', nachricht: 'Grüße – Ölsäure 😀\r\n' + 'x'.repeat(1900) });
  g.check('live mode: enquiry → 303', r.status === 303);
  let mails = captured(srv);
  g.check('exactly one mail per enquiry, no autoreply', mails.length === 1, `${mails.length}`);
  const m = parseMail(mails[0] || '');
  const args = fs.readFileSync(path.join(srv.mailDir, fs.readdirSync(srv.mailDir).filter((f) => f.endsWith('.args')).sort()[0]), 'utf8');
  g.check('envelope sender is fixed (-fkontakt@einfachchemie.de)', /-fkontakt@einfachchemie\.de/.test(args), args);
  g.check('header From: Einfach Chemie <kontakt@einfachchemie.de>', (m.headers.from || [])[0] === 'Einfach Chemie <kontakt@einfachchemie.de>', JSON.stringify(m.headers.from));
  g.check('To is the business only, Reply-To the enquirer', (m.headers.to || [])[0] === MAIL && (m.headers['reply-to'] || [])[0] === 'erika@example.com');
  g.check('MIME headers: UTF-8 plain text, quoted-printable', /text\/plain; charset=UTF-8/.test((m.headers['content-type'] || [''])[0]) && /quoted-printable/.test((m.headers['content-transfer-encoding'] || [''])[0]) && (m.headers['mime-version'] || [])[0] === '1.0');
  const subj = decodeWords((m.head.match(/^Subject:.*(?:\r?\n[ \t].*)*/mi) || [''])[0].replace(/^Subject:\s*/i, ''));
  g.check('subject is RFC 2047 encoded and decodes to the German text', subj.startsWith('Anfrage: Kostenlose Probestunde – Jörg Müßler-Öztürk') && subj.endsWith('Überlange Namen'), subj);
  g.check('subject encoded words are ≤ 75 chars', (m.head.match(/=\?UTF-8\?B\?[^?]*\?=/g) || ['x']).every((w) => w.length <= 75) && !/[^\x00-\x7f]/.test(m.head));
  g.check('no mail line longer than 998 characters', mails[0].split(/\r?\n/).every((l) => l.length <= 998));
  g.check('body decodes to the German text with umlauts and emoji', m.body.includes('Grüße – Ölsäure 😀') && m.body.includes('Jörg Müßler'));
  g.check('no extra header lines (only the expected ones)', Object.keys(m.headers).every((h) => ['from', 'to', 'subject', 'mime-version', 'content-type', 'content-transfer-encoding', 'reply-to', 'date', 'message-id'].includes(h)), Object.keys(m.headers).join(','));

  // injection attempts produce no mail at all, or only body text
  const n0 = captured(srv).length;
  for (const f of [{ name: 'Eve\r\nBcc: evil@example.org' }, { email: 'eve@example.com\r\nBcc: evil@example.org' }, { interesse: 'probestunde\r\nBcc: evil@example.org' }]) {
    r = await post('anfrage.php', { ...VALID, ...f });
    g.check('injection attempt refused (422)', r.status === 422);
  }
  g.check('injection attempts sent no mail', captured(srv).length === n0);
  r = await post('anfrage.php', { ...VALID, nachricht: 'Hi\r\nBcc: evil@example.org\r\n\r\nSubject: x' });
  const inj = parseMail(captured(srv).at(-1));
  g.check('CRLF in the message stays in the body', r.status === 303 && !inj.headers.bcc && inj.body.includes('Bcc: evil@example.org'));

  // withdrawal: two real mails
  const W = { name: 'Lena Löwe', vertrag: 'Osterkurs „Abitur“', email: 'lena@example.com' };
  const s1 = await post('widerruf.php', { schritt: '1', ...W });
  const token = (s1.text.match(/name="token" value="([^"]+)"/) || [])[1];
  const nW = captured(srv).length;
  const s2 = await post('widerruf.php', { schritt: '2', ...W, token });
  g.check('live withdrawal → 200', s1.status === 200 && s2.status === 200);
  const wm = captured(srv).slice(nW).map(parseMail);
  g.check('withdrawal: two mails (business + confirmation)', wm.length === 2, `${wm.length}`);
  if (wm.length === 2) {
    g.check('withdrawal mail to business: Reply-To is the sender', wm[0].headers.to[0] === MAIL && wm[0].headers['reply-to'][0] === 'lena@example.com' && wm[0].body.includes('Osterkurs „Abitur“'));
    g.check('confirmation to the given address, auto-submitted, fixed text', wm[1].headers.to[0] === 'lena@example.com' && wm[1].headers['auto-submitted'][0] === 'auto-generated' && wm[1].body.includes('Hallo Lena Löwe') && /^Name: +Lena Löwe$/m.test(wm[1].body) && /^E-Mail: +lena@example\.com$/m.test(wm[1].body) && /^Vertrag: +Osterkurs „Abitur“$/m.test(wm[1].body) && /Uhr \((?:MESZ|MEZ)\)/.test(wm[1].body), wm[1].body);
    g.check('confirmation subject decodes', decodeWords((wm[1].head.match(/^Subject:.*(?:\r?\n[ \t].*)*/mi) || [''])[0].replace(/^Subject:\s*/i, '')) === 'Eingangsbestätigung deines Widerrufs');
  }
  g.check('live mode writes no dev-mail.log', !fs.existsSync(path.join(srv.back, 'dev-mail.log')));
  g.check('no stray PHP warnings or notices', unexpectedPhpErrors(srv) === '', unexpectedPhpErrors(srv));
  return g;
}

// ---------------------------------------------------------------- group: failing infrastructure

async function groupFailures() {
  const g = new Group('ausfaelle');
  // 1) mail() fails; no template pages available (emergency output)
  const d = await startPhp('d-mailfail', { dev: false, sendmail: 'fail', templates: 'none', local: undefined });
  const pd = poster(d, g);
  let r = await pd.post('anfrage.php', VALID);
  g.check('mail failure → 500 with mail address (no silent loss)', r.status === 500 && r.text.includes(MAIL), `${r.status}`);
  g.check('emergency page (no template): valid, escaped html page', r.text.startsWith('<!doctype html><html lang="de">') && r.text.includes('<h1>'));
  r = await pd.post('anfrage.php', { ...VALID, rolle: 'x' });
  g.check('validation error without template → 422 emergency page with the message', r.status === 422 && /wer du bist/.test(r.text) && r.text.includes(MAIL));
  const W = { name: 'Max Muster', vertrag: 'Kurs', email: 'max@example.org' };
  const s1 = await pd.post('widerruf.php', { schritt: '1', ...W });
  g.check('step 1 without template: emergency page with a working form (schritt=2, token, exact button)', s1.status === 200 && /name="schritt" value="2"/.test(s1.text) && /name="token"/.test(s1.text) && s1.text.includes('Widerruf bestätigen</button>'));
  const token = (s1.text.match(/name="token" value="([^"]+)"/) || [])[1];
  r = await pd.post('widerruf.php', { schritt: '2', ...W, token });
  g.check('withdrawal: mail failure → 500, clear: not sent, mail address', r.status === 500 && /noch nicht gesendet/.test(r.text) && r.text.includes(MAIL), `${r.status}`);
  g.check('mail failure was logged without personal data', /einfachchemie: (enquiry|withdrawal) mail could not be sent/.test(phpErrors(d)) && !phpErrors(d).includes('example.'));
  g.check('no uncaught PHP errors', unexpectedPhpErrors(d) === '', unexpectedPhpErrors(d));

  // 2) backend/ read-only: data falls back to the temp directory
  const e = await startPhp('e-readonly', { dev: false, sendmail: 'capture', templates: 'none', readonlyBackend: true, local: undefined });
  const pe = poster(e, g);
  r = await pe.post('anfrage.php', VALID);
  g.check('read-only backend/: enquiry still works (live mail)', r.status === 303 && captured(e).length === 1, `${r.status}`);
  const fb = fs.readdirSync(e.phpTmp).filter((f) => f.startsWith('einfachchemie-'));
  g.check('rate limit fell back to a private folder in the temp directory', fb.length === 1 && fs.existsSync(path.join(e.phpTmp, fb[0], 'ratelimit.json')) && (fs.statSync(path.join(e.phpTmp, fb[0])).mode & 0o777) === 0o700, fb.join(','));
  g.check('nothing was written to backend/ (read-only)', !fs.existsSync(path.join(e.back, 'data')));
  const codes = [];
  for (let i = 0; i < 5; i++) codes.push((await pe.post('anfrage.php', VALID)).status);
  g.check('rate limit works from the fallback folder (6th request refused)', codes.join(',') === '303,303,303,303,429', codes.join(','));
  const s = await pe.post('widerruf.php', { schritt: '1', ...W });
  g.check('withdrawal secret also works from the fallback folder', s.status === 200 && fs.existsSync(path.join(e.phpTmp, fb[0], 'secret.key')));

  // 3) no writable storage at all
  const f = await startPhp('f-nostorage', { dev: false, sendmail: 'capture', templates: 'none', readonlyBackend: true, tmpdirMode: 'readonly' });
  const pf = poster(f, g);
  const codesF = [];
  for (let i = 0; i < 8; i++) codesF.push((await pf.post('anfrage.php', VALID)).status);
  g.check('no storage: rate limit is skipped, enquiries still go through', codesF.every((c) => c === 303) && captured(f).length === 8, codesF.join(','));
  r = await pf.post('widerruf.php', { schritt: '1', ...W });
  g.check('no storage: withdrawal refuses clearly (500, mail address), never pretends', r.status === 500 && /noch nicht gesendet/.test(r.text) && r.text.includes(MAIL), `${r.status}`);
  g.check('no uncaught PHP errors (read-only setups)', unexpectedPhpErrors(e) === '' && unexpectedPhpErrors(f) === '', unexpectedPhpErrors(e) + unexpectedPhpErrors(f));

  // 4) automatic dev mode: only for localhost (Host) from a loopback client
  const a = await startPhp('g-auto', { dev: null, sendmail: 'capture', templates: 'none' });
  const pa = poster(a, g);
  r = await pa.post('anfrage.php', VALID, { Host: `localhost:${a.port}` });
  g.check('auto mode: Host localhost from loopback → dev mode (log, no mail)', r.status === 303 && mailCount(a) === 1 && captured(a).length === 0, `${r.status}`);
  r = await pa.post('anfrage.php', VALID, { Host: `127.0.0.1:${a.port}` });
  g.check('auto mode: Host 127.0.0.1 → dev mode', r.status === 303 && mailCount(a) === 2 && captured(a).length === 0);
  r = await pa.post('anfrage.php', VALID, { Host: 'einfachchemie.de' });
  g.check('auto mode: Host einfachchemie.de → live mode (mail(), no log entry)', r.status === 303 && mailCount(a) === 2 && captured(a).length === 1, `${r.status} log ${mailCount(a)} sent ${captured(a).length}`);
  r = await pa.post('anfrage.php', VALID, { Host: 'localhost.einfachchemie.de' });
  g.check('auto mode: lookalike host is not dev mode', r.status === 303 && captured(a).length === 2);
  g.check('no uncaught PHP errors (auto mode)', unexpectedPhpErrors(a) === '', unexpectedPhpErrors(a));
  return g;
}


// ---------------------------------------------------------------- group: review fixes (atomic limits, caps, self-healing, fallbacks)

async function groupReview() {
  const g = new Group('nachpruefung');
  const W = (i) => ({ name: `Person ${i}`, vertrag: `Kurs ${i}`, email: `person${i}@example.org` });

  // 1) parallel requests: exactly the allowed number gets through (limits are counted atomically)
  const par = await startPhp('i-parallel', { dev: true, templates: 'none', workers: 8 });
  const pp = poster(par, g);
  let rs = await Promise.all(Array.from({ length: 14 }, () => pp.post('anfrage.php', VALID)));
  let codes = rs.map((r) => r.status).sort();
  g.check('14 parallel enquiries: exactly 5 pass (303), 9 are refused (429)', codes.filter((c) => c === 303).length === 5 && codes.filter((c) => c === 429).length === 9, codes.join(','));
  g.check('exactly 5 enquiry mails were written', mailCount(par) === 5, `${mailCount(par)}`);

  // the secret file is empty: parallel step 1 calls must all end up with the same, valid key
  const secretFile = path.join(par.back, 'data', 'secret.key');
  fs.mkdirSync(path.dirname(secretFile), { recursive: true });
  fs.writeFileSync(secretFile, '');
  rs = await Promise.all(Array.from({ length: 12 }, (_, i) => pp.post('widerruf.php', { schritt: '1', ...W(i) })));
  const secret = fs.readFileSync(secretFile, 'utf8').trim();
  const tokens = rs.map((r, i) => ({ t: (r.text.match(/name="token" value="([^"]+)"/) || [])[1], i }));
  const sig = (t, f) => { const [issued, h] = t.split('.'); return h === crypto.createHmac('sha256', secret).update(JSON.stringify(['widerruf-1', Number(issued), f.name, f.vertrag, f.email])).digest('hex'); };
  g.check('12 parallel step-1 calls with an empty secret.key: all 200, one key, every token signed with it', rs.every((r) => r.status === 200) && /^[0-9a-f]{64}$/.test(secret) && tokens.every(({ t, i }) => t && sig(t, W(i))), `${rs.map((r) => r.status).join(',')} ${secret.slice(0, 8)}`);

  // step 2 in parallel: exactly 10 withdrawals pass
  rs = await Promise.all(tokens.map(({ t, i }) => pp.post('widerruf.php', { schritt: '2', ...W(i), token: t })));
  codes = rs.map((r) => r.status).sort();
  g.check('12 parallel withdrawals: exactly 10 pass (200), 2 are refused (429, mail address named)', codes.filter((c) => c === 200).length === 10 && codes.filter((c) => c === 429).length === 2 && rs.filter((r) => r.status === 429).every((r) => r.text.includes(MAIL) && /noch nicht gesendet/.test(r.text)), codes.join(','));
  const toUs = (mailLog(par).match(/^To: kontakt@einfachchemie\.de$/gm) || []).length;
  g.check('the business received exactly 5 enquiries + 10 withdrawals', toUs === 15, `${toUs}`);

  // 2) confirmation caps: per recipient and in total; the withdrawal always reaches us
  const caps = await startPhp('j-caps', { dev: true, templates: 'pages', local: { rate: { widerruf: { max: 1000, window: 3600 }, confirmation_total: { max: 5, window: 3600 } } } });
  const pc = poster(caps, g);
  const run = async (w) => {
    const s1 = await pc.post('widerruf.php', { schritt: '1', ...w });
    const tk = (s1.text.match(/name="token" value="([^"]+)"/) || [])[1];
    const before = mailLog(caps).length;
    const r2 = await pc.post('widerruf.php', { schritt: '2', ...w, token: tk });
    const added = mailLog(caps).slice(before);
    return { r2, toUs: /^To: kontakt@einfachchemie\.de$/m.test(added), toUser: new RegExp(`^To: ${w.email.toLowerCase().replace(/[.+]/g, '\\$&')}$`, 'im').test(added) };
  };
  const res = [];
  for (let i = 0; i < 4; i++) res.push(await run({ name: 'Viel Mail', vertrag: 'Kurs A', email: i === 2 ? 'Viel.Mail@Example.org' : 'viel.mail@example.org' }));
  g.check('per recipient: first 3 withdrawals get a confirmation (address compared case-insensitively)', res.slice(0, 3).every((x) => x.r2.status === 200 && x.toUs && x.toUser && /schicke ich dir per E-Mail/.test(x.r2.text)));
  g.check('per recipient: the 4th reaches us (200) but gets no confirmation, and the page says so', res[3].r2.status === 200 && res[3].toUs && !res[3].toUser && /konnte nicht gesendet werden/.test(res[3].r2.text) && !/schicke ich dir per E-Mail/.test(res[3].r2.text) && /trotzdem bei uns angekommen/.test(res[3].r2.text));
  const r5 = await run({ name: 'Zweite Person', vertrag: 'Kurs B', email: 'zwei@example.org' });
  const r6 = await run({ name: 'Dritte Person', vertrag: 'Kurs C', email: 'drei@example.org' });
  const r7 = await run({ name: 'Vierte Person', vertrag: 'Kurs D', email: 'vier@example.org' });
  g.check('total cap (5 here): 5th confirmation still goes out', r5.toUser && r6.toUser, JSON.stringify([r5.toUser, r6.toUser]));
  g.check('total cap reached: the withdrawal still reaches us, the confirmation is skipped', r7.r2.status === 200 && r7.toUs && !r7.toUser && /konnte nicht gesendet werden/.test(r7.r2.text));
  const rl = fs.readFileSync(path.join(caps.back, 'data', 'ratelimit.json'), 'utf8');
  g.check('the cap counters hold only hashes (no recipient address)', !/example|viel|mail/i.test(rl));
  g.check('no stray PHP warnings or notices (caps)', unexpectedPhpErrors(caps) === '', unexpectedPhpErrors(caps));

  // 3) the handler never leaves a visitor with an empty page
  const broken = await startPhp('k-broken', { dev: false, sendmail: 'capture', templates: 'none', localRaw: "<?php throw new RuntimeException('boom');\n" });
  const parse = await startPhp('l-parseerror', { dev: false, sendmail: 'capture', templates: 'none', breakLib: true });
  const nomail = await startPhp('m-nomail', { dev: false, templates: 'none', ini: ['disable_functions=mail'] });
  for (const [label, srv, expectLog] of [['exception in the handler', broken, /RuntimeException/], ['parse error in the backend', parse, /ParseError/], ['mail() not available', nomail, /mail\(\) is not available/]]) {
    const pb = poster(srv, g);
    const flows = [
      ['anfrage.php', async () => pb.post('anfrage.php', VALID)],
      ['widerruf.php', async () => {
        const w = { name: 'A B', vertrag: 'Kurs', email: 'a@example.org' };
        const s1 = await pb.post('widerruf.php', { schritt: '1', ...w });
        if (s1.status !== 200) return s1;    // the broken servers already fail here
        return pb.post('widerruf.php', { schritt: '2', ...w, token: (s1.text.match(/name="token" value="([^"]+)"/) || [])[1] });
      }],
    ];
    for (const [file, flow] of flows) {
      const r = await flow();
      g.check(`${label}: ${file} → 500 with readable text and the mail address, never an empty page`, r.status === 500 && r.text.length > 20 && r.text.includes(MAIL), `${r.status} [${r.text.slice(0, 100)}]`);
    }
    g.check(`${label}: the cause is in the PHP log`, expectLog.test(phpErrors(srv)), phpErrors(srv).slice(0, 200));
  }
  // the fallback answer is plain text, so it works without any template
  const rb = await poster(broken, g).post('anfrage.php', VALID);
  g.check('fallback answer is text/plain UTF-8 and not cached', /^text\/plain; charset=utf-8/.test(rb.headers['content-type']) && /no-store/.test(rb.headers['cache-control']));
  g.check('no mail was sent by the broken servers', captured(broken).length === 0 && captured(parse).length === 0);

  // 4) formular.ts: the button is enabled on every pageshow, not only after bfcache restores
  const ts = fs.readFileSync(path.join(REPO, 'site/src/scripts/formular.ts'), 'utf8');
  g.check('formular.ts: pageshow re-enables the button regardless of e.persisted', /addEventListener\('pageshow',\s*\(\)\s*=>\s*\{\s*if \(taste\) taste\.disabled = false;/.test(ts) && !/e\.persisted/.test(ts));
  return g;
}

// ---------------------------------------------------------------- part 2: Apache and .htaccess

const APACHE_MODULES_FULL = ['mpm_event', 'authz_core', 'authz_host', 'mime', 'dir', 'alias', 'headers', 'rewrite', 'deflate', 'filter', 'expires', 'autoindex', 'setenvif', 'env'];
const APACHE_MODULES_MIN = ['mpm_event', 'authz_core', 'dir'];

function apacheConf(root, port, modules, docroot, extra = '') {
  const lines = [`ServerRoot "${root}"`, `Listen 127.0.0.1:${port}`, `ServerName localhost`, `PidFile "${root}/apache.pid"`, `DefaultRuntimeDir "${root}/run"`, `ErrorLog "${root}/error.log"`, 'LogLevel warn'];
  for (const m of modules) lines.push(`LoadModule ${m}_module /usr/lib/apache2/modules/mod_${m}.so`);
  if (modules.includes('mime')) lines.push('TypesConfig /etc/mime.types');
  lines.push(`DocumentRoot "${docroot}"`, `<Directory "/">\n  AllowOverride None\n  Require all denied\n</Directory>`,
    `<Directory "${docroot}">\n  AllowOverride All\n  Require all granted\n</Directory>`, 'Mutex file:' + root + '/run', extra);
  return lines.join('\n') + '\n';
}

async function startApache(name, modules, tree, extra = '') {
  const root = path.join(TMP, name);
  fs.mkdirSync(path.join(root, 'run'), { recursive: true });
  const docroot = path.join(root, 'docroot');
  fs.cpSync(tree, docroot, { recursive: true });
  const port = await freePort();
  const conf = path.join(root, 'httpd.conf');
  fs.writeFileSync(conf, apacheConf(root, port, modules, docroot, extra));
  const syntax = spawnSync('/usr/sbin/apache2', ['-t', '-f', conf], { encoding: 'utf8' });
  const child = spawn('/usr/sbin/apache2', ['-X', '-f', conf], { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  const srv = { name, port, root, docroot, conf, child, syntax, stderr: () => stderr, errorLog: () => { try { return fs.readFileSync(path.join(root, 'error.log'), 'utf8'); } catch { return ''; } } };
  servers.push(srv);
  for (let i = 0; i < 100; i++) {
    try { await request({ port, url: '/' }); return srv; } catch { await sleep(50); }
  }
  throw new Error(`apache ${name} did not start: ${stderr}\n${srv.errorLog()}`);
}

function buildTree() {
  const t = path.join(TMP, 'tree');
  const w = (p, c) => { fs.mkdirSync(path.dirname(path.join(t, p)), { recursive: true }); fs.writeFileSync(path.join(t, p), c); };
  const html = (title) => `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${title}</title></head><body><h1>${title}</h1>${'<p>Chemie ist einfach.</p>'.repeat(200)}</body></html>`;
  w('index.html', html('Start'));
  w('kontakt/index.html', html('Kontakt'));
  w('404.html', html('STUB-404-SEITE'));
  w('_astro/app.abc123.js', 'console.log("hello");\n'.repeat(300));
  w('_astro/style.abc123.css', 'body{color:#1c2b2a}\n'.repeat(300));
  w('_astro/atom.abc123.glb', Buffer.concat([Buffer.from('glTF'), Buffer.alloc(8000, 7)]).toString('latin1'));
  w('_astro/font.abc123.woff2', 'wOF2' + 'x'.repeat(200));
  w('favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg">' + '<path d="M0 0h1"/>'.repeat(200) + '</svg>');
  w('robots.txt', 'User-agent: *\nAllow: /\n');
  w('nodir/file.txt', 'no index in this folder');
  w('.env', 'SECRET=1');
  w('.git/config', '[core]');
  w('.well-known/acme-challenge/tok', 'abc');
  w('.well-known/security.txt', 'Contact: mailto:kontakt@einfachchemie.de');
  w('anfrage.php', '<?php // not executed in this test');
  w('_private/bootstrap.php', '<?php // SECRET-BACKEND');
  fs.copyFileSync(path.join(REPO, 'site/public/.htaccess'), path.join(t, '.htaccess'));
  // A folder whose AllowOverride lacks Options: documents the 500 risk of "Options -Indexes"
  fs.mkdirSync(path.join(t, 'restricted'), { recursive: true });
  fs.writeFileSync(path.join(t, 'restricted/index.html'), html('Restricted'));
  fs.copyFileSync(path.join(REPO, 'site/public/.htaccess'), path.join(t, 'restricted/.htaccess'));
  return t;
}

async function groupApache() {
  const g = new Group('htaccess');
  if (!fs.existsSync('/usr/sbin/apache2')) { g.check('apache2 binary available', false, 'install apache2-bin'); return g; }
  if (!fs.existsSync(path.join(REPO, 'site/public/.htaccess'))) { g.check('site/public/.htaccess exists', false); return g; }
  const tree = buildTree();
  const full = await startApache('h-full', APACHE_MODULES_FULL, tree, `<Directory "${path.join(TMP, 'h-full/docroot/restricted')}">\n  AllowOverride FileInfo AuthConfig Limit Indexes\n</Directory>`);
  g.check('apache -t accepts the configuration with .htaccess present', full.syntax.status === 0, full.syntax.stderr);
  const get = (url, headers = {}, method = 'GET') => request({ port: full.port, method, url, headers: { Host: `localhost:${full.port}`, ...headers } }).then((r) => { g.check(`GET ${url}: no cookie`, !r.setCookie); return r; });

  // security headers on normal and error responses
  const csp = "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'";
  for (const url of ['/', '/kontakt/', '/does-not-exist/', '/_astro/app.abc123.js']) {
    const r = await get(url);
    const h = r.headers;
    g.check(`${url}: X-Content-Type-Options nosniff`, h['x-content-type-options'] === 'nosniff');
    g.check(`${url}: Referrer-Policy strict-origin-when-cross-origin`, h['referrer-policy'] === 'strict-origin-when-cross-origin');
    g.check(`${url}: Permissions-Policy turns camera, microphone, geolocation off`, /camera=\(\)/.test(h['permissions-policy']) && /microphone=\(\)/.test(h['permissions-policy']) && /geolocation=\(\)/.test(h['permissions-policy']), h['permissions-policy']);
    g.check(`${url}: CSP as in the brief`, h['content-security-policy'] === csp, h['content-security-policy']);
    g.check(`${url}: CSP has no unsafe-inline / unsafe-eval`, !/unsafe-/.test(h['content-security-policy'] || ''));
    g.check(`${url}: no HSTS`, !('strict-transport-security' in h));
  }

  // 404 and dotfiles
  let r = await get('/does-not-exist/');
  g.check('404 serves the custom page with status 404', r.status === 404 && r.text.includes('STUB-404-SEITE'), `${r.status}`);
  for (const p of ['/.htaccess', '/.env', '/.git/config', '/.git/', '/.well-known/../.env', '/%2ehtaccess', '/.htaccess/x']) {
    r = await get(p);
    g.check(`dotfile ${p} is blocked (403/404, no content)`, [403, 404, 400].includes(r.status) && !r.text.includes('SECRET') && !r.text.includes('[core]') && !r.text.includes('Header set'), `${r.status}`);
  }
  for (const p of ['/.env', '/.git/config', '/.htaccess']) { r = await get(p); g.check(`${p} → exactly 403`, r.status === 403, `${r.status}`); }
  r = await get('/.well-known/acme-challenge/tok');
  g.check('/.well-known/acme-challenge/ stays reachable (Let’s Encrypt)', r.status === 200 && r.text === 'abc', `${r.status}`);
  r = await get('/.well-known/security.txt');
  g.check('/.well-known/ files reachable', r.status === 200);

  // _private fallback folder of the backend is never served; no ETag so that HTML revalidates to 304
  for (const p of ['/_private/bootstrap.php', '/_private/', '/_private']) {
    r = await get(p);
    g.check(`${p} → 403`, r.status === 403 && !r.text.includes('SECRET-BACKEND'), `${r.status}`);
  }
  for (const url of ['/', '/kontakt/', '/favicon.svg']) {
    r = await get(url, { 'Accept-Encoding': 'gzip' });
    g.check(`${url}: no ETag header (mod_deflate would break If-None-Match)`, !('etag' in r.headers), String(r.headers.etag));
    const lm = r.headers['last-modified'];
    const r2 = await get(url, { 'Accept-Encoding': 'gzip', 'If-Modified-Since': lm });
    g.check(`${url}: a repeat request with If-Modified-Since gets 304`, !!lm && r2.status === 304, `${r2.status}`);
  }

  // directory listing off
  r = await get('/nodir/');
  g.check('folder without index: no listing (403)', r.status === 403 && !r.text.includes('file.txt'), `${r.status}`);
  r = await get('/nodir/file.txt');
  g.check('file in that folder is still served', r.status === 200);

  // www → without www
  r = await get('/kontakt/?x=1&y=%C3%A4', { Host: 'www.einfachchemie.de' });
  g.check('www → 301 to https://einfachchemie.de with path and query', r.status === 301 && r.headers.location === 'https://einfachchemie.de/kontakt/?x=1&y=%C3%A4', `${r.status} ${r.headers.location}`);
  r = await get('/a%20b/c', { Host: 'WWW.einfachchemie.de' });
  g.check('www redirect keeps percent-encoding (no double encoding) and ignores case of "www"', r.status === 301 && r.headers.location === 'https://einfachchemie.de/a%20b/c', `${r.status} ${r.headers.location}`);
  for (const p of ['/x%3Fy', '/100%25', '/%C3%A4', '/a%0d%0aSet-Cookie:x', '/a%23b']) {
    r = await get(p, { Host: 'www.einfachchemie.de' });
    g.check(`www redirect for ${p} keeps the encoding and cannot inject a header`, !r.headers['set-cookie'] && ((r.status === 301 && (r.headers.location || '').toLowerCase() === ('https://einfachchemie.de' + p).toLowerCase()) || (p === '/x%3Fy' && r.status === 403 /* Apache refuses an encoded ? in a rewrite */)), `${r.status} ${r.headers.location}`);
  }
  r = await get('/.well-known/acme-challenge/tok', { Host: 'www.einfachchemie.de' });
  g.check('/.well-known/ is not redirected for www (certificate checks)', r.status === 200, `${r.status} ${r.headers.location}`);
  r = await get('/', { Host: 'www.einfachchemie.de:8080' });
  g.check('www redirect with a port in Host', r.status === 301 && r.headers.location === 'https://einfachchemie.de/', r.headers.location);
  for (const host of [`localhost:${full.port}`, `127.0.0.1:${full.port}`, 'einfachchemie.de', 'wwwx.einfachchemie.de', 'sub.www.einfachchemie.de']) {
    r = await get('/', { Host: host });
    g.check(`no redirect for Host ${host.replace(String(full.port), 'PORT')}`, r.status === 200 && !r.headers.location, `${r.status} ${r.headers.location}`);
  }
  r = await get('/nodir/file.txt', { Host: 'www.einfachchemie.de' });
  g.check('www redirect also for non-HTML files', r.status === 301);

  // MIME and compression
  r = await get('/_astro/atom.abc123.glb', { 'Accept-Encoding': 'gzip' });
  g.check('.glb is served as model/gltf-binary', /^model\/gltf-binary/.test(r.headers['content-type']), r.headers['content-type']);
  g.check('.glb is compressed (gzip, smaller, round-trips)', r.headers['content-encoding'] === 'gzip' && r.raw.length < 2000 && zlib.gunzipSync(r.raw).length === 8004, `${r.headers['content-encoding']} ${r.raw.length}`);
  g.check('compressed responses say Vary: Accept-Encoding', /Accept-Encoding/i.test(r.headers.vary || ''));
  r = await get('/_astro/atom.abc123.glb');
  g.check('without Accept-Encoding the .glb is sent raw', !r.headers['content-encoding'] && r.raw.length === 8004);
  for (const [url, type] of [['/', /^text\/html; charset=utf-8/i], ['/_astro/style.abc123.css', /^text\/css/], ['/_astro/app.abc123.js', /^(text|application)\/javascript/], ['/favicon.svg', /^image\/svg\+xml/]]) {
    r = await get(url, { 'Accept-Encoding': 'gzip' });
    g.check(`${url}: correct type and gzip`, type.test(r.headers['content-type']) && r.headers['content-encoding'] === 'gzip', `${r.headers['content-type']} ${r.headers['content-encoding']}`);
  }
  r = await get('/_astro/font.abc123.woff2', { 'Accept-Encoding': 'gzip' });
  g.check('.woff2 is not compressed again and has the font type', !r.headers['content-encoding'] && /^font\/woff2/.test(r.headers['content-type']), `${r.headers['content-type']}`);

  // caching
  r = await get('/_astro/app.abc123.js');
  g.check('/_astro/ files: one year, immutable', /max-age=31536000/.test(r.headers['cache-control']) && /immutable/.test(r.headers['cache-control']), r.headers['cache-control']);
  r = await get('/_astro/atom.abc123.glb');
  g.check('/_astro/ .glb: one year, immutable', /max-age=31536000/.test(r.headers['cache-control']) && /immutable/.test(r.headers['cache-control']));
  for (const url of ['/', '/kontakt/', '/index.html']) {
    r = await get(url);
    g.check(`${url}: HTML is not cached for long (no-cache)`, /no-cache/.test(r.headers['cache-control'] || '') && !/max-age=[1-9]/.test(r.headers['cache-control'] || ''), r.headers['cache-control']);
  }
  r = await get('/favicon.svg');
  g.check('other files are not immutable', !/immutable/.test(r.headers['cache-control'] || ''));

  // Options -Indexes risk: a server that forbids Options in .htaccess answers 500
  r = await get('/restricted/');
  g.check('documented risk: with AllowOverride lacking Options the .htaccess causes 500', r.status === 500, `${r.status}`);
  g.check('the error log names the Options directive', /Options not allowed here|not allowed here/.test(full.errorLog()), full.errorLog().slice(-300));

  // Minimal server: only core modules. Every directive must sit in an <IfModule> or be core.
  const min = await startApache('h-min', APACHE_MODULES_MIN, tree);
  g.check('minimal Apache (no headers/rewrite/deflate/expires/mime/alias) accepts the configuration', min.syntax.status === 0, min.syntax.stderr);
  const rm = async (url, h = {}) => request({ port: min.port, url, headers: { Host: `localhost:${min.port}`, ...h } });
  for (const url of ['/', '/kontakt/', '/favicon.svg']) {
    r = await rm(url);
    g.check(`minimal Apache: ${url} → 200 (no HTTP 500 from missing modules)`, r.status === 200, `${r.status} ${min.errorLog().slice(-300)}`);
  }
  r = await rm('/does-not-exist/');
  g.check('minimal Apache: ErrorDocument 404 still works', r.status === 404 && r.text.includes('STUB-404-SEITE'), `${r.status}`);
  r = await rm('/nodir/');
  g.check('minimal Apache: no directory listing', [403, 404].includes(r.status) && !r.text.includes('file.txt'), `${r.status}`);

  // Apache's own complaints
  g.check('no configuration warnings in the Apache error log', !/\[(core|alert|crit|emerg):/.test(full.errorLog().replace(/.*not allowed here.*\n?/g, '')), full.errorLog().slice(0, 500));
  return g;
}

// ---------------------------------------------------------------- run

function cleanup() {
  for (const s of servers) { try { s.child.kill('SIGKILL'); } catch { /* already gone */ } }
  if (KEEP) { console.log(`\nKept: ${TMP}`); return; }
  // read-only folders we made ourselves must be writable again before removal
  const walk = (d) => { try { fs.chmodSync(d, 0o755); for (const e of fs.readdirSync(d, { withFileTypes: true })) if (e.isDirectory()) walk(path.join(d, e.name)); } catch { /* ignore */ } };
  walk(TMP);
  fs.rmSync(TMP, { recursive: true, force: true });
}

async function main() {
  const t0 = Date.now();
  const v = spawnSync('php', ['-r', 'echo PHP_VERSION;'], { encoding: 'utf8' });
  console.log(`PHP ${v.stdout}, templates: ${PAGES ? PAGES : 'stubs'}`);
  const repoBefore = spawnSync('git', ['-C', REPO, 'status', '--porcelain', '--', 'backend'], { encoding: 'utf8' }).stdout;

  const groups = await Promise.all([groupEnquiry(), groupRate(), groupLiveMail(), groupFailures(), groupReview(), groupApache()].map((p) => p.catch((e) => { const g = new Group('abbruch'); g.check('group crashed: ' + (e && e.stack || e), false); return g; })));

  const repoAfter = spawnSync('git', ['-C', REPO, 'status', '--porcelain', '--', 'backend'], { encoding: 'utf8' }).stdout;
  const sideEffects = new Group('repo');
  sideEffects.check('the repository backend/ was not touched (no data/, no dev-mail.log)', repoBefore === repoAfter && !fs.existsSync(path.join(REPO, 'backend/data')) && !fs.existsSync(path.join(REPO, 'backend/dev-mail.log')));
  groups.push(sideEffects);

  for (const g of groups) {
    console.log(`${g.fail === 0 ? 'OK  ' : 'FAIL'} ${g.name.padEnd(18)} ${String(g.pass).padStart(4)} passed${g.fail ? `, ${g.fail} failed` : ''}`);
    for (const l of g.lines) console.log(l);
  }
  console.log(`\n${results.pass} passed, ${results.fail} failed, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  cleanup();
  process.exit(results.fail === 0 ? 0 : 1);
}

process.on('SIGINT', () => { cleanup(); process.exit(130); });
main().catch((e) => { console.error(e); cleanup(); process.exit(2); });
