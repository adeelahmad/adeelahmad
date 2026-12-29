// Garden pages: grid or list, wide or not, the topic list on phones, search, and on /garden/ the explorer
// (topic and site filters, a bar per month, every link as a card, and standout title words by year).
(() => {
const $ = i => document.getElementById(i), N = n => n.toLocaleString('en'), main = document.querySelector('.gc');
if (!main) return;
const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const a in p) e.setAttribute(a, p[a]); e.append(...k); return e; };
// GA4 events through site.js (no-op if analytics is blocked).
const T = (n, p) => { if (typeof window.trackEvent === 'function') window.trackEvent(n, Object.assign({ search_area: 'garden' }, p)); };
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

// Grid or list, and wide, remembered across pages.
const views = main.querySelectorAll('[data-view]'), wideBtn = main.querySelector('.gc-wide');
const setView = v => { main.classList.toggle('is-list', v === 'list'); views.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v))); };
const setWide = on => { document.documentElement.classList.toggle('gc-wide', on); wideBtn.setAttribute('aria-pressed', String(on)); };
setView(store.get('gc-view') || 'grid'); setWide(store.get('gc-wide') === '1');
views.forEach(b => { b.onclick = () => { setView(b.dataset.view); store.set('gc-view', b.dataset.view); T('garden_filter', { filter: 'view', link_text: b.dataset.view }); }; });
wideBtn.onclick = () => { const on = !document.documentElement.classList.contains('gc-wide'); setWide(on); store.set('gc-wide', on ? '1' : '0'); T('garden_filter', { filter: 'wide', link_text: on ? 'on' : 'off' }); };

// On a phone the topic list folds into one line that opens; on a wide screen it is always open.
const side = main.querySelector('.gc-side'), mq = matchMedia('(max-width: 900px)');
const fit = () => { side.open = !mq.matches; };
fit(); mq.addEventListener('change', fit);
side.querySelector('summary').addEventListener('click', e => { if (!mq.matches) e.preventDefault(); });

const q = $('gc-q'), words = s => s.toLowerCase().split(/\s+/).filter(Boolean);
let st; const track = () => { clearTimeout(st); st = setTimeout(() => { const v = q.value.trim(); if (v.length > 1) T('search', { search_term: v }); }, 1500); };

// Topic pages: narrow the cards on the page; Enter searches every link on /garden/.
if (main.dataset.search === 'local') {
  const cards = [...main.querySelectorAll('.gc-card')].map(c => [c, c.textContent.toLowerCase()]);
  const secs = [...main.querySelectorAll('.gc-sec')], none = $('gc-none'), all = $('gc-all'), base = all.getAttribute('href');
  q.oninput = () => {
    const w = words(q.value); let shown = 0;
    for (const [c, t] of cards) { const ok = w.every(x => t.includes(x)); c.hidden = !ok; if (ok) shown++; }
    secs.forEach(s => { s.hidden = !s.querySelector('.gc-card:not([hidden])'); });
    none.hidden = shown > 0; all.href = base + (q.value.trim() ? '?q=' + encodeURIComponent(q.value.trim()) : '');
    track();
  };
  return;
}

