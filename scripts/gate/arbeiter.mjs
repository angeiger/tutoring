// Child process of scripts/pruefen: runs one group of checks and writes the results as JSON.
//   node arbeiter.mjs <group> <context.json> <result.json>

import fs from 'node:fs';
import { CHECKS } from './lib.mjs';

export const GROUPS = {
  build: { ids: ['build'], mod: './server.mjs', fn: 'build' },
  apache: { ids: ['apache'], mod: './server.mjs', fn: 'apache' },
  statisch: { ids: ['links', 'jsonld', 'inhalt', 'budget'], mod: './statisch.mjs', fn: 'run' },
  html: { ids: ['html'], mod: './html.mjs', fn: 'run' },
  browser: { ids: ['browser', 'axe', 'nojs', 'budget'], mod: './browser.mjs', fn: 'run' },
  lighthouse: { ids: ['lighthouse'], mod: './lighthouse.mjs', fn: 'run' },
  formular: { ids: ['formular'], mod: './formular.mjs', fn: 'run' },
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const [group, ctxFile, outFile] = process.argv.slice(2);
  const ctx = JSON.parse(fs.readFileSync(ctxFile, 'utf8'));
  const g = GROUPS[group];
  const t0 = performance.now();
  let results;
  try {
    const mod = await import(g.mod);
    const list = await mod[g.fn](ctx);
    results = list.map((r) => {
      const j = typeof r.toJSON === 'function' ? r.toJSON() : r;
      if (!j.ms) j.ms = Math.round(performance.now() - t0);
      return j;
    });
  } catch (e) {
    results = g.ids.filter((id) => ctx.nur.includes(id)).map((id) => ({
      id, status: 'fehler', stat: 'abgebrochen', ms: Math.round(performance.now() - t0), warnungen: [],
      fehler: [{ datei: `Gate (${group})`, text: `Prüfung ist abgestürzt: ${String(e && e.stack || e).split('\n').slice(0, 4).join(' | ').slice(0, 600)}` }],
    }));
  }
  fs.writeFileSync(outFile, JSON.stringify(results));
  process.exit(0);
}
void CHECKS;
