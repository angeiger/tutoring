// Renders the PNG icons and the share picture into site/public/ with headless Chromium.
// Run by hand after changing the logo, the claim or the still: node scripts/icons.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const site = new URL('../site/', import.meta.url);
const require = createRequire(new URL('package.json', site));
const { chromium } = require('playwright');
const sharp = require('sharp');

const uri = (path, type) => `data:${type};base64,${readFileSync(new URL(path, site)).toString('base64')}`;
const logo = (farbe, strich) => `<svg viewBox="0 0 100 100" fill="none" stroke="${farbe}" stroke-width="${strich}" stroke-linejoin="round"><path d="M50 6 88.1 28v44L50 94 11.9 72V28z"/><circle cx="50" cy="50" r="21"/></svg>`;
const bild = ['src/assets/3d/og-hintergrund.png', 'src/assets/3d/hero-quer.png'].find((p) => existsSync(new URL(p, site)));

const kopf = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:B;src:url(${uri('src/assets/fonts/bricolage-grotesque-latin-wght-normal.woff2', 'font/woff2')});font-weight:200 800}
@font-face{font-family:A;src:url(${uri('src/assets/fonts/atkinson-hyperlegible-next-latin-wght-normal.woff2', 'font/woff2')});font-weight:200 800}
*{margin:0;box-sizing:border-box}body{background:transparent}svg{display:block}`;

const og = `${kopf}
body{width:1200px;height:630px;background:#0b1716 url(${uri(bild, 'image/png')}) right center/cover;color:#f7f5f0;padding:64px 72px;display:flex;flex-direction:column}
body::before{content:'';position:absolute;inset:0 40% 0 0;background:linear-gradient(90deg,#0b1716 45%,transparent)}
body>*{position:relative}
.m{display:flex;gap:18px;align-items:center;font:700 34px B;letter-spacing:-.015em}.m svg{width:54px}
h1{margin-top:auto;font:650 82px/.98 B;letter-spacing:-.032em}h1 span{display:block;letter-spacing:.055em}
p{margin-top:28px;font:500 29px/1.35 A;color:#a9bdb9}</style>
<div class="m">${logo('#2dd4bf', 7)}Einfach Chemie</div>
<h1>Wir nehmen Chemie<span>auseinander,</span>bis sie einfach ist.</h1>
<p>Chemie-Nachhilfe in Frankfurt und online</p>`;

const symbol = (groesse, rand) => `${kopf}
body{width:${groesse}px;height:${groesse}px;${rand ? 'background:#0b1716;' : ''}display:grid;place-items:center}svg{width:${rand ? 62 : 100}%}</style>${logo(rand ? '#2dd4bf' : '#0f766e', rand ? 7 : 9)}`;

const browser = await chromium.launch();
const aufnahme = async (html, width, height, scale = 1) => {
  const seite = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await seite.setContent(html, { waitUntil: 'load' });
  await seite.evaluate(() => document.fonts.ready);
  const png = await seite.screenshot({ omitBackground: true });
  await seite.close();
  return png;
};
const [vorschau, apfel, klein] = await Promise.all([aufnahme(og, 1200, 630), aufnahme(symbol(180, true), 180, 180), aufnahme(symbol(48, false), 48, 48)]);
await browser.close();
const ziel = (name) => new URL(`public/${name}`, site);
writeFileSync(ziel('og-image.png'), await sharp(vorschau).png({ palette: true, quality: 92, effort: 9 }).toBuffer());
writeFileSync(ziel('apple-touch-icon.png'), await sharp(apfel).png({ palette: true }).toBuffer());
writeFileSync(ziel('favicon.png'), klein);
console.log(`Icons and share picture written (background: ${bild}).`);
