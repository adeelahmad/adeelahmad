/* render.mjs — turns the publication JSON into static HTML (the "Atlas" look). No dependencies.
   build.mjs validates the data, then calls renderSite() and writes the result to dist/.
   Every page carries a hashed Content-Security-Policy and Google Analytics. */
import crypto from 'node:crypto';
import { gaHead, gaCsp } from '../scripts/analytics.mjs';
import { rows as githubRows } from '../scripts/github-stats.mjs';
import { addJsonLd } from './seo.mjs';
import { graphMarkdown } from '../scripts/graph.mjs';
import { icon, linkKind, ICONS as GLYPHS } from './icons.mjs';

export const SITE = {
  name: 'Adeel Ahmad',
  location: 'Melbourne',
  domain: 'adeelahmad.net',
  eyebrow: 'Staff platform engineer in Melbourne',
  headline: 'I got curious about security in grade 8. I didn’t become a security person, but it’s why I still ask early how something could break. These days I mostly build AI and platforms, a lot of it around identity and access.',
  intro3: 'I like taking things all the way to production, and I think about security early because that\u2019s where I started. Mostly I learn by building small tools for myself. I often use the big AI tools to build smaller ones I can run myself. I like knowing how things work underneath, and I like being able to keep going without them. People tell me I should share more of what I learn, so this site is me trying.',
  intro2: 'Most of it comes from one habit: when something I depend on doesn\u2019t make sense to me, I go and learn the layer underneath it.',
  portrait: { src: 'assets/adeel-portrait.webp', alt: 'Adeel Ahmad' },
  url: 'https://adeelahmad.net/',
  links: { github: 'https://github.com/adeelahmad', medium: 'https://blog.adeelahmad.net/', linkedin: 'https://www.linkedin.com/in/adeelahmadch/' },
  updated: 'December 2026',
  views: 'My own views, not my employer\u2019s.'
};

// Header profile links (inline SVG icons, 24x24 viewBox)
const ICONS = {
  linkedin: '<path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z"/>',
  github: '<path d="M12 .3a12 12 0 0 0-3.8 23.38c.6.12.83-.26.83-.57L9 21.07c-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.08-.74.09-.73.09-.73 1.2.09 1.83 1.24 1.83 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.14-.3-.54-1.52.1-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.64 1.66.24 2.88.12 3.18a4.65 4.65 0 0 1 1.23 3.22c0 4.61-2.8 5.63-5.48 5.92.42.36.81 1.1.81 2.22l-.01 3.29c0 .32.21.69.82.57A12 12 0 0 0 12 .3"/>',
  medium: '<path d="M13.54 12a6.8 6.8 0 0 1-6.77 6.82A6.8 6.8 0 0 1 0 12a6.8 6.8 0 0 1 6.77-6.82A6.8 6.8 0 0 1 13.54 12zm7.42 0c0 3.54-1.51 6.42-3.38 6.42-1.87 0-3.39-2.88-3.39-6.42s1.52-6.42 3.39-6.42 3.38 2.88 3.38 6.42M24 12c0 3.17-.53 5.75-1.19 5.75-.66 0-1.19-2.58-1.19-5.75s.53-5.75 1.19-5.75C23.47 6.25 24 8.83 24 12z"/>'
};
const SOCIAL = [['linkedin', 'LinkedIn'], ['github', 'GitHub'], ['medium', 'Medium']]
  .map(([k, label]) => `<a href="${SITE.links[k]}" rel="noopener" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">${ICONS[k]}</svg></a>`).join('');

// Chapter figures, keyed by chapter id (journey.json)
export const CHAPTER_FIGURES = {
  'chapter-3': {
    src: 'assets/amp-workshop.jpg',
    alt: 'A planning workshop: people at long tables facing a wall of flip-chart sheets covered in sticky notes labelled with audiovisual analysis tasks such as speaker identification and silence detection',
    caption: 'September 2017. A planning workshop for an open audiovisual metadata platform for libraries and archives.'
  }
};

// Project groups (names must match public-timeline.json → projects[].name)
export const PROJECT_AREAS = [
  ['Knowledge and media tools', ['Fusion', 'Lens', 'anytopdf', 'Media ingestion', 'Python in documents']],
  ['Agents', ['Agent Gateway for Banking', 'AgentRC', 'agent-handoff', 'agentic-agile / aloop', 'CTXConfig', 'Versioned agent state', 'PiKVM agent interface', 'MacPilot', 'Tether']],
  ['Training models', ['MLX training tooling', 'Model inspection']],
  ['Storage and networks', ['JuiceFS fork', 'OpenWrt trafficctl', 'rclone / Emby integration', 'Snapback', 'ReqWall', 'Developer workspaces', 'Zoraxy Mesh']],
  ['Apps and devices', ['Mock', 'gadgetcast', 'Desktop app template']]
];

// Area icons, drawn for this site (24px grid, 1.5px stroke, currentColor). They mark a project's area,
// and stand in on cards for projects that have no logo of their own; they are not those projects' logos.
const AREA_ICONS = {
  'Knowledge and media tools': '<path d="M5 4.5h9.5L19 9v10.5H5z"/><path d="M14.5 4.5V9H19"/><path d="M8 13h8M8 16h5"/>',
  'Agents': '<rect x="5" y="8" width="14" height="10" rx="3"/><path d="M12 8V5M9.5 12.5v1M14.5 12.5v1M3 12v2M21 12v2"/>',
  'Training models': '<path d="M4 19.5h16"/><path d="M5 16c3-1 4.5-7 7.5-7s4 4 6.5 4"/><circle cx="12.5" cy="9" r="1.2"/>',
  'Storage and networks': '<ellipse cx="12" cy="6.5" rx="7" ry="2.5"/><path d="M5 6.5v5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-5M5 11.5v5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-5"/>',
  'Apps and devices': '<rect x="7" y="3.5" width="10" height="17" rx="2.5"/><path d="M10.5 17.5h3"/>'
};
const areaIcon = (a, size = 20) => AREA_ICONS[a] ? `<svg class="aicon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${AREA_ICONS[a]}</svg>` : '';

const METHOD_LABELS = { scope: 'What is here', evidence: 'Sources', dates: 'Dates', skills: 'Skill tags', research: 'Experiments', personal: 'Views' };

// Posts with a saved copy get a page at blog/<slug>/; the rest link straight to Medium.
const postHref = (p, toRoot) => p.local ? `${toRoot}blog/${p.slug}/` : p.url;

export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const slug = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const periodId = p => 'period-' + slug(p);
const norm = s => String(s || '').normalize('NFKD').toLowerCase();
const longDate = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/* ---------- layout ---------- */
// Read the saved theme before first paint so dark mode does not flash. Hashed into the CSP below.
const THEME = "try{var t=localStorage.getItem('adeel-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}";
const hash = s => "'sha256-" + crypto.createHash('sha256').update(s).digest('base64') + "'";
export const MEDIUM_IMG_HOSTS = ['miro.medium.com', 'cdn-images-1.medium.com'];

// Search results cut titles at about 60 characters: drop the middle parts, then the site name, until it fits.
export function shortTitle(t, max = 60) {
  const parts = String(t).split(' · ');
  while (parts.length > 2 && parts.join(' · ').length > max) parts.splice(1, 1);
  if (parts.length === 2 && parts.join(' · ').length > max) parts.pop();
  return parts.join(' · ');
}

