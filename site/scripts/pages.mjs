// The Medium post sanitizer, plus the plain-text extras: timeline.md, sitemap.xml, robots.txt and llms.txt.
// The HTML pages themselves come from src/render.mjs.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ALLOWED=new Set(['p','h1','h2','h3','h4','blockquote','pre','code','em','strong','b','i','a','ul','ol','li','figure','figcaption','img','br','hr']);
const DROP_WITH_CONTENT=/<(script|style|iframe|object|embed|noscript|svg|form)\b[\s\S]*?<\/\1\s*>/gi;
const IMG_HOSTS=['miro.medium.com','cdn-images-1.medium.com'];

function safeUrl(u,{img}={}){
  try{
    const url=new URL(u);
    if(url.protocol!=='https:'&&!(url.protocol==='http:'&&!img))return null;
    if(img&&!IMG_HOSTS.includes(url.hostname))return null;
    // Medium's retina images end in @2x; encode the @ so the URL isn't mistaken for an email address.
    if(img)url.pathname=url.pathname.replaceAll('@','%40');
    return url.toString();
  }catch{return null;}
}
// Allowlist sanitizer for the post HTML in Medium's feed.
export function sanitize(html,title){
  let out=html.replace(/<!--[\s\S]*?-->/g,'').replace(DROP_WITH_CONTENT,'');
  out=out.replace(/<(\/?)([a-zA-Z0-9]+)([^>]*)>/g,(m,close,name,attrs)=>{
    name=name.toLowerCase();
    if(!ALLOWED.has(name))return '';
    if(close)return name==='img'||name==='br'||name==='hr'?'':'</'+name+'>';
    const get=k=>{const r=attrs.match(new RegExp('\\b'+k+'\\s*=\\s*"([^"]*)"','i'));return r?r[1].replace(/&amp;/g,'&'):'';};
    if(name==='a'){const href=safeUrl(get('href'));return href?'<a href="'+esc(href)+'" rel="noopener noreferrer">':'<a>';}
    if(name==='img'){const src=safeUrl(get('src'),{img:true});return src?'<img src="'+esc(src)+'" alt="'+esc(get('alt'))+'" loading="lazy">':'';}
    return '<'+name+'>';
  });
  // Medium repeats the title as the first heading.
  const t=title.replace(/…$/,'').trim().toLowerCase();
  out=out.replace(/^\s*<h[1-4]>([\s\S]*?)<\/h[1-4]>/,(m,inner)=>inner.replace(/<[^>]+>/g,'').trim().toLowerCase().startsWith(t.slice(0,40))?'':m);
  return out.replace(/<p>\s*<\/p>/g,'').trim();
}

