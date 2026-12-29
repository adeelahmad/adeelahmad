// Interests page: topic-by-half-year heatmap, chapters and a day-by-day calendar, drawn from the JSON in #data.
(() => {
const D = JSON.parse(document.getElementById('data').textContent), $ = i => document.getElementById(i), N = n => n.toLocaleString('en');
const el = (t, p = {}, ...k) => { const e = document.createElement(t); for (const a in p) e.setAttribute(a, p[a]); e.append(...k); return e; };
const day = o => new Date(Date.UTC(2010, 0, 1 + o)), fmt = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const recs = [];
for (let i = 0; i < D.days.length; i += 3) { const d = day(D.days[i]); recs.push({ o: D.days[i], c: D.days[i + 1], n: D.days[i + 2], y: d.getUTCFullYear(), h: (d.getUTCFullYear() - 2010) * 2 + (d.getUTCMonth() > 5 ? 1 : 0) }); }
const lastYear = Math.max(...recs.map(r => r.y)), H = (lastYear - 2010 + 1) * 2;
const hname = h => (h % 2 ? 'July to December ' : 'January to June ') + (2010 + (h >> 1));
const bin = n => n < 1 ? 0 : n < 3 ? 1 : n < 8 ? 2 : n < 20 ? 3 : n < 45 ? 4 : 5;
const grid = D.cats.map(() => Array(H).fill(0)); for (const r of recs) grid[r.c][r.h] += r.n;
const sum = a => a.reduce((x, y) => x + y, 0), link = r => el('a', { href: 'https://github.com/' + r, rel: 'noopener' }, r);
let fam = -1, cat = -1, year = lastYear;
const on = c => cat >= 0 ? c === cat : fam < 0 || D.cats[c].f === fam, repos = n => N(n) + (n === 1 ? ' repo' : ' repos');
const root = $('ix'); root.style.setProperty('--cols', H);
$('ix-key').append(el('span', {}, 'Repos starred'), ...['0', '1', '3', '8', '20', '45+'].flatMap((t, i) => [el('i', { class: 'ix-b' + i }), el('span', {}, t)]));
const chip = (t, p, f) => { const b = el('button', { type: 'button', 'aria-pressed': String(p) }, t); b.onclick = f; return b; };
function chips() { $('ix-chips').replaceChildren(...['Everything', ...D.fams].map((t, i) => chip(t, cat < 0 && fam === i - 1, () => { fam = i - 1; cat = -1; draw(); $('ix-chips').children[i].focus(); }))); }
function map() {
  const tot = Array(H).fill(0); grid.forEach((g, c) => { if (on(c)) g.forEach((n, h) => tot[h] += n); });
  const mx = Math.max(1, ...tot), pk = tot.indexOf(mx), all = sum(tot);
  const name = cat >= 0 ? D.cats[cat].n : fam >= 0 ? D.fams[fam] : 'Everything';
  $('ix-sum').replaceChildren(el('strong', {}, name + ': ' + repos(all)), all ? `, busiest in ${hname(pk)} (${N(mx)})` : '');
  const rows = [];
  rows.push(el('div', { class: 'ix-row ix-row--total' }, el('span', { class: 'ix-name' }, 'Total'), ...tot.map((n, h) => { const i = el('i'); i.style.height = n ? Math.max(2, n / mx * 100) + '%' : '0'; const c = el('span', { class: 'ix-tbar', 'data-t': repos(n) + '|' + name + ', ' + hname(h) }, i); return c; })));
  const narrow = innerWidth < 760, mid = innerWidth < 1000;
  rows.push(el('div', { class: 'ix-row ix-row--years', 'aria-hidden': 'true' }, el('span'), ...Array.from({ length: H / 2 }, (_, i) => el('span', { class: 'ix-year' }, narrow ? (i % 4 ? '' : String(2010 + i)) : mid && i % 2 ? '' : String(2010 + i)))));
  D.cats.forEach((k, c) => {
    const b = el('button', { type: 'button', title: k.n, 'aria-expanded': String(c === cat) }, k.n);
    b.onclick = () => { cat = cat === c ? -1 : c; fam = -1; draw(); root.querySelectorAll('.ix-name button')[c].focus({ preventScroll: true }); };
    rows.push(el('div', { class: 'ix-row' + (on(c) ? '' : ' ix-off') }, el('span', { class: 'ix-name' }, b), ...grid[c].map((n, h) => el('span', { class: 'ix-cell ix-b' + bin(n), 'data-t': repos(n) + '|' + k.n + ', ' + hname(h) }))));
    if (c === cat) rows.push(el('div', { class: 'ix-more' }, k.r.length ? 'Some of them: ' : 'No widely used examples in this row.', ...k.r.map(link)));
  });
  $('ix-map').replaceChildren(...rows);
}
function cal() {
  const m = {}; let t = 0, best = [0, 0];
  for (const r of recs) if (r.y === year && on(r.c)) { m[r.o] = (m[r.o] || 0) + r.n; t += r.n; }
  for (const o in m) if (m[o] > best[1]) best = [+o, m[o]];
  const act = Object.keys(m).length, name = cat >= 0 ? D.cats[cat].n : fam >= 0 ? D.fams[fam] : '';
  $('ix-cals').textContent = t ? `${name ? name + ' in ' + year : year}: ${repos(t)} on ${act} ${act === 1 ? 'day' : 'days'}. The busiest was ${fmt(day(best[0]))}, with ${best[1]}.` : `No ${name ? name + ' ' : ''}stars in ${year}.`;
  const s = Math.round((Date.UTC(year, 0, 1) - Date.UTC(2010, 0, 1)) / 864e5), e = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(2010, 0, 1)) / 864e5), lead = (day(s).getUTCDay() + 6) % 7;
  const out = ['', 'Mon', '', 'Wed', '', 'Fri', '', ''].map(x => el('span', {}, x));
  for (let o = s - lead; o < e; o++) {
    if (!((o - s + lead) % 7)) { let x = ''; for (let q = o; q < o + 7; q++) if (q >= s && q < e && day(q).getUTCDate() === 1) x = day(q).toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }); out.push(el('span', { class: 'ix-month' }, x)); }
    if (o < s) out.push(el('span')); else { const n = m[o] || 0; out.push(el('b', { class: 'ix-b' + bin(n), 'data-t': repos(n) + '|' + fmt(day(o)) })); }
  }
  $('ix-cal').replaceChildren(...out);
  const ys = [...new Set(recs.map(r => r.y))].sort((a, b) => a - b);
  $('ix-years').replaceChildren(...ys.map((y, i) => chip(String(y), y === year, () => { year = y; cal(); $('ix-years').children[i].focus(); })));
}
const draw = () => { chips(); map(); cal(); };
const tip = $('ix-tip'), show = e => {
  const c = e.target.closest && e.target.closest('[data-t]'); if (!c) { tip.hidden = true; return; }
  const [a, b] = c.dataset.t.split('|'); tip.replaceChildren(el('strong', {}, a), b); tip.hidden = false;
  const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8), y = e.clientY + 18 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 12 : e.clientY + 18;
  tip.style.left = Math.max(8, x) + 'px'; tip.style.top = y + 'px';
};
addEventListener('pointermove', show); addEventListener('pointerdown', show); addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
let w = innerWidth; addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; map(); } });
document.querySelectorAll('.ix-era i[data-w]').forEach(i => { i.style.width = i.dataset.w + '%'; });
draw(); $('ix-calbox').scrollLeft = 1e5;
})();
