import test from 'node:test';
import assert from 'node:assert/strict';
import {sitemap,sources} from '../scripts/pages.mjs';

const page=(url,extra='')=>'<html><head><link rel="canonical" href="'+url+'">'+extra+'</head></html>';
const site='https://example.test/';

test('every page with a canonical on the site is listed, Medium-canonical posts are not', () => {
  const xml=sitemap({site,today:'2026-01-01',files:{
    'index.html':page(site),
    'garden/a/b/index.html':page(site+'garden/a/b/'),
    'blog/x/index.html':page('https://medium.com/x'),
    'hidden/index.html':page(site+'hidden/','<meta name="robots" content="noindex">'),
    'styles.css':'x'
  }});
  assert.match(xml,/<loc>https:\/\/example\.test\/<\/loc>/);
  assert.match(xml,/garden\/a\/b\//);
  assert.doesNotMatch(xml,/medium|hidden/);
  assert.match(xml,/timeline\.md/);
});

test('garden topic pages date from their own Markdown file', () => {
  assert.deepEqual(sources('garden/ai/models/index.html'),['garden/ai/models.md']);
  assert.equal(sources('blog/index.html'),null);
});