function layout({ title, description, body, root = '', label, canonical, ogType = 'website', remoteImages = false, frames = false, frameSrc = '', wide = false, extra = '', noindex = false, wasm = false }) {
  title = shortTitle(title);
  description = String(description || '').replace(/\s+/g, ' ').trim();
  if (description.length > 160) description = description.slice(0, 157).replace(/\s+\S*$/, '') + '\u2026';
  const csp = "default-src 'none'; script-src 'self' " + (wasm ? "'wasm-unsafe-eval' " : '') + hash(THEME) + ' ' + gaCsp.script + "; style-src 'self'; font-src 'self'; manifest-src 'self'; " + (frames || frameSrc ? "frame-src " + (frames ? "'self'" : '') + (frames && frameSrc ? ' ' : '') + frameSrc + '; ' : '') + "img-src 'self' data: " + gaCsp.img + (remoteImages ? ' ' + MEDIUM_IMG_HOSTS.map(h => 'https://' + h).join(' ') : '') + '; connect-src \'self\' ' + gaCsp.connect + "; object-src 'none'; base-uri 'none'; form-action 'none';";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="${esc(csp)}">
${gaHead}
<meta name="description" content="${esc(description)}">
<meta name="author" content="${esc(SITE.name)}">
${noindex ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">'}
<title>${esc(title)}</title>
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="${ogType}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">
` : ''}<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:locale" content="en_AU">
<meta property="og:image" content="${SITE.url}og-image.jpg">
<meta property="og:image:width" content="600">
<meta property="og:image:height" content="600">
<meta property="og:image:alt" content="Photo of ${esc(SITE.name)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<link rel="alternate" type="application/rss+xml" title="${esc(SITE.name)} on Medium" href="https://blog.adeelahmad.net/feed">
<link rel="alternate" type="text/markdown" title="Full timeline as Markdown" href="${SITE.url}timeline.md">
<link rel="icon" href="${root}favicon.ico" sizes="any">
<link rel="icon" href="${root}favicon-32x32.png" type="image/png" sizes="32x32">
<link rel="icon" href="${root}favicon-16x16.png" type="image/png" sizes="16x16">
<link rel="apple-touch-icon" href="${root}apple-icon-180x180.png">
<link rel="manifest" href="${root}manifest.json">
<link rel="stylesheet" href="${root}styles.css">
<script>${THEME}</script>
<script src="${root}site.js" defer></script>
${extra}</head>
<body>
<div class="wrap${wide ? ' wrap--wide' : ''}">
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  ${label
    ? `<nav class="crumbs" aria-label="Breadcrumb"><a class="top__name" href="${root}">${esc(SITE.name)}</a><span aria-hidden="true">/</span>${label}</nav>`
    : `<a class="top__name" href="#top">${esc(SITE.name)}</a>`}
  <div class="top__end">
    <nav class="top__nav" aria-label="Site">${navLinks(root, canonical)}</nav>
    <nav class="top__social" aria-label="Profiles">${SOCIAL}</nav>
    <button type="button" class="btn-theme js-only" data-theme-toggle>Dark mode</button>
  </div>
</header>
${body}
</div>
</body>
</html>
`;
}

// Pages that exist in this build; renderSite fills it in before rendering, so the nav only links pages that are there.
export const PAGES = { graph: false, interests: false, garden: false };
const navIcon = k => icon(k, 15);
// Default icons for outside links with no site icon of their own, cloned by site.js when a site icon fails to load.
export const KINDS = ['article', 'video', 'code', 'paper', 'tool', 'podcast', 'web'];
const kindTemplate = () => `<template id="link-kinds">${KINDS.map(k => `<span data-k="${k}">${icon(k, 32, 'kicon')}</span>`).join('')}</template>`;

function navLinks(root, canonical = '') {
  const here = String(canonical || '').replace(SITE.url, '/');
  const items = [['projects', 'Projects', root + '#projects'], ['blog', 'Writing', root + 'blog/'], ['publications', 'Talks', root + 'publications/'],
    PAGES.garden && ['garden', 'Garden', root + 'garden/'], PAGES.interests && ['interests', 'Interests', root + 'interests/'],
    PAGES.graph && ['graph', 'Graph', root + 'graph/'], ['cv', 'CV', root + 'cv/']].filter(Boolean);
  return items.map(([k, t, h]) => `<a href="${h}"${here.startsWith('/' + k + '/') ? ' aria-current="page"' : ''}>${navIcon(k)}${t}</a>`).join('');
}

function siteFooter(D, root = '') {
  const method = D && D.method ? Object.entries(D.method).map(([k, t]) => `<div><dt>${esc(METHOD_LABELS[k] || k)}.</dt> <dd>${esc(t)}</dd></div>`).join('') : '';
  return `<footer class="footer">
  <p class="footer__brand">${esc(SITE.name)}</p>
  <nav class="chips" aria-label="More pages">${navLinks(root).replace(/<a /g, '<a class="chip" ')}</nav>
  <div class="footer__row">
    <span>${esc(SITE.name)} · ${esc(SITE.location)} · Last updated ${esc(SITE.updated)} · ${esc(SITE.views)}</span>
    <span><a href="${root}cv/">CV</a><a href="${SITE.links.github}" rel="noopener">GitHub</a><a href="${SITE.links.medium}" rel="noopener">Medium</a><a href="${root}#top">Top ↑</a></span>
  </div>
  ${method ? `<details><summary>About this page</summary><dl>${method}</dl></details>` : ''}
</footer>`;
}

/* ---------- pieces ---------- */
function skillLinks(skills, root, sep = ', ') {
  return skills.map(s => `<a class="qd" href="${root}skills/${slug(s)}/" data-skill="${esc(s)}">${esc(s)}</a>`).join(sep);
}

export function renderEntry(e, root = '', level = 4) {
  const permalink = `${root}#${e.id}`;
  const links = e.links.map(l => `<a href="${esc(l.url)}" rel="noopener">${esc(l.label)} ↗</a> · `).join('');
  const page = e.page ? `<p class="entry__page"><a href="${root}${esc(e.page)}">${esc(e.pageLabel || 'More')} →</a></p>` : '';
  const story = e.story && e.story.length ? `<details class="notes entry__story"><summary>How it came about</summary><div>${e.story.map(t => `<p>${esc(t)}</p>`).join('')}</div></details>` : '';
  const text = norm([e.date, e.title, e.body, ...(e.story || []), e.kind, e.track, ...e.skills].join(' '));
  return `<article class="entry" id="${e.id}" data-period="${esc(e.period)}" data-kind="${esc(e.kind)}" data-track="${esc(e.track)}" data-skills="${esc(e.skills.join('|'))}" data-text="${esc(text)}">
  <div class="entry__when"><a href="${permalink}" title="Link to this entry">${esc(e.date)}</a><div class="entry__kind${e.kind === 'Merged' ? ' entry__kind--merged' : ''}">${esc(e.kind)}</div></div>
  <div class="entry__main">
    <h${level} class="entry__title">${esc(e.title)}</h${level}>
    <p>${esc(e.body)}</p>
    ${story}<p class="entry__skills">${skillLinks(e.skills, root)}</p>
    ${page}<details class="notes"><summary>Notes &amp; links</summary><div>${esc(e.evidence)}.${e.note ? ' ' + esc(e.note) : ''} ${links}<a href="${permalink}">Link to this entry</a></div></details>
  </div>
</article>`;
}

function renderChapter(c, i, D) {
  const first = D.events.find(e => e.id === c.eventIds[0]);
  const anchor = first ? '#' + periodId(first.period) : '#timeline';
  const fig = CHAPTER_FIGURES[c.id];
  return `<article class="chapter" id="${esc(c.id)}">
  <div class="chapter__when">${String(i + 1).padStart(2, '0')}<br>${esc(c.when)}</div>
  <div class="chapter__body">
    <span class="chapter__dot" aria-hidden="true"></span>
    <h3>${esc(c.title)}</h3>
    <p>${esc(c.story)}</p>
    ${fig ? `<figure class="figure"><img src="${fig.src}" alt="${esc(fig.alt)}" loading="lazy"><figcaption>${fig.caption}</figcaption></figure>` : ''}
    <p class="chapter__meta">${c.skills.map(esc).join(' · ')} &nbsp;·&nbsp; <a href="${anchor}" data-ids="${c.eventIds.join(' ')}">${c.eventIds.length} dated entries →</a></p>
  </div>
</article>`;
}

/* ---------- home ---------- */
function renderGithub(G) {
  if (!G) return '';
  let x = 0;
  const sum = G.languages.reduce((a, l) => a + l.share, 0) || 1;
  const bar = G.languages.map(l => { const w = Math.max(0.4, l.share / sum * 100); const r = `<rect x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="8" fill="${esc(l.color)}"/>`; x += w; return r; }).join('');
  return `
<section class="section" id="github" aria-labelledby="github-title">
  <div class="section__head"><div><h2 class="h2" id="github-title">On GitHub</h2>
  <p class="lede">Counted from GitHub each day. Public activity only, so work done for employers isn\u2019t in here. Last counted ${esc(G.asOf)}.</p></div>
  <a class="section__more" href="${SITE.links.github}" rel="noopener">Profile on GitHub \u2197</a></div>
  <dl class="nums">${githubRows(G).map(([n, label, note]) => `<div><dt>${esc(n)}</dt><dd>${esc(label)} <span class="gh__note">${esc(note)}</span></dd></div>`).join('')}</dl>
  <h3 class="label gh__label">Languages, by share of code in my public repositories</h3>
  <svg class="gh__bar" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">${bar}</svg>
  <ul class="gh__langs">${G.languages.map(l => `<li><svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><circle cx="5" cy="5" r="5" fill="${esc(l.color)}"/></svg>${esc(l.name)} <span class="count">${l.share}%</span></li>`).join('')}</ul>
</section>`;
}

// Bars drawn as SVG: the Content-Security-Policy allows no inline styles.
const vbar = f => { const h = Math.round(f * 100); return `<svg viewBox="0 0 10 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect x="0" y="${100 - h}" width="10" height="${h}" rx="1"/></svg>`; };
const hbar = f => `<svg class="hbar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect x="0" y="0" width="${Math.round(f * 100)}" height="6" rx="1"/></svg>`;
// Colour step for a count, same scale as the interests page: 0, 1, 2–3, 4–6, 7–11, 12+.
const step = n => n <= 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : n <= 11 ? 4 : 5;
const shortPeriod = p => p.replace('2026 · January–June', '2026 Jan–Jun').replace('2026 · July–October', '2026 Jul–Oct').replace('2026 · November–December', '2026 Nov–Dec');

// Work map: one row per workstream, one column per period; each cell counts the dated entries.
function renderWorkMap(D) {
  const cols = D.periods.filter(p => p !== 'Cross-period');
  const tracks = Array.from(new Set(D.events.map(e => e.track)));
  const count = (t, p) => D.events.filter(e => e.track === t && e.period === p).length;
  tracks.sort((a, b) => {
    const avg = t => { const es = D.events.filter(e => e.track === t && cols.includes(e.period)); return es.reduce((n, e) => n + cols.indexOf(e.period), 0) / (es.length || 1); };
    return avg(a) - avg(b);
  });
  const colTotals = cols.map(p => D.events.filter(e => e.period === p).length);
  const maxCol = Math.max(...colTotals);
  const busiest = cols[colTotals.indexOf(maxCol)];
  const head = `<span class="wm__corner">Entries per period</span>${cols.map((p, j) => `<span class="wm__colbar" title="${esc(p)}: ${colTotals[j]} entries">${vbar(colTotals[j] / maxCol)}</span>`).join('')}
  <span></span>${cols.map(p => `<span class="wm__col">${esc(shortPeriod(p))}</span>`).join('')}`;
  const rows = tracks.map(t => {
    const es = D.events.filter(e => e.track === t);
    return `<div class="wm__row" data-track="${esc(t)}"><button type="button" class="wm__label" aria-expanded="false" data-wm="${esc(t)}">${esc(t)} <span class="count">${es.length}</span></button>${cols.map(p => {
      const n = count(t, p);
      const first = D.events.find(e => e.track === t && e.period === p);
      return n ? `<a class="wm__cell b${step(n)}" href="#${first.id}" data-tip="${esc(t)}|${esc(p)} · ${n} ${n === 1 ? 'entry' : 'entries'}" aria-label="${esc(t)}, ${esc(p)}: ${n}">${n}</a>` : `<span class="wm__cell b0" aria-hidden="true"></span>`;
    }).join('')}</div>
  <div class="wm__more" data-wm-more="${esc(t)}" hidden>${es.slice(-8).reverse().map(e => `<a href="#${e.id}">${esc(e.title)}</a>`).join('')}<a class="qd" href="#timeline" data-track="${esc(t)}">All ${es.length} in the timeline \u2192</a></div>`;
  }).join('\n');
  return `
<section class="section section--first" id="map" aria-labelledby="map-title">
  <h2 class="h2" id="map-title">Twenty years of work, on one page</h2>
  <p class="lede">Each row is a kind of work and each column a period of my life, oldest on the left. A cell counts the dated entries in the timeline below. Rows are sorted by when the work started, so the oldest threads sit at the top. Pick a row to see what is in it.</p>
  <div class="bar"><p><strong>${D.events.length} dated entries</strong>, the most in ${esc(busiest)} (${maxCol})</p><div class="key" aria-hidden="true">Entries<span></span><i class="b0"></i><span>0</span><i class="b1"></i><span>1</span><i class="b2"></i><span>2</span><i class="b3"></i><span>4</span><i class="b4"></i><span>7</span><i class="b5"></i><span>12+</span></div></div>
  <div class="wm wm--c${cols.length}" role="group" aria-label="Dated entries by kind of work and period">
  ${head}
  ${rows}
  </div>
</section>`;
}

// Timeline explorer: a bar per period that narrows the list, and the skills that stood out in the chosen period.
function renderExplore(D, counts) {
  const max = Math.max(...D.periods.map(p => counts[p] || 0));
  const cloud = (es, key) => {
    const c = new Map(); es.forEach(e => e.skills.forEach(s => c.set(s, (c.get(s) || 0) + 1)));
    const top = [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 28);
    const hi = top.length ? top[0][1] : 1;
    top.sort((a, b) => a[0].localeCompare(b[0]));
    return `<p class="cloud" data-cloud="${esc(key)}"${key ? ' hidden' : ''}>${top.map(([s, n]) => `<a class="cloud__w cloud--${Math.max(1, Math.ceil(n / hi * 5))}" href="skills/${slug(s)}/" data-skill="${esc(s)}" title="${esc(s)}: ${n} ${n === 1 ? 'entry' : 'entries'}">${esc(s)}</a>`).join(' ')}</p>`;
  };
  return `<div class="pbars js-only" role="group" aria-label="Narrow the timeline to one period" hidden>${D.periods.map(p => `<button type="button" class="pbar" data-set-period="${esc(p)}" aria-pressed="false" data-tip="${esc(p)}|${counts[p]} ${counts[p] === 1 ? 'entry' : 'entries'}"><span class="pbar__bar">${vbar((counts[p] || 0) / max)}</span><span class="pbar__n">${counts[p]}</span><span class="pbar__label">${esc(shortPeriod(p))}</span></button>`).join('')}</div>
  <div class="cloudbox"><p class="label" data-cloud-label>What stood out, across everything</p>${cloud(D.events, '')}${D.periods.map(p => cloud(D.events.filter(e => e.period === p), p)).join('')}</div>`;
}

function renderEra(c, i, D, max) {
  const fig = CHAPTER_FIGURES[c.id];
  const es = c.eventIds.map(id => D.events.find(e => e.id === id)).filter(Boolean);
  return `<li class="era" id="${esc(c.id)}">
  <div class="era__when">${esc(c.when)}</div>
  <div class="era__n">${es.length}<small>entries</small>${hbar(Math.max(0.06, es.length / max))}</div>
  <div><h3>${esc(c.title)}</h3><p>${esc(c.story)}</p>
    ${fig ? `<figure class="figure"><img src="${fig.src}" alt="${esc(fig.alt)}" loading="lazy"><figcaption>${fig.caption}</figcaption></figure>` : ''}</div>
  <div class="era__side"><span class="label">Skills</span>${c.skills.map(s => `<span>${esc(s)}</span>`).join('')}<a href="#timeline" data-ids="${c.eventIds.join(' ')}">The ${es.length} entries \u2192</a></div>
</li>`;
}

// How often Adeel uses a project (his own words, 2026-12-29). "daily", "need", or { via: [project names] } for
// projects he uses every day inside another one. Projects with no usage field (demos, templates, designs) say nothing.
export function usageText(p) {
  const u = p.usage;
  if (!u) return '';
  if (u === 'need') return 'I use it when I need it.';
  if (u === 'daily') return 'I use it every day.';
  if (u.via) return 'I use it every day through ' + u.via.join(' and ') + '.';
  if (u.daily) return 'I use it every day' + (u.note ? ': ' + u.note : '') + '.';
  return '';
}
function usageLine(p) {
  const t = usageText(p);
  if (!t) return '';
  let h = esc(t);
  ((p.usage && p.usage.via) || []).forEach(n => { h = h.replace(esc(n), `<a href="#project-${slug(n)}">${esc(n)}</a>`); });
  return `<p class="card__use">${h}</p>`;
}

function projectCard(p, area, D, img, logo) {
  const href = p.page || (p.links[0] && p.links[0].url) || '';
  const first = D.events.find(e => e.id === p.eventIds[0]);
  return `<article class="card" id="project-${slug(p.name)}" data-area="${esc(area)}">
  ${img ? `<img class="card__img${/^projects\/cards\//.test(img) ? '' : ' card__img--cover'}" src="${esc(img)}" alt="" loading="lazy" width="800" height="400">` : `<div class="card__img card__img--blank card__img--area" aria-hidden="true">${areaIcon(area, 56)}</div>`}
  <div class="card__body"><span class="card__kicker">${areaIcon(area, 15)}${esc(area)}</span>
    <h3 class="card__title">${logo ? `<img class="card__logo" src="${esc(logo)}" alt="" width="32" height="32" loading="lazy">` : `<span class="card__logo card__logo--area" title="No logo of its own; this is the icon for its area">${areaIcon(area)}</span>`}${href ? `<a href="${esc(href)}"${p.page ? '' : ' rel="noopener"'}>${esc(p.name)}</a>` : `<span>${esc(p.name)}</span>`}</h3>
    <p>${esc(p.description)}</p>
    ${usageLine(p)}
    <p class="card__foot"><span class="status${/merged/i.test(p.status) ? ' status--merged' : ''}">${esc(p.status)}</span> &nbsp;<a class="qd" href="#${first ? first.id : 'timeline'}" data-ids="${p.eventIds.join(' ')}">Dated entries</a></p>
  </div>
</article>`;
}

const spark = (vals, n = 24) => { const v = vals.slice(-n); const m = Math.max(1, ...v); return `<span class="spark" aria-hidden="true"><svg viewBox="0 0 ${v.length * 10} 100" preserveAspectRatio="none" focusable="false">${v.map((x, i) => { const h = Math.max(3, Math.round(x / m * 100)); return `<rect x="${i * 10 + 1}" y="${100 - h}" width="8" height="${h}" rx="1"/>`; }).join('')}</svg></span>`; };
function graphDots() {
  // A small fixed drawing of nodes and links: decoration for the graph door only.
  const pts = [[8, 50], [22, 18], [30, 58], [44, 30], [52, 64], [62, 14], [70, 44], [84, 24], [92, 60], [38, 8]];
  const ln = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [5, 6], [4, 6], [6, 7], [7, 8], [6, 8], [1, 9], [9, 5]];
  return `<svg class="dots" viewBox="0 0 100 70" preserveAspectRatio="none" aria-hidden="true" focusable="false">${ln.map(([a, b]) => `<line x1="${pts[a][0]}" y1="${pts[a][1]}" x2="${pts[b][0]}" y2="${pts[b][1]}" stroke-width=".6"/>`).join('')}${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.6 : 2.6}"/>`).join('')}</svg>`;
}
function renderDoors({ interests: I, garden: GD, publications: P, medium: M, graphCounts }) {
  const doors = [];
  if (PAGES.graph) doors.push(`<a class="door door--key" href="graph/"><h3>${icon('graph', 28)}Explore the graph</h3>${graphDots()}<p>${graphCounts ? esc(graphCounts) + '. ' : ''}Skills, projects, writing, readings and stars, drawn as one map of how they connect.</p><span class="door__go">Open the graph \u2192</span></a>`);
  if (PAGES.garden && GD) {
    const tree = gardenTree(GD, I);
    const total = tree.reduce((n, c) => n + c.count, 0);
    doors.push(`<a class="door" href="garden/"><h3>${icon('garden', 28)}Garden</h3>${spark(tree.map(c => c.count))}<p>${num(total)} links I saved to read, in ${tree.length} topics.</p><span class="door__go">What I read \u2192</span></a>`);
  }
  if (PAGES.interests && I) doors.push(`<a class="door" href="interests/"><h3>${icon('interests', 28)}Interests</h3>${spark(I.years.map(y => y.total), 18)}<p>${num(I.total)} GitHub repositories I starred since ${I.years[0].year}, by theme and year.</p><span class="door__go">What I was curious about \u2192</span></a>`);
  if (P) doors.push(`<a class="door" href="publications/"><h3>${icon('publications', 28)}Talks and reports</h3><p>${P.items.length} public talks and reports, with the recording where there is one.</p><span class="door__go">Publications \u2192</span></a>`);
  doors.push(`<a class="door" href="cv/"><h3>${icon('cv', 28)}CV</h3><p>The full CV as a PDF, to read here or download.</p><span class="door__go">Open the CV \u2192</span></a>`);
  return `
