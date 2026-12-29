import test from 'node:test';
import assert from 'node:assert/strict';
import {publicUrl,publicTitle,curate} from '../scripts/readings.mjs';
import {parseTopic,serializeTopic,place} from '../scripts/garden.mjs';
import {clean} from '../scripts/fetch-cards.mjs';
test('private and sign-in links are dropped',()=>{
  for(const u of ['http://example.com/a','https://192.168.2.50/x','https://localhost/x','https://mail.google.com/x','https://docs.google.com/d/1','https://my.nextdns.io/login','https://example.com/login','https://example.com/a?token=abc','https://github.com/acme/private','https://immi.homeaffairs.gov.au/x','https://user:pw@example.com/'])assert.equal(publicUrl(u),null,u);
  assert.equal(publicUrl('https://example.com/post?utm_source=x&ref=y#top'),'https://example.com/post');
});
test('personal titles are dropped and Medium suffixes cleaned',()=>{
  assert.equal(publicTitle('How to prepare for a Google interview'),null);
  assert.equal(publicTitle('Moving my visa application'),null);
  assert.equal(publicTitle('10 LangChain Concepts | by Someone | Jun, 2026 | Medium'),'10 LangChain Concepts');
  assert.equal(publicTitle('building-knowledge-graphs-with-gemini-2ce7bfb3c256'),'Building knowledge graphs with gemini');
});
test('curate keeps one themed entry per link and title',()=>{
  const out=curate([{title:'Fine-tuning an LLM on a Mac',url:'https://a.example/x',date:'2024-02-03',kind:'medium'},{title:'Fine-tuning an LLM on a Mac',url:'https://b.example/y',date:'2024-03-01',kind:'bookmark'},{title:'A recipe for soup tonight',url:'https://c.example/z',date:'',kind:'bookmark'}]);
  assert.equal(out.length,1);assert.equal(out[0].month,'2024-02');assert.ok(out[0].themes.includes('Language models'));
});
test('a topic file reads back the same after saving',()=>{
  const t={title:'Fine-tuning',intro:'Why I care.',links:[{title:'LoRA guide',url:'https://example.com/lora',month:'2024-02',note:'Good intro'},{title:'Old one',url:'https://example.com/old',month:'',note:''}]};
  assert.deepEqual(parseTopic(serializeTopic(t)),t);
  assert.equal(parseTopic(serializeTopic({title:'X',intro:'',links:[]})).intro,'');
});
test('links are placed in a theme and sub-topic',()=>{
  assert.deepEqual(place('Fine-tuning Llama with QLoRA','https://example.com/a'),{category:'Language models',topic:'Fine-tuning'});
  assert.deepEqual(place('Setting up WireGuard on a router','https://example.com/b'),{category:'Networks and proxies',topic:'VPN and tunnels'});
  assert.equal(place('A recipe for soup','https://example.com/c'),null);
});
test('descriptions drop code, addresses and markup',()=>{
  assert.equal(clean('root@node2# pvecm add 10.0.0.1 and some more words to pass the length check'),'');
  assert.equal(clean('&lt;p&gt;A plain sentence about tuning ZFS for databases, long enough to keep.&lt;/p&gt;'),'A plain sentence about tuning ZFS for databases, long enough to keep.');
});
