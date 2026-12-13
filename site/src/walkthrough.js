/* walkthrough.js: the scroll walkthrough on project pages (projects/<slug>/). Real screens, one at a time.

   Scroll is the timeline. One sticky stage sits over a tall track; everything on it is a pure function of how far
   the track has scrolled (frame()): down scrubs forward, up scrubs back, and when the scroll stops everything stops.
   A light requestAnimationFrame loop only lerps scrollY so a mouse wheel feels as smooth as a trackpad.
   Transforms and opacity only.

     intro     the screens float around the headline and fly together into one window
     chapters  one screen each: it comes up, the view zooms to the part that matters (a ring, the rest dimmed),
               then eases back out while the next one comes up; the words change beside it
     outro     the screens spread out into a grid; click one to go back to it

   The page is complete without JavaScript: the chapters are a plain stacked list. Each chapter's focus box
   (x, y, w, h as fractions of the screen) is in its data-focus attribute. ?static keeps the plain list;
   prefers-reduced-motion keeps the story with opacity changes only. */
(function (root) {
  'use strict';

  // track lengths in viewport heights: the intro, each chapter, the outro
  var T = { intro: 140, ch: 120, outro: 150 };
  var MAX_ZOOM = 2.1;

  /* ---------------- pure helpers (unit tested in node) ---------------- */
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function seg(p, a, b) { return clamp01((p - a) / (b - a)); }
  function lerp(a, b, f) { return a + (b - a) * f; }
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function easeIO(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function trackLength(n) { return T.intro + n * T.ch + T.outro; }  // in vh, on top of the one-screen stage
  // scroll distance (in vh) -> where we are: {part: 'intro'|'ch'|'outro', i: chapter, p: progress 0..1 in that part}
  function where(u, n) {
    if (u < T.intro) return { part: 'intro', i: 0, p: clamp01(u / T.intro) };
    var c = u - T.intro;
    if (c < n * T.ch) { var i = Math.floor(c / T.ch); return { part: 'ch', i: i, p: (c - i * T.ch) / T.ch }; }
    return { part: 'outro', i: n - 1, p: clamp01((c - n * T.ch) / T.outro) };
  }
  function chapterStart(i) { return T.intro + i * T.ch; }  // vh
  // a chapter's local progress q (can run below 0 and above 1 around it) -> how far in the camera has zoomed
  function zoomAt(q) { return easeIO(seg(q, 0.16, 0.4)) * (1 - easeIO(seg(q, 0.68, 0.88))); }
  // how much to zoom for a focus box [x, y, w, h] (fractions), and the move that centres it without showing an edge
  function zoomFor(f) { return Math.max(1, Math.min(MAX_ZOOM, 0.86 / f[2], 0.74 / f[3])); }
  function camera(f, z) {  // focus box, zoom amount 0..1 -> {s: scale, x: %, y: %}
    var s = 1 + (zoomFor(f) - 1) * z, lim = (s - 1) * 50;
    var cx = f[0] + f[2] / 2, cy = f[1] + f[3] / 2;
    var c = function (v) { return Math.max(-lim, Math.min(lim, v)); };
    return { s: s, x: c(-(cx - 0.5) * s * 100), y: c(-(cy - 0.5) * s * 100) };
  }
  // chapter i's screen and words at global position (u in vh): opacity and a small lift
  function layerOpacity(i, n, u) {
    var q = (u - chapterStart(i)) / T.ch;
    var inn = i === 0 ? 1 : ease(seg(q, -0.12, 0.04));
    var out = i === n - 1 ? 1 : 1 - seg(q, 0.96, 1.12);
    return Math.min(inn, out);
  }
  function wordsOpacity(i, n, u) {
    var q = (u - chapterStart(i)) / T.ch;
    var inn = ease(seg(q, i === 0 ? -0.2 : 0.02, i === 0 ? -0.02 : 0.14));
    var out = 1 - easeIO(seg(q, i === n - 1 ? 1.02 : 0.84, i === n - 1 ? 1.1 : 0.96));
    return Math.min(inn, out);
  }
  function scatter(i, n) {  // where tile i floats at the start: a loose ring around the headline, tipped back in depth
    var a = -Math.PI / 2 + (i + 0.5) * 2 * Math.PI / n;
    return { x: Math.cos(a) * 0.4, y: Math.sin(a) * 0.36, z: -160 - (i % 3) * 120, ry: -Math.cos(a) * 28, rx: Math.sin(a) * 18,
      rz: (i % 2 ? 1 : -1) * 4, s: 0.3 };
  }
  function grid(n, landscape) {  // the outro grid: columns and rows
    var cols = landscape ? 4 : 3;
    return { cols: cols, rows: Math.ceil(n / cols) };
  }
  function focusOf(attr) {  // "x,y,w,h" -> [x, y, w, h], or the whole screen when missing or malformed
    var f = String(attr || '').split(',').map(Number);
    return f.length === 4 && f.every(function (v) { return v >= 0 && v <= 1; }) && f[2] > 0 && f[3] > 0 ? f : [0, 0, 1, 1];
  }
  function staticParam(search) { return /[?&]static\b/.test(String(search || '')); }
  function reducedFor(prefersReduced, search) { return !!prefersReduced && !/[?&]motion=full\b/.test(String(search || '')); }

  var api = { clamp01: clamp01, seg: seg, where: where, trackLength: trackLength, chapterStart: chapterStart, zoomAt: zoomAt,
    zoomFor: zoomFor, camera: camera, layerOpacity: layerOpacity, wordsOpacity: wordsOpacity, scatter: scatter, grid: grid,
    staticParam: staticParam, reducedFor: reducedFor, focusOf: focusOf, T: T };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  /* ---------------- the page ---------------- */
  var doc = root.document.documentElement;

  var S = {};
  function el(tag, cls) { var n = root.document.createElement(tag); if (cls) n.className = cls; return n; }

  function capable() {
    if (staticParam(root.location.search)) return false;
    if (!root.requestAnimationFrame || !root.CSS || !CSS.supports || !CSS.supports('position', 'sticky')) return false;
    var nav = root.navigator || {};
    if (nav.connection && nav.connection.saveData) return false;
    if (nav.deviceMemory && nav.deviceMemory < 2) return false;
    return true;
  }

  function init() {
    var main = root.document.querySelector('.wk');
    if (!main || !capable()) return;
    var $ = function (sel) { return main.querySelector(sel); };
    S.chs = Array.prototype.slice.call(main.querySelectorAll('.wk-ch'));
    S.n = S.chs.length;
    S.reduced = reducedFor(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches, root.location.search);
    S.track = $('.wk-track'); S.stage = $('.wk-stage'); S.win = $('.wk-win'); S.view = $('.wk-view'); S.where = $('.wk-bar .wk-where');
    S.hero = $('.wk-hero'); S.hint = $('.wk-hint'); S.tiles = $('.wk-tiles'); S.rail = $('.wk-rail'); S.end = $('.wk-end');
    S.layers = []; S.tile = []; S.dots = [];
    S.chs.forEach(function (li, i) {
      var img = li.querySelector('img'), f = focusOf(li.getAttribute('data-focus'));
      var layer = el('div', 'wk-layer'), pic = el('img'), ring = el('div', 'wk-ring');
      pic.alt = ''; pic.decoding = 'async'; pic.src = img.getAttribute('src');
      ring.style.left = f[0] * 100 + '%'; ring.style.top = f[1] * 100 + '%'; ring.style.width = f[2] * 100 + '%'; ring.style.height = f[3] * 100 + '%';
      layer.appendChild(pic); layer.appendChild(ring);
      S.view.appendChild(layer);
      S.layers.push({ el: layer, ring: ring, f: f });
      var tile = el('button', 'wk-tile'), tpic = el('img');
      tile.type = 'button'; tile.tabIndex = -1;
      tpic.alt = ''; tpic.decoding = 'async'; tpic.src = img.getAttribute('src');
      tile.appendChild(tpic);
      tile.addEventListener('click', function () { go(i); });
      S.tiles.appendChild(tile); S.tile.push(tile);
      var dot = el('button');
      dot.type = 'button';
      dot.setAttribute('aria-label', (i + 1) + ': ' + li.querySelector('h3').textContent);
      dot.addEventListener('click', function () { go(i); });
      S.rail.appendChild(dot); S.dots.push(dot);
    });
    doc.classList.add('wk-on');
    S.track.style.height = (100 + trackLength(S.n)) + 'vh';
    S.cur = S.tgt = root.scrollY; S.last = {};
    layout();
    root.addEventListener('scroll', function () { S.tgt = root.scrollY; kick(); }, { passive: true });
    root.addEventListener('resize', function () { layout(); S.last = {}; frame(S.cur); });
    frame(S.cur);
    root.Walkthrough = { sync: function () { S.cur = S.tgt = root.scrollY; frame(S.cur); } };  // tests: draw now, skip the lerp
  }

  function go(i) {  // scroll to the middle of chapter i, where its zoom is held
    var y = S.top + (chapterStart(i) + 0.5 * T.ch) / 100 * S.vh;
    S.cur = y; S.tgt = y;
    root.scrollTo(0, y);
    frame(y);
  }

  function layout() {
    S.vh = root.innerHeight;
    S.top = S.track.getBoundingClientRect().top + root.scrollY;
    var st = S.stage.getBoundingClientRect(), v = S.view.getBoundingClientRect();
    // the window's screen area, relative to the stage (the stage is pinned, so this holds while it is)
    S.box = { x: v.left - st.left, y: v.top - st.top, w: v.width, h: v.height, W: st.width, H: st.height };
    S.tile.forEach(function (t) { t.style.left = S.box.x + 'px'; t.style.top = S.box.y + 'px'; t.style.width = S.box.w + 'px'; t.style.height = S.box.h + 'px'; });
    var g = grid(S.n, st.width >= st.height), gap = Math.max(10, st.width * 0.014);
    var areaW = st.width * 0.86, areaH = st.height * (st.width >= st.height ? 0.56 : 0.6);
    var cw = Math.min((areaW - gap * (g.cols - 1)) / g.cols, ((areaH - gap * (g.rows - 1)) / g.rows) * (1100 / 880));
    var chh = cw * 880 / 1100, x0 = (st.width - (cw * g.cols + gap * (g.cols - 1))) / 2, y0 = Math.max(st.height * 0.11, 116);
    S.cells = S.tile.map(function (_, i) {
      var r = Math.floor(i / g.cols), c = i % g.cols, inRow = Math.min(g.cols, S.n - r * g.cols);
      var rowX = x0 + (g.cols - inRow) * (cw + gap) / 2;  // a short last row sits in the middle
      return { x: rowX + c * (cw + gap), y: y0 + r * (chh + gap), s: cw / S.box.w };
    });
  }

  function kick() { if (!S.loop) S.loop = root.requestAnimationFrame(tick); }
  function tick() {
    S.loop = 0;
    var d = S.tgt - S.cur;
    S.cur = Math.abs(d) < 0.5 ? S.tgt : S.cur + d * 0.22;
    frame(S.cur);
    if (S.cur !== S.tgt) kick();
  }

  function set(el, key, o, tf) {  // write opacity and transform, only when they changed
    var k = o.toFixed(3) + '|' + (tf || '');
    if (S.last[key] === k) return;
    S.last[key] = k;
    el.style.opacity = o.toFixed(3);
    el.style.visibility = o > 0.001 ? 'visible' : 'hidden';
    if (tf !== undefined) el.style.transform = tf;
  }

  function frame(y) {
    var u = (y - S.top) / S.vh * 100, n = S.n, R = S.reduced;
    var at = where(Math.max(0, u), n), b = S.box;
    // intro: the headline, then the screens fly in to the window
    var ip = at.part === 'intro' ? at.p : 1;
    var heroO = 1 - easeIO(seg(ip, 0.12, 0.42));
    set(S.hero, 'hero', heroO, R ? '' : 'translateY(' + (-ease(seg(ip, 0, 0.5)) * 8) + 'vh) scale(' + lerp(1, 0.9, seg(ip, 0, 0.5)) + ')');
    var fly = easeIO(seg(ip, 0.04, 0.86));
    var winO = at.part === 'outro' ? 1 - seg(at.p, 0.02, 0.14) : seg(ip, R ? 0.5 : 0.84, R ? 0.8 : 0.92);
    set(S.win, 'win', winO);
    set(S.rail, 'rail', at.part === 'outro' ? 1 - seg(at.p, 0, 0.1) : seg(ip, 0.85, 1));
    // the outro: from the window into the grid
    var spread = at.part === 'outro' ? easeIO(seg(at.p, 0.04, 0.6)) : 0;
    S.tiles.classList.toggle('wk-grid', spread > 0.98);
    S.tile.forEach(function (t, i) {
      var o, tf = '';
      if (at.part === 'intro') {
        var sc = scatter(i, n), k = 1 - fly;
        o = (R ? seg(ip, 0.1, 0.3) * (1 - seg(ip, 0.5, 0.8)) : ease(seg(ip, 0, 0.12 + i * 0.01))) * (i === 0 ? 1 - seg(ip, 0.93, 0.97) : 1 - seg(ip, 0.8, 0.9));
        if (!R) {
          var dx = (b.W / 2 + sc.x * b.W) - (b.x + b.w / 2), dy = (b.H / 2 + sc.y * b.H) - (b.y + b.h / 2);
          tf = 'perspective(1400px) translate3d(' + dx * k + 'px,' + dy * k + 'px,' + sc.z * k + 'px) rotateX(' + sc.rx * k + 'deg) rotateY(' + sc.ry * k +
            'deg) rotateZ(' + sc.rz * k + 'deg) scale(' + lerp(1, sc.s, k) + ')';
        }
      } else if (at.part === 'outro') {
        var c = S.cells[i], g = R ? 1 : spread;
        o = R ? seg(at.p, 0.04, 0.3) : (i === n - 1 ? 1 : seg(at.p, 0.02, 0.14));
        var tx = (c.x + b.w * c.s / 2) - (b.x + b.w / 2), ty = (c.y + b.h * c.s / 2) - (b.y + b.h / 2);
        tf = 'translate3d(' + tx * g + 'px,' + ty * g + 'px,0) scale(' + lerp(1, c.s, g) + ')';
      } else {
        o = 0;
      }
      t.style.zIndex = at.part === 'outro' ? i + 1 : n - i;  // the screen on show sits on top
      set(t, 't' + i, o, tf);
    });
    // chapters: one screen at a time, with the camera zooming to the part that matters
    var active = -1, best = 0;
    S.layers.forEach(function (L, i) {
      var q = (u - chapterStart(i)) / T.ch, o = at.part === 'intro' ? (i === 0 ? seg(ip, 0.84, 0.92) : 0) : layerOpacity(i, n, u);
      var z = zoomAt(q), cam = camera(L.f, R ? 0 : z);
      var lift = R ? 0 : (1 - ease(seg(q, -0.12, 0.04))) * 5 * (i === 0 ? 0 : 1);
      var shrink = R || i === n - 1 ? 1 : lerp(1, 0.96, seg(q, 0.96, 1.12));
      set(L.el, 'L' + i, o, 'translate(' + cam.x + '%,' + (cam.y + lift) + '%) scale(' + (cam.s * shrink).toFixed(4) + ')');
      L.el.style.setProperty('--s', cam.s.toFixed(3));
      set(L.ring, 'r' + i, at.part === 'ch' || (at.part === 'outro' && i === n - 1) ? z * (at.part === 'outro' ? 1 - seg(at.p, 0, 0.1) : 1) : 0);
      L.el.style.zIndex = o > 0.5 ? 2 : 1;
      var w = at.part === 'intro' ? (i === 0 ? seg(ip, 0.86, 1) : 0) : wordsOpacity(i, n, u);
      if (at.part === 'outro') w *= 1 - seg(at.p, 0, 0.08);
      var li = S.chs[i];
      set(li, 'w' + i, w, R ? '' : 'translateY(' + lerp(3, 0, ease(seg(q, i === 0 ? -0.2 : 0.02, i === 0 ? -0.02 : 0.16))) + 'vh)');
      li.classList.toggle('on', w > 0.5);
      if (w > best) { best = w; active = i; }
    });
    var cur = at.part === 'outro' ? n - 1 : at.i;
    if (S.whereFor !== cur) { S.whereFor = cur; S.where.textContent = S.chs[cur].getAttribute('data-where') || ''; }
    S.dots.forEach(function (d, i) { if (i === (active < 0 ? cur : active)) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current'); });
    var endO = at.part === 'outro' ? ease(seg(at.p, 0.5, 0.72)) : 0;
    set(S.end, 'end', endO, R ? '' : 'translateY(' + lerp(3, 0, ease(seg(at.p, 0.5, 0.76))) + 'vh)');
    S.end.classList.toggle('on', endO > 0.5);
    set(S.hint, 'hint', 1 - seg(ip, 0, 0.06));
  }

  if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