<section class="section" id="explore" aria-labelledby="explore-title">
  <h2 class="h2" id="explore-title">Go deeper</h2>
  <p class="lede">The rest of the site, each part from its own data: what I read, what I starred, what I said in public.</p>
  <div class="doors">${doors.join('\n')}</div>
</section>`;
}

// Four stories that lead the home page, told with the scroll (site.js sets --p on each scene from 0 to 1).
// Every word comes from the site's own data: journey chapters and the Fusion timeline entry. Without JavaScript,
// or with reduced motion, they are plain sections with all their text and pictures showing.
function renderStories(D, J, PI) {
  const ch = id => J.chapters.find(c => c.id === id);
  const sentences = t => (t.match(/[^.!?]+[.!?]+(\s|$)/g) || [t]).map(x => x.trim());
  const c1 = ch('chapter-1'), c3 = ch('chapter-3');
  const fusionEvent = D.events.find(e => e.id === 'milestone-138');
  const fusion = D.projects.find(p => p.name === 'Fusion');
  if (!c1 || !c3 || !fusionEvent || !fusion) return '';
  const s3 = sentences(c3.story), archive = s3.findIndex(t => /archive/i.test(t));
  const xoho = archive > 0 ? s3.slice(0, archive) : s3, arch = archive > 0 ? s3.slice(archive) : [];
  const fig = CHAPTER_FIGURES['chapter-3'];
  const stats = [...((fusion.usage && fusion.usage.note) || '').matchAll(/([\d,]+)\s+([a-z]+)/g)].map(m => [m[1], m[2]]);
  const scene = (id, cls, kicker, title, paras, more, vis) => `<article class="sc sc--${cls}" id="${id}" data-scene aria-labelledby="${id}-h">
  <div class="sc__pin">
    <div class="sc__text"><p class="sc__kicker">${kicker}</p><h3 class="sc__h" id="${id}-h">${esc(title)}</h3>${paras.map(t => `<p>${esc(t)}</p>`).join('')}${more}</div>
    <div class="sc__vis">${vis}</div>
  </div>
</article>`;
  const chain = (items, cls = '') => `<ol class="sc__chain ${cls}" aria-label="One thing led to the next">${items.map((t, i) => `<li data-step="${i}">${esc(t)}</li>`).join('')}</ol>`;
  const xohoSteps = ['Power cuts', 'Development in the browser', 'Containers', 'A home lab: virtualisation and storage', 'Firecracker microVMs'];
  const archSteps = ['Search', 'OCR', 'Speech recognition', 'Machine learning'];
  const fusionPic = PI.Fusion ? `<img class="sc__shot" src="${esc(PI.Fusion)}" alt="Fusion, from its repository" width="800" height="400" loading="lazy" decoding="async">` : '';
  const fusionText = fusionEvent.story && fusionEvent.story.length ? [fusionEvent.story[0], fusionEvent.story[fusionEvent.story.length - 1]] : [fusionEvent.body];
  return `
<section class="stories" id="stories" aria-labelledby="stories-title">
  <h2 class="h2" id="stories-title">Four stories, oldest first</h2>
  <p class="lede">The parts that shaped the rest. Everything below them, the map, the projects and the timeline, has the detail.</p>
${scene('story-security', 'years', `${icon('interests', 16, 'nicon sc__ki')}${esc(c1.when)}`, c1.title, [c1.story], `<a class="sc__more" href="#${c1.id}">Part 1 of how it fits together \u2192</a>`,
    `<div class="yrs" aria-hidden="true"><span class="yr yr--a">Grade 8</span><span class="yr yr--b">2006</span><span class="yr__cap">First formal vulnerability assessment, still at school</span></div>`)}
