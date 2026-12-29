// Review sheet for the site's icon family (src/icons.mjs): menu size beside text, link icons at card size,
// a 64 px enlargement on the 24 grid, light and dark. Usage: node scripts/icon-sheet.mjs out.html
import fs from 'node:fs';
import { ICONS, icon } from '../src/icons.mjs';

const MENU = { projects: 'Projects', blog: 'Writing', publications: 'Talks', garden: 'Garden', interests: 'Interests', graph: 'Graph', cv: 'CV' };
const KIND = { article: 'Article', video: 'Video', code: 'Code', paper: 'Paper', tool: 'Tool', podcast: 'Podcast', web: 'Web' };
const font = fs.readFileSync(new URL('../static/fonts/Inter-Variable.woff2', import.meta.url)).toString('base64');
const row = (set, size, cls) => `<div class="row ${cls}">${Object.entries(set).map(([k, t]) => `<span>${icon(k, size)}${t}</span>`).join('')}</div>`;
const panel = c => `<section class="${c}">
<h4>Menu, 15 px icons beside 14 px Inter: resting, then hover or current page</h4>${row(MENU, 15, 'menu')}${row(MENU, 15, 'menu on')}
<h4>Default link icons, 16 px beside a site name and 32 px in a card</h4>${row(KIND, 16, 'meta')}<div class="row tiles">${Object.keys(KIND).map(k => `<span>${icon(k, 32)}</span>`).join('')}</div>
<h4>64 px on the 24 grid</h4><div class="big">${Object.keys(ICONS).map(k => icon(k, 64)).join('')}</div></section>`;
fs.writeFileSync(process.argv[2] || 'icon-sheet.html', `<!doctype html><meta charset="utf-8"><title>Icon sheet</title><style>
@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font})}
body{margin:0;display:flex;font-family:Inter}section{padding:20px 32px 28px;flex:1}
.l{background:#fff;color:#1b1d28;--b:#1D2BD8;--m:#5a5f73}.d{background:#0e1018;color:#e6e8f2;--b:#97A3FF;--m:#9aa0b8}
h4{font-weight:500;margin:20px 0 10px;font-size:12px;color:var(--m)}
.row{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:14px;color:var(--m);margin:6px 0}.row span{display:inline-flex;gap:5px;align-items:center}
.menu svg{stroke-width:1.75;opacity:.55}.on svg{opacity:.95}.on .nd{color:var(--b)}
.meta{font-size:13px}.meta .nd,.tiles .nd,.big .nd{color:var(--b)}
.tiles span{display:grid;place-items:center;width:64px;height:48px;border-radius:8px;background:color-mix(in srgb,var(--b) 9%,transparent)}
.big{display:grid;grid-template-columns:repeat(7,64px);gap:18px 22px}
.big svg{background-image:linear-gradient(color-mix(in srgb,currentColor 9%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb,currentColor 9%,transparent) 1px,transparent 1px);background-size:calc(64px/8) calc(64px/8)}
</style><body>${panel('l')}${panel('d')}</body>`);
