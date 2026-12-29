/* markdown.mjs: a Markdown copy of each rendered page, for AI tools and people who want plain text.
   It converts the page's own <main> HTML, so the Markdown always says what the page says. No dependencies.
   Left out: scripts, styles, drawings (svg), buttons, forms, hidden or aria-hidden parts and JS-only controls. */

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const SKIP = new Set(['script', 'style', 'svg', 'button', 'form', 'input', 'select', 'textarea', 'template', 'noscript', 'iframe', 'canvas', 'object', 'video', 'audio', 'label', 'output']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'main', 'aside', 'figure', 'figcaption', 'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'blockquote', 'pre', 'table', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'details', 'summary', 'nav']);

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '\u2014', ndash: '\u2013', hellip: '\u2026', rsquo: '\u2019', lsquo: '\u2018', rdquo: '\u201d', ldquo: '\u201c', middot: '\u00b7', rarr: '\u2192', larr: '\u2190', uarr: '\u2191', times: '\u00d7' };
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m));

function attrs(s) {
  const a = {}; const re = /([^\s=/]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g; let m;
  while ((m = re.exec(s))) a[m[1].toLowerCase()] = decode(m[3] ?? m[4] ?? m[5] ?? '');
  return a;
}

// A small, forgiving parser: tags become nodes, text stays text; unclosed tags close at their parent's end.
export function parse(html) {
  const root = { tag: '#root', a: {}, c: [] }; const stack = [root];
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)|</g; let m;
  while ((m = re.exec(html))) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined || m[0] === '<') { top.c.push(m[5] ?? '<'); continue; }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (m[1]) { for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack.length = i; break; } continue; }
    const node = { tag, a: attrs(m[3]), c: [] }; top.c.push(node);
    if (tag === 'script' || tag === 'style') { const end = html.indexOf('</' + tag, re.lastIndex); re.lastIndex = end < 0 ? html.length : html.indexOf('>', end) + 1; continue; }
    if (!VOID.has(tag) && !m[4]) stack.push(node);
  }
  return root;
}

const find = (n, test) => { if (typeof n === 'string') return null; if (test(n)) return n; for (const c of n.c) { const r = find(c, test); if (r) return r; } return null; };
// Charts are drawn from data that the page also gives as text (the timeline, the lists), so they are left out.
const CHART = /(^|\s)(wm|hm|ix-row|ix-cells|spark|dots|pbars|cal|heat|gx__svg)(\s|$)/;
const hidden = n => 'hidden' in n.a || 'data-md-skip' in n.a || n.a['aria-hidden'] === 'true' || /\b(js-only|skip|visually-hidden|sr-only)\b/.test(n.a.class || '') || CHART.test(n.a.class || '');

