import test from 'node:test';
import assert from 'node:assert/strict';
import {themesOf,summarize,columns,levels,fromEdge,THEMES} from '../scripts/interests.mjs';
const idx=name=>THEMES.findIndex(t=>t[0]===name);
test('themes come from topics and description words',()=>{
  assert.deepEqual(themesOf({name:'a/b',topics:['mcp'],description:''}),[idx('Agents and coding assistants')]);
  assert.ok(themesOf({name:'a/proxy-thing',topics:[],description:'A fast DNS tool'}).includes(idx('Networks and proxies')));
  assert.deepEqual(themesOf({name:'a/b',topics:[],description:'nothing here'}),[]);
});
test('summarize counts per year and names only popular public repos',()=>{
  const s=[{name:'x/big',url:'https://github.com/x/big',starredAt:'2024-03-01T00:00:00Z',stars:900,topics:['llm'],language:'Python'},
    {name:'x/small',url:'https://github.com/x/small',starredAt:'2024-04-01T00:00:00Z',stars:3,topics:['llm'],language:'Python'},
    {name:'x/small',url:'https://github.com/x/small',starredAt:'2024-04-01T00:00:00Z',stars:3,topics:['llm']},
    {name:'y/old',url:'https://github.com/y/old',starredAt:'2019-01-01T00:00:00Z',stars:1,topics:['rust']}];
  const m=summarize(s,'2026-12-29');
  assert.equal(m.total,3);
  const y=m.years.find(y=>y.year===2024);
  assert.equal(y.total,2);assert.equal(y.themes[idx('Language models')],2);
  assert.deepEqual(y.examples.map(e=>e.name),['x/big']);
  assert.deepEqual(y.languages,[{name:'Python',n:2}]);
});
test('sparse years are grouped and levels peak at 5',()=>{
  const z=()=>THEMES.map(()=>0);
  const m={themes:THEMES.map(t=>t[0]),years:[{year:2018,total:10,themes:z()},{year:2019,total:20,themes:z()},{year:2020,total:200,themes:z()},{year:2021,total:300,themes:z()}]};
  m.years[2].themes[0]=100;m.years[3].themes[0]=30;
  const c=columns(m);
  assert.deepEqual(c.map(x=>x.label),['2018\u201319','2020','2021']);
  const l=levels(c,m.themes.length);
  assert.equal(l[1][0],5);assert.equal(l[0][0],0);assert.ok(l[2][0]>=1&&l[2][0]<5);
});
test('old exports without starredAt read the time from the cursor',()=>{
  const cursor=Buffer.from('cursor:v2:\u0092\u00b92026-12-27T01:18:52+11:00\u00ce/','latin1').toString('base64');
  const s=fromEdge({cursor,node:{nameWithOwner:'a/b',url:'https://github.com/a/b',stargazers:{totalCount:5},repositoryTopics:{edges:[{node:{topic:{name:'llm'}}}]}}});
  assert.equal(s.starredAt,'2026-12-26T14:18:52.000Z');assert.deepEqual(s.topics,['llm']);assert.equal(s.stars,5);
});
