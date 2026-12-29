import { pageMarkdown, cvMarkdown } from './markdown.mjs';
/* seo.mjs: structured data (schema.org JSON-LD) for every rendered page, so search engines and AI
   assistants can tell who the site is about, what each page is and where it sits. No dependencies.
   It reads what render.mjs already wrote (title, description, canonical, breadcrumb) and adds one
   <script type="application/ld+json"> before </head>. Data blocks are not run, so the CSP is unchanged. */

const text = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const attr = (html, re) => text((html.match(re) || [])[1]);

// Facts for the Person entry. Only things the site itself already says.
export function person(SITE, D) {
  return {
    '@type': 'Person',
    '@id': SITE.url + '#person',
    name: SITE.name,
    url: SITE.url,
    image: SITE.url + 'og-image.jpg',
    jobTitle: 'Staff platform engineer',
    description: 'Staff platform engineer in Melbourne, working on AI and identity. Before that, tech lead on a clinical AI product, and for nine years he ran his own consultancy, Xoho Tech. Most of his projects are tools he built for his own use.',
    address: { '@type': 'PostalAddress', addressLocality: 'Melbourne', addressRegion: 'Victoria', addressCountry: 'AU' },
    knowsAbout: Object.keys((D && D.domains) || {}).map(s => s.replace(/&/g, 'and')),
    sameAs: [SITE.links.github, SITE.links.linkedin, SITE.links.medium, 'https://adeelahmadch.medium.com/', 'https://huggingface.co/adeelahmad']
  };
}

// Breadcrumb items from the page's own breadcrumb nav: Home, each label item, then the page itself.
function crumbs(html, pageUrl, SITE, name) {
  const nav = (html.match(/<nav class="crumbs" aria-label="Breadcrumb">([\s\S]*?)<\/nav>/) || [])[1];
  if (!nav) return null;
  const items = [[SITE.name, SITE.url]];
  const re = /<(a|span)\b([^>]*)>([\s\S]*?)<\/\1>/g; let m, first = true;
  while ((m = re.exec(nav))) {
    if (first) { first = false; continue; } // the site name, already Home
    const t = text(m[3]); if (!t || t === '/') continue;
    const href = (m[2].match(/href="([^"]*)"/) || [])[1];
    items.push([t, href ? new URL(href.replace(/&amp;/g, '&'), pageUrl).href : pageUrl]);
  }
  if (items[items.length - 1][1] !== pageUrl) items.push([name, pageUrl]);
  return { '@type': 'BreadcrumbList', itemListElement: items.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: u })) };
}

const COLLECTIONS = /^(blog|publications|garden|skills|interests)\b/;

