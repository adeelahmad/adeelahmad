// The graph behind /graph/: how my skills, the timeline, projects, writing, talks, readings (garden) and stars connect.
// Built at site build time from the same public data files the other pages use, so it changes whenever
// the garden, the stars, the blog or the timeline change. Nothing here reads a private export.
import { THEMES, themesOf } from './interests.mjs';
import { TREE } from './garden.mjs';

const slug = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };

// Where a skill sits when its name says nothing a theme recognises: the skill area it is listed under on the home page,
// then the workstream of the entries that mention it. Areas and workstreams without a clear theme are left out.
export const DOMAIN_THEME = {
  'Programming & software': 'Developer tools',
  'AI, agents & model research': 'Language models',
  'Data, search & caching': 'Search, notes and documents',
  'Storage & filesystems': 'Servers, storage and virtual machines',
  'Cloud & delivery': 'Cloud and infrastructure',
  'Virtualization & containers': 'Servers, storage and virtual machines',
  'Networks, Linux & identity': 'Networks and proxies',
  'Routers & firewalls': 'Networks and proxies',
  'Observability & operations': 'Cloud and infrastructure',
  'Voice & device systems': 'Speech, audio and video',
  'Security & forensics': 'Security and privacy'
};
export const TRACK_THEME = { 'AI & agents': 'Agents and coding assistants', 'Developer tools': 'Developer tools', 'Security': 'Security and privacy', 'Cloud': 'Cloud and infrastructure', 'Systems': 'Servers, storage and virtual machines', 'Research': 'Language models' };

// Themes and garden sub-topics a skill belongs to. Words in the name come first (the same word lists the stars use);
// a garden sub-topic counts only inside a theme the skill already belongs to, so "restore" never lands in "APIs".
export function placeSkill(name, { domain, tracks = [] } = {}) {
  const names = THEMES.map(t => t[0]);
  const lower = name.toLowerCase();
  let th = themesOf({ name: '', description: lower, topics: [slug(name)] }).map(i => names[i]);
  if (!th.length && domain && DOMAIN_THEME[domain]) th = [DOMAIN_THEME[domain]];
  if (!th.length) for (const [t, rules] of Object.entries(TREE)) if (rules.some(([, rx]) => rx.test(lower))) { th = [t]; break; }
  if (!th.length) { const t = tracks.map(x => TRACK_THEME[x]).find(Boolean); if (t) th = [t]; }
  const topics = [];
  for (const t of th) for (const [title, rx] of TREE[t] || []) if (rx.test(lower)) { topics.push([t, title]); break; }
  return { themes: th, topics };
}

// Returns {nodes, edges, asOf}. A node is {id, type, label, href?, sub?, text?, n?, links?}; an edge is [from, to] by index.
// Hrefs are relative to the site root, or https:// links that are already public on the site.
// A real date from a label, as YYYY, YYYY-MM or YYYY-MM-DD; anything else (like "Grade 8") stays undated.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function whenOf(text) {
  const t = String(text || '');
  let m = t.match(/\b(\d{4})-(\d{2})(?:-(\d{2}))?\b/);
  if (m) return m[3] ? `${m[1]}-${m[2]}-${m[3]}` : `${m[1]}-${m[2]}`;
  m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{4})\b/i);
  if (m) return `${m[2]}-${String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}`;
  m = t.match(/\b(19|20)\d{2}\b/);
  return m ? m[0] : '';
}
const earliest = list => list.filter(Boolean).sort()[0] || '';

