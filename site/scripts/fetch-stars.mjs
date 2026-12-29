// Save what I star on GitHub, as yearly theme totals, to data/interests.json. Runs in CI with the workflow's token,
// which sees public repositories only. `node scripts/fetch-stars.mjs export.json` reads a saved GraphQL export instead.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {summarize,fromEdge} from './interests.mjs';
import {summarizeTopics} from './topics.mjs';
import {groupTopics} from './starred-topics.mjs';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const LOGIN='adeelahmad';
let edges=[];
if(process.argv[2]){
  edges=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).edges;
}else{
  const token=process.env.GITHUB_TOKEN;
  if(!token)throw Error('GITHUB_TOKEN is not set.');
  const Q=`query($login:String!,$after:String){user(login:$login){starredRepositories(first:100,after:$after,orderBy:{field:STARRED_AT,direction:DESC}){
   edges{starredAt node{nameWithOwner url description isPrivate stargazerCount primaryLanguage{name} repositoryTopics(first:20){nodes{topic{name}}}}} pageInfo{hasNextPage endCursor}}}}`;
  let after=null;
  do{
    const res=await fetch('https://api.github.com/graphql',{method:'POST',headers:{authorization:'bearer '+token,'content-type':'application/json','user-agent':'adeelahmad.net site build'},body:JSON.stringify({query:Q,variables:{login:LOGIN,after}})});
    const j=await res.json();
    if(!res.ok||j.errors)throw Error('GitHub API: '+res.status+' '+JSON.stringify(j.errors||j).slice(0,300));
    const c=j.data.user.starredRepositories;
    edges.push(...c.edges.filter(e=>!e.node.isPrivate));
    after=c.pageInfo.hasNextPage?c.pageInfo.endCursor:null;
  }while(after);
}
const stars=edges.map(fromEdge),asOf=new Date().toISOString().slice(0,10);
const model=summarize(stars,asOf);
if(model.total<100)throw Error('Only '+model.total+' stars found; keeping the saved file.');
fs.writeFileSync(path.join(ROOT,'data/interests.json'),JSON.stringify(model,null,1)+'\n');
fs.writeFileSync(path.join(ROOT,'data/interest-topics.json'),JSON.stringify(summarizeTopics(stars,asOf))+'\n');
console.log(JSON.stringify({total:model.total,years:model.years.map(y=>y.year+':'+y.total).join(' ')}));
// Regroup my starred topics (kept by hand in data/starred-topics.json) with today's stars.
const STF=path.join(ROOT,'data/starred-topics.json');
if(fs.existsSync(STF)){const ST=JSON.parse(fs.readFileSync(STF,'utf8'));const month=new Map(ST.topics.map(t=>[t[0],t[2]]));ST.topics=groupTopics(ST.topics.map(t=>t[0]),stars).map(([t,f])=>month.get(t)?[t,f,month.get(t)]:[t,f]);fs.writeFileSync(STF,JSON.stringify(ST)+'\n');}
