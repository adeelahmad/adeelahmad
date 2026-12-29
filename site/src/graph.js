/* adeelahmad.net graph explorer. The page lists every connection as text without this file;
   this draws the neighbourhood of one item at a time and lets you walk from one item to the next. */
(function () {
  'use strict';
  var box = document.querySelector('[data-graph]');
  var raw = document.getElementById('graph-data');
  if (!box || !raw) return;
  var G = JSON.parse(raw.textContent);
  var N = G.nodes, adj = N.map(function () { return []; });
  G.edges.forEach(function (e) { adj[e[0]].push(e[1]); adj[e[1]].push(e[0]); });
  var byId = {}; N.forEach(function (n, i) { byId[n.id] = i; });
  var ROOT = '../';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var ORDER = ['me', 'hub', 'theme', 'reading', 'skill', 'project', 'post', 'talk', 'entry'];
  var NAMES = { me: 'Start', hub: 'Section', theme: 'Theme', reading: 'Reading topic', skill: 'Skill', project: 'Project', post: 'Writing', talk: 'Talk or report', entry: 'Timeline entry' };
  var PLURAL = { hub: 'Sections', theme: 'Themes', reading: 'Reading topics', skill: 'Skills', project: 'Projects', post: 'Writing', talk: 'Talks and reports', entry: 'Timeline' };
  var OPEN = { me: 'Home page', hub: 'See them all', theme: 'What I saved on this theme', reading: 'All links on this topic', skill: 'Timeline entries that mention it', project: 'Project page', post: 'Read the post', talk: 'Open', entry: 'On the timeline' };
  var svg = box.querySelector('[data-graph-svg]');
  var panel = box.querySelector('[data-graph-panel]');
  var trailEl = box.querySelector('[data-graph-trail]');
  var find = box.querySelector('[data-graph-find]');
  var hits = box.querySelector('[data-graph-hits]');
  var hidden = {};
  var trail = [];
  var current = -1;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function href(n) { if (!n.href) return ''; if (/^https:\/\//.test(n.href)) return n.href; return ROOT + n.href; }
  function num(n) { return Number(n).toLocaleString('en-AU'); }
  function short(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function rank(t) { var i = ORDER.indexOf(t); return i < 0 ? 99 : i; }
  function el(name, attrs) { var e = document.createElementNS(SVGNS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }

  // Neighbours worth drawing: shown types only, grouped by type, best connected first.
  function around(i) {
    return adj[i].filter(function (j) { return !hidden[N[j].type]; }).sort(function (a, b) {
      return rank(N[a].type) - rank(N[b].type) || adj[b].length - adj[a].length || N[a].label.localeCompare(N[b].label);
    });
  }
  // Keep each type's share of the ring when there are too many to draw.
  function pick(list, MAX) {
    if (list.length <= MAX) return list;
    var groups = {}, keys = [];
    list.forEach(function (j) { var t = N[j].type; if (!groups[t]) { groups[t] = []; keys.push(t); } groups[t].push(j); });
    var out = [];
    keys.forEach(function (t) { out = out.concat(groups[t].slice(0, Math.max(2, Math.round(MAX * groups[t].length / list.length)))); });
    return out.slice(0, MAX + keys.length);
  }

  function draw(i) {
    var phone = svg.clientWidth < 640;
    // Phones get a tall ellipse so labels on the left and right still fit the width.
    var W = phone ? 420 : 1000, H = phone ? 560 : 640;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var all = around(i).filter(function (j) { return N[j].type !== 'me'; }), ring = pick(all, phone ? 20 : 30);
    var cx = W / 2, cy = H / 2, pos = {};
    pos[i] = [cx, cy];
    var levels = ring.length > 22 ? [0.27, 0.36, 0.45] : ring.length > 12 ? [0.3, 0.43] : [0.38];
    var rx = phone ? 0.5 : 0.86;
    ring.forEach(function (j, k) {
      var a = -Math.PI / 2 + 2 * Math.PI * k / ring.length;
      var r = levels[k % levels.length];
      pos[j] = [cx + Math.cos(a) * r * W * rx, cy + Math.sin(a) * r * H];
    });
    var inRing = {}; ring.forEach(function (j) { inRing[j] = 1; });
    var lines = el('g', { 'class': 'gx__edges' });
    // Links between the neighbours themselves: this is where the connections show.
    ring.forEach(function (a) { adj[a].forEach(function (b) { if (b > a && inRing[b]) lines.appendChild(el('line', { x1: pos[a][0], y1: pos[a][1], x2: pos[b][0], y2: pos[b][1], 'class': 'gx__edge gx__edge--side', 'data-a': a, 'data-b': b })); }); });
    ring.forEach(function (j) { lines.appendChild(el('line', { x1: cx, y1: cy, x2: pos[j][0], y2: pos[j][1], 'class': 'gx__edge', 'data-a': i, 'data-b': j })); });
    svg.appendChild(lines);
    var dots = el('g', { 'class': 'gx__nodes' });
    [i].concat(ring).forEach(function (j) {
      var n = N[j], p = pos[j], centre = j === i;
      var g = el('g', { 'class': 'gx__node gx--' + n.type + (centre ? ' is-centre' : ''), transform: 'translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ')', tabindex: centre ? '-1' : '0', role: 'button', 'aria-label': NAMES[n.type] + ': ' + n.label + ', ' + adj[j].length + ' connections', 'data-i': j });
      var r = centre ? 16 : Math.min(12, 5 + Math.sqrt(adj[j].length));
      g.appendChild(el('circle', { r: r }));
      var left = p[0] < cx - 4, right = p[0] > cx + 4;
      var t = el('text', { x: centre ? 0 : left ? -r - 5 : right ? r + 5 : 0, y: centre ? -24 : (!left && !right ? (p[1] < cy ? -r - 6 : r + 14) : 4), 'text-anchor': centre || (!left && !right) ? 'middle' : left ? 'end' : 'start' });
      t.textContent = short(n.label, centre ? (phone ? 30 : 44) : phone ? 16 : 24);
      g.appendChild(t);
      var tip = el('title', {}); tip.textContent = n.label; g.appendChild(tip);
      dots.appendChild(g);
    });
    svg.appendChild(dots);
    svg.setAttribute('aria-label', N[i].label + ' and ' + ring.length + ' of its ' + all.length + ' connections' + (ring.length < all.length ? '; the panel lists them all' : ''));
  }

  function bars(years) {
    if (!years || !years.length) return '';
    var max = Math.max.apply(null, years.map(function (y) { return y[1]; }));
    return '<div class="gx__bars" aria-hidden="true">' + years.map(function (y) { return '<span title="' + y[0] + ': ' + y[1] + '" data-h="' + Math.max(4, Math.round(y[1] / max * 100)) + '"></span>'; }).join('') + '</div><p class="gx__barlabel" aria-hidden="true"><span>' + years[0][0] + '</span><span>' + years[years.length - 1][0] + '</span></p>';
  }

  function info(i) {
    var n = N[i], h = href(n), out = '<p class="label">' + esc(NAMES[n.type]) + '</p><h2 class="gx__title">' + esc(n.label) + '</h2>';
    if (n.sub) out += '<p class="gx__sub">' + esc(n.sub) + '</p>';
    if (n.text) out += '<p>' + esc(n.text) + '</p>';
    if (n.type === 'theme') out += '<p>' + num(n.stars) + ' repositories starred and ' + num(n.reads) + ' links saved on this theme.</p>' + bars(n.years);
    if (n.type === 'reading') out += '<p>' + num(n.n) + ' links saved' + (n.links && n.links.length ? '. The newest:' : '.') + '</p>' + (n.links && n.links.length ? '<ul class="gx__reads">' + n.links.map(function (x) { return '<li><a href="' + esc(x.url) + '" rel="noopener">' + esc(x.title) + '</a></li>'; }).join('') + '</ul>' : '');
    if (n.type === 'skill') out += '<p>Mentioned ' + n.n + (n.n === 1 ? ' time' : ' times') + ' on the timeline and in projects' + (n.area ? ', listed under ' + esc(n.area) : '') + '.</p>';
    if (h) out += '<p><a class="gx__open" href="' + esc(h) + '"' + (/^https:/.test(h) ? ' rel="noopener"' : '') + '>' + (OPEN[n.type] || 'Open') + (/^https:/.test(h) ? ' ↗' : ' →') + '</a></p>';
    var groups = {}, keys = [];
    adj[i].slice().sort(function (a, b) { return adj[b].length - adj[a].length || N[a].label.localeCompare(N[b].label); }).forEach(function (j) { var t = N[j].type; if (t === 'me') return; if (!groups[t]) { groups[t] = []; keys.push(t); } groups[t].push(j); });
    keys.sort(function (a, b) { return rank(a) - rank(b); });
    out += keys.map(function (t) {
      return '<details class="gx__group"' + (keys.length < 4 || groups[t].length < 9 ? ' open' : '') + '><summary>' + esc(PLURAL[t] || t) + ' <span class="count">' + groups[t].length + '</span></summary><ul>' + groups[t].map(function (j) { return '<li><button type="button" class="gx__go gx--' + N[j].type + '" data-go="' + j + '">' + esc(N[j].label) + '</button></li>'; }).join('') + '</ul></details>';
    }).join('');
    panel.innerHTML = out;
    // Heights are set here, not in markup, because the page's CSP allows no inline styles.
    panel.querySelectorAll('[data-h]').forEach(function (b) { b.style.height = b.getAttribute('data-h') + '%'; });
  }

  function showTrail() {
    trailEl.innerHTML = trail.map(function (j, k) { return (k ? '<span aria-hidden="true">›</span>' : '') + (j === current ? '<span aria-current="true">' + esc(short(N[j].label, 30)) + '</span>' : '<button type="button" data-go="' + j + '">' + esc(short(N[j].label, 30)) + '</button>'); }).join('');
  }

  function go(i, push) {
    if (i == null || !N[i]) i = byId.me;
    current = i;
    var at = trail.indexOf(i);
    if (at >= 0) trail = trail.slice(0, at + 1); else { trail.push(i); if (trail.length > 7) trail = trail.slice(-7); }
    draw(i); info(i); showTrail();
    var hash = i === byId.me ? '' : '#' + encodeURIComponent(N[i].id).replace(/%3A/g, ':').replace(/%2F/g, '/');
    if (push && location.hash !== hash) history.pushState(null, '', hash || location.pathname);
  }
  function fromHash() { var id = decodeURIComponent(location.hash.slice(1)); return byId[id] != null ? byId[id] : byId.me; }

  svg.addEventListener('click', function (e) { var g = e.target.closest('[data-i]'); if (g) go(+g.getAttribute('data-i'), true); });
  svg.addEventListener('keydown', function (e) { if (e.key !== 'Enter' && e.key !== ' ') return; var g = e.target.closest('[data-i]'); if (g) { e.preventDefault(); go(+g.getAttribute('data-i'), true); } });
  // Hovering a node lights up its own links.
  function light(j) { svg.querySelectorAll('.gx__edge').forEach(function (l) { l.classList.toggle('is-lit', j != null && (l.getAttribute('data-a') == j || l.getAttribute('data-b') == j)); }); }
  svg.addEventListener('mouseover', function (e) { var g = e.target.closest('[data-i]'); light(g ? g.getAttribute('data-i') : null); });
  svg.addEventListener('focusin', function (e) { var g = e.target.closest('[data-i]'); light(g ? g.getAttribute('data-i') : null); });
  svg.addEventListener('mouseleave', function () { light(null); });
  box.addEventListener('click', function (e) {
    var b = e.target.closest('[data-go]');
    if (!b) return;
    go(+b.getAttribute('data-go'), true);
    hits.hidden = true; find.value = '';
    if (b.closest('.gx__panel') && window.innerWidth < 900) svg.scrollIntoView({ block: 'nearest' });
  });
  box.querySelectorAll('.gx__chips input').forEach(function (c) { c.addEventListener('change', function () { hidden[c.value] = !c.checked; draw(current); }); });

  find.addEventListener('input', function () {
    var q = find.value.trim().toLowerCase();
    if (q.length < 2) { hits.hidden = true; return; }
    var found = [];
    N.forEach(function (n, i) { var at = n.label.toLowerCase().indexOf(q); if (at >= 0) found.push([at === 0 ? 0 : 1, -adj[i].length, i]); });
    found.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    hits.innerHTML = found.length ? found.slice(0, 8).map(function (f) { var n = N[f[2]]; return '<li><button type="button" data-go="' + f[2] + '"><span>' + esc(n.label) + '</span><span class="gx__hitkind">' + esc(NAMES[n.type]) + '</span></button></li>'; }).join('') : '<li class="gx__none">Nothing by that name.</li>';
    hits.hidden = false;
  });
  find.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { var b = hits.querySelector('[data-go]'); if (b) { e.preventDefault(); b.click(); } }
    if (e.key === 'Escape') { hits.hidden = true; }
  });
  window.addEventListener('popstate', function () { go(fromHash(), false); });
  var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { draw(current); }, 150); });
  go(fromHash(), false);
})();
