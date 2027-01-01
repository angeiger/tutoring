// Check 12: the form tests of the other agent (scripts/test-formular.*), pointed at the build under test.

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Check, REPO, tmpBase } from './lib.mjs';

export async function run(ctx) {
  const c = new Check('formular');
  // EC_GATE_FORMULAR_SCRIPT points the check at another script (used by the self-test).
  const override = process.env.EC_GATE_FORMULAR_SCRIPT;
  const file = override ? path.basename(override) : fs.readdirSync(path.join(REPO, 'scripts')).find((f) => /^test-formular\.(mjs|js|sh)$/.test(f));
  if (!file) { c.skip('scripts/test-formular.* gibt es noch nicht'); return [c]; }
  const full = override ?? path.join(REPO, 'scripts', file);
  const [cmd, ...pre] = file.endsWith('.sh') ? ['bash', full] : ['node', full];
  const args = [...pre, ...(file.endsWith('.sh') ? [] : ['--pages', ctx.root])];
  const tmp = path.join(tmpBase(), 'formular');
  fs.mkdirSync(tmp, { recursive: true });
  const { out, code } = await new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: REPO, env: { ...process.env, EC_TEST_TMP: tmp } });
    let buf = '';
    child.stdout.on('data', (d) => { buf += d; });
    child.stderr.on('data', (d) => { buf += d; });
    const timer = setTimeout(() => { child.kill('SIGKILL'); buf += '\nTIMEOUT nach 180 s'; }, 180000);
    child.on('exit', (code) => { clearTimeout(timer); resolve({ out: buf, code }); });
  });
  const lines = out.split('\n');
  const summary = [...lines].reverse().find((l) => /passed|bestanden|OK/i.test(l)) ?? lines.filter(Boolean).pop() ?? '';
  if (code !== 0) {
    const fails = lines.filter((l) => /FAIL|Fehler|TIMEOUT|Error/.test(l) && l.trim());
    for (const l of (fails.length ? fails : lines.filter(Boolean).slice(-8)).slice(0, 12)) c.fail(file, l.trim().slice(0, 400));
    if (!fails.length) c.fail(file, `Exit-Code ${code}`);
  }
  c.stat = `${file}: ${summary.trim()}`;
  return [c];
}
