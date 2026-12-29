// The site's own icon family, drawn for adeelahmad.net (method: Jaksenc/icon-design, MIT).
//
// Family rules
//   Grid     24 x 24 viewBox, live area 3.5 to 20.5.
//   Stroke   1.5 at 24 px; the menu draws at 15 px with stroke 1.75 (about 1.1 px), set in styles.css.
//   Ends     round caps and joins, corners r 2.
//   Paint    currentColor only, no fills except the node.
//   Node     every glyph has one solid dot (r 1.75 to 2.1): the point where the thing starts, grows or connects.
//            It is the recurring idea of the set and the part that moves on hover and for the current page.
// Strokes are class "ln" with pathLength 1, so CSS can draw them in; the dot is class "nd".
// To change one glyph, edit its paths below and run `node scripts/icon-sheet.mjs` to see the set at every size.

export const ICONS = {
  // menu
  projects: { ln: ['M4 6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M13 6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2z', 'M4 15a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z'], nd: [16.5, 16.5, 2.1] },
  blog: { ln: ['M15.2 4.8a1.9 1.9 0 0 1 2.7 0l1.3 1.3a1.9 1.9 0 0 1 0 2.7L9 19H5v-4z', 'M13.5 6.5l4 4', 'M13 19.5h4'], nd: [20, 19.5, 1.75] },
  publications: { ln: ['M9 6.5a3 3 0 0 1 6 0V11a3 3 0 0 1-6 0z', 'M5.5 11a6.5 6.5 0 0 0 13 0', 'M12 17.5v.5'], nd: [12, 20.25, 1.75] },
  garden: { ln: ['M12 20.5V10.5', 'M12 16c-.5-3.6-3-6-7.5-6 0 3.9 2.9 6 7.5 6z', 'M12 13.5c.5-3.6 3-6 7.5-6 0 3.9-2.9 6-7.5 6z', 'M7 20.5h10'], nd: [12, 6, 1.75] },
  interests: { ln: ['M11 3.5c.7 4.6 2.4 6.3 7 7-4.6.7-6.3 2.4-7 7-.7-4.6-2.4-6.3-7-7 4.6-.7 6.3-2.4 7-7z'], nd: [18.5, 18.25, 1.75] },
  graph: { ln: ['M4 6.5a2 2 0 1 0 4 0a2 2 0 1 0-4 0z', 'M16.5 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0z', 'M5 19a2 2 0 1 0 4 0a2 2 0 1 0-4 0z', 'M8.21 8.4L11.45 11.74', 'M16.59 8.17L15.27 11.58', 'M9.13 16.94L11.68 15.34'], nd: [13.5, 13.5, 1.9] },
  cv: { ln: ['M6 5.5a2 2 0 0 1 2-2h6l4.5 4.5v12a.5.5 0 0 1-.5.5H6.5a.5.5 0 0 1-.5-.5z', 'M14 3.5V8h4.5', 'M8.8 17.5c.6-1.6 1.8-2.5 3.2-2.5s2.6.9 3.2 2.5'], nd: [12, 11.75, 1.9] },
  // kinds of outside link, for links whose site has no icon of its own
  article: { ln: ['M4.5 6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z', 'M8 8.5h8', 'M8 12h8', 'M8 15.5h4.5'], nd: [16, 15.5, 1.75] },
  video: { ln: ['M3.5 7.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', 'M9.5 9.25v5.5l4.5-2.75z'], nd: [17.25, 8.75, 1.5] },
  code: { ln: ['M8.5 7.5L4 12l4.5 4.5', 'M15.5 7.5L20 12l-4.5 4.5'], nd: [12, 12, 1.9] },
  paper: { ln: ['M4.5 8.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2z', 'M8 3.5h9.5a2 2 0 0 1 2 2V16', 'M8 11h5', 'M8 14.5h2.5'], nd: [13.25, 14.5, 1.6] },
  tool: { ln: ['M4 8h8.5', 'M17.5 8H20', 'M4 16h2.5', 'M11.5 16H20', 'M13 8a2 2 0 1 0 4 0a2 2 0 1 0-4 0z'], nd: [9, 16, 2.1] },
  podcast: { ln: ['M8.6 15.4a4.8 4.8 0 0 1 0-6.8', 'M15.4 8.6a4.8 4.8 0 0 1 0 6.8', 'M5.6 18.4a9 9 0 0 1 0-12.8', 'M18.4 5.6a9 9 0 0 1 0 12.8'], nd: [12, 12, 1.9] },
  web: { ln: ['M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0z', 'M12 3.5c-2.4 2.4-3.6 5.2-3.6 8.5s1.2 6.1 3.6 8.5c2.4-2.4 3.6-5.2 3.6-8.5S14.4 5.9 12 3.5z', 'M3.5 12h5', 'M15.6 12h4.9'], nd: [12, 12, 1.75] },
  // garden topics, one per category (slug of site/garden/<category>/)
  'agents-and-coding-assistants': { ln: ['M6 9.5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z', 'M12 7.5V5.5', 'M9.75 12.5v1', 'M14.25 12.5v1', 'M3.5 12v3', 'M20.5 12v3'], nd: [12, 4.25, 1.75] },
  'language-models': { ln: ['M4 6.5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 3.5v-3.5H6a2 2 0 0 1-2-2z', 'M8 9h8', 'M8 12.5h4.5'], nd: [16, 12.5, 1.75] },
  'machine-learning-and-data': { ln: ['M4 20h16', 'M6.5 20v-5', 'M11 20v-8.5', 'M15.5 20V9.5'], nd: [15.5, 5.5, 1.9] },
  'speech-audio-and-video': { ln: ['M4 11v2', 'M7.5 8v8', 'M15 6.5v11', 'M18.5 9.5v5', 'M20.5 11.5v1'], nd: [11.25, 12, 1.9] },
  'search-notes-and-documents': { ln: ['M4.5 10.5a6 6 0 1 0 12 0a6 6 0 1 0-12 0z', 'M15 15l5 5'], nd: [10.5, 10.5, 1.9] },
  'security-and-privacy': { ln: ['M12 3.5l7 3v5c0 4.4-2.9 7.6-7 9-4.1-1.4-7-4.6-7-9v-5z'], nd: [12, 11.5, 1.9] },
  'networks-and-proxies': { ln: ['M3.5 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0z', 'M16.5 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0z', 'M16.5 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0z', 'M7.5 12h3', 'M13.6 10.6l3.1-3', 'M13.6 13.4l3.1 3'], nd: [12, 12, 1.9] },
  'cloud-and-infrastructure': { ln: ['M7 18.5a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 9a4.75 4.75 0 0 1 .5 9.5z'], nd: [12, 14, 1.75] },
  'servers-storage-and-virtual-machines': { ln: ['M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M4 15a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M7.5 7.5h4', 'M7.5 16.5h4'], nd: [16.5, 7.5, 1.5] },
  'apple-and-devices': { ln: ['M7 5.5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z', 'M10.5 6.5h3'], nd: [12, 17.25, 1.6] },
  'developer-tools': { ln: ['M3.5 6.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', 'M7.5 9.5l2.5 2.5-2.5 2.5', 'M12.5 15h4'], nd: [17.5, 8, 1.5] },
  'web-and-apps': { ln: ['M3.5 6.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', 'M3.5 9h17', 'M8 13h8', 'M8 16h5'], nd: [6.25, 6.75, 1.25] },
  databases: { ln: ['M5 6.5c0 1.66 3.13 3 7 3s7-1.34 7-3-3.13-3-7-3-7 1.34-7 3z', 'M5 6.5v11c0 1.66 3.13 3 7 3s7-1.34 7-3v-11', 'M5 12c0 1.66 3.13 3 7 3s7-1.34 7-3'], nd: [16, 17.75, 1.5] },
};

