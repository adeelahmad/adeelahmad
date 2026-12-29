/* adeelahmad.net — progressive enhancement only. The page is complete without this file;
   it adds: analytics events, theme toggle, click-to-play talk video, timeline search/filter/sort, in-place skill filtering, skills search, #event= compatibility. */
(function () {
  'use strict';
  var doc = document.documentElement;
  doc.classList.add('js');

  /* ---------- analytics events (GA4) ----------
     Sends only what was clicked or chosen: no visitor details, no form text beyond a search word.
     Custom names, so they never double count GA's own enhanced-measurement "click"/"file_download". */
  function track(name, params) {
    if (typeof window.gtag !== 'function') return;
    var p = { page_type: doc.dataset.page || location.pathname.split('/')[1] || 'home' };
    for (var k in params) if (params[k] !== undefined && params[k] !== '') p[k] = String(params[k]).slice(0, 100);
    window.gtag('event', name, p);
  }
  function where(el) {
    if (el.closest('header.top')) return 'header';
    if (el.closest('footer')) return 'footer';
    if (el.closest('.toc')) return 'toc';
    var s = el.closest('[data-track-section], section[id], article[id], li[id], div[id]');
    return s ? (s.dataset.trackSection || s.id) : 'body';
  }
  function label(el) {
    return (el.getAttribute('data-track-label') || el.getAttribute('aria-label') || el.textContent || el.title || '').replace(/\s+/g, ' ').trim();
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href]');
    if (!a || a.dataset.skill !== undefined || a.dataset.ids !== undefined) return;
    var href = a.getAttribute('href'), url;
    try { url = new URL(href, location.href); } catch (_) { return; }
    // Links that leave the site open in a new tab, also ones that scripts added after load.
    if (url.host && url.host !== location.host && /^https?:$/.test(url.protocol) && !a.target) {
      a.target = '_blank';
      if (!/\bnoopener\b/.test(a.rel)) a.rel = (a.rel + ' noopener').trim();
    }
    var base = { link_text: label(a), link_section: where(a) };
    if (a.dataset.track) return track(a.dataset.track, Object.assign(base, { link_url: url.href }));
    if (url.protocol === 'mailto:') return track('contact_click', Object.assign(base, { method: 'email' }));
    if (/\.pdf$/i.test(url.pathname)) return track('document_open', Object.assign(base, { file_name: url.pathname.split('/').pop(), link_url: url.href }));
    if (url.host && url.host !== location.host) {
      return track('outbound_link', Object.assign(base, { link_domain: url.hostname.replace(/^www\./, ''), link_url: url.origin + url.pathname }));
    }
    if (url.pathname === location.pathname && url.hash) return track('jump_link', Object.assign(base, { target: url.hash.slice(1) }));
    if (a.closest('nav')) return track('nav_click', Object.assign(base, { link_url: url.pathname }));
    track('internal_link', Object.assign(base, { link_url: url.pathname }));
  }, true);
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme-toggle]');
    if (b) track('theme_change', { theme: isDark() ? 'light' : 'dark' });
    var v = e.target.closest('[data-video-play]');
    if (v) { var box = v.closest('[data-video]'); if (box) track('video_play', { video_title: box.dataset.title || box.dataset.video }); }
  }, true);
  // Only openings a visitor clicks, not <details open> that scripts render.
  document.addEventListener('click', function (e) {
    var sm = e.target.closest('summary'), d = sm && sm.parentElement;
    if (d && d.tagName === 'DETAILS' && !d.open) track('details_open', { link_text: label(sm), link_section: where(d) });
  }, true);
  // Which parts of a page people actually reach (once per section per visit).
  if ('IntersectionObserver' in window) {
    var seen = {};
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) {
        var id = x.target.id;
        if (x.isIntersecting && !seen[id]) { seen[id] = 1; track('section_view', { section: id }); io.unobserve(x.target); }
      });
    }, { threshold: 0.3 });
    Array.prototype.forEach.call(document.querySelectorAll('main section[id]:not(.period)'), function (s) { io.observe(s); });
  }
  window.trackEvent = track;

  /* ---------- theme ---------- */
  var KEY = 'adeel-theme';
  var mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function isDark() {
    var t = doc.dataset.theme;
    return t === 'dark' || (!t && mq && mq.matches);
  }
  function paintToggle() {
    var b = document.querySelector('[data-theme-toggle]');
    if (b) b.textContent = isDark() ? 'Light mode' : 'Dark mode';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme-toggle]');
    if (!b) return;
    var next = isDark() ? 'light' : 'dark';
    doc.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch (_) {}
    paintToggle();
  });
  if (mq && mq.addEventListener) mq.addEventListener('change', paintToggle);
  paintToggle();

  /* ---------- talk video: load YouTube only when asked ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-video-play]');
    if (!a) return;
    var box = a.closest('[data-video]');
    if (!/^[\w-]{11}$/.test(box.dataset.video)) return;
    e.preventDefault();
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube-nocookie.com/embed/' + box.dataset.video + '?autoplay=1';
    f.title = box.dataset.title || 'Video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    box.replaceChildren(f);
  });


  /* ---------- a remote card picture that fails to load becomes a title card ---------- */
  /* ---------- a link card whose site icon fails to load gets the site's default icon for that kind of link ---------- */
  document.addEventListener('error', function (e) {
    var img = e.target, card = img && img.tagName === 'IMG' && img.closest && img.closest('[data-kind]'), t = document.getElementById('link-kinds');
    if (!card || !t || img.classList.contains('gd__pic')) return;
    var s = t.content.querySelector('[data-k="' + card.getAttribute('data-kind') + '"] svg');
    if (!s) return;
    var pic = img.parentNode && img.parentNode.classList.contains('gc-tile--pic');
    var c = s.cloneNode(true), size = pic ? '26' : img.getAttribute('width') || '16';
    c.setAttribute('width', size); c.setAttribute('height', size);
    if (pic) img.parentNode.classList.remove('gc-tile--pic');
    if (img.classList.contains('gd__icon')) c.setAttribute('class', 'gd__icon kicon');
    if (img.classList.contains('gc-fav')) c.setAttribute('class', 'gc-fav kicon');
    img.replaceWith(c);
  }, true);

  document.addEventListener('error', function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG' || img.dataset.fallback === undefined) return;
    var d = document.createElement('div');
    d.className = 'card__img card__img--blank card__img--post';
    d.setAttribute('aria-hidden', 'true');
    var sp = document.createElement('span'); sp.textContent = img.dataset.fallback; d.appendChild(sp);
    img.replaceWith(d);
  }, true);

  /* ---------- four stories on the home page: each scene gets --p (0 to 1) from the scroll ----------
     Wide screens pin a scene while --p runs; phones let it scroll and use its pass through the screen.
     Skipped for reduced motion, so the scenes stay plain sections with everything showing. */
  (function () {
    var scenes = [].slice.call(document.querySelectorAll('[data-scene]'));
    if (!scenes.length || !window.requestAnimationFrame || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    doc.classList.add('motion');
    var top = document.querySelector('.top'), queued = false;
    function hdr() { doc.style.setProperty('--hdr', (top ? top.offsetHeight : 0) + 'px'); }
    var counters = [].slice.call(document.querySelectorAll('[data-count]')).map(function (el) {
      var to = +el.getAttribute('data-count'); el.textContent = '0'; return { el: el, to: to, done: false };
    });
    function count(c) {
      c.done = true; var t0 = performance.now();
      (function step(t) { var k = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - k, 3);
        c.el.textContent = Math.round(c.to * e).toLocaleString('en'); if (k < 1) requestAnimationFrame(step); })(t0);
    }
    function frame() {
      queued = false; var vh = window.innerHeight;
      scenes.forEach(function (sc) {
        var r = sc.getBoundingClientRect();
        if (r.bottom < -vh || r.top > 2 * vh) return;
        var pinned = r.height > vh * 1.3, p = pinned ? -r.top / (r.height - vh) : (vh - r.top) / (vh * 0.55 + r.height * 0.6);
        p = Math.max(0, Math.min(1, p));
        sc.style.setProperty('--p', p.toFixed(4));
        var steps = sc.querySelectorAll('[data-step]'), n = steps.length;
        for (var i = 0; i < n; i++) steps[i].classList.toggle('on', p >= 0.08 + (i / n) * 0.72);
        if (p > 0.3) counters.forEach(function (c) { if (!c.done && sc.contains(c.el)) count(c); });
      });
    }
    function queue() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
    hdr(); frame();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', function () { hdr(); queue(); });
  })();

  /* ---------- reveal sections and cards as they scroll in (skipped for reduced motion; see styles.css) ---------- */
  if ('IntersectionObserver' in window && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    Array.prototype.forEach.call(document.querySelectorAll('.era, .card, .door, .nums > div'), function (el) {
      if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('reveal'); io.observe(el); }
    });
  }

  /* ---------- tooltip for cells with data-tip="Title|detail" ---------- */
  var tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true; tip.setAttribute('aria-hidden', 'true');
  document.body.appendChild(tip);
  document.addEventListener('pointerover', function (e) {
    var c = e.target.closest && e.target.closest('[data-tip]');
    if (!c) { tip.hidden = true; return; }
    var parts = c.dataset.tip.split('|');
    var st = document.createElement('strong'); st.textContent = parts[0];
    tip.replaceChildren(st, document.createTextNode(parts[1] || ''));
    tip.hidden = false;
  });
  document.addEventListener('pointermove', function (e) {
    if (tip.hidden) return;
    var x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = x + 'px'; tip.style.top = (e.clientY + 16) + 'px';
  });

  /* ---------- chip filters: [data-filter=name] buttons show matching [data-area] cards in [data-filter-list=name] ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('[data-filter]'), function (group) {
    var listEl = document.querySelector('[data-filter-list="' + group.dataset.filter + '"]');
    group.hidden = false;
    group.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-value]');
      if (!b || !listEl) return;
      Array.prototype.forEach.call(group.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      Array.prototype.forEach.call(listEl.children, function (c, i) {
        var was = c.hidden;
        c.hidden = !!b.dataset.value && c.dataset.area !== b.dataset.value;
        c.classList.remove('settle', 'reveal'); c.classList.add('in');
        if (!c.hidden) { void c.offsetWidth; c.style.animationDelay = Math.min(i, 8) * 18 + 'ms'; c.classList.add('settle'); }
      });
    });
  });

  /* ---------- work map: a row opens its recent entries and dims the others ---------- */
  var wm = document.querySelector('.wm');
  if (wm) wm.addEventListener('click', function (e) {
    var b = e.target.closest('[data-wm]');
    if (!b) return;
    var open = b.getAttribute('aria-expanded') !== 'true';
    Array.prototype.forEach.call(wm.querySelectorAll('[data-wm]'), function (x) {
      var on = open && x === b;
      x.setAttribute('aria-expanded', on ? 'true' : 'false');
      var row = x.closest('.wm__row');
      Array.prototype.forEach.call(row.querySelectorAll('.wm__cell'), function (c) { c.classList.toggle('off', open && !on); });
      var more = wm.querySelector('[data-wm-more="' + x.dataset.wm.replace(/"/g, '\\"') + '"]');
      if (more) more.hidden = !on;
    });
  });

  /* ---------- timeline ---------- */
  var list = document.querySelector('[data-timeline]');
  if (!list) return;
  var entries = Array.prototype.slice.call(list.querySelectorAll('.entry'));
  var periods = Array.prototype.slice.call(list.querySelectorAll('.period'));
  var total = entries.length;
  var form = document.querySelector('[data-toolbar]');
  var q = form && form.querySelector('[name=q]');
  var selPeriod = form && form.querySelector('[name=period]');
  var selKind = form && form.querySelector('[name=kind]');
  var selSkill = form && form.querySelector('[name=skill]');
  var status = document.querySelector('[data-status]');
  var clearBtn = document.querySelector('[data-clear]');
  var orderBtn = document.querySelector('[data-order]');
  var empty = document.querySelector('[data-empty]');
  var state = { q: '', period: '', kind: '', skill: '', track: '', ids: null, order: 'oldest' };

  function norm(s) { return String(s || '').normalize('NFKD').toLowerCase(); }
  function active() { return !!(state.q || state.period || state.kind || state.skill || state.track || state.ids); }
  function matches(el) {
    if (state.period && el.dataset.period !== state.period) return false;
    if (state.kind && el.dataset.kind !== state.kind) return false;
    if (state.track && el.dataset.track !== state.track) return false;
    if (state.skill && el.dataset.skills.split('|').indexOf(state.skill) < 0) return false;
    if (state.ids && state.ids.indexOf(el.id) < 0) return false;
    if (state.q && norm(el.dataset.text).indexOf(norm(state.q)) < 0) return false;
    return true;
  }
  function apply() {
    var shown = 0;
    periods.forEach(function (p, pi) {
      var n = 0;
      var es = Array.prototype.slice.call(p.querySelectorAll('.entry'));
      es.forEach(function (el, ei) {
        var ok = matches(el);
        el.hidden = !ok;
        if (ok) n++;
        el.style.order = state.order === 'oldest' ? ei : es.length - ei;
      });
      p.hidden = n === 0;
      p.style.order = state.order === 'oldest' ? pi : periods.length - pi;
      var c = p.querySelector('.period__count');
      if (c) c.textContent = active() ? n + ' of ' + c.dataset.total : c.dataset.total + (c.dataset.total === '1' ? ' entry' : ' entries');
      shown += n;
    });
    if (status) status.textContent = active()
      ? shown + ' of ' + total + ' entries' + (state.skill ? ' · ' + state.skill : '') + (state.track ? ' · ' + state.track : '') + (state.ids ? ' · selected' : '')
      : total + ' entries · ' + state.order + ' first';
    if (clearBtn) clearBtn.hidden = !active();
    if (empty) empty.hidden = shown !== 0;
    if (orderBtn) orderBtn.textContent = state.order === 'oldest' ? 'Newest first ↑' : 'Oldest first ↓';
    Array.prototype.forEach.call(document.querySelectorAll('[data-set-period]'), function (b) { b.setAttribute('aria-pressed', b.dataset.setPeriod === state.period ? 'true' : 'false'); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-cloud]'), function (c) { c.hidden = c.dataset.cloud !== state.period; });
    var cl = document.querySelector('[data-cloud-label]');
    if (cl) cl.textContent = state.period ? 'What stood out in ' + state.period : 'What stood out, across everything';
    if (q && q.value !== state.q) q.value = state.q;
    if (selPeriod) selPeriod.value = state.period;
    if (selKind) selKind.value = state.kind;
    if (selSkill) selSkill.value = selSkill.querySelector('option[value="' + state.skill.replace(/"/g, '\\"') + '"]') ? state.skill : '';
  }
  function reset(patch) {
    state.q = ''; state.period = ''; state.kind = ''; state.skill = ''; state.track = ''; state.ids = null;
    Object.assign(state, patch || {});
  }
  function scrollTo(id) {
    var el = document.getElementById(id);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.pageYOffset - 16 });
  }

  if (form) {
    form.hidden = false;
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    var qt;
    if (q) q.addEventListener('input', function () {
      state.q = q.value; state.ids = null; apply();
      clearTimeout(qt);
      qt = setTimeout(function () { if (state.q.trim().length > 1) track('search', { search_term: state.q.trim(), search_area: 'timeline' }); }, 1500);
    });
    if (selPeriod) selPeriod.addEventListener('change', function () { state.period = selPeriod.value; state.ids = null; apply(); track('timeline_filter', { filter: 'period', value: state.period || 'all' }); });
    if (selKind) selKind.addEventListener('change', function () { state.kind = selKind.value; state.ids = null; apply(); track('timeline_filter', { filter: 'type', value: state.kind || 'all' }); });
    if (selSkill) selSkill.addEventListener('change', function () { state.skill = selSkill.value; state.ids = null; apply(); track('timeline_filter', { filter: 'skill', value: state.skill || 'all' }); });
  }
  var pbars = document.querySelector('.pbars');
  if (pbars) {
    pbars.hidden = false;
    pbars.addEventListener('click', function (e) {
      var b = e.target.closest('[data-set-period]');
      if (!b) return;
      state.period = state.period === b.dataset.setPeriod ? '' : b.dataset.setPeriod; state.ids = null; apply();
    });
  }
  if (clearBtn) clearBtn.addEventListener('click', function (e) { e.preventDefault(); reset(); apply(); });
  if (orderBtn) orderBtn.addEventListener('click', function () { state.order = state.order === 'oldest' ? 'newest' : 'oldest'; apply(); track('timeline_filter', { filter: 'order', value: state.order }); });

  // Skill tags and "dated entries" links filter in place; their hrefs still work without JS.
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-skill], a[data-ids], a[data-track], a[data-clear]');
    if (!a) return;
    if (a.dataset.skill !== undefined) { track('skill_select', { skill: a.dataset.skill, link_section: where(a) }); e.preventDefault(); reset({ skill: a.dataset.skill }); apply(); scrollTo('timeline'); }
    else if (a.dataset.track !== undefined) { track('track_select', { track_name: a.dataset.track, link_section: where(a) }); e.preventDefault(); reset({ track: a.dataset.track }); apply(); scrollTo('timeline'); }
    else if (a.dataset.ids !== undefined) { track('entries_select', { link_text: label(a), link_section: where(a) }); e.preventDefault(); reset({ ids: a.dataset.ids.split(' ') }); apply(); scrollTo('timeline'); }
  });

  // Permalinks: plain #milestone-id anchors. Old #event=milestone-id links still work.
  function onHash() {
    var h = decodeURIComponent(location.hash.slice(1));
    if (!h) return;
    var id = h.indexOf('event=') === 0 ? h.slice(6) : h;
    var el = document.getElementById(id);
    if (el && el.classList.contains('entry')) { reset(); apply(); scrollTo(id); }
  }
  window.addEventListener('hashchange', onHash);
  apply();
  onHash();

  /* ---------- skills search ---------- */
  var sq = document.querySelector('[data-skill-search]');
  if (sq) {
    var wrap = sq.closest('form');
    if (wrap) { wrap.hidden = false; wrap.addEventListener('submit', function (e) { e.preventDefault(); }); }
    var skills = Array.prototype.slice.call(document.querySelectorAll('.skill'));
    var more = document.querySelector('[data-skills-more]');
    var st;
    sq.addEventListener('input', function () {
      var v = norm(sq.value);
      skills.forEach(function (s) { s.hidden = !!v && norm(s.dataset.name).indexOf(v) < 0; });
      if (more && v) more.open = true;
      clearTimeout(st);
      st = setTimeout(function () { if (v.trim().length > 1) track('search', { search_term: sq.value.trim(), search_area: 'skills' }); }, 1500);
    });
  }
})();

