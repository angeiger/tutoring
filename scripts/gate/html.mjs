// Check 5: html-validate with site/.htmlvalidate.json.
// JSON has no comments and html-validate rejects unknown keys, so the reason for every deviation from the
// "recommended" preset lives here. The gate fails when the config deviates without an entry in AUSNAHMEN.

import fs from 'node:fs';
import path from 'node:path';
import { Check, REPO, need } from './lib.mjs';

export const AUSNAHMEN = {
  'no-redundant-role':
    'Nur role="list": Safari/VoiceOver nimmt Listen mit list-style:none die Listensemantik; das ausdrückliche role="list" auf ul/ol ist der bekannte Ausgleich. Jede andere überflüssige Rolle bleibt ein Fehler.',
};

export async function run(ctx) {
  const c = new Check('html');
  const { HtmlValidate, StaticConfigLoader } = need('html-validate');
  const config = JSON.parse(fs.readFileSync(path.join(REPO, 'site/.htmlvalidate.json'), 'utf8'));
  for (const rule of Object.keys(config.rules ?? {})) {
    const why = AUSNAHMEN[rule];
    c.expect(typeof why === 'string' && why.length >= 30, 'site/.htmlvalidate.json', `Abweichung bei „${rule}“ ohne Begründung in scripts/gate/html.mjs (AUSNAHMEN)`);
  }
  const hv = new HtmlValidate(new StaticConfigLoader(config));
  let messages = 0;
  for (const p of ctx.pages) {
    const report = await hv.validateString(fs.readFileSync(p.file, 'utf8'), p.pfad);
    for (const res of report.results) {
      for (const m of res.messages) {
        messages++;
        c.fail(`${p.pfad}`, `${m.ruleId}: ${m.message}${m.selector ? ` (${m.selector})` : ''}`);
      }
    }
  }
  const n = Object.keys(config.rules ?? {}).length;
  c.stat = `${ctx.pages.length} Seiten, ${messages} Meldungen, ${n} begründete Ausnahme${n === 1 ? '' : 'n'}`;
  return [c];
}
