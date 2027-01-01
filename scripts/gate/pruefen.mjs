// Orchestrator of the acceptance gate. Called by scripts/pruefen.
//
//   scripts/pruefen [ordner] [--nur a,b] [--ohne a,b] [--probe NAME] [--json DATEI] [--leise]
//
// Starts one real Apache on the folder, runs the independent checks in parallel child processes
// (static checks, html-validate, one shared browser, form tests) and Lighthouse afterwards on its own.

import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CHECKS, CHECK_IDS, REPO, findPages, mergeResults, startApache, tmpBase, Check } from './lib.mjs';
import { apacheLog } from './server.mjs';
import { GROUPS } from './arbeiter.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function usage(code = 0) {
  console.log(`Aufruf: scripts/pruefen [ordner] [--nur a,b] [--ohne a,b] [--probe NAME] [--json DATEI]
  ordner      Standard: frontend/
  --probe N   erst \`scripts/build --probe N\`, dann .build/N prüfen
  --nur       nur diese Prüfungen:  ${CHECK_IDS.join(', ')}
  --ohne      alle außer diesen
  --json      Bericht dorthin schreiben (Standard: .build/pruefbericht.json)
  --leise     keine Fortschrittsmeldungen
  --selbsttest [ordner]  prüft das Gate selbst: baut Fehler in eine Kopie ein und verlangt, dass jede Prüfung anschlägt`);
  process.exit(code);
}

// ---------------------------------------------------------------- arguments

const argv = process.argv.slice(2);
if (argv.includes('--selbsttest')) {
  const rest = argv.filter((a) => a !== '--selbsttest');
  process.argv = [process.argv[0], path.join(HERE, 'selbsttest.mjs'), ...rest];
  await import('./selbsttest.mjs');
  await new Promise(() => {});
}
let dir = null, nur = null, ohne = [], probe = null, jsonOut = path.join(REPO, '.build/pruefbericht.json'), leise = false;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '-h' || a === '--help') usage();
  else if (a === '--nur') nur = (argv[++i] ?? '').split(',').filter(Boolean);
  else if (a === '--ohne') ohne = (argv[++i] ?? '').split(',').filter(Boolean);
  else if (a === '--probe') probe = argv[++i] ?? usage(2);
  else if (a === '--json') jsonOut = path.resolve(argv[++i] ?? usage(2));
  else if (a === '--leise') leise = true;
  else if (a.startsWith('-')) { console.error(`Unbekannte Option ${a}`); usage(2); }
  else dir = a;
}
for (const id of [...(nur ?? []), ...ohne]) if (!CHECK_IDS.includes(id)) { console.error(`Unbekannte Prüfung „${id}“. Möglich: ${CHECK_IDS.join(', ')}`); process.exit(2); }
const selected = CHECK_IDS.filter((id) => (!nur || nur.includes(id)) && !ohne.includes(id));

const say = (m) => { if (!leise) process.stderr.write(`  ${m}\n`); };
const tty = process.stdout.isTTY;
const col = (c, s) => (tty ? `\x1b[${c}m${s}\x1b[0m` : s);

// ---------------------------------------------------------------- folder

if (probe) {
  say(`baue Probe „${probe}“ …`);
  const r = spawnSync(path.join(REPO, 'scripts/build'), ['--probe', probe], { cwd: REPO, encoding: 'utf8' });
  if (r.status !== 0) { console.error(`${r.stdout}${r.stderr}`); console.error('Probebau fehlgeschlagen.'); process.exit(2); }
  dir = path.join(REPO, '.build', probe);
}
const root = path.resolve(dir ?? path.join(REPO, 'frontend'));
if (!fs.existsSync(path.join(root, 'index.html'))) { console.error(`${root} enthält keine index.html. Erst bauen: scripts/build`); process.exit(2); }
const { pages, ignored } = findPages(root);

// ---------------------------------------------------------------- run

const t0 = Date.now();
const tmp = fs.mkdtempSync(path.join(tmpBase(), 'lauf-'));
const needsApache = selected.some((id) => !['build', 'html', 'formular'].includes(id));
let srv = null;
const all = [];
let mainWall = 0;
let waited = 0; // seconds the browser group waited for EC_GATE_BROWSER_WRAP (shared browser lock)
let waitedLh = 0; // the same for Lighthouse