export function buildGraph({ journey: J, timeline: D, medium: M, writingLinks: WL = {}, publications: P, interests: I, garden: G, gardenTree, projectsPage = '#projects' }) {
  const nodes = [], index = new Map(), edges = new Set();
  const add = (id, o) => { if (!index.has(id)) { index.set(id, nodes.length); nodes.push(Object.assign({ id }, o)); } return id; };
  const link = (a, b) => { if (a === b || !index.has(a) || !index.has(b)) return; const [x, y] = [index.get(a), index.get(b)].sort((p, q) => p - q); edges.add(x + ',' + y); };

  add('me', { type: 'me', label: D.author || 'Adeel Ahmad', href: '', text: 'Start here. Pick a theme to see the skills, timeline entries, projects, writing, readings and stars that meet there.' });

  // Themes: the same thirteen rows as the interests heatmap and the garden.
  const themeNames = (I && I.themes) || THEMES.map(t => t[0]);
  const tree = G && G.topics.length ? gardenTree(G, I) : [];
  const cats = new Map(tree.map(c => [c.slug, c]));
  themeNames.forEach((name, t) => {
    const stars = I ? I.years.reduce((n, y) => n + (y.themes[t] || 0), 0) : 0;
    const c = cats.get(slug(name));
    add('theme:' + slug(name), { type: 'theme', label: name, href: c ? 'garden/' + c.slug + '/' : (I ? 'interests/' : ''),
      stars, reads: c ? c.count : 0, when: I ? String((I.years.find(y => y.themes[t]) || {}).year || '') : '', years: I ? I.years.map(y => [y.year, y.themes[t] || 0]).filter(x => x[1]) : [] });
    link('me', 'theme:' + slug(name));
  });

  // Readings: each garden sub-topic, with its newest few links. The theme's own page is the theme node.
  for (const c of tree) {
    const th = 'theme:' + c.slug;
    for (const t of c.topics) {
      const recent = t.links.filter(x => x.month).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 5).map(x => ({ title: clip(x.title, 90), url: x.url, month: x.month }));
      add('topic:' + c.slug + '/' + t.slug, { type: 'reading', label: t.title, when: earliest(t.links.map(x => x.month)), href: 'garden/' + c.slug + '/' + t.slug + '/', n: t.links.length, links: recent, theme: c.title });
      link(th, 'topic:' + c.slug + '/' + t.slug);
    }
  }
  const topicId = (theme, title) => 'topic:' + slug(theme) + '/' + slug(title);

  // Skills, from timeline entries and projects.
  const domainOf = new Map();
  for (const [d, list] of Object.entries(D.domains || {})) for (const s of list) if (!domainOf.has(s)) domainOf.set(s, d);
  const tracksOf = new Map();
  const skillCount = new Map();
  const bump = s => skillCount.set(s, (skillCount.get(s) || 0) + 1);
  D.events.forEach(e => e.skills.forEach(s => { bump(s); if (!tracksOf.has(s)) tracksOf.set(s, []); tracksOf.get(s).push(e.track); }));
  D.projects.forEach(p => (p.skills || []).forEach(bump));
  for (const [s, n] of skillCount) {
    const id = add('skill:' + slug(s), { type: 'skill', label: s, href: D.events.some(e => e.skills.includes(s)) ? 'skills/' + slug(s) + '/' : '', n, area: domainOf.get(s) || '' });
    const { themes, topics } = placeSkill(s, { domain: domainOf.get(s), tracks: tracksOf.get(s) || [] });
    themes.forEach(t => link(id, 'theme:' + slug(t)));
    topics.forEach(([t, title]) => link(id, topicId(t, title)));
  }

  // Timeline entries: what I did, linked to the skills it used.
  for (const e of D.events) {
    add('entry:' + e.id, { type: 'entry', label: e.title, sub: e.date + ' · ' + e.kind, when: whenOf(e.date), href: e.page || '#' + e.id, text: clip(e.body, 260) });
    e.skills.forEach(s => link('entry:' + e.id, 'skill:' + slug(s)));
  }

  // Projects, linked to their skills and the entries that describe them.
  add('hub:projects', { type: 'hub', label: 'Projects', href: projectsPage, text: 'Personal projects and one hackathon prototype.' });
  link('me', 'hub:projects');
  for (const p of D.projects) {
    const id = add('project:' + slug(p.name), { type: 'project', label: p.name, sub: p.status, href: p.page || (p.links[0] && p.links[0].url) || projectsPage, text: clip(p.description, 260) });
    link('hub:projects', id);
    (p.skills || []).forEach(s => link(id, 'skill:' + slug(s)));
    p.eventIds.forEach(x => link(id, 'entry:' + x));
  }

  // Writing: each post joins its themes (from its Medium tags and title), skills named in its tags, and the entries it is about.
  add('hub:writing', { type: 'hub', label: 'Writing', href: 'blog/', text: 'Posts from my blog on Medium.' });
  link('me', 'hub:writing');
  const skillBySlug = new Map([...skillCount.keys()].map(s => [slug(s), s]));
  for (const p of M.posts) {
    const id = add('post:' + p.id, { type: 'post', label: p.title, sub: p.date, when: whenOf(p.date), href: p.local ? p.local.replace(/^\//, '') : p.url, text: clip(p.excerpt, 260) });
    link('hub:writing', id);
    themesOf({ name: '', description: p.title.toLowerCase(), topics: p.topics || [] }).forEach(i => link(id, 'theme:' + slug(themeNames[i] || THEMES[i][0])));
    (p.topics || []).forEach(t => { if (skillBySlug.has(t)) link(id, 'skill:' + t); });
    (WL[p.id] || p.eventIds || []).forEach(x => link(id, 'entry:' + x));
  }

  // Talks and reports, through the entry each one belongs to.
  if (P && P.items.length) {
    add('hub:publications', { type: 'hub', label: 'Talks and reports', href: 'publications/', text: 'Talks I gave and reports I worked on.' });
    link('me', 'hub:publications');
    for (const p of P.items) {
      const id = add('pub:' + p.id, { type: 'talk', label: p.title, sub: p.date + ' · ' + p.venue, when: whenOf(p.date), href: p.page ? 'publications/' + p.id + '/' : p.links[0].url, text: clip(p.summary, 260) });
      link('hub:publications', id);
      link(id, 'entry:' + p.eventId);
    }
  }

  // Skills and projects take the date of the earliest timeline entry they link to, so they appear when first used.
  const entryWhen = new Map(D.events.map(e => ['entry:' + e.id, whenOf(e.date)]));
  const pairs = [...edges].map(x => x.split(',').map(Number));
  for (const n of nodes) if ((n.type === 'skill' || n.type === 'project') && !n.when) {
    const i = index.get(n.id);
    n.when = earliest(pairs.filter(([a, b]) => a === i || b === i).map(([a, b]) => entryWhen.get(nodes[a === i ? b : a].id)));
  }
  const list = [...edges].map(s => s.split(',').map(Number));
  // "Walk through": one stop per chapter of the journey, at the chapter's best connected entry.
  const deg = nodes.map(() => 0); list.forEach(([a, b]) => { deg[a]++; deg[b]++; });
  const tour = (J && J.chapters || []).map(c => {
    const ids = c.eventIds.map(x => 'entry:' + x).filter(x => index.has(x));
    if (!ids.length) return null;
    const best = ids.reduce((a, b) => deg[index.get(b)] > deg[index.get(a)] ? b : a);
    return { when: c.when, title: c.title, text: clip(c.story, 320), node: best };
  }).filter(Boolean);
  return { asOf: (I && I.asOf) || D.asOf || '', nodes, edges: list, tour };
}

// Neighbours of a node, by type, for the page that works without JavaScript.
export function neighbours(g, id) {
  const i = g.nodes.findIndex(n => n.id === id);
  const out = [];
  for (const [a, b] of g.edges) { if (a === i) out.push(g.nodes[b]); else if (b === i) out.push(g.nodes[a]); }
  return out;
}

// The graph as Markdown, for language models and anyone who reads text: Adeel first, then each kind of node with its
// date, its link and what it connects to. Same public data as the page.
export function graphMarkdown(g, site = 'https://adeelahmad.net/') {
  const url = h => (!h ? '' : /^https?:/.test(h) ? h : site + h.replace(/^\//, ''));
  const adj = g.nodes.map(() => []);
  for (const [a, b] of g.edges) { adj[a].push(b); adj[b].push(a); }
  const at = new Map(g.nodes.map((n, i) => [n.id, i]));
  const name = n => (n.href ? `[${n.label}](${url(n.href)})` : n.label);
  const when = n => n.when || 'undated';
  const near = (n, type) => adj[at.get(n.id)].map(i => g.nodes[i]).filter(m => m.type === type).map(m => m.label);
  const list = (label, xs, max = 12) => (xs.length ? ` ${label}: ${xs.slice(0, max).join(', ')}${xs.length > max ? `, and ${xs.length - max} more` : ''}.` : '');
  const of = type => g.nodes.filter(n => n.type === type).sort((a, b) => (a.when || '9999').localeCompare(b.when || '9999') || a.label.localeCompare(b.label));
  const me = g.nodes[at.get('me')];
  const out = [
    '# How my skills, work, writing and readings connect',
    '',
    `The graph explorer at ${site}graph/ as text${g.asOf ? `, as of ${g.asOf}` : ''}. Everything links back to me, ${me.label}.`,
    'Each line gives a date (the first year it shows up, or "undated"), a link where there is one, and what it connects to.',
    '',
    `## ${me.label}`,
    '',
    `I'm at the centre. ${near(me, 'theme').length} themes come out from me, and the sections ${near(me, 'hub').join(', ')}.`,
    'Skills join themes and the timeline entries where I used them; projects, posts and talks join their skills and entries; readings sit under their theme.',
  ];
  const section = (title, type, line) => {
    const xs = of(type);
    if (!xs.length) return;
    out.push('', `## ${title} (${xs.length})`, '');
    for (const n of xs) out.push(`- ${name(n)} (${when(n)}).${line(n)}`);
  };
  section('Themes', 'theme', n => `${n.stars ? ` ${n.stars} starred repositories.` : ''}${list('Readings', near(n, 'reading'))}${list('Skills', near(n, 'skill'))}`);
  section('Skills', 'skill', n => `${list('Themes', near(n, 'theme'))}${list('Used in', near(n, 'entry'), 6)}${list('Projects', near(n, 'project'), 6)}`);
  section('Projects', 'project', n => `${n.sub ? ` ${n.sub}.` : ''}${n.text ? ` ${n.text}` : ''}${list('Skills', near(n, 'skill'))}`);
  section('Timeline', 'entry', n => `${n.sub ? ` ${n.sub}.` : ''}${list('Skills', near(n, 'skill'))}`);
  section('Writing', 'post', n => `${list('Themes', near(n, 'theme'))}${list('About', near(n, 'entry'), 6)}`);
  section('Talks and reports', 'talk', n => `${n.sub ? ` ${n.sub}.` : ''}${list('About', near(n, 'entry'), 6)}`);
  section('Readings', 'reading', n => ` ${n.n || 0} links under ${n.theme}.${list('Newest', (n.links || []).map(x => `[${x.title}](${x.url})`), 3)}${list('Skills', near(n, 'skill'))}`);
  return out.join('\n') + '\n';
}
