import test from 'node:test';
import assert from 'node:assert/strict';
import {topicOf,summarizeTopics,TOPICS} from '../scripts/topics.mjs';
const idx=n=>TOPICS.findIndex(t=>t[0]===n);

test('each repo goes in the one topic it matches best', () => {
  assert.equal(topicOf({name:'a/b',topics:['mcp','mcp-server']}),idx('Skills and MCP'));
  assert.equal(topicOf({name:'openai/whisper',description:'Robust speech recognition'}),idx('Speech and voice'));
  // A language tag alone loses to what the project is about.
  assert.equal(topicOf({name:'x/y',topics:['python','proxy','vpn']}),idx('Proxies and tunnels'));
  assert.equal(topicOf({name:'x/y',description:'nothing to see'}),-1);
});

test('the model keeps counts by day and only well-known public repos as examples', () => {
  const s=(name,at,stars,topics)=>({name,url:'https://github.com/'+name,starredAt:at,stars,language:'Go',topics});
  const m=summarizeTopics([s('a/vpn','2024-03-01T00:00:00Z',900,['vpn']),s('b/vpn','2024-03-01T05:00:00Z',10,['vpn']),s('c/db','2025-01-02T00:00:00Z',800,['database'])],'2025-02-01');
  assert.equal(m.total,3);
  const vpn=m.cats.findIndex(c=>c.n==='Proxies and tunnels');
  assert.deepEqual(m.cats[vpn].r,['a/vpn']);
  const i=m.days.findIndex((v,j)=>j%3===1&&v===vpn);
  assert.equal(m.days[i+1],2);
  assert.ok(m.eras.length===1&&m.eras[0].y==='2024–25'&&m.eras.every(e=>e.r.every(r=>r!=='b/vpn')));
  assert.match(m.headline,/2025/);
});
