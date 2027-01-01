// Release lock: lists every open blocker from angaben.yaml and exits with 1 while there is one.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../site/package.json', import.meta.url));
const { parse } = require('yaml');
const { freigaben } = parse(readFileSync(new URL('../site/src/content/angaben.yaml', import.meta.url), 'utf8'));
const offen = Object.entries(freigaben).filter(([, f]) => f.erledigt !== true);

if (offen.length > 0) {
  console.error('Livegang gesperrt. Diese Punkte muss Andreas noch freigeben:');
  for (const [name, f] of offen) console.error(`  - ${f.was}  (site/src/content/angaben.yaml → freigaben.${name}.erledigt)`);
  process.exit(1);
}
