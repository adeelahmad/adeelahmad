// Save public GitHub totals to data/github.json. Runs in CI with the workflow's token; the build uses the saved file.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {summarize} from './github-stats.mjs';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const LOGIN='adeelahmad';
const token=process.env.GITHUB_TOKEN;
if(!token)throw Error('GITHUB_TOKEN is not set.');
async function gql(query,variables){
  const res=await fetch('https://api.github.com/graphql',{method:'POST',headers:{authorization:'bearer '+token,'content-type':'application/json','user-agent':'adeelahmad.net site build'},body:JSON.stringify({query,variables})});
  const j=await res.json();
  if(!res.ok||j.errors)throw Error('GitHub API: '+res.status+' '+JSON.stringify(j.errors||j).slice(0,300));
  return j.data;
}
const USER=`query($login:String!){user(login:$login){createdAt pullRequests{totalCount} issues{totalCount}
 contributionsCollection{contributionCalendar{totalContributions}}
 repositoriesContributedTo(contributionTypes:[COMMIT,PULL_REQUEST,ISSUE,PULL_REQUEST_REVIEW]){totalCount}}}`;
const REPOS=`query($login:String!,$after:String){user(login:$login){repositories(ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC,first:100,after:$after){
 nodes{stargazerCount languages(first:20,orderBy:{field:SIZE,direction:DESC}){edges{size node{name color}}}} pageInfo{hasNextPage endCursor}}}}`;
const {user}=await gql(USER,{login:LOGIN});
const repos=[];let after=null;
do{const d=await gql(REPOS,{login:LOGIN,after});const c=d.user.repositories;repos.push(...c.nodes);after=c.pageInfo.hasNextPage?c.pageInfo.endCursor:null;}while(after);
const stats=summarize(user,repos,new Date().toISOString().slice(0,10));
fs.writeFileSync(path.join(ROOT,'data/github.json'),JSON.stringify(stats,null,1)+'\n');
console.log(JSON.stringify(stats));