${scene('story-xoho', 'chain', `${icon('projects', 16, 'nicon sc__ki')}${esc(c3.when)} \u00b7 Xoho Tech`, 'Power cuts moved our development into the browser', [xoho.join(' ')], `<a class="sc__more" href="#${c3.id}">Part 3 of how it fits together \u2192</a>`, chain(xohoSteps))}
${arch.length ? scene('story-archives', 'photo', `${icon('paper', 16, 'nicon sc__ki')}Xoho years \u00b7 archive and media work`, 'Archives led me to machine learning', [arch.join(' ')], fig ? `<p class="sc__cap">${fig.caption}</p>` : '',
    `${fig ? `<figure class="sc__photo"><img src="${fig.src}" alt="${esc(fig.alt)}" width="1200" height="800" loading="lazy" decoding="async"></figure>` : ''}${chain(archSteps, 'sc__chain--row')}`) : ''}
${scene('story-fusion', 'fusion', `${icon('garden', 16, 'nicon sc__ki')}${esc(fusionEvent.date.replace(/^\d+\s+/, ''))} \u00b7 Fusion`, fusionEvent.title, fusionText,
    `<p class="sc__links">${fusion.links[0] ? `<a href="${esc(fusion.links[0].url)}" rel="noopener">${esc(fusion.links[0].label)}</a>` : ''}<a href="#${fusionEvent.id}">How it came about \u2192</a></p>`,
    `${fusionPic}${stats.length ? `<dl class="sc__stats">${stats.map(([n, w]) => `<div><dt>${esc(w)}${w === 'hours' ? ' transcribed' : ''}</dt><dd data-count="${esc(n.replace(/,/g, ''))}">${esc(n)}</dd></div>`).join('')}</dl>` : ''}`)}
</section>`;
}

export function renderHome(data) {
  const { timeline: D, journey: J, medium: M, github: G, projectImages: PI = {}, projectLogos: PL = {}, covers = {} } = data;
  const skillMap = new Map();
  D.events.forEach(e => e.skills.forEach(s => { if (!skillMap.has(s)) skillMap.set(s, []); skillMap.get(s).push(e.id); }));
  const kinds = Array.from(new Set(D.events.map(e => e.kind))).sort();
  const counts = {}; D.events.forEach(e => { counts[e.period] = (counts[e.period] || 0) + 1; });
  const skillOpts = Array.from(skillMap.keys()).filter(k => skillMap.get(k).length >= 2).sort((a, b) => a.localeCompare(b));
  const topSkills = Array.from(skillMap.entries()).map(([n, ids]) => [n, ids.length]).filter(x => x[1] >= 3).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const moreSkills = Array.from(skillMap.entries()).map(([n, ids]) => [n, ids.length]).filter(x => x[1] < 3).sort((a, b) => a[0].localeCompare(b[0]));
  const skillLink = ([n, c], cls) => `<a class="skill ${cls || ''}" href="skills/${slug(n)}/" data-skill="${esc(n)}" data-name="${esc(n)}">${esc(n)} <span class="count">${c}</span></a>`;
  const byName = new Map(D.projects.map(p => [p.name, p]));
  const maxEra = Math.max(...J.chapters.map(c => c.eventIds.length));
  const projects = PROJECT_AREAS.flatMap(([area, names]) => names.map(n => byName.get(n)).filter(Boolean).map(p => [p, area]));
  const posts = M.posts.slice(0, 6);

  const body = `
<main id="main">
<section class="hero" aria-labelledby="name" id="top">
  <div class="hero__text">
    <p class="hero__eyebrow"><span id="name">${esc(SITE.name)}</span> \u00b7 ${esc(SITE.eyebrow)}</p>
    <h1 class="display">${esc(SITE.headline.split('. ')[0] + '.')}</h1>
    <p class="hero__lead">${esc(SITE.headline.split('. ').slice(1).join('. '))}</p>
    <p>${esc(D.intro)}</p>
    <p>${esc(SITE.intro2)}</p>
    <p>${esc(SITE.intro3)}</p>
  </div>
  <img class="hero__portrait" src="${SITE.portrait.src}" alt="${esc(SITE.portrait.alt)}" width="240" height="240">
</section>

<nav class="chips chips--nav" aria-label="On this page"><a class="chip chip--key" href="#stories">Four stories</a><a class="chip" href="#map">The map</a><a class="chip" href="#journey">How it fits together</a><a class="chip" href="#projects">Projects</a><a class="chip" href="#writing">Writing</a><a class="chip" href="#explore">Go deeper</a>${PAGES.graph ? '<a class="chip" href="graph/">Graph</a>' : ''}<a class="chip" href="#timeline">Timeline</a><a class="chip" href="#skills">Skills</a>${G ? '<a class="chip" href="#github">GitHub</a>' : ''}</nav>
${renderStories(D, J, PI)}
${renderWorkMap(D)}

<section class="section" id="journey" aria-labelledby="journey-title">
  <h2 class="h2" id="journey-title">How it fits together</h2>
  <p class="lede">${esc(J.intro)} The bar is how many dated entries each part has.</p>
  <ol class="eras">${J.chapters.map((c, i) => renderEra(c, i, D, maxEra)).join('\n')}</ol>
</section>

<section class="section" id="projects" aria-labelledby="projects-title">
  <h2 class="h2" id="projects-title">Projects</h2>
  <p class="lede">Personal projects, separate from my employer, plus one hackathon prototype. Many are experiments or still in progress. Logos and pictures come from each project\u2019s own repository: its banner where it has one, otherwise its card on GitHub.</p>
  <div class="chips js-only" role="group" aria-label="Filter projects" data-filter="projects"><button type="button" class="chip" aria-pressed="true" data-value="">Everything <span class="count">${projects.length}</span></button>${PROJECT_AREAS.map(([a, ns]) => `<button type="button" class="chip" aria-pressed="false" data-value="${esc(a)}">${areaIcon(a, 18)}${esc(a)} <span class="count">${ns.filter(n => byName.has(n)).length}</span></button>`).join('')}</div>
  <div class="cards" data-filter-list="projects">${projects.map(([p, a]) => projectCard(p, a, D, PI[p.name], PL[p.name])).join('\n')}</div>
</section>

<section class="section" id="writing" aria-labelledby="writing-title">
  <div class="section__head"><div><h2 class="h2" id="writing-title">Writing</h2>
  <p class="lede">Things I\u2019ve written, newest first. Each first appeared on Medium; readable copies live here.</p></div>
  <a class="section__more" href="blog/">All ${M.posts.length} posts \u2192</a></div>
  <div class="cards">${posts.map(p => `<article class="card">${covers[p.id] ? `<img class="card__img" src="${esc(covers[p.id])}" alt="" loading="lazy" referrerpolicy="no-referrer" data-fallback="${esc(p.title)}">` : `<div class="card__img card__img--blank card__img--post" aria-hidden="true"><span>${esc(p.title)}</span></div>`}<div class="card__body"><time class="card__kicker" datetime="${p.date}">${longDate(p.date)}</time><h3><a href="${postHref(p, '')}">${esc(p.title)}</a></h3>${p.excerpt ? `<p>${esc(p.excerpt.length > 150 ? p.excerpt.slice(0, 147).replace(/\s+\S*$/, '') + '\u2026' : p.excerpt)}</p>` : ''}</div></article>`).join('\n')}</div>
</section>
${renderDoors(data)}