// Every rendered page whose canonical URL is on this site goes in the sitemap, so new pages can't be missed.
// Blog post pages point their canonical URL at Medium, where they were first published, so they stay out.
// lastmod is the last commit that touched the page's own source, not the build day.
export function sources(rel){
  const dir=rel.replace(/index\.html$/,'');
  if(dir==='')return ['data/public-timeline.json','data/journey.json'];
  if(dir==='blog/')return null;
  if(dir==='cv/')return ['static/cv.pdf','data/cv.json'];
  if(dir==='interests/')return ['data/interests.json'];
  if(dir==='graph/')return ['data','garden'];
  if(dir.startsWith('garden/')){const parts=dir.split('/').filter(Boolean);return parts.length===3?['garden/'+parts[1]+'/'+parts[2]+'.md']:['garden/'+(parts[1]||'')];}
  if(dir.startsWith('publications/'))return ['data/publications.json'];
  if(dir.startsWith('projects/'))return ['data/walkthrough.json'];
  if(dir.startsWith('skills/'))return ['data/public-timeline.json'];
  return ['data'];
}
const gitDates=new Map();
export function lastCommitDate(paths,cwd=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..')){
  const key=paths.join('|');
  if(!gitDates.has(key)){
    let d='';
    try{d=execFileSync('git',['log','-1','--format=%cs','--',...paths],{cwd,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}
    gitDates.set(key,/^\d{4}-\d{2}-\d{2}$/.test(d)?d:'');
  }
  return gitDates.get(key);
}
export function sitemap({site,files,posts=[],today}){
  const urls=[];
  for(const [rel,html] of Object.entries(files).sort(([a],[b])=>a.localeCompare(b))){
    if(!rel.endsWith('index.html'))continue;
    const canon=(html.match(/<link rel="canonical" href="([^"]+)"/)||[])[1];
    if(!canon||!canon.startsWith(site)||/name="robots" content="[^"]*noindex/.test(html))continue;
    const src=sources(rel);
    const d=src===null?(posts[0]?.date||today):(lastCommitDate(src)||today);
    urls.push([canon,d]);
  }
  urls.push([site+'timeline.md',lastCommitDate(['data/public-timeline.json','data/journey.json'])||today]);
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(([u,d])=>'  <url><loc>'+esc(u)+'</loc><lastmod>'+d+'</lastmod></url>').join('\n')+'\n</urlset>\n';
}

// Garden topic pages for llms.txt, by title.
export function gardenPages(files,site){
  return Object.entries(files).filter(([rel])=>/^garden\/[^/]+\/[^/]+\/index\.html$/.test(rel)||/^garden\/[^/]+\/index\.html$/.test(rel)&&rel!=='garden/explore/index.html').sort(([a],[b])=>a.localeCompare(b))
    .map(([rel,html])=>'- ['+((html.match(/<title>([^<·]+)/)||[])[1]||rel).trim()+']('+site+rel.replace(/index\.html$/,'')+')');
}

export function buildPages({dist,site,projects=[],usageText=()=>'',posts,intro,journey,timelineMd,publications=[],walkthroughs=[],interests=false,garden=false,graph=false,links,files={}}){
  const withPages=posts.filter(p=>p.local).map(p=>Object.assign({},p,{local:site+'blog/'+p.slug+'/'}));
  fs.writeFileSync(path.join(dist,'timeline.md'),timelineMd);
  const today=new Date().toISOString().slice(0,10);
  fs.writeFileSync(path.join(dist,'sitemap.xml'),sitemap({site,files,posts,today}));
  fs.mkdirSync(path.join(dist,'.well-known'),{recursive:true});
  fs.writeFileSync(path.join(dist,'.well-known/security.txt'),securityTxt({site,contact:links.linkedin,now:new Date()}));
  fs.writeFileSync(path.join(dist,'robots.txt'),'User-agent: *\nAllow: /\n\nSitemap: '+site+'sitemap.xml\n');
  const llms=['# Adeel Ahmad','','> Staff platform engineer in Melbourne, Australia, working on AI and identity. This site explains how his work across software, networks, storage, security, cloud and AI connects, mostly through one habit: learning the layer underneath whatever he depends on.','',
    intro,'',
    'Every page on this site has a Markdown copy at the same address plus `index.md` (for example '+site+'index.md), linked from the page with `rel="alternate" type="text/markdown"`. The links below go to those copies. [llms-full.txt]('+site+'llms-full.txt) has the main pages in one file.','',
    '## How it fits together','',...journey.chapters.map(c=>'- '+c.when+': '+c.title+'. '+c.story),'',
    '## Pages','','- ['+'Full timeline]('+site+'timeline.md): every dated entry with the skills involved, as Markdown','- [Home]('+site+'): who I am, four stories, the map of my work, projects, writing and the whole timeline','- [Writing]('+site+'blog/): blog posts, also published on Medium','- [Publications]('+site+'publications/): talks and reports',...(files['cv/index.html']?['- [CV]('+site+'cv/): my CV as text, and the PDF']:[]),...(interests?['- [Interests]('+site+'interests/): what he has starred on GitHub, by theme and year']:[]),...(garden?['- [Garden]('+site+'garden/): articles and pages he saved to read, by theme']:[]),...(graph?['- [Graph]('+site+'graph/): how his skills, timeline, projects, writing, readings and stars connect, by theme']:[]),...walkthroughs.map(w=>'- ['+w.title+']('+site+'projects/'+w.slug+'/): '+w.summary),'',
    ...(projects.length?['## Projects','','Most of these are tools I built for my own use. Each line says what it is, its state, and how often I use it.','',...projects.map(p=>{const u=p.page?site+p.page:(p.links&&p.links[0]?p.links[0].url:'');return '- '+(u?'['+p.name+']('+u+')':p.name)+': '+p.description+' ('+p.status+')'+(usageText(p)?' '+usageText(p):'');}),'']:[]),
    '## Publications','',...publications.map(p=>'- ['+p.title+']('+(p.page?site+'publications/'+p.id+'/':p.links[0].url)+'): '+p.venue+', '+p.date),'',
    '## Writing','',...posts.map(p=>{const w=withPages.find(x=>x.id===p.id);return '- ['+p.title+']('+(w?w.local:p.url)+'): '+p.date;}),'',
    '## Elsewhere','','- [GitHub](https://github.com/adeelahmad)','- [LinkedIn]('+links.linkedin+')','- [Medium]('+links.blog+')','- [Hugging Face](https://huggingface.co/adeelahmad)','',
    '## Optional','','Readings by topic, and one page per skill. Skip these if you only need the main story.','',
    ...(garden?gardenPages(files,site):[]),
    '- Skill pages: '+site+'skills/<skill>/index.md, each listing the dated entries that used that skill, for example ['+site+'skills/oidc/index.md]('+site+'skills/oidc/index.md)',''];
  // Point links to this site's pages at their Markdown copies.
  const toMd=t=>t.replace(new RegExp('\\]\\('+site.replace(/[.\/]/g,'\\$&')+'([^)#\\s]*?/)?\\)','g'),(m,dir='')=>files[dir+'index.md']?']('+site+dir+'index.md)':m);
  fs.writeFileSync(path.join(dist,'llms.txt'),toMd(llms.join('\n')));
  // llms-full.txt: the main pages' Markdown copies in one file, for tools that read a single document.
  const main=['index.md','cv/index.md','publications/index.md',...publications.filter(p=>p.page).map(p=>'publications/'+p.id+'/index.md'),...walkthroughs.map(w=>'projects/'+w.slug+'/index.md'),'blog/index.md',...withPages.map(p=>'blog/'+p.slug+'/index.md'),'interests/index.md','garden/index.md','graph/index.md'].filter(f=>files[f]);
  fs.writeFileSync(path.join(dist,'llms-full.txt'),'# Adeel Ahmad: the main pages of '+site+' as Markdown\n\n'+main.map(f=>files[f].trim()).join('\n\n---\n\n')+'\n');
  return withPages;
}

// RFC 9116 security.txt. The contact is my public LinkedIn profile (no email address published). Expires is set
// 180 days ahead on every build, and the site builds daily, so it never lapses.
export function securityTxt({site,contact,now}){
  const exp=new Date(now.getTime()+180*864e5);exp.setUTCHours(0,0,0,0);
  return ['# Security contact for '+site.replace(/^https:\/\/|\/$/g,'')+'. Please report a problem with this site privately, by message, not in public.',
    'Contact: '+contact,'Expires: '+exp.toISOString().replace(/\.\d{3}Z$/,'Z'),'Preferred-Languages: en','Canonical: '+site+'.well-known/security.txt',''].join('\n');
}
