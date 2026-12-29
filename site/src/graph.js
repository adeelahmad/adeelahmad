/* adeelahmad.net graph explorer. The page lists every connection as text without this file.
   This adds the drawing: five views (around one item, radial tree, tree, whole map, clusters), a walk through
   the journey, search, kind filters with counts, a "links at least" slider, a list of everything, zoom,
   full screen and PNG/SVG export. */
(function () {
  'use strict';
  var box = document.querySelector('[data-graph]');
  var raw = document.getElementById('graph-data');
  if (!box || !raw) return;
  var G = JSON.parse(raw.textContent);
  // GA4 events through site.js (no-op if analytics is blocked).
  function T(name, p) { if (typeof window.trackEvent === 'function') window.trackEvent(name, Object.assign({ search_area: 'graph' }, p || {})); }
  var N = G.nodes, adj = N.map(function () { return []; });
  G.edges.forEach(function (e) { adj[e[0]].push(e[1]); adj[e[1]].push(e[0]); });
  var byId = {}; N.forEach(function (n, i) { byId[n.id] = i; });
  var ME = byId.me;
  var ROOT = '../';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var ORDER = ['me', 'hub', 'theme', 'reading', 'skill', 'project', 'post', 'talk', 'entry'];
  var NAMES = { me: 'Start', hub: 'Section', theme: 'Theme', reading: 'Reading topic', skill: 'Skill', project: 'Project', post: 'Writing', talk: 'Talk or report', entry: 'Timeline entry' };
  var PLURAL = { hub: 'Sections', theme: 'Themes', reading: 'Reading topics', skill: 'Skills', project: 'Projects', post: 'Writing', talk: 'Talks and reports', entry: 'Timeline' };
  var OPEN = { me: 'Home page', hub: 'See them all', theme: 'What I saved on this theme', reading: 'All links on this topic', skill: 'Timeline entries that mention it', project: 'Project page', post: 'Read the post', talk: 'Open', entry: 'On the timeline' };
  var $ = function (s) { return box.querySelector(s); };
  var svg = $('[data-graph-svg]'), panel = $('[data-graph-panel]'), trailEl = $('[data-graph-trail]');
  var find = $('[data-graph-find]'), hits = $('[data-graph-hits]'), viewSel = $('[data-graph-view]');
  var minIn = $('[data-graph-min]'), minVal = $('[data-graph-minval]'), countEl = $('[data-graph-count]');
  var labelsIn = $('[data-graph-labels]'), pauseBtn = $('[data-graph-pause]'), tourBox = $('[data-graph-tourbox]');
  var filterIn = $('[data-graph-filter]'), rowsEl = $('[data-graph-rows]'), moreBtn = $('[data-graph-more]');
  var hidden = {}, trail = [], current = -1, view = 'around', minLinks = 1, rowLimit = 40, tourAt = -1;
  var zoom = { k: 1, x: 0, y: 0 }, W = 1000, H = 640, sim = null, pos = null, viewG = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function href(n) { if (!n.href) return ''; if (/^https:\/\//.test(n.href)) return n.href; return ROOT + n.href; }
  function num(n) { return Number(n).toLocaleString('en-AU'); }
  function short(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function rank(t) { var i = ORDER.indexOf(t); return i < 0 ? 99 : i; }
  function el(name, attrs) { var e = document.createElementNS(SVGNS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function phone() { return svg.clientWidth < 640; }
  // An item is shown when its kind is on and it has enough links. The selected item always shows.
  function shown(j) { return j === current || j === ME || (!hidden[N[j].type] && adj[j].length >= minLinks); }
  function byWeight(a, b) { return rank(N[a].type) - rank(N[b].type) || adj[b].length - adj[a].length || N[a].label.localeCompare(N[b].label); }

  // Which theme each item sits closest to, for the cluster view: the nearest theme by links, ignoring the start and sections.
  var cluster = N.map(function () { return -1; });
  (function () {
    var q = [];
    N.forEach(function (n, i) { if (n.type === 'theme') { cluster[i] = i; q.push(i); } });
    for (var h = 0; h < q.length; h++) adj[q[h]].forEach(function (j) { if (cluster[j] < 0 && N[j].type !== 'me' && N[j].type !== 'hub') { cluster[j] = cluster[q[h]]; q.push(j); } });
  })();

  /* ---------- drawing helpers ---------- */
  function setBox() {
    var p = phone();
    W = view === 'around' && p ? 420 : 1000; H = view === 'around' && p ? 560 : 640;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.classList.toggle('is-tall', view === 'around' && p);
  }
  function clear() { stop(); while (svg.firstChild) svg.removeChild(svg.firstChild); viewG = el('g', { 'class': 'gx__view' }); svg.appendChild(viewG); applyZoom(); }
  function applyZoom() { if (viewG) viewG.setAttribute('transform', 'translate(' + zoom.x.toFixed(1) + ' ' + zoom.y.toFixed(1) + ') scale(' + zoom.k.toFixed(3) + ')'); }
  function nodeEl(j, p, opts) {
    var n = N[j], centre = j === current;
    var g = el('g', { 'class': 'gx__node gx--' + n.type + (centre ? ' is-centre' : '') + (opts.label ? '' : ' no-label'), transform: 'translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ')', tabindex: '0', role: 'button', 'aria-label': NAMES[n.type] + ': ' + n.label + ', ' + adj[j].length + ' links', 'data-i': j });
    var r = opts.r || (centre ? 16 : Math.min(12, 5 + Math.sqrt(adj[j].length)));
    g.appendChild(el('circle', { r: r }));
    var t = el('text', opts.text || { x: 0, y: -r - 6, 'text-anchor': 'middle' });
    t.textContent = short(n.label, opts.max || 26);
    g.appendChild(t);
    var tip = el('title', {}); tip.textContent = n.label + ' (' + NAMES[n.type] + ', ' + adj[j].length + ' links)'; g.appendChild(tip);
    return g;
  }
  function edgeEl(a, b, P, cls) { return el('line', { x1: P[a][0], y1: P[a][1], x2: P[b][0], y2: P[b][1], 'class': 'gx__edge' + (cls ? ' ' + cls : ''), 'data-a': a, 'data-b': b }); }
  function labelsOn() { return labelsIn.checked; }

  /* ---------- view: around one item ---------- */
  function pick(list, max) {
    if (list.length <= max) return list;
    var groups = {}, keys = [];
    list.forEach(function (j) { var t = N[j].type; if (!groups[t]) { groups[t] = []; keys.push(t); } groups[t].push(j); });
    var out = [];
    keys.forEach(function (t) { out = out.concat(groups[t].slice(0, Math.max(2, Math.round(max * groups[t].length / list.length)))); });
    return out.slice(0, max + keys.length);
  }
  function drawAround(i) {
    var p = phone();
    var all = adj[i].filter(function (j) { return j !== ME && shown(j); }).sort(byWeight), ring = pick(all, p ? 20 : 30);
    var cx = W / 2, cy = H / 2, P = {};
    P[i] = [cx, cy];
    var levels = ring.length > 22 ? [0.27, 0.36, 0.45] : ring.length > 12 ? [0.3, 0.43] : [0.38], rx = p ? 0.5 : 0.86;
    ring.forEach(function (j, k) { var a = -Math.PI / 2 + 2 * Math.PI * k / ring.length, r = levels[k % levels.length]; P[j] = [cx + Math.cos(a) * r * W * rx, cy + Math.sin(a) * r * H]; });
    var inRing = {}; ring.forEach(function (j) { inRing[j] = 1; });
    var lines = el('g', { 'class': 'gx__edges' });
    // Links between the neighbours themselves: this is where the connections show.
    ring.forEach(function (a) { adj[a].forEach(function (b) { if (b > a && inRing[b]) lines.appendChild(edgeEl(a, b, P, 'gx__edge--side')); }); });
    ring.forEach(function (j) { lines.appendChild(edgeEl(i, j, P)); });
    viewG.appendChild(lines);
    var dots = el('g', { 'class': 'gx__nodes' });
    [i].concat(ring).forEach(function (j) {
      var q = P[j], centre = j === i, left = q[0] < cx - 4, right = q[0] > cx + 4, r = centre ? 16 : Math.min(12, 5 + Math.sqrt(adj[j].length));
      dots.appendChild(nodeEl(j, q, { label: centre || labelsOn(), max: centre ? (p ? 30 : 44) : p ? 16 : 24, text: { x: centre ? 0 : left ? -r - 5 : right ? r + 5 : 0, y: centre ? -24 : (!left && !right ? (q[1] < cy ? -r - 6 : r + 14) : 4), 'text-anchor': centre || (!left && !right) ? 'middle' : left ? 'end' : 'start' } }));
    });
    viewG.appendChild(dots);
    countEl.textContent = ring.length + ' of ' + adj[i].length + ' links shown';
    svg.setAttribute('aria-label', N[i].label + ' and ' + ring.length + ' of its ' + adj[i].length + ' links' + (ring.length < all.length ? '; the panel lists them all' : ''));
  }

  /* ---------- views: trees from the selected item ---------- */
  function treeFrom(i) {
    // Breadth first: each item hangs under the first item that reached it. Two levels, or three from a small start.
    var depthMax = adj[i].length > 30 ? 2 : 3, cap = phone() ? 8 : 14, seen = {}, root = { i: i, kids: [] }, q = [[root, 0]], total = 1;
    seen[i] = 1;
    for (var h = 0; h < q.length; h++) {
      var node = q[h][0], d = q[h][1];
      if (d >= depthMax) continue;
      var kids = adj[node.i].filter(function (j) { return !seen[j] && shown(j) && j !== ME; }).sort(byWeight).slice(0, d === 0 ? cap * 2 : cap);
      kids.forEach(function (j) { seen[j] = 1; var k = { i: j, kids: [] }; node.kids.push(k); q.push([k, d + 1]); total++; });
    }
    var leaves = 0;
    (function count(n) { if (!n.kids.length) { n.leaves = 1; leaves++; return 1; } n.leaves = 0; n.kids.forEach(function (k) { n.leaves += count(k); }); return n.leaves; })(root);
    return { root: root, leaves: leaves, total: total, depth: depthMax };
  }
  function drawTree(i, radial) {
    var t = treeFrom(i), P = {}, depthOf = {}, lines = el('g', { 'class': 'gx__edges' }), dots = el('g', { 'class': 'gx__nodes' }), at = 0, maxD = 0;
    (function place(n, d) {
      maxD = Math.max(maxD, d); depthOf[n.i] = d;
      if (!n.kids.length) { n.pos = at + 0.5; at++; } else { n.kids.forEach(function (k) { place(k, d + 1); }); n.pos = (n.kids[0].pos + n.kids[n.kids.length - 1].pos) / 2; }
      n.d = d;
    })(t.root, 0);
    (function xy(n) {
      if (radial) { var a = -Math.PI / 2 + 2 * Math.PI * n.pos / t.leaves, r = maxD ? n.d / maxD * (H / 2 - 40) : 0; P[n.i] = [W / 2 + Math.cos(a) * r * 1.12, H / 2 + Math.sin(a) * r]; n.a = a; }
      else { P[n.i] = [40 + (maxD ? n.d / maxD : 0) * (W - 260), 20 + n.pos / t.leaves * (H - 40)]; }
      n.kids.forEach(xy);
    })(t.root);
    (function link(n) { n.kids.forEach(function (k) { lines.appendChild(edgeEl(n.i, k.i, P)); link(k); }); })(t.root);
    // A tree with many leaves gets taller so labels stay apart.
    if (!radial && t.leaves > 40) { var s = t.leaves / 40; Object.keys(P).forEach(function (k) { P[k][1] = 20 + (P[k][1] - 20) * s; }); lines.querySelectorAll('line').forEach(function (l) { l.setAttribute('y1', P[l.getAttribute('data-a')][1]); l.setAttribute('y2', P[l.getAttribute('data-b')][1]); }); }
    viewG.appendChild(lines);
    (function draw(n) {
      var leaf = !n.kids.length, r = n.i === i ? 12 : leaf ? 5 : 7, text;
      if (radial) { var right = Math.cos(n.a) >= 0; text = n.d === 0 ? { x: 0, y: -18, 'text-anchor': 'middle' } : { x: right ? r + 4 : -r - 4, y: 4, 'text-anchor': right ? 'start' : 'end' }; }
      else text = leaf ? { x: r + 5, y: 4, 'text-anchor': 'start' } : { x: 0, y: -r - 5, 'text-anchor': 'middle' };
      dots.appendChild(nodeEl(n.i, P[n.i], { r: r, label: n.d === 0 || labelsOn(), max: leaf ? 30 : 22, text: text }));
      n.kids.forEach(draw);
    })(t.root);
    viewG.appendChild(dots);
    countEl.textContent = t.total + ' items in ' + t.depth + ' levels';
    svg.setAttribute('aria-label', 'Tree of ' + t.total + ' items starting at ' + N[i].label);
  }

  /* ---------- views: whole map and clusters (a small force layout) ---------- */
  function stop() { if (sim) { cancelAnimationFrame(sim.raf); sim = null; } pauseBtn.hidden = true; }
  function drawForce(clusters) {
    var ids = []; N.forEach(function (n, j) { if (shown(j) && (!clusters || n.type !== 'me')) ids.push(j); });
    var inSet = {}; ids.forEach(function (j, k) { inSet[j] = k; });
    var E = []; G.edges.forEach(function (e) { if (inSet[e[0]] != null && inSet[e[1]] != null) E.push([inSet[e[0]], inSet[e[1]]]); });
    var themes = N.map(function (n, j) { return j; }).filter(function (j) { return N[j].type === 'theme'; });
    var anchor = {}; themes.forEach(function (j, k) { var a = -Math.PI / 2 + 2 * Math.PI * k / themes.length; anchor[j] = [W / 2 + Math.cos(a) * W * 0.36, H / 2 + Math.sin(a) * H * 0.36]; });
    // Start from a seeded spiral so the same filters always give the same picture.
    var X = ids.map(function (j, k) { var c = clusters && anchor[cluster[j]], a = k * 2.4, r = 8 * Math.sqrt(k); return c ? [c[0] + Math.cos(a) * r * 0.4, c[1] + Math.sin(a) * r * 0.4] : [W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r]; });
    var V = ids.map(function () { return [0, 0]; });
    var lines = el('g', { 'class': 'gx__edges' }), dots = el('g', { 'class': 'gx__nodes' });
    var lineEls = E.map(function (e) { var l = el('line', { 'class': 'gx__edge gx__edge--map', 'data-a': ids[e[0]], 'data-b': ids[e[1]] }); lines.appendChild(l); return l; });
    // Labels for the best connected items, so the map can be read before hovering.
    var top = ids.slice().sort(function (a, b) { return adj[b].length - adj[a].length; }).slice(0, phone() ? 20 : 45), labelled = {};
    top.forEach(function (j) { labelled[j] = 1; });
    var nodeEls = ids.map(function (j) { var g = nodeEl(j, [W / 2, H / 2], { r: Math.min(11, 2.5 + Math.sqrt(adj[j].length) * 0.9), label: labelsOn() && (labelled[j] || j === current), max: 22 }); dots.appendChild(g); return g; });
    viewG.appendChild(lines); viewG.appendChild(dots);
    var n = ids.length, alpha = 1, rep = clusters ? 900 : 1400, spring = 0.04, len = clusters ? 26 : 40;
    function tick() {
      var i, j, dx, dy, d2, f;
      for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
        dx = X[i][0] - X[j][0]; dy = X[i][1] - X[j][1]; d2 = dx * dx + dy * dy + 0.01;
        if (d2 > 90000) continue;
        f = rep / d2 * alpha; V[i][0] += dx * f / Math.sqrt(d2); V[i][1] += dy * f / Math.sqrt(d2); V[j][0] -= dx * f / Math.sqrt(d2); V[j][1] -= dy * f / Math.sqrt(d2);
      }
      E.forEach(function (e) { var a = X[e[0]], b = X[e[1]]; dx = b[0] - a[0]; dy = b[1] - a[1]; var d = Math.sqrt(dx * dx + dy * dy) || 1; f = (d - len) * spring * alpha / d; V[e[0]][0] += dx * f; V[e[0]][1] += dy * f; V[e[1]][0] -= dx * f; V[e[1]][1] -= dy * f; });
      for (i = 0; i < n; i++) {
        var c = clusters && anchor[cluster[ids[i]]], gx = c ? c[0] : W / 2, gy = c ? c[1] : H / 2, pull = c ? 0.03 : 0.006;
        V[i][0] += (gx - X[i][0]) * pull * alpha; V[i][1] += (gy - X[i][1]) * pull * alpha;
        V[i][0] *= 0.6; V[i][1] *= 0.6; X[i][0] += V[i][0]; X[i][1] += V[i][1];
      }
    }
    function paint() {
      nodeEls.forEach(function (g, k) { g.setAttribute('transform', 'translate(' + X[k][0].toFixed(1) + ' ' + X[k][1].toFixed(1) + ')'); });
      lineEls.forEach(function (l, k) { var a = X[E[k][0]], b = X[E[k][1]]; l.setAttribute('x1', a[0].toFixed(1)); l.setAttribute('y1', a[1].toFixed(1)); l.setAttribute('x2', b[0].toFixed(1)); l.setAttribute('y2', b[1].toFixed(1)); });
    }
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { for (var s = 0; s < 220; s++) { tick(); alpha *= 0.985; } paint(); }
    else {
      sim = { raf: 0, paused: false };
      pauseBtn.hidden = false; pauseBtn.textContent = 'Pause';
      var step = function () { if (!sim || sim.paused) return; tick(); tick(); alpha *= 0.975; paint(); if (alpha > 0.02) sim.raf = requestAnimationFrame(step); else stop(); };
      sim.resume = function () { sim.paused = false; step(); };
      for (var w = 0; w < 30; w++) tick();
      step();
    }
    countEl.textContent = n + ' of ' + N.length + ' shown';
    svg.setAttribute('aria-label', (clusters ? 'Clusters by theme: ' : 'Whole map: ') + n + ' of ' + N.length + ' items');
    markSelected();
  }
  // In the map views the selected item and its links stand out; the rest steps back.
  function markSelected() {
    var near = {}; near[current] = 1; adj[current].forEach(function (j) { near[j] = 1; });
    var focus = view === 'force' || view === 'clusters';
    svg.classList.toggle('has-focus', focus && current !== ME);
    svg.querySelectorAll('.gx__node').forEach(function (g) { var j = +g.getAttribute('data-i'); g.classList.toggle('is-near', !!near[j]); g.classList.toggle('is-centre', j === current); if (focus && near[j] && current !== ME) g.classList.remove('no-label'); });
    svg.querySelectorAll('.gx__edge').forEach(function (l) { var a = +l.getAttribute('data-a'), b = +l.getAttribute('data-b'); l.classList.toggle('is-near', a === current || b === current); });
  }

  function draw() {
    setBox(); clear();
    if (view === 'around') drawAround(current);
    else if (view === 'radial') drawTree(current, true);
    else if (view === 'tree') drawTree(current, false);
    else drawForce(view === 'clusters');
    if (view === 'tree') { var bb = viewG.getBBox(); if (bb.height > H) { H = Math.ceil(bb.height + 40); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); } }
    svg.classList.toggle('is-grown', view === 'tree' && H > 640);
    counts();
  }
  function counts() {
    var c = {}, t = {};
    N.forEach(function (n, j) { t[n.type] = (t[n.type] || 0) + 1; if (adj[j].length >= minLinks) c[n.type] = (c[n.type] || 0) + 1; });
    box.querySelectorAll('[data-graph-n]').forEach(function (s) { var k = s.getAttribute('data-graph-n'); s.textContent = minLinks > 1 ? (c[k] || 0) + '/' + t[k] : t[k]; });
  }

  /* ---------- panel, trail, list ---------- */
  function bars(years) {
    if (!years || !years.length) return '';
    return '<div class="gx__bars" aria-hidden="true">' + years.map(function (y) { return '<span title="' + y[0] + ': ' + y[1] + '" data-h="' + y[1] + '"></span>'; }).join('') + '</div><p class="gx__barlabel" aria-hidden="true"><span>' + years[0][0] + '</span><span>' + years[years.length - 1][0] + '</span></p>';
  }
  function info(i) {
    var n = N[i], h = href(n), out = '<p class="label">' + esc(NAMES[n.type]) + '</p><h2 class="gx__title">' + esc(n.label) + '</h2>';
    if (n.sub) out += '<p class="gx__sub">' + esc(n.sub) + '</p>';
    if (n.text) out += '<p>' + esc(n.text) + '</p>';
    if (n.type === 'theme') out += '<p>' + num(n.stars) + ' repositories starred and ' + num(n.reads) + ' links saved on this theme. Stars by year:</p>' + bars(n.years);
    if (n.type === 'reading') out += '<p>' + num(n.n) + ' links saved' + (n.links && n.links.length ? '. The newest:' : '.') + '</p>' + (n.links && n.links.length ? '<ul class="gx__reads">' + n.links.map(function (x) { return '<li><a href="' + esc(x.url) + '" rel="noopener">' + esc(x.title) + '</a></li>'; }).join('') + '</ul>' : '');
    if (n.type === 'skill') out += '<p>Mentioned ' + n.n + (n.n === 1 ? ' time' : ' times') + ' on the timeline and in projects' + (n.area ? ', listed under ' + esc(n.area) : '') + '.</p>';
    if (h) out += '<p><a class="gx__open" href="' + esc(h) + '"' + (/^https:/.test(h) ? ' rel="noopener"' : '') + '>' + (OPEN[n.type] || 'Open') + (/^https:/.test(h) ? ' ↗' : ' →') + '</a></p>';
    if (view !== 'around' && i !== ME) out += '<p><button type="button" class="gx__btn" data-graph-around>Show what sits around it</button></p>';
    var groups = {}, keys = [];
    adj[i].slice().sort(function (a, b) { return adj[b].length - adj[a].length || N[a].label.localeCompare(N[b].label); }).forEach(function (j) { var t = N[j].type; if (t === 'me') return; if (!groups[t]) { groups[t] = []; keys.push(t); } groups[t].push(j); });
    keys.sort(function (a, b) { return rank(a) - rank(b); });
    out += keys.map(function (t) {
      return '<details class="gx__group"' + (keys.length < 4 || groups[t].length < 9 ? ' open' : '') + '><summary>' + esc(PLURAL[t] || t) + ' <span class="count">' + groups[t].length + '</span></summary><ul>' + groups[t].map(function (j) { return '<li><button type="button" class="gx__go gx--' + N[j].type + '" data-go="' + j + '">' + esc(N[j].label) + '</button></li>'; }).join('') + '</ul></details>';
    }).join('');
    panel.innerHTML = out;
    // Heights are set here, not in markup, because the page's CSP allows no inline styles.
    var bs = panel.querySelectorAll('[data-h]'), max = 1;
    bs.forEach(function (b) { max = Math.max(max, +b.getAttribute('data-h')); });
    bs.forEach(function (b) { b.style.height = Math.max(4, Math.round(b.getAttribute('data-h') / max * 100)) + '%'; });
  }
  function showTrail() {
    trailEl.innerHTML = trail.map(function (j, k) { return (k ? '<span aria-hidden="true">›</span>' : '') + (j === current ? '<span aria-current="true">' + esc(short(N[j].label, 30)) + '</span>' : '<button type="button" data-go="' + j + '">' + esc(short(N[j].label, 30)) + '</button>'); }).join('');
  }
  function rows() {
    var q = filterIn.value.trim().toLowerCase(), list = [];
    N.forEach(function (n, j) { if (j !== ME && !hidden[n.type] && adj[j].length >= minLinks && (!q || n.label.toLowerCase().indexOf(q) >= 0)) list.push(j); });
    list.sort(function (a, b) { return adj[b].length - adj[a].length || N[a].label.localeCompare(N[b].label); });
    rowsEl.innerHTML = list.slice(0, rowLimit).map(function (j) { var n = N[j]; return '<li><button type="button" class="gx__row' + (j === current ? ' is-current' : '') + '" data-go="' + j + '"><span class="gx__rowname gx--' + n.type + '">' + esc(n.label) + '</span><span class="gx__hitkind">' + esc(NAMES[n.type]) + ' · ' + adj[j].length + ' links</span>' + (n.sub ? '<span class="gx__rowsub">' + esc(n.sub) + '</span>' : '') + '</button></li>'; }).join('') || '<li class="gx__none">Nothing matches.</li>';
    moreBtn.hidden = list.length <= rowLimit;
    moreBtn.textContent = 'Show more (' + (list.length - rowLimit) + ' left)';
  }

  /* ---------- state ---------- */
  function hashFor() {
    var parts = [];
    if (current !== ME) parts.push(encodeURIComponent(N[current].id).replace(/%3A/g, ':').replace(/%2F/g, '/'));
    if (view !== 'around') parts.push('view=' + view);
    return parts.length ? '#' + parts.join('&') : '';
  }
  function go(i, push, keepTour) {
    if (i == null || !N[i]) i = ME;
    current = i;
    if (!keepTour) endTour();
    var at = trail.indexOf(i);
    if (at >= 0) trail = trail.slice(0, at + 1); else { trail.push(i); if (trail.length > 7) trail = trail.slice(-7); }
    if (view === 'force' || view === 'clusters') { if (!viewG || !viewG.firstChild) draw(); else markSelected(); counts(); }
    else { zoom = { k: 1, x: 0, y: 0 }; draw(); }
    info(i); showTrail(); rows();
    var h = hashFor();
    if (push && location.hash !== h) history.pushState(null, '', h || location.pathname);
    if (push) T(keepTour ? 'graph_tour' : 'graph_select', { link_text: N[i].label, filter: N[i].type, section: view });
  }
  function setView(v, push) { if (push) T('graph_view', { filter: 'view', section: v }); view = v; viewSel.value = v; zoom = { k: 1, x: 0, y: 0 }; draw(); info(current); if (push) history.pushState(null, '', hashFor() || location.pathname); }
  function fromHash() {
    var parts = location.hash.slice(1).split('&'), id = '', v = 'around';
    parts.forEach(function (p) { if (/^view=/.test(p)) v = p.slice(5); else if (p) id = decodeURIComponent(p); });
    if (!/^(around|radial|tree|force|clusters)$/.test(v)) v = 'around';
    view = v; viewSel.value = v;
    return byId[id] != null ? byId[id] : ME;
  }

  /* ---------- walk through: one stop per chapter of the journey ---------- */
  function showTour() {
    var s = G.tour[tourAt];
    tourBox.hidden = false;
    tourBox.innerHTML = '<p class="label">Walk through · ' + (tourAt + 1) + ' of ' + G.tour.length + ' · ' + esc(s.when) + '</p><h2 class="gx__tourtitle">' + esc(s.title) + '</h2><p>' + esc(s.text) + '</p><p class="gx__tournav"><button type="button" class="gx__btn" data-tour="prev"' + (tourAt ? '' : ' disabled') + '>← Back</button><button type="button" class="gx__btn gx__btn--tour" data-tour="next">' + (tourAt < G.tour.length - 1 ? 'Next →' : 'Finish') + '</button><button type="button" class="gx__btn" data-tour="end">Stop</button></p>';
    if (view !== 'around') { view = 'around'; viewSel.value = 'around'; }
    go(byId[s.node], true, true);
  }
  function endTour() { if (tourAt >= 0) { tourAt = -1; tourBox.hidden = true; tourBox.innerHTML = ''; } }

  /* ---------- zoom, pan, export, full screen ---------- */
  function zoomBy(f, cx, cy) {
    cx = cx == null ? W / 2 : cx; cy = cy == null ? H / 2 : cy;
    var k = Math.max(0.3, Math.min(6, zoom.k * f)); f = k / zoom.k;
    zoom.x = cx - (cx - zoom.x) * f; zoom.y = cy - (cy - zoom.y) * f; zoom.k = k; applyZoom();
  }
  function toSvgPoint(e) { var r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal; return [(e.clientX - r.left) / r.width * vb.width, (e.clientY - r.top) / r.height * vb.height]; }
  svg.addEventListener('wheel', function (e) { if (!e.ctrlKey && !e.metaKey && view === 'around') return; e.preventDefault(); var p = toSvgPoint(e); zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, p[0], p[1]); }, { passive: false });
  var drag = null;
  svg.addEventListener('pointerdown', function (e) { if (e.target.closest('[data-i]')) return; drag = { p: toSvgPoint(e), x: zoom.x, y: zoom.y }; svg.setPointerCapture(e.pointerId); svg.classList.add('is-dragging'); });
  svg.addEventListener('pointermove', function (e) { if (!drag) return; var p = toSvgPoint(e); zoom.x = drag.x + p[0] - drag.p[0]; zoom.y = drag.y + p[1] - drag.p[1]; applyZoom(); });
  svg.addEventListener('pointerup', function () { drag = null; svg.classList.remove('is-dragging'); });
  function styledClone() {
    // Exported files carry their own colours, since the site's stylesheet doesn't travel with them.
    var c = svg.cloneNode(true), cs = getComputedStyle(box), v = function (k) { return cs.getPropertyValue(k).trim(); };
    var css = '.gx__edge{stroke:' + v('--border') + ';stroke-width:1.2}.gx__edge--side{stroke-dasharray:2 4}.gx__node text{font:13px ' + v('--font-sans') + ';fill:' + v('--text-strong') + '}.gx__node.no-label text{display:none}.gx__node circle{stroke:' + v('--background') + ';stroke-width:2}';
    ['theme', 'skill', 'reading', 'entry', 'project', 'post', 'talk', 'hub', 'me'].forEach(function (t) { css += '.gx--' + t + ' circle{fill:' + v('--c-' + t) + '}'; });
    var st = el('style', {}); st.textContent = css; c.insertBefore(st, c.firstChild);
    c.insertBefore(el('rect', { width: '100%', height: '100%', fill: v('--surface') || '#fff' }), st.nextSibling);
    c.setAttribute('xmlns', SVGNS); c.setAttribute('width', W); c.setAttribute('height', H);
    return new XMLSerializer().serializeToString(c);
  }
  function save(name, url) { var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function exportAs(kind) {
    var text = styledClone(), base = 'adeel-ahmad-graph-' + (current === ME ? 'start' : N[current].id.replace(/[^a-z0-9]+/gi, '-'));
    var data = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text);
    if (kind === 'svg') return save(base + '.svg', data);
    var img = new Image();
    img.onload = function () { var cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H * 2; var cx = cv.getContext('2d'); cx.scale(2, 2); cx.drawImage(img, 0, 0); save(base + '.png', cv.toDataURL('image/png')); };
    img.src = data;
  }

  /* ---------- events ---------- */
  svg.addEventListener('click', function (e) { var g = e.target.closest('[data-i]'); if (g) go(+g.getAttribute('data-i'), true); });
  svg.addEventListener('keydown', function (e) { if (e.key !== 'Enter' && e.key !== ' ') return; var g = e.target.closest('[data-i]'); if (g) { e.preventDefault(); go(+g.getAttribute('data-i'), true); } });
  function light(j) { svg.querySelectorAll('.gx__edge').forEach(function (l) { l.classList.toggle('is-lit', j != null && (l.getAttribute('data-a') == j || l.getAttribute('data-b') == j)); }); var g = j != null && svg.querySelector('[data-i="' + j + '"]'); svg.querySelectorAll('.is-hover').forEach(function (x) { x.classList.remove('is-hover'); }); if (g) g.classList.add('is-hover'); }
  svg.addEventListener('mouseover', function (e) { var g = e.target.closest('[data-i]'); light(g ? g.getAttribute('data-i') : null); });
  svg.addEventListener('focusin', function (e) { var g = e.target.closest('[data-i]'); light(g ? g.getAttribute('data-i') : null); });
  svg.addEventListener('mouseleave', function () { light(null); });
  box.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t) return;
    if (t.hasAttribute('data-go')) {
      go(+t.getAttribute('data-go'), true);
      hits.hidden = true; find.value = '';
      if ((t.closest('.gx__panel') || t.closest('.gx__all')) && window.innerWidth < 900 || t.closest('.gx__all')) svg.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else if (t.hasAttribute('data-graph-around')) setView('around', true);
    else if (t.hasAttribute('data-graph-tour')) { tourAt = 0; showTour(); }
    else if (t.getAttribute('data-tour') === 'next') { if (tourAt < G.tour.length - 1) { tourAt++; showTour(); } else endTour(); }
    else if (t.getAttribute('data-tour') === 'prev') { tourAt = Math.max(0, tourAt - 1); showTour(); }
    else if (t.getAttribute('data-tour') === 'end') endTour();
    else if (t.hasAttribute('data-graph-zoom')) { var z = t.getAttribute('data-graph-zoom'); if (z === 'reset') { zoom = { k: 1, x: 0, y: 0 }; applyZoom(); } else zoomBy(z === 'in' ? 1.3 : 1 / 1.3); }
    else if (t.hasAttribute('data-graph-pause')) { if (!sim) return; if (sim.paused) { t.textContent = 'Pause'; sim.resume(); } else { sim.paused = true; t.textContent = 'Resume'; } }
    else if (t.hasAttribute('data-graph-export')) T('graph_export', { filter: t.getAttribute('data-graph-export') }), exportAs(t.getAttribute('data-graph-export'));
    else if (t.hasAttribute('data-graph-full')) { if (document.fullscreenElement) document.exitFullscreen(); else if (box.requestFullscreen) { box.requestFullscreen(); T('graph_fullscreen'); } }
    else if (t === moreBtn) { rowLimit += 60; rows(); }
  });
  document.addEventListener('fullscreenchange', function () { var b = $('[data-graph-full]'); b.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen'; draw(); });
  if (!document.fullscreenEnabled) $('[data-graph-full]').hidden = true;
  box.querySelectorAll('.gx__chips input').forEach(function (c) { c.addEventListener('change', function () { hidden[c.value] = !c.checked; draw(); rows(); T('graph_filter', { filter: 'kind', link_text: c.value + (c.checked ? ' on' : ' off') }); }); });
  viewSel.addEventListener('change', function () { endTour(); setView(viewSel.value, true); });
  var mt; minIn.addEventListener('input', function () { minLinks = +minIn.value; minVal.textContent = minLinks; draw(); rows(); clearTimeout(mt); mt = setTimeout(function () { T('graph_filter', { filter: 'min_links', link_text: String(minLinks) }); }, 1000); });
  labelsIn.addEventListener('change', function () { svg.classList.toggle('no-labels', !labelsIn.checked); draw(); T('graph_filter', { filter: 'labels', link_text: labelsIn.checked ? 'on' : 'off' }); });
  var ft; filterIn.addEventListener('input', function () { rowLimit = 40; rows(); clearTimeout(ft); ft = setTimeout(function () { var v = filterIn.value.trim(); if (v.length > 1) T('search', { search_term: v, search_area: 'graph_list' }); }, 1500); });
  find.addEventListener('input', function () {
    var q = find.value.trim().toLowerCase();
    clearTimeout(find._t);
    if (q.length < 2) { hits.hidden = true; return; }
    find._t = setTimeout(function () { T('search', { search_term: q }); }, 1500);
    var found = [];
    N.forEach(function (n, i) { var at = n.label.toLowerCase().indexOf(q); if (at >= 0) found.push([at === 0 ? 0 : 1, -adj[i].length, i]); });
    found.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    hits.innerHTML = found.length ? found.slice(0, 8).map(function (f) { var n = N[f[2]]; return '<li><button type="button" data-go="' + f[2] + '"><span>' + esc(n.label) + '</span><span class="gx__hitkind">' + esc(NAMES[n.type]) + '</span></button></li>'; }).join('') : '<li class="gx__none">Nothing by that name.</li>';
    hits.hidden = false;
  });
  find.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { var b = hits.querySelector('[data-go]'); if (b) { e.preventDefault(); b.click(); } }
    if (e.key === 'Escape') hits.hidden = true;
  });
  if (!G.tour || !G.tour.length) $('[data-graph-tour]').hidden = true;
  window.addEventListener('popstate', function () { var i = fromHash(); viewG = null; go(i, false); });
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (view === 'around') draw(); }, 150); });
  go(fromHash(), false);
})();