<section class="section" id="timeline" aria-labelledby="timeline-title">
  <h2 class="h2" id="timeline-title">Timeline</h2>
  <p class="lede">What I worked on and when, with the skills each piece involved. Everything is readable below; with JavaScript on, you can search and filter.</p>
  <form class="toolbar js-only" data-toolbar role="search" aria-label="Search the timeline" hidden>
    <label class="field"><span class="sr-only">Search the timeline</span><input class="input" type="search" name="q" placeholder="Search a project, technology or idea" autocomplete="off"></label>
    <div class="toolbar__row">
      <label class="field"><span>Period</span><select class="select" name="period"><option value="">All periods</option>${D.periods.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('')}</select></label>
      <label class="field"><span>Type</span><select class="select" name="kind"><option value="">All types</option>${kinds.map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('')}</select></label>
      <label class="field"><span>Skill</span><select class="select" name="skill"><option value="">Any skill</option>${skillOpts.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select></label>
    </div>
    <div class="status"><span><span aria-live="polite" data-status>${D.events.length} entries · oldest first</span> <a href="#timeline" data-clear hidden>Clear filters</a></span><button type="button" class="linkbtn" data-order>Newest first ↑</button></div>
  </form>
  ${renderExplore(D, counts)}
  <p class="jump"><span>Jump to</span>${D.periods.map(p => `<a href="#${periodId(p)}">${esc(p)} <span class="count">${counts[p]}</span></a>`).join('')}</p>
  <div class="empty" data-empty hidden><p><strong>Nothing matches</strong></p><p>Try another word or clear a filter. <a href="#timeline" data-clear>Show everything</a></p></div>
  <div class="timeline__list" data-timeline>
  ${D.periods.map(p => {
    const es = D.events.filter(e => e.period === p);
    return `<section class="period" id="${periodId(p)}" aria-labelledby="${periodId(p)}-title" data-period="${esc(p)}">
    <h3 class="period__head" id="${periodId(p)}-title"><span>${esc(p)}</span><span class="period__count" data-total="${es.length}">${es.length} ${es.length === 1 ? 'entry' : 'entries'}</span></h3>
    ${es.map(e => renderEntry(e)).join('\n')}
  </section>`;
  }).join('\n')}
  </div>
</section>

<section class="section" id="skills" aria-labelledby="skills-title">
  <h2 class="h2" id="skills-title">Skills</h2>
  <p class="lede">Pick a skill to see the entries where it came up. The number is how many entries mention it; it is not a rating.</p>
  <form class="js-only skills-search" role="search" hidden><label class="field"><span class="sr-only">Search skills</span><input class="input" type="search" placeholder="Search skills and technologies" data-skill-search autocomplete="off"></label></form>
  <p class="skills-top">${topSkills.map(s => skillLink(s)).join('')}</p>
  <details class="more" data-skills-more><summary>${moreSkills.length} more, mentioned once or twice</summary><p class="skills-more">${moreSkills.map(s => skillLink(s)).join('')}</p></details>

  <h3 class="h3">Everything I've used</h3>
  <p class="lede">Self-reported. Some of these I used deeply, some briefly. Linked ones have a dated entry.</p>
  <div class="inventory">${Object.entries(D.domains).map(([name, items]) => `<div class="inventory__area"><h4>${esc(name)}</h4><p>${items.map(n => skillMap.has(n) ? `<a class="q" href="skills/${slug(n)}/" data-skill="${esc(n)}">${esc(n)}</a>` : esc(n)).join(', ')}</p></div>`).join('\n')}</div>
</section>
${renderGithub(G)}
</main>
${siteFooter(D)}`;
  return layout({ title: SITE.name + ' · ' + SITE.eyebrow, description: 'I got curious about security in grade 8. I didn’t become a security person, but it’s why I still ask early how something could break. These days I mostly build AI and platforms, a lot of it around identity and access. A dated record of what I worked on and learned, and why.', body, canonical: SITE.url, remoteImages: Object.keys(covers).length > 0 });
}


/* ---------- writing ---------- */
export function renderWritingIndex({ timeline: D, medium: M }) {
  const root = '../';
  const body = `
<main id="main">
  <h1 class="h2 page-title">Writing</h1>
  <p class="lede page-lede">Things I've written, newest first. Each first appeared on Medium; the copies here stay readable without an account. <a href="${SITE.links.medium}" rel="noopener">All posts on Medium ↗</a></p>
  ${M.posts.map(p => `<article class="post post--full"><time datetime="${p.date}">${longDate(p.date)}</time><div class="post__main">
    <h2><a class="q" href="${postHref(p, '../')}">${esc(p.title)}</a></h2>
    ${p.excerpt ? `<p class="post__excerpt">${esc(p.excerpt)}</p>` : ''}
    <p class="post__meta">${esc(p.topics.map(t => t.replace(/-/g, ' ')).join(', '))} · <a class="q" href="${esc(p.url)}" rel="noopener">On Medium ↗</a></p>
  </div></article>`).join('\n')}
  <div class="hair"></div>
</main>
${siteFooter(D, root)}`;
  return layout({ title: 'Writing · ' + SITE.name, description: 'Posts by ' + SITE.name + ' on AI, small models, agents and building software, first published on Medium.', body, root, label: '<span>Writing</span>', canonical: SITE.url + 'blog/' });
}

/* articles: { [postId]: '<p>…</p>' } — full HTML bodies imported from Medium, if you have them */
export function renderArticle(post, i, { timeline: D, medium: M, writingLinks = {}, articles = {} }) {
  const root = '../../';
  const newer = M.posts[i - 1], older = M.posts[i + 1];
  const related = (writingLinks[post.id] || [])[0];
  const bodyHtml = articles[post.id];
  const body = `
<main id="main">
<article class="article">
  <header class="article__head">
    <p class="when"><time datetime="${post.date}">${longDate(post.date)}</time></p>
    <h1>${esc(post.title)}</h1>
    <p class="origin">This post first appeared on <a href="${esc(post.url)}" rel="noopener">Medium</a>. The copy here is kept so it stays readable without an account${related ? `, and so it can be linked from the <a href="${root}#${related}">dated entry</a> it belongs to` : ''}.</p>
  </header>
  <div class="prose">${bodyHtml}</div>
  <footer class="article__foot">
    <p><a href="${esc(post.url)}" rel="noopener">Read it on Medium ↗</a>${post.topics.length ? ` · Topics: ${esc(post.topics.map(t => t.replace(/-/g, ' ')).join(', '))}.` : ''}</p>
    <nav class="pager" aria-label="Other posts">
      ${newer ? `<a href="${postHref(newer, root)}"><span class="dir">← Newer</span><span class="t">${esc(newer.title)}</span></a>` : '<span></span>'}
      ${older ? `<a href="${postHref(older, root)}"><span class="dir">Older →</span><span class="t">${esc(older.title)}</span></a>` : ''}
    </nav>
  </footer>
</article>
</main>
${siteFooter(D, root)}`;
  return layout({ title: post.title + ' · ' + SITE.name, description: post.excerpt || post.title, body, root, label: `<a class="q" href="../">Writing</a>`, canonical: post.url, ogType: 'article', remoteImages: true });
}

/* ---------- skill pages (one per skill, readable with JS off) ---------- */
function skillDescription(name, es) {
  const ys = es.flatMap(e => String(e.date || '').match(/\b(19|20)\d{2}\b/g) || []).sort();
  const span = ys.length ? (ys[0] === ys[ys.length - 1] ? ' in ' + ys[0] : ' from ' + ys[0] + ' to ' + ys[ys.length - 1]) : '';
  const t = es.slice(0, 2).map(e => e.title).join('; ');
  const d = `Where ${SITE.name} worked with ${name}: ${es.length} dated ${es.length === 1 ? 'entry' : 'entries'}${span}. ${t}.`;
  return d.length > 160 ? d.slice(0, 157).replace(/\s+\S*$/, '') + '\u2026' : d;
}

export function renderSkill(name, ids, { timeline: D }) {
  const root = '../../';
  const es = D.events.filter(e => ids.includes(e.id));
  const body = `
<main id="main">
  <p class="label label--top">Skill</p>
  <h1 class="h2 page-title page-title--tight">${esc(name)}</h1>
  <p class="lede">${es.length} ${es.length === 1 ? 'entry mentions' : 'entries mention'} it. <a href="${root}#skills">All skills →</a></p>
  <div class="timeline__list">${es.map(e => renderEntry(e, root, 2)).join('\n')}</div>
  <div class="hair"></div>
</main>
${siteFooter(D, root)}`;
  return layout({ title: name + ' · Skills · ' + SITE.name, description: skillDescription(name, es), body, root, label: `<a class="q" href="${root}#skills">Skills</a>`, canonical: SITE.url + 'skills/' + slug(name) + '/' });
}

/* ---------- publications ---------- */
const YOUTUBE_EMBED = 'https://www.youtube-nocookie.com';
const pubHref = (p, toRoot) => p.page ? `${toRoot}publications/${p.id}/` : (p.links[0] && p.links[0].url);
const pubLinks = p => p.links.map(l => `<a class="q" href="${esc(l.url)}" rel="noopener">${esc(l.label)} ↗</a>`).join(' · ');

export function renderPublications({ timeline: D, publications: P }) {
  const root = '../';
  const groups = [['Talks', 'Talk'], ['Reports', 'Report']].map(([h, t]) => [h, P.items.filter(p => p.type === t)]).filter(([, xs]) => xs.length);
  const body = `
<main id="main">
  <h1 class="h2 page-title">Publications</h1>
  <p class="lede page-lede">${esc(P.intro)} <a href="${root}blog/">Writing →</a></p>
  ${groups.map(([h, xs]) => `<section class="pubs" aria-labelledby="pubs-${slug(h)}"><h2 class="label" id="pubs-${slug(h)}">${esc(h)}</h2>
  ${xs.map(p => `<article class="post post--full" id="${esc(p.id)}"><time datetime="${p.date}">${longDate(p.date)}</time><div class="post__main">
    <h3><a class="q" href="${esc(pubHref(p, root))}"${p.page ? '' : ' rel="noopener"'}>${esc(p.title)}</a></h3>
    <p class="post__excerpt">${esc(p.summary)}</p>
    <p class="post__meta">${esc(p.venue)} · ${p.page ? `<a class="q" href="${root}publications/${p.id}/">About the talk</a> · ` : ''}${pubLinks(p)} · <a class="q" href="${root}#${p.eventId}">Timeline entry</a></p>
  </div></article>`).join('\n')}
  </section>`).join('\n')}
  <div class="hair"></div>
</main>
${siteFooter(D, root)}`;
  return layout({ title: 'Publications · ' + SITE.name, description: 'Talks ' + SITE.name + ' has given and reports he worked on, with the recording or the report where there is one.', body, root, label: '<span>Publications</span>', canonical: SITE.url + 'publications/' });
}

export function renderPublication(p, { timeline: D }) {
  const root = '../../';
  const watch = p.links[0];
  const body = `
<main id="main">
<article class="article">
  <header class="article__head">
    <p class="when"><time datetime="${p.date}">${longDate(p.date)}</time> · ${esc(p.venue)}</p>
    <h1>${esc(p.title)}</h1>
    <p class="origin">${esc(p.summary)}</p>
  </header>
  ${p.video ? `<div class="video" data-video="${esc(p.video)}" data-title="${esc(p.title)}"><a class="video__link" href="${esc(watch.url)}" rel="noopener" data-video-play><span class="video__play" aria-hidden="true">▶</span><span class="video__text">Play the recording<span class="video__note">The video loads from YouTube when you press play.</span></span></a></div>` : ''}
  <div class="prose">
    ${p.page.about.map(t => `<p>${esc(t)}</p>`).join('\n    ')}
    <h2>What it covers</h2>
    <ul>${p.page.covers.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
  </div>
  <footer class="article__foot">
    <p>${pubLinks(p)} · <a href="${root}#${p.eventId}">Timeline entry</a> · <a href="../">All publications</a></p>
  </footer>
</article>
</main>
${siteFooter(D, root)}`;
  return layout({ title: p.title + ' · ' + SITE.name, description: p.summary, body, root, label: `<a class="q" href="../">Publications</a>`, canonical: SITE.url + 'publications/' + p.id + '/', ogType: 'article', frameSrc: p.video ? YOUTUBE_EMBED : '' });
}

/* ---------- project walkthroughs ---------- */
export function renderWalkthrough(W, { timeline: D }) {
  const root = '../../';
  const n = W.chapters.length;
  const pad = i => String(i + 1).padStart(2, '0');
  const body = `
<main id="main">
<article class="article">
  <header class="article__head">
    <p class="when">${esc(W.date)} · Hackathon prototype</p>
    <h1>${esc(W.title)}</h1>
    <p class="origin">${esc(W.summary)}</p>
  </header>
  <div class="prose">${W.about.map(t => `<p>${esc(t)}</p>`).join('')}</div>
</article>
<div class="wk">
  <section class="wk-track" aria-label="Walkthrough of the screens">
    <div class="wk-stage">
      <div class="wk-hero"><h2>One screen at a time.</h2><p class="wk-sub">${n} screens, in the order a customer meets them.</p><p class="wk-hint">Scroll</p></div>
      <div class="wk-tiles" aria-hidden="true"></div>
      <div class="wk-win" aria-hidden="true"><div class="wk-bar"><i></i><i></i><i></i><span class="wk-where"></span></div><div class="wk-view"></div></div>
      <ol class="wk-copy">
${W.chapters.map((c, i) => `        <li class="wk-ch" id="${esc(c.id)}" data-where="${esc(c.where)}" data-focus="${c.focus.join(',')}"><figure><img src="${esc(c.image)}" width="1100" height="880" alt="${esc(c.alt)}" loading="${i < 2 ? 'eager' : 'lazy'}" decoding="async"></figure><div class="wk-txt"><p class="wk-n">${pad(i)}</p><h3>${esc(c.title)}</h3><p>${esc(c.text)}</p><span class="wk-where">${esc(c.where)}</span></div></li>`).join('\n')}
      </ol>
      <nav class="wk-rail" aria-label="Screens"></nav>
      <div class="wk-end"><h2>${esc(W.end)}</h2><p><a href="${root}#${esc(W.eventId)}">Timeline entry</a> · <a href="${root}#projects">All projects</a></p></div>
    </div>
  </section>
</div>
</main>
${siteFooter(D, root)}`;
  const extra = `<link rel="stylesheet" href="${root}walkthrough.css">\n<script src="${root}walkthrough.js" defer></script>\n`;
  return layout({ title: W.title + ' · ' + SITE.name, description: W.summary, body, root, label: `<a class="q" href="${root}#projects">Projects</a>`, canonical: SITE.url + 'projects/' + W.slug + '/', ogType: 'article', extra });
}

/* ---------- interests (from GitHub stars) ---------- */
const num = n => n.toLocaleString('en-AU');
// Lower-case a topic name for a sentence, but keep names like MCP, SQLite or iOS as they are.
const lower = t => /^[A-Z][a-z]/.test(t) && !/[A-Z]/.test(t.slice(1)) ? t.toLowerCase() : t;
const andList = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
export function renderInterests({ timeline: D, interests: I, interestTopics: T, interestNotes: NOTES = {}, starredTopics: ST = null }) {
  const root = '../';
  if (!T) return '';
  // A chapter can carry my own words (data/interest-notes.json), for years the stars can't explain.
  T = Object.assign({}, T, { eras: T.eras.map(e => NOTES[e.y] ? Object.assign({}, e, NOTES[e.y]) : e) });
  const em = Math.max(1, ...T.eras.map(e => e.n));
  const eras = T.eras.map(e => `<li class="ix-era">
      <div class="ix-era__y">${esc(e.y)}</div>
      <div class="ix-era__n">${num(e.n)}<i data-w="${Math.round(e.n / em * 1000) / 10}"></i></div>
      <div><h3 class="ix-era__h">${esc(e.h)}</h3><p>${esc(e.t)}</p></div>
      <div class="ix-era__r">${e.r.map(r => `<a href="https://github.com/${esc(r)}" rel="noopener">${esc(r)}</a>`).join('')}</div>
    </li>`).join('\n    ');
  const asOf = new Date(T.last + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const data = JSON.stringify({ last: T.last, fams: T.fams, cats: T.cats, days: T.days }).replace(/</g, '\\u003c');
  const body = `
<main id="main" class="ix">\n<div id="ix">
  <header class="ix-head">
    <h1 class="ix-title">${esc(T.headline)}</h1>
    <p>What I’ve been curious about, from the ${num(T.total)} GitHub repositories I’ve starred since 2010. I star things I want to read, try or come back to, so a star means I wanted a closer look, not that I use it. Each row is a topic and each column is half a year. Rows are sorted by average date, so older interests sit at the top and newer ones at the bottom.</p>
  </header>
  <noscript><p>The heatmap and calendar need JavaScript. The chapters below don’t.</p></noscript>
  <div class="ix-chips ix-js" id="ix-chips" role="group" aria-label="Filter by subject"></div>
  <div class="ix-bar ix-js"><p id="ix-sum" aria-live="polite"></p><div class="ix-key" id="ix-key"></div></div>
  <div class="ix-map ix-js" id="ix-map" role="group" aria-label="Repositories starred per topic and half-year"></div>

  <section class="ix-section" aria-labelledby="ix-eras-title">
    <h2 class="ix-h2" id="ix-eras-title">${T.eras.length} chapters</h2>
    <ol class="ix-eras">
    ${eras}
    </ol>
  </section>

${ST && ST.topics.length ? (() => {
    const groups = [...T.fams.map((f, i) => [f, ST.topics.filter(t => t[1] === i)]), ['Other', ST.topics.filter(t => t[1] < 0)]].filter(g => g[1].length);
    return `<section class="ix-section" aria-labelledby="ix-tags-title">
    <h2 class="ix-h2" id="ix-tags-title">Topics I follow</h2>
    <p>I also star GitHub topics to keep up with them: ${num(ST.topics.length)} since ${esc(ST.topics.map(t => t[2]).filter(Boolean).sort()[0]?.slice(0, 4) || '')}, newest first in each group. ${(() => { const y = {}; ST.topics.forEach(t => { if (t[2]) y[t[2].slice(0, 4)] = (y[t[2].slice(0, 4)] || 0) + 1; }); return 'By year: ' + Object.keys(y).sort().map(k => k + ' ' + y[k]).join(', ') + '.'; })()} They\u2019re grouped by where most of my starred repositories with that topic went.</p>
    ${(ST.periods || []).length ? `<ol class="ix-periods">${ST.periods.map(([m, t]) => `<li><span class="ix-periods__m">${esc(new Date(m + '-01T00:00:00Z').toLocaleDateString('en-AU', { month: 'short', year: 'numeric', timeZone: 'UTC' }))}</span><span>${esc(t)}</span></li>`).join('')}</ol>` : ''}
    <div class="ix-tags">${groups.map(([f, list]) => `<div class="ix-tags__group"><h3 class="ix-tags__h">${esc(f)} <span class="ix-tags__n">${list.length}</span></h3><p class="ix-tags__list">${list.map(([t, , m]) => `<a href="https://github.com/topics/${esc(t)}" rel="noopener"${m ? ` title="Starred ${esc(new Date(m + '-01T00:00:00Z').toLocaleDateString('en-AU', { month: 'short', year: 'numeric', timeZone: 'UTC' }))}"` : ''}>${esc(t)}</a>`).join(' ')}</p></div>`).join('')}</div>
  </section>

  `;
  })() : ''}<section class="ix-section ix-js" aria-labelledby="ix-cal-title">
    <h2 class="ix-h2" id="ix-cal-title">Day by day</h2>
    <p class="ix-dim" id="ix-cals"></p>
    <div class="ix-chips" id="ix-years" role="group" aria-label="Year"></div>
    <div class="ix-scroll" id="ix-calbox" tabindex="0" role="region" aria-label="Calendar of stars"><div class="ix-cal" id="ix-cal"></div></div>
  </section>

  <p class="ix-foot">Counts cover my public repositories still starred on ${esc(asOf)}, so anything unstarred since is missing. Topics come from each repository’s tags, name and description, so some sit in the wrong row, and ${num(T.total - T.sorted)} fit no topic and are left out of the rows. Examples are repositories with 500 or more stars. <a href="${SITE.links.github}?tab=stars" rel="noopener">All my stars on GitHub ↗</a></p>
  <div id="ix-tip" class="ix-tip" hidden></div>
</main>
<script id="data" type="application/json">${data}</script>
<script src="${root}interests.js" defer></script>
${siteFooter(D, root)}`;
  return layout({ title: 'Interests · ' + SITE.name, description: 'What ' + SITE.name + ' has been curious about since 2010, from the repositories he starred on GitHub: topics by half-year, chapters and a day-by-day calendar.', body, root, label: '<span>Interests</span>', canonical: SITE.url + 'interests/', wide: true });
}

/* ---------- garden: one Markdown file per topic in site/garden/<category>/<topic>.md ---------- */
const host = u => new URL(u).hostname.replace(/^www\./, '');
const monthLabel = m => m ? new Date(m + '-01T00:00:00Z').toLocaleDateString('en-AU', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
const EDIT = 'https://github.com/adeelahmad/adeelahmad/edit/master/site/garden/';
// Categories in the order of the interest themes, each with its own page (index.md) and sub-topics.
export function gardenTree(G, I) {
  const order = (I && I.themes) || [];
  const cats = new Map();
  for (const t of G.topics) {
    if (!cats.has(t.categorySlug)) cats.set(t.categorySlug, { slug: t.categorySlug, title: '', intro: '', file: t.categorySlug + '/index.md', links: [], topics: [] });
    const c = cats.get(t.categorySlug);
    if (!t.slug) Object.assign(c, { title: t.title, intro: t.intro, links: t.links });
    else c.topics.push(t);
  }
  const list = [...cats.values()].map(c => Object.assign(c, { title: c.title || c.slug, count: c.links.length + c.topics.reduce((n, t) => n + t.links.length, 0) })).filter(c => c.count);
  const rank = c => { const i = order.findIndex(n => slug(n) === c.slug); return i < 0 ? 99 : i; };
  list.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
  list.forEach(c => c.topics.sort((a, b) => b.links.length - a.links.length || a.title.localeCompare(b.title)));
  return list;
}
// A link card, laid out like a catalogue: a tile with the page's picture (or its site's icon) and a kind tag on top,
// then the title, a three-line excerpt, and the site and month.
const JUNK = /\b(we use cookies|this site uses cookies|enable javascript|javascript is disabled|javascript to run this app|access denied|just a moment)\b/i;
const descOf = (G, u) => { const c = G.cards[u]; return c && c.d && !JUNK.test(c.d) ? c.d : ''; };
const KIND_LABEL = { article: 'Article', video: 'Video', code: 'Code', paper: 'Paper', tool: 'Tool', podcast: 'Podcast', web: 'Web' };
function gardenItem(x, G, root, where = '') {
  const d = descOf(G, x.url), im = (G.images && G.images.links) || {}, ic = (G.images && G.images.icons) || {};
  const h = host(x.url), k = linkKind(x.url);
  const siteIcon = ic[h] ? `<img src="${root}garden/icon/${esc(ic[h])}" alt="" width="28" height="28" loading="lazy">` : icon(k, 26, 'kicon');
  const tile = im[x.url]
    ? `<span class="gc-tile gc-tile--pic"><img src="${root}garden/img/${esc(im[x.url])}" alt="" width="84" height="44" loading="lazy" decoding="async"></span>`
    : `<span class="gc-tile">${siteIcon}</span>`;
  const small = im[x.url] ? (ic[h] ? `<img class="gc-fav" src="${root}garden/icon/${esc(ic[h])}" alt="" width="14" height="14" loading="lazy">` : icon(k, 14, 'gc-fav kicon')) : '';
  return `<li class="gc-card" data-kind="${k}"><a class="gc-link" href="${esc(x.url)}" rel="noopener"><span class="gc-top">${tile}<span class="gc-tag">${KIND_LABEL[k] || 'Web'}</span></span><span class="gc-name">${esc(x.title)}</span>${d ? `<span class="gc-desc">${esc(d)}</span>` : ''}<span class="gc-meta">${small}<span>${esc(h)}${x.month ? ' · ' + esc(monthLabel(x.month)) : ''}</span></span></a>${x.note ? `<span class="gc-note">${esc(x.note)}</span>` : ''}${where}</li>`;
}
const byNewest = links => [...links].sort((a, b) => (b.month || '').localeCompare(a.month || ''));
const gardenCards = (links, G, root) => `<ul class="gc-cards">${byNewest(links).map(x => gardenItem(x, G, root)).join('')}</ul>`;
const editLink = file => `<a class="q" href="${EDIT}${esc(file)}" rel="noopener">Edit this page</a>`;
const catIcon = (slugName, size = 18) => icon(GLYPHS[slugName] ? slugName : 'garden', size, 'nicon gc-ic');

// Every garden page shares one frame: a topic list that stays in view, a banner for the chosen topic, then cards.
function gardenShell({ tree, total, root, cat = null, topic = null, banner, content, search = 'local' }) {
  const here = topic || cat, isCat = c => !!cat && c.slug === cat.slug, isTop = t => !!topic && t.slug === topic.slug;
  const side = `<details class="gc-side" open>
    <summary class="gc-pick">${here ? catIcon(cat.slug) : catIcon('garden')}<span>${esc(here ? here.title : 'All links')}</span><span class="count">${num(here ? (topic ? topic.links.length : cat.count) : total)}</span></summary>
    <nav class="gc-nav" aria-label="Garden topics"><ul>
      <li><a class="gc-cat${!cat ? ' is-on' : ''}" href="${root}garden/"${!cat ? ' aria-current="page"' : ''}>${catIcon('garden')}<span class="gc-cat__t">All links</span><span class="count">${num(total)}</span></a></li>
      ${tree.map(c => `<li><a class="gc-cat${isCat(c) ? ' is-on' : ''}" href="${root}garden/${c.slug}/"${isCat(c) && !topic ? ' aria-current="page"' : ''}>${catIcon(c.slug)}<span class="gc-cat__t">${esc(c.title)}</span><span class="count">${num(c.count)}</span></a>${isCat(c) && c.topics.length ? `<ul class="gc-subs">${c.topics.map(t => `<li><a class="gc-subt${isTop(t) ? ' is-on' : ''}" href="${root}garden/${c.slug}/${t.slug}/"${isTop(t) ? ' aria-current="page"' : ''}>${esc(t.title)}<span class="count">${t.links.length}</span></a></li>`).join('')}</ul>` : ''}</li>`).join('')}
    </ul></nav>
  </details>`;
  const tools = `<div class="gc-tools">
      <form class="gc-search" role="search" action="${root}garden/" method="get"><input id="gc-q" name="q" type="search" placeholder="Search ${search === 'all' ? num(total) + ' links' : 'this topic'}" aria-label="Search links" autocomplete="off"></form>
      <div class="gc-seg gc-jsonly" role="group" aria-label="Layout"><button type="button" data-view="grid" aria-pressed="true">${gcGlyph('grid')}Grid</button><button type="button" data-view="list" aria-pressed="false">${gcGlyph('list')}List</button></div>
      <button type="button" class="gc-wide gc-jsonly" aria-pressed="false">${gcGlyph('wide')}Wide</button>
    </div>`;
  return `
<main id="main" class="gc" data-search="${search}">
  <div class="gc-head">
    <p class="gc-title"><a href="${root}garden/">Garden</a> <span class="gc-sub">${tree.length} topics · ${num(total)} links</span></p>
    ${tools}
  </div>
  <div class="gc-body">
    ${side}
    <div class="gc-main">
      <header class="gc-banner"><span class="gc-banner__ic">${here ? catIcon(cat.slug, 26) : catIcon('garden', 26)}</span><div><h1 class="gc-banner__h">${esc(banner.title)}</h1>${banner.text ? `<p class="gc-banner__p">${banner.text}</p>` : ''}</div><span class="gc-count">${num(banner.count)} links</span></header>
      ${content}
      ${search === 'local' ? `<p class="gc-none" id="gc-none" hidden>Nothing here matches. <a id="gc-all" href="${root}garden/">Search all ${num(total)} links</a></p>` : ''}
    </div>
  </div>
</main>`;
}
// Small stroked glyphs for the layout switches, in the site's icon style.
function gcGlyph(k) {
  const d = { grid: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z', list: 'M4 6h16M4 12h16M4 18h16', wide: 'M4 12h16M7.5 8.5L4 12l3.5 3.5M16.5 8.5L20 12l-3.5 3.5' }[k];
  return `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}
const gardenFoot = (D, root) => `${kindTemplate()}\n<script src="${root}garden.js" defer></script>\n${siteFooter(D, root)}`;

// The explorer's data: every link as a row, loaded as a script on /garden/ only.
export function gardenLinksJs({ garden: G, interests: I }) {
  const tree = gardenTree(G, I), im = (G.images && G.images.links) || {}, ic = (G.images && G.images.icons) || {};
  const cats = tree.map(c => [c.title, c.slug]), hosts = [], hi = new Map(), links = [];
  tree.forEach((c, ci) => [{ slug: '', title: c.title, links: c.links }, ...c.topics].forEach(t => t.links.forEach(x => {
    const h = host(x.url); if (!hi.has(h)) { hi.set(h, hosts.length); hosts.push([h, ic[h] || '']); }
    links.push([x.title, x.url, hi.get(h), x.month || '', ci, t.slug ? t.title : '', descOf(G, x.url), im[x.url] || '', c.slug + '/' + (t.slug ? t.slug + '/' : ''), KINDS.indexOf(linkKind(x.url))]);
  })));
  return 'window.GARDEN=' + JSON.stringify({ cats, hosts, links, kinds: KINDS, labels: KINDS.map(k => KIND_LABEL[k]) }).replace(/</g, '\\u003c') + ';\n';
}

// /garden/: every link. The newest are on the page as plain cards; the explorer (search, filters, months, words) takes over with JavaScript.
export function renderGardenIndex({ timeline: D, garden: G, interests: I }) {
  const root = '../';
  const tree = gardenTree(G, I);
  const total = tree.reduce((n, c) => n + c.count, 0);
  const all = tree.flatMap(c => [{ slug: '', title: '', links: c.links, c }, ...c.topics.map(t => ({ ...t, c }))].flatMap(t => t.links.map(x => ({ x, c: t.c, t }))));
  const recent = all.filter(e => e.x.month).sort((a, b) => b.x.month.localeCompare(a.x.month)).slice(0, 60);
  const where = e => `<a class="gc-where" href="${e.c.slug}/${e.t.slug ? e.t.slug + '/' : ''}">${esc(e.c.title)}${e.t.slug ? ' / ' + esc(e.t.title) : ''}</a>`;
  const content = `
      <div class="gx gc-jsonly" id="gx">
        <div class="gx-filters">
          <select id="gx-cat" aria-label="Topic"><option value="">All topics</option></select>
          <select id="gx-host" aria-label="Site"><option value="">All sites</option></select>
          <select id="gx-sort" aria-label="Sort"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="az">Title A to Z</option></select>
          <button type="button" id="gx-clear">Clear</button>
        </div>
        <div class="gx-months" id="gx-months" role="group" aria-label="Links saved per month; click a month to narrow"></div>
        <div class="gx-axis" id="gx-axis" aria-hidden="true"></div>
        <p class="gx-count" id="gx-count" aria-live="polite"></p>
      </div>
      <h2 class="gc-h" id="gc-recent">Recently saved <span class="count">60 of ${num(total)}</span></h2>
      <ul class="gc-cards" id="gx-list">${recent.map(e => gardenItem(e.x, G, root, where(e))).join('')}</ul>
      <p class="gc-jsonly"><button type="button" class="gx-more" id="gx-more" hidden>Show more</button></p>
      <noscript><p class="gc-hint">Every link is also on its topic page, in the list on the left.</p></noscript>
      <section class="gx-words gc-jsonly" aria-labelledby="gx-words-title">
        <h2 class="gc-h" id="gx-words-title">Words that stood out</h2>
        <p class="gc-hint">Words in the titles I saved that year, more often than usual. Bigger means more links. Click a word to search for it.</p>
        <div class="ix-chips" id="gx-years" role="group" aria-label="Year"></div>
        <div class="gx-cloud" id="gx-cloud"></div>
      </section>`;
  const body = gardenShell({ tree, total, root, search: 'all', content,
    banner: { title: 'All links', count: total, text: 'What I read and keep coming back to, sorted by topic. Each topic is one plain text file; when I save something new I add a line and the site picks it up on its next build. Saving a link means I wanted to read it, not that I agree with it. Search, pick a topic or a site, or click a month to see what I saved then. The repositories I starred are on <a href="' + root + 'interests/">Interests</a>.' } });
  return layout({ title: 'Garden · ' + SITE.name, description: num(total) + ' articles, papers and tools ' + SITE.name + ' saved to read, sorted into ' + tree.length + ' topics, each with a short summary.', body: body + `\n<script src="${root}garden/links.js" defer></script>\n` + gardenFoot(D, root), root, label: '<span>Garden</span>', canonical: SITE.url + 'garden/', wide: true });
}
// The old explorer address now lands on /garden/, which does everything it did.
export function renderGardenExploreRedirect({ timeline: D }) {
  const body = `\n<main id="main"><h1 class="h2 page-title">Garden</h1><p class="lede page-lede">The explorer is now part of the <a href="../">garden</a>.</p></main>\n${siteFooter(D, '../../')}`;
  return layout({ title: 'Garden · ' + SITE.name, description: 'The garden explorer moved to /garden/.', body, root: '../../', label: '<a class="q" href="../">Garden</a>', canonical: SITE.url + 'garden/', noindex: true, extra: '<meta http-equiv="refresh" content="0; url=../">\n' });
}
export function renderGardenCategory(c, { timeline: D, garden: G, interests: I }) {
  const root = '../../';
  const tree = gardenTree(G, I), total = tree.reduce((n, x) => n + x.count, 0);
  const sections = c.topics.map(t => `<section class="gc-sec" aria-labelledby="t-${t.slug}"><h2 class="gc-h" id="t-${t.slug}"><a href="${t.slug}/">${esc(t.title)}</a> <span class="count">${t.links.length}</span></h2>${t.intro ? `<p class="gc-hint">${esc(t.intro)}</p>` : ''}${gardenCards(t.links, G, root)}</section>`);
  if (c.links.length) sections.push(`<section class="gc-sec" aria-labelledby="t-other"><h2 class="gc-h" id="t-other">${c.topics.length ? 'Other links' : 'Links'} <span class="count">${c.links.length}</span></h2>${gardenCards(c.links, G, root)}</section>`);
  const content = `${sections.join('\n')}
      <p class="more more--small"><a href="${root}interests/#heatmap">This theme in my GitHub stars</a> · ${editLink(c.file)}</p>`;
  const body = gardenShell({ tree, total, root, cat: c, content, banner: { title: c.title, count: c.count, text: c.intro ? esc(c.intro) : '' } });
  return layout({ title: c.title + ' · Garden · ' + SITE.name, description: num(c.count) + ' links on ' + lower(c.title) + ' that ' + SITE.name + ' saved to read, sorted by topic, each with a short summary.', body: body + gardenFoot(D, root), root, label: `<a class="q" href="${root}garden/">Garden</a>`, canonical: SITE.url + 'garden/' + c.slug + '/', wide: true });
}
export function renderGardenTopic(t, c, { timeline: D, garden: G, interests: I }) {
  const root = '../../../';
  const tree = gardenTree(G, I), total = tree.reduce((n, x) => n + x.count, 0);
  const content = `${gardenCards(t.links, G, root)}
      <p class="more more--small"><a href="../">All of ${esc(lower(c.title))}</a> · ${editLink(t.file)}</p>`;
  const body = gardenShell({ tree, total, root, cat: c, topic: t, content, banner: { title: t.title, count: t.links.length, text: (t.intro ? esc(t.intro) + ' ' : '') + `Part of <a href="../">${esc(lower(c.title))}</a>.` } });
  return layout({ title: t.title + ' · Garden · ' + SITE.name, description: t.links.length + ' links on ' + lower(t.title) + ' (' + lower(c.title) + ') that ' + SITE.name + ' saved to read, each with a short summary.', body: body + gardenFoot(D, root), root, label: `<a class="q" href="${root}garden/">Garden</a><span aria-hidden="true">/</span><a class="q" href="../">${esc(c.title)}</a>`, canonical: SITE.url + 'garden/' + c.slug + '/' + t.slug + '/', wide: true });
}

/* ---------- CV ---------- */
export function renderCV({ cvPdf }) {
  const root = '../';
  const body = `
<main id="main" class="cvpdf">
  <h1 class="visually-hidden">Curriculum vitae</h1>
  <p class="cvpdf__bar"><a class="cvpdf__download" href="${cvPdf}" download>Download PDF</a></p>
  <iframe class="cvpdf__frame" src="${cvPdf}#view=FitH&navpanes=0" title="${esc(SITE.name)} CV (PDF)"></iframe>
</main>`;
  return layout({ title: 'CV · ' + SITE.name, description: 'The CV of ' + SITE.name + ', staff platform engineer in Melbourne: work, education and skills, to read here or download as a PDF.', body, root, label: '<span>CV</span>', canonical: SITE.url + 'cv/', frames: true, wide: true });
}

/* ---------- everything ---------- */
/* ---------- graph: how skills, work, writing, readings and stars connect (data from scripts/graph.mjs) ---------- */
const GRAPH_TYPES = [['theme', 'Themes'], ['skill', 'Skills'], ['entry', 'Timeline'], ['project', 'Projects'], ['post', 'Writing'], ['talk', 'Talks and reports'], ['reading', 'Reading topics']];
export function renderGraph({ timeline: D, graph: g, graphViewer = false }) {
  const root = '../';
  const adj = g.nodes.map(() => []);
  g.edges.forEach(([a, b]) => { adj[a].push(b); adj[b].push(a); });
  const href = n => !n.href ? '' : /^https:\/\//.test(n.href) ? n.href : root + n.href;
  const a = n => href(n) ? `<a href="${esc(href(n))}"${/^https:/.test(n.href) ? ' rel="noopener"' : ''}>${esc(n.label)}</a>` : esc(n.label);
  const of = (i, type) => adj[i].map(j => g.nodes[j]).filter(n => n.type === type);
  const themes = g.nodes.map((n, i) => [n, i]).filter(([n]) => n.type === 'theme');
  const list = themes.map(([t, i]) => {
    const skills = of(i, 'skill').sort((x, y) => y.n - x.n || x.label.localeCompare(y.label));
    const skillIdx = new Set(adj[i].filter(j => g.nodes[j].type === 'skill'));
    const projects = [...new Set([...skillIdx].flatMap(j => adj[j]).filter(j => g.nodes[j].type === 'project'))].map(j => g.nodes[j]);
    const entries = new Set([...skillIdx].flatMap(j => adj[j]).filter(j => g.nodes[j].type === 'entry'));
    const posts = of(i, 'post'), reads = of(i, 'reading');
    const row = (label, xs) => xs.length ? `<p><span class="gx__k">${label}</span> ${xs.map(a).join(', ')}</p>` : '';
    return `<details class="gx__theme" id="list-${esc(slug(t.label))}">
  <summary><span class="gx__name">${esc(t.label)}</span> <span class="count">${skills.length} skills · ${entries.size} timeline entries · ${num(t.reads)} links read · ${num(t.stars)} stars</span></summary>
  ${row('Skills:', skills)}${row('Projects:', projects)}${row('Writing:', posts)}${row('Reading topics:', reads)}
  <p class="more more--small">${t.href ? `<a href="${esc(root + t.href)}">Everything I saved on this theme →</a>` : ''}</p>
</details>`;
  }).join('\n');
  const data = JSON.stringify({ asOf: g.asOf, nodes: g.nodes, edges: g.edges, tour: g.tour || [] }).replace(/</g, '\\u003c');
  const chips = GRAPH_TYPES.map(([k, l]) => `<label class="gx__chip gx--${k}"><input type="checkbox" value="${k}" checked> ${esc(l)} <span class="count" data-graph-n="${k}">${g.nodes.filter(n => n.type === k).length}</span></label>`).join('');
  const body = `
<main id="main">
  <h1 class="h2 page-title">Graph</h1>
  <p class="lede page-lede">How the parts of this site connect. Pick a theme, a skill or a project and the graph moves to it, showing what sits next to it: where I used it on the timeline, what I built and wrote, what I read about it and how much I starred on GitHub. Switch the view to see it as a tree or a whole map, or press Walk through to follow the journey one chapter at a time. The same connections are listed as plain text below the graph.</p>

${graphViewer ? `  <section class="kg-host js-only" aria-label="Graph explorer"><div id="kg-root"></div></section>
` : `  <section class="gx js-only" aria-label="Graph explorer" data-graph>
    <div class="gx__bar">
      <label class="field gx__find"><span class="sr-only">Find in the graph</span><input class="input" type="search" placeholder="Find a skill, project, post or topic" autocomplete="off" data-graph-find></label>
      <ul class="gx__hits" data-graph-hits hidden></ul>
      <label class="gx__ctl"><span>View</span><select data-graph-view>
        <option value="around">Around one item</option><option value="radial">Radial tree</option><option value="tree">Tree, left to right</option><option value="force">Whole map</option><option value="clusters">Clusters by theme</option>
      </select></label>
      <button type="button" class="gx__btn gx__btn--tour" data-graph-tour>Walk through</button>
    </div>
    <div class="gx__bar gx__bar--tools">
      <label class="gx__ctl gx__min"><span>At least</span><input type="range" min="1" max="12" value="1" data-graph-min><span><b data-graph-minval>1</b> links</span><output class="gx__count" data-graph-count></output></label>
      <label class="gx__ctl"><input type="checkbox" checked data-graph-labels> Labels</label>
      <span class="gx__tools">
        <button type="button" class="gx__btn" data-graph-zoom="in" aria-label="Zoom in" title="Zoom in">+</button><button type="button" class="gx__btn" data-graph-zoom="out" aria-label="Zoom out" title="Zoom out">−</button><button type="button" class="gx__btn" data-graph-zoom="reset" title="Fit to view">Fit</button><button type="button" class="gx__btn" data-graph-pause hidden>Pause</button><button type="button" class="gx__btn" data-graph-export="png">PNG</button><button type="button" class="gx__btn" data-graph-export="svg">SVG</button><button type="button" class="gx__btn" data-graph-full>Full screen</button>
      </span>
    </div>
    <fieldset class="gx__chips"><legend class="sr-only">Show these kinds of item</legend>${chips}</fieldset>
    <div class="gx__tour" data-graph-tourbox hidden aria-live="polite"></div>
    <nav class="gx__trail" aria-label="Where you have been" data-graph-trail></nav>
    <div class="gx__stage">
      <svg class="gx__svg" data-graph-svg role="group" aria-label="Graph around the selected item"></svg>
      <aside class="gx__panel" data-graph-panel aria-live="polite"></aside>
    </div>
    <div class="gx__all">
      <h2 class="h3 gx__alltitle">Everything in the graph</h2>
      <label class="field"><span class="sr-only">Filter the list</span><input class="input" type="search" placeholder="Filter by name" autocomplete="off" data-graph-filter></label>
      <ul class="gx__rows" data-graph-rows></ul>
      <p><button type="button" class="gx__btn" data-graph-more hidden>Show more</button></p>
    </div>
  </section>
`}  <script type="application/json" id="graph-data">${data}</script>

  <section class="section" id="list" aria-labelledby="list-title">
    <h2 class="h2" id="list-title">By theme, as a list</h2>
    <p class="lede">Each theme with the skills that belong to it, the projects and writing that use them, and the topics I read about. Open one to see it.</p>
    <div class="gx__list">${list}</div>
  </section>

  <p class="more more--small">Built from the timeline, the blog, the <a href="${root}garden/">garden</a> and my <a href="${root}interests/">GitHub stars</a>, and rebuilt whenever one of them changes${g.asOf ? `; stars last counted on ${esc(g.asOf)}` : ''}. A skill joins a theme by the words in its name, or else by where it is listed on the home page, so a few sit in an odd place.</p>
  <div class="hair"></div>
</main>
${siteFooter(D, root)}`;
  return layout({ title: 'Graph · ' + SITE.name, description: 'How ' + SITE.name + '\u2019s skills, work, writing, readings and GitHub stars connect.', body, root, label: '<span>Graph</span>', canonical: SITE.url + 'graph/', wide: true, wasm: graphViewer, extra: graphViewer ? `<link rel="stylesheet" href="${root}graph.css">\n<link rel="stylesheet" href="graph-viewer.css">\n<script type="module" src="graph-viewer.js"></script>\n` : `<link rel="stylesheet" href="${root}graph.css">\n<script src="${root}graph.js" defer></script>\n` });
}

// GitHub Pages serves this for any missing path, so its links start at the site root.
function renderNotFound({ timeline: D }) {
  const body = `
<main id="main">
  <h1 class="h2 page-title">Page not found</h1>
  <p class="lede">There is nothing at this address. It may have moved when the site was redone.</p>
  <p>Try the <a href="/">home page</a>, <a href="/blog/">writing</a>, the <a href="/garden/">garden</a> or the <a href="/cv/">CV</a>.</p>
  <div class="hair"></div>
</main>
${siteFooter(D, '/')}`;
  return layout({ title: 'Page not found · ' + SITE.name, description: 'This page does not exist on ' + SITE.domain + '.', body, root: '/', label: '<span>Not found</span>', noindex: true });
}

export function renderSite(data) {
  const out = {};
  PAGES.graph = !!data.graph; PAGES.interests = !!data.interests; PAGES.garden = !!(data.garden && data.garden.topics.length);
  out['index.html'] = renderHome(data);
  out['blog/index.html'] = renderWritingIndex(data);
  if (data.cvPdf) out['cv/index.html'] = renderCV(data);
  if (data.interestTopics) out['interests/index.html'] = renderInterests(data);
  if (data.graph) { out['graph/index.html'] = renderGraph(data); out['graph/index.md'] = graphMarkdown(data.graph, SITE.url || 'https://adeelahmad.net/'); }
  if (data.garden && data.garden.topics.length) {
    out['garden/index.html'] = renderGardenIndex(data);
    out['garden/explore/index.html'] = renderGardenExploreRedirect(data);
    gardenTree(data.garden, data.interests).forEach(c => {
      out[`garden/${c.slug}/index.html`] = renderGardenCategory(c, data);
      c.topics.forEach(t => { out[`garden/${c.slug}/${t.slug}/index.html`] = renderGardenTopic(t, c, data); });
    });
  }
  (data.walkthroughs || []).forEach(W => { out[`projects/${W.slug}/index.html`] = renderWalkthrough(W, data); });
  if (data.publications) {
    out['publications/index.html'] = renderPublications(data);
    data.publications.items.forEach(p => { if (p.page) out[`publications/${p.id}/index.html`] = renderPublication(p, data); });
  }
  data.medium.posts.forEach((p, i) => { if (p.local) out[`blog/${p.slug}/index.html`] = renderArticle(p, i, data); });
  const skillMap = new Map();
  data.timeline.events.forEach(e => e.skills.forEach(s => { if (!skillMap.has(s)) skillMap.set(s, []); skillMap.get(s).push(e.id); }));
  skillMap.forEach((ids, name) => { out[`skills/${slug(name)}/index.html`] = renderSkill(name, ids, data); });
  out['404.html'] = renderNotFound(data);
  return addJsonLd(out, data, SITE);
}