export function jsonLd(rel, html, data, SITE, image = '') {
  const pageUrl = SITE.url + rel.replace(/index\.html$/, '');
  const title = attr(html, /<title>([^<]*)<\/title>/);
  const name = title.split(' · ')[0];
  const description = attr(html, /<meta name="description" content="([^"]*)"/);
  const canonical = attr(html, /<link rel="canonical" href="([^"]*)"/) || pageUrl;
  const P = { '@id': SITE.url + '#person' };
  const graph = [
    { '@type': 'WebSite', '@id': SITE.url + '#website', url: SITE.url, name: SITE.name, inLanguage: 'en-AU', author: P, publisher: P },
    person(SITE, data.timeline)
  ];
  const page = { '@type': 'WebPage', '@id': pageUrl + '#page', url: pageUrl, name, description, inLanguage: 'en-AU', isPartOf: { '@id': SITE.url + '#website' }, author: P };
  if (image) page.primaryImageOfPage = { '@type': 'ImageObject', url: image, width: 1200, height: 630 };
  if (rel === 'index.html') Object.assign(page, { '@type': 'ProfilePage', name: title, mainEntity: P, about: P });
  else if (rel === 'cv/index.html') Object.assign(page, { '@type': 'ProfilePage', mainEntity: P, about: P });
  else if (COLLECTIONS.test(rel) && rel.split('/').length <= 3 && !/^blog\/[^/]+\/index\.html$/.test(rel) && !/^publications\/[^/]+\/index\.html$/.test(rel)) page['@type'] = 'CollectionPage';
  const bc = crumbs(html, pageUrl, SITE, name);
  if (bc) { bc['@id'] = pageUrl + '#breadcrumb'; page.breadcrumb = { '@id': bc['@id'] }; graph.push(bc); }

  let m;
  if ((m = rel.match(/^blog\/([^/]+)\/index\.html$/))) {
    const p = (data.medium.posts || []).find(x => x.slug === m[1]);
    if (p) {
      const post = { '@type': 'BlogPosting', '@id': pageUrl + '#post', headline: p.title, description: p.excerpt || undefined, datePublished: p.date, url: canonical, mainEntityOfPage: canonical, author: P, publisher: P, inLanguage: 'en', keywords: (p.topics || []).map(t => t.replace(/-/g, ' ')).join(', ') || undefined };
      const img = data.covers && data.covers[p.id]; if (img && /^https:/.test(img)) post.image = img;
      page.mainEntity = { '@id': post['@id'] }; graph.push(post);
    }
  } else if ((m = rel.match(/^publications\/([^/]+)\/index\.html$/))) {
    const p = ((data.publications && data.publications.items) || []).find(x => x.id === m[1]);
    if (p) {
      const work = { '@type': 'CreativeWork', '@id': pageUrl + '#work', name: p.title, description: p.summary, dateCreated: p.date, author: P, inLanguage: 'en' };
      if (p.type === 'Talk') {
        work['@type'] = 'PresentationDigitalDocument';
        work.publisher = { '@type': 'Organization', name: p.venue };
      }
      if (p.video) work.video = { '@type': 'VideoObject', name: p.title, description: p.summary, embedUrl: 'https://www.youtube-nocookie.com/embed/' + p.video, url: 'https://www.youtube.com/watch?v=' + p.video, thumbnailUrl: 'https://i.ytimg.com/vi/' + p.video + '/hqdefault.jpg', uploadDate: p.date };
      page.mainEntity = { '@id': work['@id'] }; graph.push(work);
    }
  } else if ((m = rel.match(/^projects\/([^/]+)\/index\.html$/))) {
    const W = (data.walkthroughs || []).find(x => x.slug === m[1]);
    const proj = W && (data.timeline.projects || []).find(p => p.page && p.page.includes('projects/' + W.slug));
    const repo = proj && (proj.links || []).map(l => l.url).find(u => /^https:\/\/github\.com\//.test(u));
    if (W) {
      const sw = { '@type': 'SoftwareSourceCode', '@id': pageUrl + '#software', name: proj ? proj.name : W.title, description: W.summary, author: P, codeRepository: repo || undefined };
      page.mainEntity = { '@id': sw['@id'] }; graph.push(sw);
    }
  }
  graph.splice(1, 0, page);
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json}</script>\n`;
}

// Which share card (static/og/<name>.jpg, made by scripts/og-images.mjs) a page uses. Sections share one card;
// the talk, the project walkthrough and each saved post get their own.
export function ogImageFor(rel) {
  if (rel === 'index.html') return 'home';
  let m;
  if ((m = rel.match(/^blog\/([^/]+)\/index\.html$/))) return 'post-' + m[1].replace(/-[0-9a-f]{8,}$/, '').slice(0, 60).replace(/-+$/, '');
  if ((m = rel.match(/^projects\/([^/]+)\/index\.html$/))) return 'project-' + m[1];
  if ((m = rel.match(/^publications\/([^/]+)\/index\.html$/))) return m[1];
  if ((m = rel.match(/^(blog|publications|garden|interests|graph|cv|skills)\//))) return m[1];
  return '';
}

// Links that leave the site open in a new tab (Adeel, 2026-12-29), with rel="noopener". site.js does the same
// for links that scripts add later.
export function externalLinksNewTab(html, host) {
  return html.replace(/<a\b([^>]*?)\shref="(https?:\/\/[^"]+)"([^>]*)>/g, (all, pre, href, post) => {
    let h; try { h = new URL(href.replace(/&amp;/g, '&')).hostname; } catch (_) { return all; }
    if (h === host || h === 'www.' + host) return all;
    let attrs = pre + post;
    if (!/\starget=/.test(attrs)) attrs += ' target="_blank"';
    if (/\srel="/.test(attrs)) attrs = attrs.replace(/\srel="([^"]*)"/, (x, r) => ' rel="' + (/\bnoopener\b/.test(r) ? r : (r + ' noopener').trim()) + '"');
    else attrs += ' rel="noopener"';
    return '<a href="' + href + '"' + attrs + '>';
  });
}

// Each page gets a Markdown copy at <page>/index.md (src/markdown.mjs), a rel="alternate" link to it, and a quiet
// "Copy Markdown" control in the header: a plain link to the file without JavaScript; site.js makes it copy.
const MD_ICON = '<svg class="nicon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path class="ln" pathLength="1" d="M8.5 7.5L4 12l4.5 4.5"/><path class="ln" pathLength="1" d="M15.5 7.5L20 12l-4.5 4.5"/><circle class="nd" cx="12" cy="12" r="1.75" fill="currentColor" stroke="none"/></svg>';
export const mdPath = rel => rel.replace(/index\.html$/, 'index.md');

export function addJsonLd(out, data, SITE) {
  const og = new Set(data.ogImages || []);
  for (const rel of Object.keys(out)) {
    if (!rel.endsWith('.html')) continue;
    let html = externalLinksNewTab(out[rel], SITE.domain);
    const card = ogImageFor(rel);
    if (og.has(card)) {
      const alt = ((html.match(/<title>([^<]*)<\/title>/) || [])[1] || SITE.name).split(' · ')[0] + ' \u2014 ' + SITE.name + ', ' + SITE.domain;
      html = html.replace(/<meta property="og:image" content="[^"]*">\n<meta property="og:image:width" content="600">\n<meta property="og:image:height" content="600">\n<meta property="og:image:alt" content="[^"]*">\n<meta name="twitter:card" content="summary">/,
        `<meta property="og:image" content="${SITE.url}og/${card}.jpg">\n<meta property="og:image:type" content="image/jpeg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="${alt}">\n<meta name="twitter:card" content="summary_large_image">`);
    }
    if (rel !== '404.html' && rel.endsWith('index.html')) {
      const md = mdPath(rel), mdUrl = SITE.url + md;
      if (!out[md]) out[md] = pageMarkdown(html, { url: SITE.url + rel.replace(/index\.html$/, ''), site: SITE.url }) + (rel === 'cv/index.html' ? '\n' + cvMarkdown(data.cv) : '');
      html = html.replace('</head>', `<link rel="alternate" type="text/markdown" title="This page as Markdown" href="${mdUrl}">\n</head>`)
        .replace('<button type="button" class="btn-theme', `<a class="btn-md" href="/${md}" data-copy-md aria-label="This page as Markdown" title="This page as Markdown, for AI tools">${MD_ICON}<span data-copy-md-label>Markdown</span></a>\n    <button type="button" class="btn-theme`);
    }
    if (rel !== '404.html') html = html.replace('</head>', jsonLd(rel, html, data, SITE, og.has(card) ? SITE.url + 'og/' + card + '.jpg' : '') + '</head>');
    out[rel] = html;
  }
  return out;
}
