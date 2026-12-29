// Some saved links now land on gambling spam: the domain expired or was taken over. Those links are hidden from the
// garden (data/link-gone.json) instead of showing the spam's picture or text.
export const SPAM = /สล็อต|เว็บตรง|\bslot ?gacor\b|\bgacor\b|\btogel\b|\bjudi\b|\bbandar\b|\bslot depo\b|\bdeposit \d+ ?(?:ribu|k)\b|\bpgslot\b|\bufabet\b|\bbaccarat\b|\bsbobet\b|\bonline casino\b|\bcasino online\b|\bsitus\b|\bmaxwin\b|\brungkad\b/i;
export const isSpam = s => SPAM.test(String(s || ''));
// The text a page shows about itself: its title and descriptions.
export function pageText(html) {
  const t = (/<title[^>]*>([^<]{0,400})/i.exec(html) || [])[1] || '';
  const metas = [...html.matchAll(/<meta[^>]+(?:property|name)=["'](?:og:title|og:description|description|twitter:title|twitter:description)["'][^>]*>/gi)].map(m => (/content=["']([^"']*)["']/i.exec(m[0]) || [])[1] || '');
  return [t, ...metas].join(' ');
}
