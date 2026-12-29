// Small, self-hosted pictures for garden links, so pages look less dry without sending readers' browsers to other sites.
// For each link: the page's Open Graph, Twitter or schema.org image, made into a 480x252 WebP thumbnail in
// static/garden/img/; and for each site a 64px icon in static/garden/icon/. data/link-images.json records what was found.
// Medium refuses automated requests, so Medium posts get the Medium icon only. Runs in CI for new links (`--limit N`).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import sharp from 'sharp';
import {loadGarden} from './garden.mjs';
import {isSpam,pageText} from './spam.mjs';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const FILE=path.join(ROOT,'data/link-images.json'),GONE=path.join(ROOT,'data/link-gone.json');
const IMG=path.join(ROOT,'static/garden/img'),ICON=path.join(ROOT,'static/garden/icon');
const UA='Mozilla/5.0 (compatible; adeelahmad.net link previews)';
export const hostOf=u=>new URL(u).hostname.replace(/^www\./,'');
export const iconName=h=>h.replace(/[^a-z0-9.-]/gi,'_')+'.webp';
export const imgName=u=>crypto.createHash('sha1').update(u).digest('hex').slice(0,16)+'.webp';
export function imageOf(html,base){
  const meta=(attr,name)=>{const m=new RegExp('<meta[^>]+'+attr+'=["\']'+name+'["\'][^>]*>','i').exec(html);return m?(/content=["']([^"']*)["']/i.exec(m[0])||[])[1]:'';};
  let src=meta('property','og:image')||meta('name','og:image')||meta('name','twitter:image')||meta('property','twitter:image')||meta('property','og:image:url');
  if(!src){for(const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)){try{const j=JSON.parse(m[1]);const o=[].concat(j['@graph']||j).find(x=>x&&x.image);if(o){const i=[].concat(o.image)[0];src=typeof i==='string'?i:i&&i.url;break;}}catch{}}}
  if(!src)return '';
  try{const u=new URL(src.replace(/&amp;/g,'&'),base);return u.protocol==='https:'?u.href:'';}catch{return '';}
}
async function get(url,accept,max=3e6){
  const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),12000);
  try{
    const r=await fetch(url,{signal:ctl.signal,redirect:'follow',headers:{'user-agent':UA,accept}});
    if(!r.ok)return null;
    const reader=r.body.getReader();let n=0,chunks=[];
    while(n<max){const {done,value}=await reader.read();if(done)break;chunks.push(value);n+=value.length;}
    ctl.abort();return {type:r.headers.get('content-type')||'',url:r.url,body:Buffer.concat(chunks)};
  }catch{return null;}finally{clearTimeout(timer);}
}
async function thumb(buf,file,w,h,fit='cover'){
  try{
    const img=sharp(buf,{limitInputPixels:4e7,animated:false});const m=await img.metadata();
    if(!m.width||m.width<(fit==='cover'?w/2:8)||!m.height)return false;
    await img.resize(w,h,fit==='cover'?{fit,position:'attention'}:{fit,background:{r:0,g:0,b:0,alpha:0}}).webp({quality:58}).toFile(file);return true;
  }catch{return false;}
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2),li=args.indexOf('--limit'),limit=li>=0?+args[li+1]:300;
  fs.mkdirSync(IMG,{recursive:true});fs.mkdirSync(ICON,{recursive:true});
  const data=fs.existsSync(FILE)?JSON.parse(fs.readFileSync(FILE,'utf8')):{links:{},icons:{}};
  const gone=new Set(fs.existsSync(GONE)?JSON.parse(fs.readFileSync(GONE,'utf8')):[]);
  const links=[...new Set(loadGarden(path.join(ROOT,'garden')).flatMap(t=>t.links.map(l=>l.url)))];
  // Icons, one per site, from Google's public favicon service, saved here so readers never call it.
  const hosts=[...new Set(links.map(hostOf))].filter(h=>!(h in data.icons));
  let i=0;
  await Promise.all(Array.from({length:8},async()=>{while(i<hosts.length){const h=hosts[i++];const r=await get('https://www.google.com/s2/favicons?domain='+encodeURIComponent(h)+'&sz=64','image/*',2e5);
    data.icons[h]=r&&/^image\//.test(r.type)&&await thumb(r.body,path.join(ICON,iconName(h)),32,32,'contain')?iconName(h):'';}}));
  const todo=links.filter(u=>!(u in data.links)&&!/^https:\/\/medium\.com\//.test(u)).slice(0,limit||undefined);
  let j=0,got=0;
  await Promise.all(Array.from({length:8},async()=>{while(j<todo.length){const u=todo[j++];let name='';
    const page=await get(u,'text/html',4e5);
    const html=page&&/html/i.test(page.type)?page.body.toString('utf8'):'';
    if(html&&isSpam(pageText(html))){gone.add(u);data.links[u]='';continue;}
    const src=html?imageOf(html,page.url):'';
    if(src){const r=await get(src,'image/*');if(r&&/^image\//.test(r.type)&&await thumb(r.body,path.join(IMG,imgName(u)),480,252)){name=imgName(u);got++;}}
    data.links[u]=name;}}));
  // Forget links and files that left the garden.
  for(const u of Object.keys(data.links))if(!links.includes(u)){if(data.links[u])fs.rmSync(path.join(IMG,data.links[u]),{force:true});delete data.links[u];}
  fs.writeFileSync(GONE,JSON.stringify([...gone].filter(u=>links.includes(u)).sort(),null,1)+'\n');
  const sort=o=>Object.fromEntries(Object.entries(o).sort());
  fs.writeFileSync(FILE,JSON.stringify({links:sort(data.links),icons:sort(data.icons)},null,1)+'\n');
  console.log(JSON.stringify({links:links.length,tried:todo.length,got,withImage:Object.values(data.links).filter(Boolean).length,icons:Object.values(data.icons).filter(Boolean).length}));
}
