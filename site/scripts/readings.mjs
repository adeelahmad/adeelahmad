// Readings and bookmarks for the garden: what I saved to read, sorted into the same themes as my GitHub stars.
// Only a title, a public link, a month and themes are kept. Anything that looks private is dropped here, before it is saved.
import { themesOf, THEMES } from './interests.mjs';

// Hosts that are private, personal or behind a login. Subdomains count too.
const DENY_HOSTS = ['mail.google.com', 'docs.google.com', 'drive.google.com', 'meet.google.com', 'accounts.google.com', 'calendar.google.com', 'colab.research.google.com', 'photos.google.com', 'myaccount.google.com', 'console.cloud.google.com', 'www.google.com', 'google.com', 'chat.openai.com', 'chatgpt.com', 'claude.ai', 'gemini.google.com', 'otter.ai', 'linkedin.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'reddit.com', 'amazon.com', 'amazon.com.au', 'olx.com.pk', 'ebay.com', 'ebay.com.au', 'gumtree.com.au', 'notion.so', 'notion.site', 'slack.com', 'zoom.us', 'teams.microsoft.com', 'office.com', 'sharepoint.com', 'onedrive.live.com', 'dropbox.com', 'icloud.com', 'console.aws.amazon.com', 'signin.aws.amazon.com', 'portal.azure.com', 'app.netlify.com', 'vercel.com', 'dash.cloudflare.com', 'my.nextdns.io', 'web.whatsapp.com', 'whatsapp.com', 'telegram.org', 'paypal.com', 'stripe.com', 'nomad.menu', 'cloudron.io', 'xoho.team', 'xoho.dev', 'xoho.tech',
  // Repositories are on the interests page from my stars; a bookmarked repo or gist may be private. Unlisted videos and
  // sign-in-only sites are left out too.
  'github.com', 'gist.github.com', 'gitee.com', 'gitlab.com', 'bitbucket.org', 'youtube.com', 'youtu.be', 'vimeo.com', 'learning.oreilly.com', 'platform.openai.com', 'hub.docker.com', 'rentry.org', 'pastebin.com', 'browser.geekbench.com',
  // Work tools, job and exam sites, account pages and my own servers: they say more about me than about a topic.
  'dev.azure.com', 'visualstudio.com', 'atlassian.net', 'myworkdayjobs.com', 'workable.com', 'seek.com.au', 'upwork.com', 'freelancer.com', 'pearsonvue.com', 'examtopics.com', 'udemy.com', 'acloud.guru', 'giac.org', 'sans.org', 'apple.com', 'discord.com', 'csb.app', 'codesandbox.io', 'stackblitz.com', 'replit.com', 'armconverter.com', 'mashable.com', 'makeuseof.com', 'freshdesk.com', 'isrv.tech', 'getvectorai.com', 'adeelahmad.net', 'google.com.au', 'greenstonefs.com.au', 'aemo.com.au', 'cybernest.co', 'cybernest.com', 'shodan.io', 'censys.io', 'crt.sh', 'heimdall.site', 'gitpod.io', 'hubl.in', 'crt.sh', 'pulse.aws', 'wireshak.dev'];
