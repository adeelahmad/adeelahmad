// Share images (Open Graph / X / LinkedIn), 1200x630 JPEG, one per main page, project page, talk and saved post.
// Run after a build, on a machine with Playwright:  node build.mjs && node scripts/og-images.mjs
// It reads titles and descriptions from dist/, draws each card in the site's own fonts and colours, and saves
// static/og/<name>.jpg. Commit those files; the build points each page's og:image at its card (see src/seo.mjs ogImageFor).
// Not run in CI, so the build never depends on a browser.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { ogImageFor } from '../src/seo.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'static/og');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const un = s => String(s || '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const meta = (html, re) => un((html.match(re) || [])[1]);

// Theme-by-year counts from GitHub stars (data/interests.json): real numbers, drawn as the site's heatmap.
function heatmap() {
  const I = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/interests.json'), 'utf8'));
  const max = Math.max(1, ...I.years.flatMap(y => y.themes));
  const cols = I.years.length, rows = I.themes.length, w = 30, g = 4;
  const cells = I.years.flatMap((y, x) => y.themes.map((n, r) => {
    const v = n ? Math.min(5, 1 + Math.floor(Math.sqrt(n / max) * 5)) : 0;
    return `<rect x="${x * (w + g)}" y="${r * (w + g)}" width="${w}" height="${w}" rx="4" class="c${v}"/>`;
  })).join('');
  return `<svg class="heat" viewBox="0 0 ${cols * (w + g) - g} ${rows * (w + g) - g}">${cells}</svg>`;
}

const CARDS = {
  home: { kicker: 'Staff platform engineer in Melbourne', visual: 'heat' },
  blog: { kicker: 'Writing' },
  publications: { kicker: 'Talks and reports' },
  'second-brain-talk': { kicker: 'Talk · Serverless Melbourne meetup · 7 March 2024' },
  garden: { kicker: 'Garden' },
  interests: { kicker: 'Interests', visual: 'heat' },
  graph: { kicker: 'Graph' },
  cv: { kicker: 'CV' },
  skills: { kicker: 'Skills' },
  'project-agent-gateway': { kicker: 'Project', visual: 'shot', shot: 'projects/agent-gateway/01-menu.webp' }
};

function page(c, title, desc) {
  const visual = c.visual === 'heat' ? `<div class="vis">${heatmap()}</div>`
    : c.visual === 'shot' ? `<div class="vis vis--shot"><img src="${esc(c.shot)}" alt=""></div>` : '';
  return `<!doctype html><html><head><meta charset="utf-8">
<style>
@font-face{font-family:Inter;src:url(fonts/Inter-Variable.woff2);font-weight:400 700}
@font-face{font-family:Spectral;src:url(fonts/Spectral-500.woff2);font-weight:500}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#fff;color:#14110F;font-family:Inter,sans-serif;display:flex;flex-direction:column;padding:64px 72px 52px;border-top:14px solid #1D2BD8}
.row{flex:1;display:flex;gap:48px;align-items:center;min-height:0}
.txt{flex:1;min-width:0}
.k{font-size:24px;font-weight:600;color:#1D2BD8;letter-spacing:.01em;margin-bottom:22px}
h1{font-family:Spectral,serif;font-weight:500;font-size:${title.length > 60 ? 54 : title.length > 34 ? 64 : 78}px;line-height:1.08;letter-spacing:-.01em;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
p{margin-top:22px;font-size:26px;line-height:1.4;color:#5B5D6B;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vis{flex:0 0 430px;display:flex;align-items:center;justify-content:center}
.heat{max-width:430px;max-height:350px}.c0{fill:#F2F2F5}.c1{fill:#DDE1FF}.c2{fill:#A6AFF4}.c3{fill:#606FE2}.c4{fill:#1D2BD8}.c5{fill:#121C96}
.vis--shot img{width:430px;height:344px;object-fit:cover;object-position:top;border-radius:14px;border:1px solid #DCDDE4}
.foot{display:flex;align-items:center;gap:16px;font-size:24px;color:#2B2A33;padding-top:28px;border-top:1px solid #DCDDE4}
.foot img{width:52px;height:52px;border-radius:50%;object-fit:cover}
.foot b{font-weight:600}.foot span{margin-left:auto;color:#1D2BD8;font-weight:600}
</style></head><body>
<div class="row"><div class="txt"><div class="k">${esc(c.kicker)}</div><h1>${esc(title)}</h1>${desc ? `<p>${esc(desc)}</p>` : ''}</div>${visual}</div>
<div class="foot"><img src="assets/adeel-portrait.webp" alt=""><b>Adeel Ahmad</b><span>adeelahmad.net</span></div>
</body></html>`;
}

const jobs = [];
for (const rel of walk(DIST)) {
  const name = ogImageFor(rel);
  if (!name || jobs.some(j => j.name === name)) continue;
  // A section's card is drawn from its own index page, whichever page of it is met first.
  const own = /^[a-z]+$/.test(name) && name !== 'home' && fs.existsSync(path.join(DIST, name, 'index.html')) ? name + '/index.html' : rel;
  const html = fs.readFileSync(path.join(DIST, own), 'utf8');
  const title = meta(html, /<title>([^<]*)<\/title>/).split(' · ')[0];
  const desc = meta(html, /<meta name="description" content="([^"]*)"/);
  const post = name.startsWith('post-');
  const c = CARDS[name] || { kicker: post ? 'Writing · ' + (meta(html, /<time[^>]*datetime="[^"]*"[^>]*>([^<]*)<\/time>/) || 'Medium') : 'Adeel Ahmad' };
  const t = { home: 'I got curious about security in grade 8. These days I mostly build AI and platforms, a lot of it around identity and access.', skills: 'Skills, and the dated work behind each one' }[name] || title;
  const d = { home: '', skills: 'Each skill links to the dated entries where I used it.' }[name];
  jobs.push({ name, html: page(c, t, d === undefined ? desc : d) });
}
function* walk(d, base = '') {
  for (const f of fs.readdirSync(path.join(d, base), { withFileTypes: true })) {
    const r = base ? base + '/' + f.name : f.name;
    if (f.isDirectory()) yield* walk(d, r); else if (f.name === 'index.html') yield r;
  }
}

fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const pg = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const j of jobs) {
  // Load from a file inside dist/ so the fonts and pictures resolve.
  const tmp = path.join(DIST, '.og-card.html');
  fs.writeFileSync(tmp, j.html);
  await pg.goto('file://' + tmp, { waitUntil: 'load' });
  await pg.evaluate(() => document.fonts.ready);
  await pg.screenshot({ path: path.join(OUT, j.name + '.jpg'), type: 'jpeg', quality: 86 });
}
await browser.close();
fs.rmSync(path.join(DIST, '.og-card.html'), { force: true });
console.log(JSON.stringify({ ogImages: jobs.map(j => j.name) }));