// /garden/: the explorer, over every link (window.GARDEN, from garden/links.js).
const D = window.GARDEN; if (!D) return;
const root = '../';
main.querySelector('.gc-search').addEventListener('submit', e => e.preventDefault());
const L = D.links.map(([title, url, h, month, cat, topic, desc, img, page, kind], i) => ({ i, title, url, host: D.hosts[h][0], icon: D.hosts[h][1], kind: D.kinds[kind] || 'web', label: D.labels[kind] || 'Web', month, cat, topic, desc, img, page, text: (title + ' ' + desc + ' ' + topic + ' ' + D.hosts[h][0]).toLowerCase() }));
const mlabel = m => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-AU', { month: 'short', year: 'numeric', timeZone: 'UTC' });
// Months from the first dated link to the last, with no gaps.
const dated = L.filter(x => x.month).map(x => x.month).sort(), months = [];
if (dated.length) { let [y, m] = dated[0].split('-').map(Number); const [ey, em] = dated[dated.length - 1].split('-').map(Number); while (y < ey || (y === ey && m <= em)) { months.push(y + '-' + String(m).padStart(2, '0')); if (++m > 12) { m = 1; y++; } } }
// Start at the first year with a real run of links, so a handful of very old ones don't squash the bars.
const counts = {}; for (const x of L) if (x.month) counts[x.month.slice(0, 4)] = (counts[x.month.slice(0, 4)] || 0) + 1;
const firstYear = Object.keys(counts).sort().find(y => counts[y] >= 20) || (months[0] || '').slice(0, 4);
const shownMonths = months.filter(m => m >= firstYear);
D.cats.forEach(([c], i) => $('gx-cat').append(el('option', { value: String(i) }, c)));
const hc = {}; L.forEach(x => { hc[x.host] = (hc[x.host] || 0) + 1; });
Object.entries(hc).sort((a, b) => b[1] - a[1]).filter(([, n]) => n >= 3).forEach(([h, n]) => $('gx-host').append(el('option', { value: h }, h + ' (' + n + ')')));
const opt = id => { const e = $(id); return e.value ? e.options[e.selectedIndex].text : 'all'; };
let month = '', shown = 60;
function filtered(skipMonth) {
  const w = words(q.value), cat = $('gx-cat').value, h = $('gx-host').value;
  return L.filter(x => (!cat || x.cat === +cat) && (!h || x.host === h) && (skipMonth || !month || x.month === month) && w.every(s => x.text.includes(s)));
}
// The site's default icon for a kind of link, cloned from the page's template (see src/icons.mjs).
const kindIcon = (k, size, cls) => { const t = $('link-kinds'), s = t && t.content.querySelector('[data-k="' + k + '"] svg'); if (!s) return ''; const c = s.cloneNode(true); c.setAttribute('width', size); c.setAttribute('height', size); c.setAttribute('class', cls); return c; };
// The same card the pages render (gardenItem in src/render.mjs).
function card(x) {
  const ico = (size, cls) => x.icon ? el('img', { class: cls, src: root + 'garden/icon/' + x.icon, alt: '', width: String(size), height: String(size), loading: 'lazy' }) : kindIcon(x.kind, size, cls + ' kicon');
  const tile = x.img ? el('span', { class: 'gc-tile gc-tile--pic' }, el('img', { src: root + 'garden/img/' + x.img, alt: '', width: '84', height: '44', loading: 'lazy', decoding: 'async' })) : el('span', { class: 'gc-tile' }, ico(28, ''));
  const meta = el('span', { class: 'gc-meta' }, ...(x.img ? [ico(14, 'gc-fav')] : []), el('span', {}, x.host + (x.month ? ' · ' + mlabel(x.month) : '')));
  const a = el('a', { class: 'gc-link', href: x.url, rel: 'noopener', 'data-track-label': x.title }, el('span', { class: 'gc-top' }, tile, el('span', { class: 'gc-tag' }, x.label)), el('span', { class: 'gc-name' }, x.title), ...(x.desc ? [el('span', { class: 'gc-desc' }, x.desc)] : []), meta);
  const where = el('a', { class: 'gc-where', href: root + 'garden/' + x.page }, D.cats[x.cat][0] + (x.topic ? ' / ' + x.topic : ''));
  return el('li', { class: 'gc-card', 'data-kind': x.kind, 'data-track-section': 'garden_explorer' }, a, where);
}
function bars() {
  const all = filtered(true), m = {}; all.forEach(x => { if (x.month) m[x.month] = (m[x.month] || 0) + 1; });
  const mx = Math.max(1, ...shownMonths.map(k => m[k] || 0));
  $('gx-months').replaceChildren(...shownMonths.map(k => {
    const n = m[k] || 0, b = el('button', { type: 'button', class: 'gx-m' + (k === month ? ' is-on' : '') + (n ? '' : ' is-empty'), title: mlabel(k) + ': ' + n + (n === 1 ? ' link' : ' links'), 'aria-pressed': String(k === month), 'aria-label': mlabel(k) + ', ' + n + ' links' });
    const i = el('i'); i.style.height = n ? Math.max(4, n / mx * 100) + '%' : '0'; b.append(i);
    b.onclick = () => { month = month === k ? '' : k; shown = 60; draw(); T('garden_filter', { filter: 'month', link_text: month || 'all' }); };
    return b;
  }));
  $('gx-axis').replaceChildren(...shownMonths.map(k => el('span', {}, k.endsWith('-01') ? k.slice(0, 4) : '')));
}
function list() {
  const r = filtered(false), s = $('gx-sort').value;
  r.sort((a, b) => s === 'az' ? a.title.localeCompare(b.title) : s === 'old' ? (a.month || '9999').localeCompare(b.month || '9999') : (b.month || '').localeCompare(a.month || ''));
  const old = L.filter(x => x.month && x.month < firstYear).length;
  $('gx-count').textContent = `Showing ${N(Math.min(shown, r.length))} of ${N(r.length)} links${r.length !== L.length ? ` (${N(L.length)} in all)` : ''}${month ? ', saved in ' + mlabel(month) : ''}.${!month && old ? ` The bars start in ${firstYear}; ${old} older links are still in the list.` : ''}`;
  $('gx-list').replaceChildren(...r.slice(0, shown).map(card));
  $('gx-more').hidden = r.length <= shown;
}
const draw = () => { bars(); list(); };
$('gc-recent').hidden = true;
$('gx-more').onclick = () => { shown += 60; list(); };
['gx-cat', 'gx-host', 'gx-sort'].forEach(id => { $(id).onchange = () => { shown = 60; draw(); T('garden_filter', { filter: id.slice(3), link_text: opt(id) }); }; });
let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { shown = 60; draw(); }, 150); track(); };
$('gx-clear').onclick = () => { T('garden_filter', { filter: 'clear' }); q.value = ''; $('gx-cat').value = ''; $('gx-host').value = ''; month = ''; shown = 60; draw(); };
const start = new URLSearchParams(location.search).get('q'); if (start) q.value = start;
// Standout words: how much more often a title word appears in one year than across all years.
const STOP = new Set('a an the and or of to in on for with by from at as is are be was were it its this that these those your you my our how what why when which who into over under vs via using use used new your guide part step best top ways way get make can will not more than most just about all one two three do does i we us so if up out no yes 2019 2020 2021 2022 2023 2024 2025 2026 medium'.split(' '));
const tok = s => s.toLowerCase().replace(/[^a-z0-9+#.-]+/g, ' ').split(' ').map(w => w.replace(/^[.-]+|[.-]+$/g, '')).filter(w => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
const per = {}, tot = {}; let all = 0;
for (const x of L) { if (!x.month) continue; const y = x.month.slice(0, 4); per[y] = per[y] || { n: 0, w: {} }; per[y].n++; all++; for (const w of new Set(tok(x.title))) { per[y].w[w] = (per[y].w[w] || 0) + 1; tot[w] = (tot[w] || 0) + 1; } }
const years = Object.keys(per).filter(y => per[y].n >= 20).sort();
let year = years[years.length - 1];
function cloud() {
  const P = per[year]; if (!P) return;
  const list = Object.entries(P.w).filter(([, n]) => n >= 3).map(([w, n]) => [w, n, (n / P.n) / (tot[w] / all)]).filter(x => x[2] >= 1.5).sort((a, b) => b[2] * Math.log(b[1] + 1) - a[2] * Math.log(a[1] + 1)).slice(0, 36);
  const mx = Math.max(1, ...list.map(x => x[1]));
  $('gx-cloud').replaceChildren(...(list.length ? list.sort((a, b) => a[0].localeCompare(b[0])).map(([w, n, r]) => {
    const b = el('button', { type: 'button', class: 'gx-w gx-w' + Math.min(5, Math.ceil(n / mx * 5)), title: `${n} links in ${year}, ${r.toFixed(1)}× usual` }, w);
    b.onclick = () => { T('garden_filter', { filter: 'word', link_text: w, section: year }); q.value = w; month = ''; shown = 60; draw(); q.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    return b;
  }) : [el('p', {}, 'Nothing stood out that year.')]));
  $('gx-years').replaceChildren(...years.map(y => { const b = el('button', { type: 'button', 'aria-pressed': String(y === year) }, y + ' (' + per[y].n + ')'); b.onclick = () => { year = y; cloud(); T('garden_filter', { filter: 'year', link_text: y }); }; return b; }));
}
draw(); cloud();
})();