async function group(name, ctxFile) {
  const out = path.join(tmp, `${name}.json`);
  const started = Date.now();
  await new Promise((resolve) => {
    const args = [process.execPath, path.join(HERE, 'arbeiter.mjs'), name, ctxFile, out];
    // EC_GATE_BROWSER_WRAP (e.g. "flock /path/to/lock") prefixes the processes that start a browser, so several
    // agents on one small VM take turns. The gate itself does not know about any lock.
    const wrap = process.env.EC_GATE_BROWSER_WRAP && ['browser', 'lighthouse'].includes(name) ? process.env.EC_GATE_BROWSER_WRAP : null;
    const child = wrap
      ? spawn('/bin/sh', ['-c', `${wrap} "$@"`, 'sh', ...args], { stdio: ['ignore', 'ignore', 'inherit'], cwd: REPO })
      : spawn(args[0], args.slice(1), { stdio: ['ignore', 'ignore', 'inherit'], cwd: REPO });
    child.on('exit', resolve);
  });
  say(`${name} fertig (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  try {
    const list = JSON.parse(fs.readFileSync(out, 'utf8'));
    const own = Math.max(0, ...list.map((r) => r.ms)) / 1000;
    if (process.env.EC_GATE_BROWSER_WRAP && ['browser', 'lighthouse'].includes(name)) {
      const w = Math.max(0, (Date.now() - started) / 1000 - own - 0.5);
      if (name === 'browser') waited += w; else waitedLh += w;
    }
    return list;
  } catch {
    return GROUPS[name].ids.filter((id) => selected.includes(id)).map((id) => ({ id, status: 'fehler', stat: 'abgebrochen', ms: 0, warnungen: [], fehler: [{ datei: `Gate (${name})`, text: 'Arbeitsprozess ohne Ergebnis beendet' }] }));
  }
}

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await srv?.stop(); process.exit(130); });
try {
  if (needsApache) { srv = await startApache(root, tmp); say(`Apache auf Port ${srv.port}, ${pages.length} Seiten${ignored.length ? `, ${ignored.length} Probeseite(n) ignoriert` : ''}`); }
  const ctx = { root, pages, port: srv?.port ?? 0, nur: selected, tmp, apacheRoot: srv?.root ?? null };
  const ctxFile = path.join(tmp, 'kontext.json');
  fs.writeFileSync(ctxFile, JSON.stringify(ctx));

  const wanted = (g) => GROUPS[g].ids.some((id) => selected.includes(id));
  const parallel = ['build', 'apache', 'statisch', 'html', 'browser', 'formular'].filter(wanted);
  const results = await Promise.all(parallel.map((g) => group(g, ctxFile)));
  all.push(...results.flat());
  mainWall = (Date.now() - t0) / 1000;
  if (wanted('lighthouse')) all.push(...(await group('lighthouse', ctxFile)));

  // Apache's own log after everything ran: configuration errors, 5xx, surprising 404.
  if (srv && selected.includes('apache')) {
    const c = new Check('apache');
    apacheLog(c, srv);
    const extra = c.toJSON();
    if (extra.fehler.length || extra.warnungen.length) all.push({ ...extra, stat: '' });
  }
} finally {
  await srv?.stop();
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---------------------------------------------------------------- report

const merged = mergeResults(all);
const byId = new Map(merged.map((r) => [r.id, r]));
const rows = CHECKS.filter((c) => selected.includes(c.id)).map((c) => ({ ...c, ...(byId.get(c.id) ?? { status: 'fehler', stat: 'kein Ergebnis', fehler: [], warnungen: [], ms: 0 }) }));
const failed = rows.filter((r) => r.status === 'fehler');
const seconds = (Date.now() - t0) / 1000;
const main = mainWall;

const label = { ok: col('32', 'OK'), fehler: col('31;1', 'FEHLER'), warnung: col('33', 'HINWEIS'), 'übersprungen': col('2', 'übersprungen') };
const plainLen = (s) => s.replace(/\x1b\[[0-9;]*m/g, '').length;
const pad = (s, n) => s + ' '.repeat(Math.max(0, n - plainLen(s)));
const where = path.relative(REPO, root) || '.';
console.log(`\nAbnahme-Gate: ${where}/ (${pages.length} Seiten) – ${new Date().toLocaleString('de-DE')}\n`);
console.log(`${pad('Nr', 3)} ${pad('Prüfung', 52)} ${pad('Ergebnis', 13)} ${pad('Zeit', 6)} Befund`);
for (const r of rows) {
  const n = r.fehler.length, w = r.warnungen.length;
  const info = r.status === 'fehler' ? `${n} Fehler${w ? `, ${w} Hinweise` : ''}${r.stat ? ` · ${r.stat}` : ''}` : `${r.stat}${w ? ` · ${w} Hinweise` : ''}`;
  console.log(`${pad(String(r.nr), 3)} ${pad(r.name, 52)} ${pad(label[r.status], 13)} ${pad(`${Math.round(r.ms / 1000)} s`, 6)} ${info.slice(0, 150)}`);
}
console.log(`\nLaufzeit ${seconds.toFixed(0)} s (ohne Lighthouse ${main.toFixed(0)} s${waited >= 2 ? `, davon ${waited.toFixed(0)} s Warten auf die Browser-Sperre` : ''}${waitedLh >= 2 ? `; Lighthouse wartete ${waitedLh.toFixed(0)} s` : ''})  ·  ${failed.length ? col('31;1', `${failed.length} von ${rows.length} Prüfungen mit Fehlern`) : col('32', 'keine Fehler')}`);

const lh = rows.find((r) => r.id === 'lighthouse' && r.tabelle?.length);
if (lh) {
  console.log(`\nLighthouse je Seite (Grenzen: Leistung ≥ 95, Barrierefreiheit 100, Best Practices ≥ 95, SEO 100, LCP ≤ 2,0 s, CLS ≤ 0,05)`);
  for (const t of lh.tabelle) console.log(`  ${pad(t.pfad, 32)} Leistung ${pad(String(t.performance), 4)} Barrierefr. ${pad(String(t.accessibility), 4)} BP ${pad(String(t['best-practices']), 4)} SEO ${pad(String(t.seo), 4)} LCP ${t.lcp.toFixed(2)} s  CLS ${t.cls.toFixed(3)}${t.runs > 1 ? `  (Median aus ${t.runs} Läufen)` : ''}`);
}

const MAX = 40;
for (const r of rows.filter((x) => x.fehler.length || x.warnungen.length)) {
  if (!r.fehler.length && r.status !== 'warnung') continue;
  console.log(`\n── ${r.nr} ${r.name}`);
  const show = (list, tag) => {
    // The same message on several pages is printed once.
    const groups = new Map();
    for (const f of list) groups.set(f.text, [...new Set([...(groups.get(f.text) ?? []), f.datei])]);
    let n = 0;
    for (const [text, dateien] of groups) {
      if (n++ >= MAX) continue;
      const many = dateien.length > 2;
      console.log(`  ${tag} ${many ? `${dateien.length}× (${dateien.slice(0, 3).join(', ')}, …)` : dateien.join(', ')}: ${text}`);
    }
    if (n > MAX) console.log(`  … und ${n - MAX} weitere Meldungen (alle im JSON-Bericht)`);
  };
  show(r.fehler, col('31', '✗'));
  if (r.status === 'warnung' || r.fehler.length) show(r.warnungen.slice(0, 10), col('33', '!'));
}

fs.mkdirSync(path.dirname(jsonOut), { recursive: true });
fs.writeFileSync(jsonOut, JSON.stringify({
  zeit: new Date().toISOString(), ordner: where, probe, seiten: pages.map((p) => p.pfad), ignoriert: ignored.map((p) => p.pfad),
  dauerSekunden: Math.round(seconds), gesamt: failed.length ? 'fehler' : 'ok',
  pruefungen: rows,
}, null, 2));
console.log(`\nBericht: ${path.relative(REPO, jsonOut)}`);
process.exit(failed.length ? 1 : 0);
