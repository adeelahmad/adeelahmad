// Fill data/link-cards.json with a short description for each garden link: the page's Open Graph, schema.org or meta
// description, or else its first real paragraph. Only text is kept (no images, so readers' browsers never call those sites).
// Runs in CI for new links; `--wallabag <All articles.json>` also reads excerpts from a saved read-later export.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {loadGarden} from './garden.mjs';
import {isSpam,pageText} from './spam.mjs';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const FILE=path.join(ROOT,'data/link-cards.json');
const args=process.argv.slice(2);
const limit=+(args[args.indexOf('--limit')+1]||0)||(args.includes('--limit')?0:400);
const cards=fs.existsSync(FILE)?JSON.parse(fs.readFileSync(FILE,'utf8')):{};
const GONE=path.join(ROOT,'data/link-gone.json'),gone=new Set(fs.existsSync(GONE)?JSON.parse(fs.readFileSync(GONE,'utf8')):[]);
const decode=s=>s.replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&quot;/g,'"').replace(/&apos;|&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&');
export function clean(s,max=240){
  let t=decode(decode(String(s||'').replace(/<[^>]+>/g,' ')).replace(/<[^>]+>/g,' ')).replace(/<[^>]*>?|[<>]|&\w+\.\.\./g,' ').replace(/[\u0000-\u001f]+/g,' ').replace(/\s+/g,' ').trim();
  t=t.replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi,'').replace(/https?:\/\/\S+/g,'').replace(/\s+/g,' ').trim();
  if(t.length<40||/@|[{}<>;]|\$ |=>|:\/\/|\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(t))return '';
  if(t.length>max)t=t.slice(0,max).replace(/\s+\S*$/,'')+'\u2026';
  return t;
}
export function describe(html){
  const meta=(attr,name)=>{const m=new RegExp('<meta[^>]+'+attr+'=["\']'+name+'["\'][^>]*>','i').exec(html);return m?(/content=["']([^"']*)["']/i.exec(m[0])||[])[1]:'';};
  let d=meta('property','og:description')||meta('name','twitter:description')||meta('name','description');
  if(!d){for(const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){try{const j=JSON.parse(m[1]);const o=[].concat(j['@graph']||j).find(x=>x&&x.description);if(o){d=o.description;break;}}catch{}}}
  if(!clean(d)){const body=html.replace(/<(script|style|nav|header|footer|aside)[\s\S]*?<\/\1>/gi,'');for(const m of body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)){const t=clean(m[1]);if(t.length>=80){d=t;break;}}}
  return clean(d);
}
async function get(url){
  const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),10000);
  try{
    const r=await fetch(url,{signal:ctl.signal,redirect:'follow',headers:{'user-agent':'Mozilla/5.0 (compatible; adeelahmad.net link cards)','accept':'text/html'}});
    if(!r.ok||!/html/i.test(r.headers.get('content-type')||''))return null;
    const reader=r.body.getReader();let n=0,chunks=[];
    while(n<400000){const {done,value}=await reader.read();if(done)break;chunks.push(value);n+=value.length;}
    ctl.abort();const html=Buffer.concat(chunks).toString('utf8');if(isSpam(pageText(html))){gone.add(url);return null;}return describe(html);
  }catch{return null;}finally{clearTimeout(timer);}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
for(const [u,c] of Object.entries(cards))if(c){const d=clean(c.d);if(isSpam(d))gone.add(u);cards[u]=d&&!isSpam(d)?{d}:null;}
const links=[...new Set(loadGarden(path.join(ROOT,'garden')).flatMap(t=>t.links.map(l=>l.url)))];
const wi=args.indexOf('--wallabag');
if(wi>=0){for(const a of JSON.parse(fs.readFileSync(args[wi+1],'utf8'))){const u=a.url||a.given_url;if(!links.includes(u)||cards[u])continue;const d=clean((a.content||'').replace(/<(script|style)[\s\S]*?<\/\1>/gi,''));if(d)cards[u]={d};}}
// Medium refuses automated requests, so its posts keep their title only.
const todo=links.filter(u=>!(u in cards)&&!/^https:\/\/medium\.com\//.test(u)).slice(0,limit||undefined);
let i=0,got=0;
await Promise.all(Array.from({length:8},async()=>{while(i<todo.length){const u=todo[i++];const d=await get(u);cards[u]=d?{d}:null;if(d)got++;}}));
for(const u of Object.keys(cards))if(!links.includes(u))delete cards[u];
fs.writeFileSync(GONE,JSON.stringify([...gone].filter(u=>links.includes(u)).sort(),null,1)+'\n');
fs.writeFileSync(FILE,JSON.stringify(Object.fromEntries(Object.entries(cards).sort()),null,1)+'\n');
console.log(JSON.stringify({links:links.length,tried:todo.length,got,withText:Object.values(cards).filter(Boolean).length}));
}