export function icon(k, size = 24, cls = 'nicon') {
  const I = ICONS[k];
  if (!I) return '';
  return `<svg class="${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${I.ln.map(d => `<path class="ln" pathLength="1" d="${d}"/>`).join('')}<circle class="nd" cx="${I.nd[0]}" cy="${I.nd[1]}" r="${I.nd[2]}" fill="currentColor" stroke="none"/></svg>`;
}

// Which default icon an outside link gets, from its address alone (used only when its site has no icon).
export function linkKind(url) {
  let u;
  try { u = new URL(url); } catch { return 'web'; }
  const h = u.hostname.replace(/^www\./, ''), p = u.pathname.toLowerCase();
  if (/(^|\.)(youtube\.com|youtu\.be|vimeo\.com|loom\.com|twitch\.tv|ted\.com)$/.test(h)) return 'video';
  if (/(podcast|anchor\.fm|overcast\.fm|pca\.st|simplecast|transistor\.fm|buzzsprout|libsyn)/.test(h) || /^\/(episode|show)s?\//.test(p) && /spotify\.com$/.test(h)) return 'podcast';
  if (/(^|\.)(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org|sr\.ht|gist\.github\.com|codepen\.io|codesandbox\.io|stackblitz\.com|replit\.com|huggingface\.co|kaggle\.com|stackoverflow\.com)$/.test(h)) return 'code';
  if (/(^|\.)(arxiv\.org|doi\.org|acm\.org|ieee\.org|springer\.com|sciencedirect\.com|researchgate\.net|semanticscholar\.org|openreview\.net|ssrn\.com|nature\.com|biorxiv\.org|paperswithcode\.com|handle\.net)$/.test(h) || /\.pdf$/.test(p)) return 'paper';
  if (/(^|\.)(npmjs\.com|pypi\.org|crates\.io|producthunt\.com|chromewebstore\.google\.com|addons\.mozilla\.org|apps\.apple\.com|play\.google\.com|marketplace\.visualstudio\.com|alternativeto\.net|hub\.docker\.com)$/.test(h)) return 'tool';
  if (/(^|\.)(medium\.com|substack\.com|dev\.to|hashnode\.dev|hackernoon\.com|wordpress\.com|blogspot\.com|ghost\.io|towardsdatascience\.com|news\.ycombinator\.com)$/.test(h) || /\/(blog|posts?|articles?|news)\//.test(p)) return 'article';
  return 'web';
}
