// Rebuild a self-contained public page from the allowlisted publication model.
// No private archive, network access, package install or remote service is used.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {phraseHashes} from './scripts/terms.mjs';
import {buildPages,sanitize} from './scripts/pages.mjs';
import {renderSite,gardenTree,usageText,gardenLinksJs} from './src/render.mjs';
import {renderSvg} from './scripts/github-stats.mjs';
import {loadGarden} from './scripts/garden.mjs';
import {buildGraph} from './scripts/graph.mjs';
const ROOT=path.dirname(fileURLToPath(import.meta.url));
const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8');
const D=JSON.parse(read('data/public-timeline.json'));
const J=JSON.parse(read('data/journey.json'));
const M=JSON.parse(read('data/medium.json'));
const WL=JSON.parse(read('data/writing-links.json'));
const P=JSON.parse(read('data/publications.json'));
// Project walkthroughs (projects/<slug>/): real screens, one at a time. Their images live in static/projects/<slug>/.
const W=JSON.parse(read('data/walkthrough.json'));
// Saved by scripts/fetch-github.mjs. Missing on a fresh checkout until CI first runs it; the section is then left out.
const G=fs.existsSync(path.join(ROOT,'data/github.json'))?JSON.parse(read('data/github.json')):null;
// Saved by scripts/fetch-stars.mjs: yearly theme totals from my public stars, plus a few well-known repositories by name.
const I=fs.existsSync(path.join(ROOT,'data/interests.json'))?JSON.parse(read('data/interests.json')):null;
if(I&&(!/^\d{4}-\d{2}-\d{2}$/.test(I.asOf)||!Number.isInteger(I.total)||!Array.isArray(I.themes)||!Array.isArray(I.years)||I.years.some(y=>!Number.isInteger(y.year)||!Number.isInteger(y.total)||y.themes.length!==I.themes.length||y.themes.some(n=>!Number.isInteger(n))||y.examples.some(e=>!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(e.url)||!/^[\w.-]+\/[\w.-]+$/.test(e.name)))))throw Error('Invalid data/interests.json.');
// The garden: one Markdown file per topic in garden/, plus short page descriptions saved by scripts/fetch-cards.mjs.
const GD={topics:loadGarden(path.join(ROOT,'garden')),cards:fs.existsSync(path.join(ROOT,'data/link-cards.json'))?JSON.parse(read('data/link-cards.json')):{},
  images:fs.existsSync(path.join(ROOT,'data/link-images.json'))?JSON.parse(read('data/link-images.json')):{links:{},icons:{}}};
