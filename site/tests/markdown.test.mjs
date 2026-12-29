import test from 'node:test';
import assert from 'node:assert/strict';
import { pageMarkdown } from '../src/markdown.mjs';
import { securityTxt } from '../scripts/pages.mjs';

const page = `<!doctype html><html><head><title>Garden · Adeel Ahmad</title><meta name="description" content="What I read.">
<link rel="canonical" href="https://adeelahmad.net/garden/"></head><body><header><nav aria-label="Site"><a href="/">Home</a></nav></header>
<main id="main"><h1>Garden</h1><p>Links I <strong>saved</strong>, see <a href="../cv/">my CV</a>.</p>
<div class="wm"><a href="#x">3</a></div><button>Filter</button><div class="js-only">Search</div><svg><text>chart</text></svg>
<ul><li><a href="https://example.com/a">A post</a> <span class="count">2</span></li></ul><p><span class="label">Skills</span><span>Go</span><span>Rust</span></p></main>
<footer>footer text</footer></body></html>`;

test('a page becomes Markdown from its main content only', () => {
  const md = pageMarkdown(page, { url: 'https://adeelahmad.net/garden/', site: 'https://adeelahmad.net/' });
  assert.match(md, /^# Garden\n\n> What I read\.\n/);
  assert.match(md, /Links I \*\*saved\*\*, see \[my CV\]\(https:\/\/adeelahmad\.net\/cv\/\)\./);
  assert.match(md, /- \[A post\]\(https:\/\/example\.com\/a\) 2/);
  assert.match(md, /Skills: Go, Rust/);
  for (const gone of ['Filter', 'Search', 'chart', 'footer text', 'Home', '](#x)']) assert.ok(!md.includes(gone), gone);
});

test('security.txt has a contact and an expiry within a year', () => {
  const now = new Date('2026-12-29T10:00:00Z');
  const t = securityTxt({ site: 'https://adeelahmad.net/', contact: 'https://www.linkedin.com/in/x/', now });
  assert.match(t, /^Contact: https:\/\/www\.linkedin\.com\/in\/x\/$/m);
  const exp = new Date(t.match(/^Expires: (.+)$/m)[1]);
  assert.ok(exp > now && exp - now < 365 * 864e5);
  assert.ok(!/@/.test(t), 'no email address');
});