// My own and my employers' servers, family domains, tunnels to someone's machine, and raw files.
const DENY_HOST_RX = /xoho|chaudhry|ethicspoint|runpod|ngrok|trycloudflare|loca\.lt|(?:^|\.)iu\.edu$|githubusercontent|ctfassets|\.ts\.net$|duckdns|dyndns|no-ip/i;
// Sub-domains that are usually someone's private app or a sign-in page.
const DENY_SUB = /^(?:login|auth|sso|id|my|portal|app|apps|dashboard|console|admin|account|accounts|mail|webmail|vpn|intranet|confluence|jira|wiki-internal|staging|uat|dev-|test|testing)\./i;
const DENY_TLDS = ['.gov', '.gov.au', '.gov.pk', '.local', '.lan', '.internal', '.home', '.test'];
const DENY_PATH = /(?:^|[\/_.-])(?:login|log-in|signin|sign-in|signup|sign-up|logout|auth|oauth|sso|account|accounts|admin|dashboard|settings|console|billing|invoice|checkout|cart|invite|inbox|preferences|profile|me)(?:$|[\/_.?#-])/i;
const DENY_QUERY = /[?&#](?:token|key|apikey|api_key|access_token|auth|code|sig|signature|session|sid|password|pwd|secret|email|invite|share|usp|ref_src)=/i;
// Titles about my own job search, money, health, family or legal matters stay private.
const DENY_TITLE = /\b(?:interview|interviews|resume|résumé|cv|salary|salaries|job|jobs|hiring|recruit\w*|career|layoffs?|visa|immigration|citizenship|lawyer|court|tax|taxes|mortgage|loan|bank account|rent|doctor|medical|health|pregnan\w*|baby|wedding|dating|family|kids|roms?|torrents?|crack|keygen|warez|nsfw|porn\w*|casino|betting|login|log in|sign in|inbox|invoice|exam|exams|therapy|therapist|financing|activation lock|decrypted|dashboard|my apps|handbook|employee|waitlist|error|not found|404|hcloud|\w+\.local|\w+\.lan|\w+\.internal)\b/i;

export function publicUrl(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase();
  if (/^[\d.]+$/.test(h) || h.includes(':') || h === 'localhost' || !h.includes('.')) return null;
  if (DENY_HOSTS.some(d => h === d || h.endsWith('.' + d)) || DENY_TLDS.some(t => h.endsWith(t))) return null;
  if (DENY_SUB.test(h) || DENY_HOST_RX.test(h)) return null;
  if (DENY_PATH.test(u.pathname) || DENY_QUERY.test(u.search + u.hash)) return null;
  u.hash = '';
  // Tracking parameters carry nothing a reader needs.
  for (const k of [...u.searchParams.keys()]) if (/^(?:utm_|fbclid|gclid|source|sk|mc_|ref$)/i.test(k)) u.searchParams.delete(k);
  return u.toString();
}

export function publicTitle(raw) {
  let t = String(raw || '').replace(/\s+/g, ' ').trim();
  // A Medium URL slug saved as the title: turn it back into words.
  if (/^[a-z0-9]+(?:-[a-z0-9]+){2,}$/i.test(t)) { t = t.replace(/-[0-9a-f]{10,12}$/, '').replace(/-/g, ' '); t = t[0].toUpperCase() + t.slice(1); }
  t = t.replace(/\s*\|\s*by [^|]+\|[^|]*\|\s*Medium$/i, '').replace(/\s*[|\u2013-]\s*Medium$/i, '').trim();
  if (t.length < 8 || t.length > 200 || DENY_TITLE.test(t) || /@|\b\d{6,}\b/.test(t)) return null;
  return t;
}

// items: [{title, url, date (YYYY-MM-DD or ''), kind}] → saved entries, newest first, one per link.
export function curate(items) {
  const seen = new Map();
  for (const it of items) {
    const url = publicUrl(it.url), title = publicTitle(it.title);
    if (!url || !title) continue;
    const themes = themesOf({ name: '', description: title + ' ' + new URL(url).pathname.replace(/[\/_-]+/g, ' '), topics: [] });
    if (!themes.length) continue;
    const key = url.replace(/\/$/, '').toLowerCase();
    const tkey = 't:' + title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seen.has(tkey) && seen.get(tkey) !== key) continue;
    seen.set(tkey, key);
    const month = /^\d{4}-\d{2}/.test(it.date || '') ? it.date.slice(0, 7) : '';
    const prev = seen.get(key);
    if (!prev || (month && (!prev.month || month < prev.month))) seen.set(key, { title, url, month, kind: it.kind, themes: themes.map(i => THEMES[i][0]) });
  }
  return [...seen.values()].filter(v => typeof v === 'object').sort((a, b) => (b.month || '').localeCompare(a.month || '') || a.title.localeCompare(b.title));
}