function abs(href, base) { try { return new URL(href, base).href; } catch (_) { return href; } }
const inlineText = s => s.replace(/\s+/g, ' ');
const escMd = s => s.replace(/([\\`*_[\]])/g, '\\$1');

function inline(nodes, ctx) {
  let out = '', prev = null;
  for (const n of nodes) {
    if (typeof n === 'string') { out += escMd(inlineText(decode(n))); continue; }
    if (SKIP.has(n.tag) || hidden(n)) continue;
    // Elements that sit side by side without spaces in the HTML (chips, labels, counts) get a gap; links a dot.
    if (out && !/\s$/.test(out) && n.tag !== 'br') {
      const same = prev && prev.tag === n.tag && (prev.a.class || '') === (n.a.class || '');
      out += n.tag === 'a' && /\)$/.test(out) ? ' · ' : same && n.tag === 'span' ? ', ' : prev && /(^|\s)label(\s|$)/.test(prev.a.class || '') ? ': ' : ' ';
    }
    prev = n;
    const inner = () => inline(n.c, ctx).trim();
    switch (n.tag) {
      case 'br': out += '  \n'; break;
      case 'strong': case 'b': { const t = inner(); if (t) out += '**' + t + '**'; break; }
      case 'em': case 'i': { const t = inner(); if (t) out += '*' + t + '*'; break; }
      case 'code': case 'kbd': out += '`' + decode(textOf(n)).replace(/`/g, '\u02cb') + '`'; break;
      case 'img': if (n.a.alt) out += '![' + escMd(n.a.alt) + '](' + abs(n.a.src || '', ctx.base) + ')'; break;
      case 'a': {
        const t = inner(); const h = n.a.href;
        if (!t) break;
        out += h && !/^(javascript:|#$)/.test(h) ? '[' + t + '](' + abs(h, ctx.base) + ')' : t;
        break;
      }
      default: out += (BLOCK.has(n.tag) ? ' ' : '') + inline(n.c, ctx) + (BLOCK.has(n.tag) ? ' ' : '');
    }
  }
  return out;
}
const textOf = n => typeof n === 'string' ? n : n.c.map(textOf).join('');

function blocks(nodes, ctx, depth = 0) {
  const out = []; let para = [];
  const flush = () => { const t = inline(para, ctx).replace(/[ \t]+/g, ' ').trim(); if (t) out.push(t); para = []; };
  for (const n of nodes) {
    if (typeof n === 'string' || !BLOCK.has(n.tag)) { if (typeof n !== 'string' && (SKIP.has(n.tag) || hidden(n))) continue; para.push(n); continue; }
    flush();
    if (hidden(n) || (n.tag === 'nav' && depth === 0 && /Breadcrumb|Site|More pages|Profiles/.test(n.a['aria-label'] || ''))) continue;
    const t = n.tag;
    if (/^h[1-6]$/.test(t)) { const s = inline(n.c, ctx).replace(/\s+/g, ' ').trim(); if (s) out.push('#'.repeat(+t[1]) + ' ' + s); }
    else if (t === 'hr') out.push('---');
    else if (t === 'pre') out.push('```\n' + decode(textOf(n)).replace(/\n+$/, '') + '\n```');
    else if (t === 'blockquote') { const b = blocks(n.c, ctx, depth + 1).join('\n\n'); if (b) out.push(b.split('\n').map(l => '> ' + l).join('\n')); }
    else if (t === 'ul' || t === 'ol') {
      let i = 0; const items = [];
      for (const li of n.c) {
        if (typeof li === 'string' || li.tag !== 'li' || hidden(li)) continue;
        const b = blocks(li.c, ctx, depth + 1).join('\n\n'); if (!b) continue;
        const mark = t === 'ol' ? (++i) + '. ' : '- ';
        items.push(mark + b.split('\n').map((l, k) => k ? (l ? ' '.repeat(mark.length) + l : '') : l).join('\n'));
      }
      if (items.length) out.push(items.join('\n'));
    }
    else if (t === 'dl') {
      const lines = []; let term = '';
      for (const d of n.c) {
        if (typeof d === 'string') continue;
        const holder = d.tag === 'div' ? d.c.filter(x => typeof x !== 'string') : [d];
        for (const x of holder) {
          if (x.tag === 'dt') term = inline(x.c, ctx).replace(/\s+/g, ' ').trim();
          else if (x.tag === 'dd') { const v = inline(x.c, ctx).replace(/\s+/g, ' ').trim(); if (v) lines.push('- ' + (term ? '**' + term.replace(/[.:]$/, '') + ':** ' : '') + v); term = ''; }
        }
      }
      if (lines.length) out.push(lines.join('\n'));
    }
    else if (t === 'table') {
      const rows = []; const walk = x => { if (typeof x === 'string') return; if (x.tag === 'tr') rows.push(x.c.filter(c => typeof c !== 'string' && /^t[hd]$/.test(c.tag)).map(c => inline(c.c, ctx).replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim())); else x.c.forEach(walk); };
      walk(n);
      if (rows.length) out.push(['| ' + rows[0].join(' | ') + ' |', '|' + rows[0].map(() => ' --- |').join(''), ...rows.slice(1).map(r => '| ' + r.join(' | ') + ' |')].join('\n'));
    }
    else if (t === 'summary') { const s = inline(n.c, ctx).replace(/\s+/g, ' ').trim(); if (s) out.push('**' + s + '**'); }
    else out.push(...blocks(n.c, ctx, depth + 1));
  }
  flush();
  return out.filter(Boolean);
}

// The whole Markdown file for one page: title, summary, where it lives, then the page's main content.
export function pageMarkdown(html, { url, site }) {
  const doc = parse(html);
  const title = decode((html.match(/<title>([^<]*)<\/title>/) || [])[1] || '').trim();
  const desc = decode((html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '').trim();
  const canonical = decode((html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || url);
  const main = find(doc, n => n.tag === 'main') || find(doc, n => n.tag === 'body') || doc;
  let body = blocks(main.c, { base: url }).join('\n\n');
  // The page's own h1 is the file's title.
  const h1 = body.match(/^# .*$/m);
  const name = title.split(' \u00b7 ')[0];
  // The file is titled like the page; a page heading that says something else stays as its first bold line.
  const head = ['# ' + name, ''];
  if (h1) body = h1[0].slice(2).trim() === name ? body.replace(h1[0] + '\n\n', '').replace(h1[0], '') : body.replace(h1[0], '**' + h1[0].slice(2) + '**');
  if (desc) head.push('> ' + desc, '');
  head.push('Page: ' + url + (canonical !== url ? ' (first published at ' + canonical + ')' : ''), 'By Adeel Ahmad · ' + site + ' · Site index for AI tools: ' + site + 'llms.txt', '');
  return (head.join('\n') + '\n' + body.trim() + '\n').replace(/\n{3,}/g, '\n\n');
}

// The CV page shows the PDF; its Markdown gives the same CV as text (data/cv.json, the source of the PDF's wording).
export function cvMarkdown(cv) {
  if (!cv) return '';
  const o = ['## ' + cv.headline, '', cv.location, '', ...cv.summary.flatMap(p => [p, '']), '## Experience', ''];
  for (const e of cv.experience) o.push('### ' + e.role + ', ' + e.org, '', e.place + ' · ' + e.when, '', ...e.points.map(p => '- ' + p), '');
  if (cv.projects && cv.projects.length) { o.push('## Projects', ''); for (const [t, d] of cv.projects) o.push('- **' + t + ':** ' + d); o.push(''); }
  if (cv.skills && cv.skills.length) { o.push('## Skills', ''); for (const [t, d] of cv.skills) o.push('- **' + t + ':** ' + d); o.push(''); }
  if (cv.education && cv.education.length) { o.push('## Education and certification', ''); for (const [t, d] of cv.education) o.push('- **' + t + ':** ' + d); o.push(''); }
  return o.join('\n');
}