/* Copy Markdown: the header link to this page's index.md copies the file instead of opening it.
   Without JavaScript, or if copying is refused, it stays a plain link to the Markdown file. */
(function () {
  var a = document.querySelector('[data-copy-md]');
  if (!a || !navigator.clipboard || !window.fetch) return;
  var label = a.querySelector('[data-copy-md-label]');
  var live = document.createElement('span');
  live.className = 'sr-only'; live.setAttribute('aria-live', 'polite'); a.after(live);
  label.textContent = 'Copy Markdown';
  a.setAttribute('role', 'button');
  a.title = 'Copy this page as Markdown, for AI tools';
  a.setAttribute('aria-label', 'Copy this page as Markdown');
  var t;
  function done(text) {
    label.textContent = text; a.classList.toggle('is-copied', text === 'Copied'); live.textContent = text === 'Copied' ? 'Markdown copied' : '';
    clearTimeout(t); t = setTimeout(function () { label.textContent = 'Copy Markdown'; a.classList.remove('is-copied'); }, 2000);
  }
  function copy(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // let people open the file in a new tab
    e.preventDefault();
    // Start the clipboard write inside the click, so Safari allows it while the file loads.
    var text = fetch(a.href).then(function (r) { if (!r.ok) throw Error(r.status); return r.text(); });
    var write = window.ClipboardItem && navigator.clipboard.write
      ? navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then(function (s) { return new Blob([s], { type: 'text/plain' }); }) })])
      : text.then(function (s) { return navigator.clipboard.writeText(s); });
    write.then(function () { done('Copied'); if (window.trackEvent) window.trackEvent('copy_markdown', { link_url: a.pathname }); },
      function () { location.href = a.href; });
  }
  a.addEventListener('click', copy);
  a.addEventListener('keydown', function (e) { if (e.key === ' ') copy(e); });
})();
