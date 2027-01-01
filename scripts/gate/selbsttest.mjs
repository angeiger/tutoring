// Self-test of the gate: a copy of a build gets one deliberate defect per check, the gate runs on it, and every
// defect must show up as a finding that the pristine copy does not have.
//
//   scripts/pruefen --selbsttest [ordner-mit-build]      (default: .build/gate, build it first with --probe gate)
//
// Takes a few minutes: two full runs (pristine and defective) plus two quick Apache runs.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CHECKS, REPO, tmpBase } from './lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(process.argv[2] ?? path.join(REPO, '.build/gate'));
const work = fs.mkdtempSync(path.join(tmpBase(), 'selbst-'));
const KEEP = !!process.env.EC_GATE_KEEP;

const copy = (name) => {
  const dst = path.join(work, name);
  fs.cpSync(source, dst, { recursive: true, filter: (p) => !/\/(probe-[^/]*|_astro\/probe-[^/]*)$/.test(p) });
  return dst;
};
const rnd = (n) => crypto.randomBytes(n);
const filler = (n) => crypto.randomBytes(Math.ceil((n * 3) / 4)).toString('base64').slice(0, n);

/** Applies one mutation set to a copy. */
function mutate(dir, { css = false } = {}) {
  const page = (pfad) => path.join(dir, pfad === '/' ? 'index.html' : `${pfad.replace(/^\/|\/$/g, '')}/index.html`);
  const edit = (pfad, fn) => { const f = page(pfad); const html = fs.readFileSync(f, 'utf8'); const out = fn(html); if (out === html) throw new Error(`Mutation ohne Wirkung auf ${pfad}`); fs.writeFileSync(f, out); };
  const body = (pfad, snippet) => edit(pfad, (h) => h.replace('</body>', `${snippet}</body>`));
  const head = (pfad, snippet) => edit(pfad, (h) => h.replace('</head>', `${snippet}</head>`));
  const put = (rel, data) => { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), data); };

  // .htaccess: a CSP that lets images in from anywhere (so the external request really happens), a cookie, short caching, no nosniff, no www redirect.
  const ht = path.join(dir, '.htaccess');
  let h = fs.readFileSync(ht, 'utf8');
  h = h.replace("img-src 'self' data:", 'img-src *')
    .replace(/^\s*Header always set X-Content-Type-Options.*$/m, '    Header always set Set-Cookie "gate=1; Path=/"')
    .replace('max-age=31536000, immutable', 'max-age=60')
    .replace(/RewriteRule \^ https:\/\/%1[^\n]*\n/, '');
  fs.writeFileSync(ht, h);

  // shared test assets
  put('_astro/gate-test.css', '.gate-breit{display:block;width:900px;height:8px;background:#0f766e}.gate-klein{display:inline-block;width:20px;height:20px}.gate-blass{color:#cccccc;background:#ffffff;padding:8px}.gate-weg{opacity:0}');
  put('_astro/gate-test.js', `localStorage.setItem('gate','1');document.cookie='gate=1; path=/';console.error('gate-test-konsole');setTimeout(()=>{const d=document.createElement('div');d.style.cssText='height:400px';document.body.prepend(d);},400);setTimeout(()=>{throw new Error('gate-test-ausnahme')},600);import('./gate-three.js');`);
  put('_astro/gate-three.js', `/* WebGLRenderer */ export const x='${filler(300_000)}';`);
  put('_astro/gate-modell.glb', Buffer.concat([Buffer.from('glTF'), rnd(1_300_000)]));
  put('_astro/gate-gross.css', `/* ${filler(520_000)} */`);
  put('_astro/gate-text.js', `const p=document.createElement('p');p.textContent='Zusatzabsatz Gatetestwort nurmitjavascript';document.querySelector('main').append(p);`);

  // home: overflow, external host, storage/cookie/console/exception/CLS, three.js in first load chain
  head('/', '<link rel="stylesheet" href="/_astro/gate-test.css">');
  body('/', '<div class="gate-breit"></div><img src="https://example.org/pixel.gif" alt=""><script type="module" src="/_astro/gate-test.js"></script>');
  // pharmazie: inline style and script (CSP)
  head('/chemie-nachhilfe-pharmazie/', '<style>body{outline:1px solid red}</style>');
  body('/chemie-nachhilfe-pharmazie/', '<script>window.gateInline=1</script>');
  // medizin: axe findings + Jitsi
  head('/chemie-nachhilfe-medizin/', '<link rel="stylesheet" href="/_astro/gate-test.css">');
  body('/chemie-nachhilfe-medizin/', '<img src="/favicon.svg"><a href="/" class="gate-klein"></a><p class="gate-blass">Blasser Satz im Test</p><p>Wir treffen uns per Jitsi.</p>');
  // biologie: invisible text, JS-only text, hidden form field, budget image, content rules
  head('/chemie-nachhilfe-biologie/', '<link rel="stylesheet" href="/_astro/gate-test.css"><link rel="stylesheet" href="/_astro/gate-gross.css">');
  body('/chemie-nachhilfe-biologie/', '<p class="gate-weg">Unsichtbarer Preis 30 €</p><form action="/anfrage.php"><input type="text" name="x" aria-label="Gate" class="gate-weg"><button type="submit">Senden</button></form><script type="module" src="/_astro/gate-text.js"></script>'
    + '<p>Ab 20 € pro Stunde.</p><p>Lehramtsstudierende sind willkommen.</p><p>Dazu gibt es ein Lernvideo.</p>'
    + '<p>Die Stunde wird nicht aufgezeichnet.</p><p>Ab 20 € pro Person, in Gruppen ab 3 Personen.</p>');
  // abitur: price, forbidden type, kMeet, modell
  edit('/chemie-abitur-hessen/', (x) => x.replace(/"price":(\d+)/, '"price":99'));
  head('/chemie-abitur-hessen/', '<script type="application/ld+json">{"@context":"https://schema.org","@type":"LocalBusiness","name":"Gate"}</script>');
  body('/chemie-abitur-hessen/', '<div hidden><p>Versteckter Satz im Gatetest</p></div><p>Läuft über kMeet.</p><img src="/favicon.svg" alt="" width="1" height="1">');
  // home again: Hungen, links
  body('/', '<p>Ich wohne in Hungen.</p><a href="/gibt-es-nicht/">kaputt</a><a href="/#gate-anker">Anker</a><h1>Zweite Überschrift</h1>');
  // other pages
  edit('/impressum/', (x) => x.replace('</body>', '<p>TODO(Andreas): Adresse</p><ul><div>falsch</div></ul><img src="/favicon.svg"></body>'));
  edit('/datenschutz/', (x) => x.replace(/<title>[^<]*<\/title>/, '<title>Doppelter Titel</title>').replace(/(<link rel=canonical href=)[^>]*>|<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://www.einfachchemie.de/datenschutz/">'));
  edit('/teilnahmebedingungen/', (x) => x.replace(/<title>[^<]*<\/title>/, '<title>Doppelter Titel</title>'));
  edit('/widerruf/', (x) => x.replace('</head>', '<meta name="robots" content="noindex"></head>'));
  edit('/chemie-nachhilfe-biologie/', (x) => x.replace(/(<meta name="?description"? content=)("[^"]*"|[^ >]*)/, `$1"${'Lang '.repeat(45)}"`));
  const sm = path.join(dir, 'sitemap-0.xml');
  fs.writeFileSync(sm, fs.readFileSync(sm, 'utf8').replace('</urlset>', '<url><loc>https://einfachchemie.de/gibt-es-nicht/</loc></url></urlset>'));
  void css;
}

// ---------------------------------------------------------------- expectations

/** [check id, page or file (substring of "datei"), regex on the message] */
const EXPECT = [
  // 2 Apache
  ['apache', '/', /Set-Cookie/],
  ['apache', '/', /X-Content-Type-Options: nosniff fehlt/],
  ['apache', 'CSP', /img-src ist zu offen/],
  ['apache', '/_astro/', /Cache-Control ist „public, max-age=60“/],
  ['apache', 'www-Weiterleitung', /www → ohne www/],
  // 3 Browser
  ['browser', '/ [mobil]', /gate-breit/],
  ['browser', '/ [desktop]', /Breite 768 px: waagerechter Überlauf/],
  ['browser', '/ [mobil]', /Anfrage an fremden Host: https:\/\/example\.org\/pixel\.gif/],
  ['browser', '/ [mobil]', /localStorage hat 1 Einträge/],
  ['browser', '/ [mobil]', /document\.cookie ist nicht leer/],
  ['browser', '/ [mobil]', /gate-test-konsole/],
  ['browser', '/ [mobil]', /gate-test-ausnahme/],
  ['browser', '/ [mobil]', /CLS .*0\.\d+ \(erlaubt 0\.05\)/],
  ['browser', '/chemie-nachhilfe-pharmazie/ [mobil]', /CSP-Verstoß/],
  ['browser', 'mobil', /Cookie gesetzt: gate/],
  // 4 Links
  ['links', '/', /\/gibt-es-nicht\/: HTTP 404/],
  ['links', '/', /Anker fehlt: \/#gate-anker/],
  ['links', '/', /2 × h1/],
  ['links', '/datenschutz/', /canonical ist „https:\/\/www\.einfachchemie\.de/],
  ['links', '/datenschutz/,/teilnahmebedingungen/', /doppelter Titel/],
  ['links', '/chemie-nachhilfe-biologie/', /meta description hat \d+ Zeichen \(höchstens 155\)/],
  ['links', '/widerruf/', /meta robots „noindex“ auf indexierbarer Seite/],
  ['links', 'sitemap', /gibt-es-nicht\/ verweist auf eine Seite, die es nicht gibt/],
  // 5 html
  ['html', '/impressum/', /.+/],
  // 6 axe
  ['axe', '/chemie-nachhilfe-medizin/ [mobil]', /axe image-alt/],
  ['axe', '/chemie-nachhilfe-medizin/ [mobil]', /axe link-name/],
  ['axe', '/chemie-nachhilfe-medizin/ [mobil]', /axe color-contrast/],
  ['axe', '/chemie-nachhilfe-medizin/ [mobil]', /Touch-Ziel unter 44 px/],
  ['axe', '/ [desktop]', /Zoom 200 % \(640 px breit\): waagerechter Überlauf/],
  // 8 no JS
  ['nojs', '/chemie-nachhilfe-biologie/ [mobil, ohne JS]', /Text nicht sichtbar .*opacity/],
  ['nojs', '/chemie-abitur-hessen/ [mobil, ohne JS]', /Text nicht sichtbar .*Versteckter Satz im Gatetest/],
  ['nojs', '/chemie-nachhilfe-biologie/ [mobil]', /Text nur mit JavaScript .*nurmitjavascript/],
  ['nojs', '/chemie-nachhilfe-biologie/ [mobil, ohne JS]', /Formularfeld nicht sichtbar/],
  // 9 JSON-LD
  ['jsonld', '/chemie-abitur-hessen/', /verbotener Typ LocalBusiness/],
  ['jsonld', '/chemie-abitur-hessen/', /Preis von „.*“ ist 99/],
  // 10 content
  ['inhalt', '/chemie-nachhilfe-biologie/', /„ab 20 €“ ohne „pro Person, in Gruppen ab 3 Personen“/],
  ['inhalt', '/chemie-nachhilfe-biologie/', /Studierende der Chemie.*Lehramt/],
  ['inhalt', '/chemie-nachhilfe-biologie/', /Aufzeichnung oder Lernvideo/],
  ['inhalt', '/impressum/', /TODO-Markierung/],
  ['inhalt', '/chemie-nachhilfe-medizin/', /Jitsi/],
  ['inhalt', '/chemie-abitur-hessen/', /kMeet außerhalb/],
  ['inhalt', '/index.html', /Hungen/],
  // 11 budgets
  ['budget', '/chemie-nachhilfe-biologie/', /erstes Laden .* \(erlaubt 350,0 KB\)/],
  ['budget', 'nachgeladenes 3D-JS', /komprimiert, erlaubt 190,0 KB/],
  ['budget', 'gate-modell.glb', /komprimiert, erlaubt 900,0 KB/],
];
/** Controls: allowed sentences must not be reported, so each rule fires exactly once on the page (for the deliberate defect). */
const EXACTLY_ONCE = [
  ['inhalt', '/chemie-nachhilfe-biologie/', /^Preis „ab 20 €“/, 'erlaubter Satz „ab 20 € pro Person, in Gruppen ab 3 Personen“ wird nicht beanstandet'],
  ['inhalt', '/chemie-nachhilfe-biologie/', /^Aufzeichnung oder Lernvideo/, 'erlaubter Satz „wird nicht aufgezeichnet“ wird nicht beanstandet'],
];

// ---------------------------------------------------------------- runs

function gate(dir, args, env = {}) {
  const out = path.join(work, `bericht-${crypto.randomBytes(3).toString('hex')}.json`);
  const r = spawnSync(process.execPath, [path.join(HERE, 'pruefen.mjs'), dir, '--leise', '--json', out, ...args], {
    cwd: REPO, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024,
  });
  if (!fs.existsSync(out)) throw new Error(`Gate lieferte keinen Bericht: ${r.stderr}\n${r.stdout.slice(-500)}`);
  return JSON.parse(fs.readFileSync(out, 'utf8'));
}
const findings = (report, id) => report.pruefungen.find((p) => p.id === id)?.fehler ?? [];

const fakeDir = path.join(work, 'fake');
fs.mkdirSync(fakeDir);
fs.writeFileSync(path.join(fakeDir, 'test-formular.mjs'), "console.log('FAIL [demo] absichtlicher Fehler'); console.log('0 passed, 1 failed'); process.exit(1);\n");
fs.writeFileSync(path.join(fakeDir, 'ok-formular.mjs'), "console.log('5 passed, 0 failed'); process.exit(0);\n");

const t0 = Date.now();
console.log(`Selbsttest des Gates auf einer Kopie von ${path.relative(REPO, source)}\n`);
const heil = copy('heil');
const kaputt = copy('kaputt');
mutate(kaputt);
if (process.env.EC_GATE_ONLY_COPY) { console.log(kaputt); process.exit(0); } // debugging aid: only build the defective copy
const lhEnv = { EC_GATE_LH_PAGES: '/chemie-nachhilfe-biologie/' };
const ids = ['apache', 'browser', 'links', 'html', 'axe', 'nojs', 'jsonld', 'inhalt', 'budget'];

console.log('  unveränderte Kopie …');
const base = gate(heil, ['--nur', ids.join(',')]);
console.log('  Kopie mit eingebauten Fehlern …');
const bad = gate(kaputt, ['--nur', ids.join(',')]);

// Second copy: no CSP at all, listing allowed, noindex header.
const ohneCsp = copy('ohne-csp');
{
  const f = path.join(ohneCsp, '.htaccess');
  let t = fs.readFileSync(f, 'utf8');
  t = t.replace(/^\s*Header always set Content-Security-Policy.*$/m, '    Header always set X-Robots-Tag "noindex"').replace('Options -Indexes', 'Options +Indexes');
  fs.writeFileSync(f, t);
}
const apacheBad = gate(ohneCsp, ['--nur', 'apache']);
const apacheBase = gate(heil, ['--nur', 'apache']);

console.log('  Lighthouse auf einer Seite ohne title, Beschreibung und mit Bild ohne alt …');
const lhCopy = copy('lighthouse');
{
  const f = path.join(lhCopy, 'chemie-nachhilfe-biologie/index.html');
  let t = fs.readFileSync(f, 'utf8');
  t = t.replace(/<title>[^<]*<\/title>/, '').replace(/<meta name="?description"? content=("[^"]*"|[^ >]*)>/, '').replace('</body>', '<img src="/favicon.svg"></body>');
  fs.writeFileSync(f, t);
}
const lhBad = gate(lhCopy, ['--nur', 'lighthouse'], lhEnv);

console.log('  Formulartests über ein absichtlich fehlschlagendes und ein erfolgreiches Skript …');
const formBad = gate(heil, ['--nur', 'formular'], { EC_GATE_FORMULAR_SCRIPT: path.join(fakeDir, 'test-formular.mjs') });
const formOk = gate(heil, ['--nur', 'formular'], { EC_GATE_FORMULAR_SCRIPT: path.join(fakeDir, 'ok-formular.mjs') });

// ---------------------------------------------------------------- verdict

const rows = [];
const check = (id, label, okCond, note = '') => rows.push({ id, label, ok: okCond, note });
const matches = (report, id, where, re) => findings(report, id).some((f) => where.split(',').some((w) => f.datei.includes(w)) && re.test(f.text));
for (const [id, where, re] of EXPECT) {
  const inBad = matches(bad, id, where, re) || (id === 'apache' && matches(bad, id, where, re));
  const inBase = matches(base, id, where, re);
  check(id, `${where} ${re}`, inBad && !inBase, inBase ? 'steht schon in der unveränderten Kopie' : inBad ? '' : 'NICHT erkannt');
}
for (const [id, where, re, label] of EXACTLY_ONCE) {
  const n = findings(bad, id).filter((f) => f.datei.includes(where) && re.test(f.text)).length;
  check(id, `Kontrolle: ${label}`, n === 1, `${n} Meldung(en), erwartet 1`);
}
check('apache', 'ohne CSP: Header fehlt', matches(apacheBad, 'apache', '/', /Content-Security-Policy fehlt/) && !matches(apacheBase, 'apache', '/', /Content-Security-Policy fehlt/));
check('apache', 'ohne CSP: X-Robots-Tag noindex', matches(apacheBad, 'apache', '/', /X-Robots-Tag/));
check('apache', 'Verzeichnisliste öffentlich', matches(apacheBad, 'apache', '/_astro/', /Verzeichnisliste öffentlich/));
check('lighthouse', 'SEO unter 100 (Seite ohne title und Beschreibung)', findings(lhBad, 'lighthouse').some((f) => /^seo \d+ \(verlangt/.test(f.text)));
check('lighthouse', 'Barrierefreiheit unter 100 (Bild ohne alt)', findings(lhBad, 'lighthouse').some((f) => /^accessibility \d+ \(verlangt/.test(f.text)));
check('formular', 'fehlschlagendes Skript wird als Fehler gemeldet', findings(formBad, 'formular').length > 0 && formBad.gesamt === 'fehler');
check('formular', 'erfolgreiches Skript bleibt ohne Fehler', findings(formOk, 'formular').length === 0 && formOk.gesamt === 'ok');
const real = spawnSync(path.join(REPO, 'scripts/build'), ['--aktuell'], { cwd: REPO, encoding: 'utf8' });
check('build', `scripts/build --aktuell ${real.status === 0 ? 'ist grün (frontend/ stimmt mit dem Quellcode überein)' : 'schlägt an: frontend/ ist nicht aktuell'} – Gate meldet dasselbe`, (() => {
  const b = gate(path.join(REPO, 'frontend'), ['--nur', 'build']);
  return (real.status === 0) === (b.pruefungen[0].status === 'ok');
})());

let missed = 0;
const perCheck = new Map();
for (const r of rows) {
  if (!r.ok) missed++;
  perCheck.set(r.id, [...(perCheck.get(r.id) ?? []), r]);
  console.log(`${r.ok ? '  ✓' : '  ✗'} [${r.id}] ${r.label}${r.note ? ` – ${r.note}` : ''}`);
}
console.log(`\n${rows.length - missed} von ${rows.length} Erwartungen erfüllt, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log('Je Prüfung: ' + CHECKS.map((c) => `${c.nr} ${c.id} ${(perCheck.get(c.id) ?? []).filter((r) => r.ok).length}/${(perCheck.get(c.id) ?? []).length}`).join(', '));
if (KEEP) console.log(`Arbeitsordner behalten: ${work}`); else fs.rmSync(work, { recursive: true, force: true });
process.exit(missed ? 1 : 0);
