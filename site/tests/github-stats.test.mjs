import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize,renderSvg,rows} from '../scripts/github-stats.mjs';
const user={createdAt:'2010-03-01T00:00:00Z',pullRequests:{totalCount:1300},issues:{totalCount:33},contributionsCollection:{contributionCalendar:{totalContributions:6040}},repositoriesContributedTo:{totalCount:9}};
const repos=[{stargazerCount:97,languages:{edges:[{size:300,node:{name:'Python',color:'#3572A5'}},{size:100,node:{name:'Shell',color:'#89e051'}}]}},{stargazerCount:5,languages:{edges:[{size:600,node:{name:'Go',color:null}}]}}];
test('summarize adds stars and language shares',()=>{
  const s=summarize(user,repos,'2026-12-13');
  assert.equal(s.stars,102);assert.equal(s.repos,2);assert.equal(s.since,'2010');
  assert.deepEqual(s.languages.map(l=>[l.name,l.share]),[['Go',60],['Python',30],['Shell',10]]);
  assert.equal(s.languages[0].color,'#80868B');
});
test('card shows the same rows as the site and no grades',()=>{
  const s=summarize(user,repos,'2026-12-13');const svg=renderSvg(s);
  for(const [n,label] of rows(s))assert.ok(svg.includes(n)&&svg.includes(label));
  assert.ok(!/rank|grade|streak/i.test(svg));
});