// Links that now land on spam (an expired or taken-over domain) are hidden; see scripts/spam.mjs.
const GONE=new Set(fs.existsSync(path.join(ROOT,'data/link-gone.json'))?JSON.parse(read('data/link-gone.json')):[]);
GD.topics.forEach(t=>{t.links=t.links.filter(l=>!GONE.has(l.url));});
// Pictures are files saved under static/garden/ by scripts/fetch-images.mjs; drop any entry whose file is missing.
for(const [kind,dir] of [['links','img'],['icons','icon']])for(const [k,f] of Object.entries(GD.images[kind]||{})){if(f&&(!/^[\w.-]+\.webp$/.test(f)||!fs.existsSync(path.join(ROOT,'static/garden',dir,f))))GD.images[kind][k]='';}
for(const t of GD.topics){
  if(!/^[a-z0-9-]+$/.test(t.categorySlug)||!/^[a-z0-9-]*$/.test(t.slug)||!t.title)throw Error('Invalid garden file '+t.file+' (needs a # title).');
  for(const x of t.links){const u=new URL(x.url);if(u.protocol!=='https:'||u.username||u.password||!x.title)throw Error('Invalid garden link in '+t.file+': '+x.url);}
}
for(const [u,c] of Object.entries(GD.cards))if(c!==null&&(typeof c.d!=='string'||/@|<|https?:/.test(c.d)))throw Error('Invalid link card for '+u+'.');
if(G&&(!/^\d{4}-\d{2}-\d{2}$/.test(G.asOf)||!Array.isArray(G.languages)||['repos','stars','contributions','pullRequests','issues','contributedTo'].some(k=>!Number.isInteger(G[k]))||G.languages.some(l=>!/^#[0-9a-f]{3,8}$/i.test(l.color))))throw Error('Invalid data/github.json.');
const SITE_URL='https://adeelahmad.net/';
const BLOG_URL='https://blog.adeelahmad.net/';
const LINKEDIN_URL='https://www.linkedin.com/in/adeelahmadch/';
const hasPage=p=>p.slug&&fs.existsSync(path.join(ROOT,'data/medium-content',p.id+'.html'));
const writing=M.posts.map(p=>Object.assign({},p,{eventIds:WL[p.id]||[],local:hasPage(p)?'/blog/'+p.slug+'/':''}));
const permittedTop=['schemaVersion','edition','asOf','author','title','location','intro','description','github','periods','events','projects','domains','highlights','method'];
// Hosts public links may point to. hdl.handle.net and raw.githubusercontent.com carry the 2018 report and the 2017 slides, which Adeel asked to link.
const LINK_HOSTS=['github.com','www.linkedin.com','www.youtube.com','hdl.handle.net','raw.githubusercontent.com'];
const approvedLink=url=>{const u=new URL(url);return u.protocol==='https:'&&LINK_HOSTS.includes(u.hostname)&&!u.username&&!u.password;};
const permittedEvent=['id','date','period','title','body','skills','kind','track','evidence','note','links','featured','page','pageLabel','story'];
const pages=new Set(['projects/'+W.slug+'/']);
function validate(){
  if(Object.keys(D).some(k=>!permittedTop.includes(k)))throw Error('Unexpected top-level field in public data.');
  if(!Array.isArray(D.events)||!D.events.length)throw Error('Public milestones are required.');
  const ids=new Set();
  for(const e of D.events){
    if(Object.keys(e).some(k=>!permittedEvent.includes(k)))throw Error('Unexpected milestone field.');
    for(const k of ['id','date','period','title','body','kind','track','evidence'])if(typeof e[k]!=='string'||!e[k])throw Error('Missing '+k);
    if(!/^milestone-\d{3}$/.test(e.id)||ids.has(e.id))throw Error('Invalid or repeated milestone ID.');
    ids.add(e.id);
    if(!D.periods.includes(e.period)||!Array.isArray(e.skills)||!e.skills.length)throw Error('Invalid period or skills.');
    if(e.page!==undefined&&!pages.has(e.page))throw Error('Unknown page on '+e.id+'.');
    if(e.story!==undefined&&(!Array.isArray(e.story)||!e.story.length||e.story.some(t=>typeof t!=='string'||!t)))throw Error('Invalid story on '+e.id+'.');
    for(const l of e.links){
      if(!approvedLink(l.url))throw Error('Unapproved public reference.');
    }
  }
  for(const p of D.projects)if(!p.eventIds.length||p.eventIds.some(id=>!ids.has(id))||(p.page!==undefined&&!pages.has(p.page)))throw Error('Broken project reference.');
  const projectNames=new Set(D.projects.map(p=>p.name));
  for(const p of D.projects)if(p.usage!==undefined&&!(p.usage==='daily'||p.usage==='need'||(p.usage.via&&p.usage.via.every(n=>projectNames.has(n)))||p.usage.daily===true))throw Error('Bad usage note on project '+p.name+'.');
  if(!/^[a-z0-9-]+$/.test(W.slug)||!ids.has(W.eventId)||!W.chapters.length)throw Error('Invalid walkthrough.');
  for(const c of W.chapters){
    for(const k of ['id','image','where','title','text','alt'])if(typeof c[k]!=='string'||!c[k])throw Error('Missing walkthrough '+k);
    if(!/^[\w-]+\.webp$/.test(c.image)||!fs.existsSync(path.join(ROOT,'static/projects',W.slug,c.image)))throw Error('Missing walkthrough image '+c.image+'.');
    const [x,y,w,h]=c.focus;if(c.focus.length!==4||!(x>=0&&y>=0&&w>0&&h>0&&x+w<=1.0001&&y+h<=1.0001))throw Error('Invalid focus on '+c.id+'.');
  }
  for(const id of D.highlights)if(!ids.has(id))throw Error('Broken highlight.');
  for(const c of J.chapters){
    for(const k of ['id','when','title','story'])if(typeof c[k]!=='string'||!c[k])throw Error('Missing chapter '+k);
    if(!c.eventIds.length||c.eventIds.some(id=>!ids.has(id)))throw Error('Broken chapter reference.');
  }
  for(const p of writing){
    if(!/^[0-9a-f]+$/.test(p.id)||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!p.title)throw Error('Invalid writing entry.');
    const u=new URL(p.url);if(u.protocol!=='https:'||u.username||u.password)throw Error('Unapproved writing link.');
    if(p.eventIds.some(id=>!ids.has(id)))throw Error('Broken writing reference.');
  }
  const pubIds=new Set();
  for(const p of P.items){
    for(const k of ['id','type','date','title','venue','summary','eventId'])if(typeof p[k]!=='string'||!p[k])throw Error('Missing publication '+k);
    if(!/^[a-z0-9-]+$/.test(p.id)||pubIds.has(p.id)||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!ids.has(p.eventId))throw Error('Invalid publication '+p.id+'.');
    pubIds.add(p.id);
    if(p.video&&!/^[\w-]{11}$/.test(p.video))throw Error('Invalid video ID.');
    if(!p.links.length||p.links.some(l=>!approvedLink(l.url)))throw Error('Unapproved publication link.');
  }
  const postText=writing.filter(p=>p.local).map(p=>sanitize(fs.readFileSync(path.join(ROOT,'data/medium-content',p.id+'.html'),'utf8'),p.title));
  const text=JSON.stringify([D,J,P,W,writing,postText]);
  // Hashed private terms: blocks client names and other private details without publishing the list.
  const blocked=new Set(read('data/private-terms.sha256').split('\n').map(s=>s.trim()).filter(Boolean));
  const found=[...phraseHashes(text)].filter(h=>blocked.has(h));
  if(found.length)throw Error('Private term found in public content (hash '+found[0].slice(0,12)+'…). Remove it before publishing.');
  // Name the pattern and the source (not the matched text) so a failure can be traced from CI logs.
  const patterns={'email address':/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/,'UUID':/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/i,'local file path':/(?:\/Users\/|\/mnt\/|file:\/\/)/};
  const sources=[['timeline',JSON.stringify(D)],['journey',JSON.stringify(J)],['publications',JSON.stringify(P)],['walkthrough',JSON.stringify(W)],['writing index',JSON.stringify(writing)],...writing.filter(p=>p.local).map((p,i)=>['post '+p.id,postText[i]])];
  for(const [kind,rx] of Object.entries(patterns))for(const [where,t] of sources)if(rx.test(t))throw Error('Potential private data detected in publication model: '+kind+' in '+where+'.');
}
validate();
const articles=Object.fromEntries(writing.filter(p=>p.local).map(p=>[p.id,sanitize(fs.readFileSync(path.join(ROOT,'data/medium-content',p.id+'.html'),'utf8'),p.title)]));
const CV=JSON.parse(read('data/cv.json'));
const cvPdf=fs.existsSync(path.join(ROOT,'static/cv.pdf'))?'../cv.pdf':'';
// Project pictures: the GitHub card of each repository, saved in static/projects/cards/<slug>.webp (see README),
// or the first screen of a project's own walkthrough.
const cardSlug=n=>n.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const projectImages={};
for(const p of D.projects){
  if(p.page==='projects/'+W.slug+'/')projectImages[p.name]='projects/'+W.slug+'/'+W.chapters[0].image;
  else if(fs.existsSync(path.join(ROOT,'static/projects/cards',cardSlug(p.name)+'.webp')))projectImages[p.name]='projects/cards/'+cardSlug(p.name)+'.webp';
}
// Project logos: each project's own icon from its public repository, in static/projects/logos/<slug>.webp or .svg (see README).
const projectLogos={};
for(const p of D.projects)for(const ext of ['webp','svg'])if(!projectLogos[p.name]&&fs.existsSync(path.join(ROOT,'static/projects/logos',cardSlug(p.name)+'.'+ext)))projectLogos[p.name]='projects/logos/'+cardSlug(p.name)+'.'+ext;
for(const f of fs.readdirSync(path.join(ROOT,'static/projects/logos')).filter(f=>f.endsWith('.svg')))if(/<script|\bon\w+=|(?:href|src)=["']?(?:https?:|\/\/|javascript:)/i.test(fs.readFileSync(path.join(ROOT,'static/projects/logos',f),'utf8')))throw Error('Project logo '+f+' has a script or an outside link.');
// Writing cards: the first picture in each saved post, if it is on Medium's image hosts.
const covers={};
for(const p of writing.filter(p=>p.local)){const m=/<img[^>]+src="(https:\/\/[^"]+)"/.exec(articles[p.id]);if(m&&['miro.medium.com','cdn-images-1.medium.com'].includes(new URL(m[1]).hostname))covers[p.id]=m[1];}
// Finer topics for the interests page: per day and topic counts, plus example repos (data/interest-topics.json).
const IT=fs.existsSync(path.join(ROOT,'data/interest-topics.json'))?JSON.parse(read('data/interest-topics.json')):null;
if(IT){
  const repo=r=>typeof r==='string'&&/^[\w.-]+\/[\w.-]+$/.test(r);
  const ok=/^\d{4}-\d{2}-\d{2}$/.test(IT.last)&&typeof IT.headline==='string'&&Number.isInteger(IT.total)&&Array.isArray(IT.fams)&&IT.fams.every(f=>typeof f==='string')
    &&Array.isArray(IT.cats)&&IT.cats.every(c=>typeof c.n==='string'&&Number.isInteger(c.f)&&c.f>=0&&c.f<IT.fams.length&&c.r.every(repo))
    &&Array.isArray(IT.days)&&IT.days.length%3===0&&IT.days.every(Number.isInteger)&&IT.days.every((v,i)=>i%3!==1||v<IT.cats.length)
    &&Array.isArray(IT.eras)&&IT.eras.every(e=>['y','h','t'].every(k=>typeof e[k]==='string')&&Number.isInteger(e.n)&&e.r.every(repo));
  if(!ok)throw Error('Invalid data/interest-topics.json.');
}
// The graph explorer joins the timeline, writing, publications, garden and stars; it changes when any of them does.
const GR=buildGraph({journey:J,timeline:D,medium:{posts:writing},writingLinks:WL,publications:P,interests:I,garden:GD,gardenTree});
// The viewer ported from my knowledge-graph app (graph-viewer/, built with npm in CI). Without its build, /graph/ uses graph.js.
const VIEWER=path.join(ROOT,'graph-viewer/dist');
const graphViewer=['graph-viewer.js','graph-viewer.css'].every(f=>fs.existsSync(path.join(VIEWER,f)));
// Share cards made by scripts/og-images.mjs; pages without one keep the photo.
const ogImages=fs.existsSync(path.join(ROOT,'static/og'))?fs.readdirSync(path.join(ROOT,'static/og')).filter(f=>/^[\w-]+\.jpg$/.test(f)).map(f=>f.slice(0,-4)):[];
const files=renderSite({ogImages,graph:GR,graphViewer,projectImages,projectLogos,covers,timeline:D,journey:J,medium:{posts:writing},writingLinks:WL,articles,cv:CV,cvPdf,publications:P,walkthroughs:[W],github:G,interests:I,interestTopics:IT,starredTopics:(()=>{const f=path.join(ROOT,'data/starred-topics.json');if(!fs.existsSync(f))return null;const S=JSON.parse(read('data/starred-topics.json'));if(!Array.isArray(S.topics)||!S.topics.every(t=>Array.isArray(t)&&/^[a-z0-9][a-z0-9-]{0,49}$/.test(t[0])&&Number.isInteger(t[1])&&(t[2]===undefined||/^\d{4}-\d{2}$/.test(t[2]))))throw Error('Invalid data/starred-topics.json.');return S;})(),interestNotes:fs.existsSync(path.join(ROOT,'data/interest-notes.json'))?JSON.parse(read('data/interest-notes.json')):{},garden:GD});
// Everything that is published, not just the data, goes through the private-term check.
const blocked=new Set(read('data/private-terms.sha256').split('\n').map(s=>s.trim()).filter(Boolean));
if(GD.topics.length)files['garden/links.js']=gardenLinksJs({garden:GD,interests:I});
for(const [rel,html] of Object.entries(files)){
  const text=html.replace(/<[^>]+>/g,' ');
  if([...phraseHashes(text)].some(h=>blocked.has(h)))throw Error('Private term found in rendered page '+rel+'. Remove it before publishing.');
}
const dist=path.join(ROOT,'dist');
fs.rmSync(dist,{recursive:true,force:true});
for(const [rel,html] of Object.entries(files)){const f=path.join(dist,rel);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,html);}
fs.cpSync(path.join(ROOT,'static'),dist,{recursive:true});
if(G)fs.writeFileSync(path.join(dist,'github-stats.svg'),renderSvg(G));
if(graphViewer&&files['graph/index.html'])for(const f of fs.readdirSync(VIEWER).filter(f=>/^graph-viewer[\w.-]*\.(js|css)$|^sql-wasm\.wasm$/.test(f)))if(fs.existsSync(path.join(VIEWER,f)))fs.copyFileSync(path.join(VIEWER,f),path.join(dist,'graph',f));
for(const f of ['styles.css','site.js','walkthrough.css','walkthrough.js','interests.js','graph.css','graph.js','garden.js'])fs.copyFileSync(path.join(ROOT,'src',f),path.join(dist,f));
const md=['# Adeel Ahmad','','Last updated December 2026','',D.intro,'','## How it fits together',''];
for(const c of J.chapters)md.push('### '+c.when+' — '+c.title,'',c.story,'');
md.push('# Timeline','');
for(const period of D.periods){md.push('## '+period,'');for(const e of D.events.filter(e=>e.period===period)){md.push('### '+e.date+' — '+e.title,'',e.body,'','**Type:** '+e.kind+' · **Workstream:** '+e.track,'','**Technologies / skills:** '+e.skills.join(', ')+'.','');if(e.note)md.push('*Context: '+e.note+'*','');md.push('Evidence: '+e.evidence+'.','');for(const l of e.links)md.push('['+l.label+']('+l.url+')');if(e.links.length)md.push('');}}
md.push('## Projects','');for(const p of D.projects)md.push('### '+p.name,'',p.description,'','Status: '+p.status+'.','',...(p.page?['['+(p.page===('projects/'+W.slug+'/')?'Walk through the screens':'More')+']('+SITE_URL+p.page+')','']:[]));
md.push('## Everything I’ve used','',D.method.skills,'');for(const [k,skills] of Object.entries(D.domains))md.push('### '+k,'',skills.join(', ')+'.','');
md.push('## About this page','');Object.values(D.method).forEach(p=>md.push(p,''));
buildPages({dist,site:SITE_URL,projects:D.projects,posts:writing,intro:D.intro,journey:J,timelineMd:md.join('\n')+'\n',publications:P.items,walkthroughs:[W],interests:!!IT,garden:GD.topics.length>0,graph:!!files['graph/index.html'],links:{blog:BLOG_URL,linkedin:LINKEDIN_URL},files,usageText});
console.log(JSON.stringify({chapters:J.chapters.length,milestones:D.events.length,projects:D.projects.length,posts:writing.length,postPages:Object.keys(articles).length,publications:P.items.length,pages:Object.keys(files).length,csp:'hashed inline script; self-hosted assets; Google Analytics only',build:'complete'}));
