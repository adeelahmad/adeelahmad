import test from 'node:test';
import assert from 'node:assert/strict';
import {imageOf,iconName,imgName} from '../scripts/fetch-images.mjs';
import {isSpam,pageText} from '../scripts/spam.mjs';

test('the page picture comes from Open Graph, Twitter or schema.org, https only', () => {
  assert.equal(imageOf('<meta property="og:image" content="/a.png">','https://x.test/p'),'https://x.test/a.png');
  assert.equal(imageOf('<meta name="twitter:image" content="https://y.test/b.jpg">','https://x.test/'),'https://y.test/b.jpg');
  assert.equal(imageOf('<script type="application/ld+json">{"image":{"url":"https://z.test/c.png"}}</script>','https://x.test/'),'https://z.test/c.png');
  assert.equal(imageOf('<meta property="og:image" content="http://x.test/a.png">','https://x.test/'),'');
  assert.equal(imageOf('<p>none</p>','https://x.test/'),'');
});

test('file names are safe and stable', () => {
  assert.match(imgName('https://x.test/a'),/^[0-9a-f]{16}\.webp$/);
  assert.equal(imgName('https://x.test/a'),imgName('https://x.test/a'));
  assert.equal(iconName('dev.to'),'dev.to.webp');
});

test('pages taken over by gambling spam are spotted from their title', () => {
  assert.ok(isSpam(pageText('<title>SLOT DEPO 5K: Link Bandar Slot Gacor</title>')));
  assert.ok(isSpam(pageText('<meta name="description" content="เว็บสล็อต ทดลองเล่น">')));
  assert.ok(!isSpam(pageText('<title>Operate and Manage Kubernetes easily</title><meta name="description" content="CASino single sign on for Rails">')));
});
