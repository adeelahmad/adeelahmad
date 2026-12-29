import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildGraph,placeSkill} from '../scripts/graph.mjs';
import {loadGarden} from '../scripts/garden.mjs';
import {gardenTree} from '../src/render.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));

test('skills land in a theme by name, then by the area they are listed under',()=>{
  assert.deepEqual(placeSkill('MCP').themes,['Agents and coding assistants']);
  assert.deepEqual(placeSkill('LoRA').topics,[['Language models','Fine-tuning']]);
  assert.deepEqual(placeSkill('Python',{domain:'Programming & software'}).themes,['Developer tools']);
  // A garden sub-topic only counts inside a theme the skill already has.
  assert.ok(!placeSkill('Backup and restore').topics.some(([t])=>t==='Web and apps'));
  assert.deepEqual(placeSkill('Mentoring').themes,[]);
});

test('the graph joins every public item and nothing floats alone',()=>{
  const D=read('data/public-timeline.json');
  const M=read('data/medium.json');
  const g=buildGraph({timeline:D,medium:M,writingLinks:read('data/writing-links.json'),publications:read('data/publications.json'),interests:read('data/interests.json'),garden:{topics:loadGarden(new URL('../garden',import.meta.url).pathname)},gardenTree});
  const deg=g.nodes.map(()=>0);g.edges.forEach(([a,b])=>{assert.ok(a!==b&&g.nodes[a]&&g.nodes[b]);deg[a]++;deg[b]++;});
  assert.deepEqual(g.nodes.filter((n,i)=>!deg[i]).map(n=>n.id),[]);
  const count=t=>g.nodes.filter(n=>n.type===t).length;
  assert.equal(count('entry'),D.events.length);
  assert.equal(count('project'),D.projects.length);
  assert.equal(count('post'),M.posts.length);
  assert.equal(count('theme'),13);
  assert.equal(new Set(g.nodes.map(n=>n.id)).size,g.nodes.length);
  // Links are site paths, in-page anchors or public https addresses only.
  for(const n of g.nodes){
    if(n.href)assert.match(n.href,/^(https:\/\/|#milestone-\d{3}$|#projects$|[a-z0-9-]+\/)/,n.id);
    for(const x of n.links||[])assert.match(x.url,/^https:\/\//);
  }
});

test('whenOf reads dates and leaves the rest undated', async () => {
  const { whenOf } = await import('../scripts/graph.mjs');
  assert.equal(whenOf('2024-03-01'), '2024-03-01');
  assert.equal(whenOf('Oct 2006'), '2006-10');
  assert.equal(whenOf('2013 to 2022'), '2013');
  assert.equal(whenOf('Grade 8'), '');
});

test('graphMarkdown puts Adeel first and lists each kind with dates', async () => {
  const { graphMarkdown } = await import('../scripts/graph.mjs');
  const g = { asOf: '2026-12-29', nodes: [
    { id: 'me', type: 'me', label: 'Adeel Ahmad' },
    { id: 'theme:x', type: 'theme', label: 'X', href: 'garden/x/', when: '2010' },
    { id: 'skill:y', type: 'skill', label: 'Y' },
  ], edges: [[0, 1], [1, 2]], tour: [] };
  const md = graphMarkdown(g);
  assert.ok(md.indexOf('## Adeel Ahmad') < md.indexOf('## Themes'));
  assert.match(md, /\[X\]\(https:\/\/adeelahmad\.net\/garden\/x\/\) \(2010\)\. Skills: Y\./);
  assert.match(md, /- Y \(undated\)\. Themes: X\./);
});
