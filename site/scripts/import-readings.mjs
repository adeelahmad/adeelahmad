// Add links from saved exports on my own machine to the garden's Markdown files (site/garden/). The exports never go in the repo.
//   node scripts/import-readings.mjs --medium <unzipped Medium export> --wallabag <All articles.json> --bookmarks <bookmarks.html>
// Each option is optional and can repeat. Links already in a garden file are left where they are.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {curate} from './readings.mjs';
import {place,loadGarden,serializeTopic,categorySlug,topicSlug} from './garden.mjs';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2),items=[];
const decode=s=>s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;|&#x27;/g,"'").replace(/&mdash;/g,'\u2014');
const isoDay=s=>{const m=/(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s||'');return m?m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'):'';};
for(let i=0;i<args.length;i+=2){
  const [flag,p]=[args[i],args[i+1]];
  if(flag==='--medium'){
    // Bookmarks and claps carry a date; list names are private, so only the posts in them are read.
    for(const dir of ['bookmarks','claps','lists']){
      const d=path.join(p,dir);if(!fs.existsSync(d))continue;
      for(const f of fs.readdirSync(d).filter(f=>f.endsWith('.html'))){
        const t=fs.readFileSync(path.join(d,f),'utf8');
        for(const m of t.matchAll(/<a [^>]*href="(https:\/\/medium\.com\/p\/[^"]+)"[^>]*>([^<]+)<\/a>(?:\s*\(<time[^>]*>([^<]+)<\/time>\))?/g))items.push({url:m[1],title:decode(m[2]),date:isoDay(m[3]),kind:'medium'});
      }
    }
  }else if(flag==='--wallabag'){
    for(const a of JSON.parse(fs.readFileSync(p,'utf8')))items.push({url:a.url||a.given_url,title:a.title,date:isoDay(a.created_at),kind:'saved'});
  }else if(flag==='--bookmarks'){
    const t=fs.readFileSync(p,'utf8');
    for(const m of t.matchAll(/<A HREF="([^"]+)" ADD_DATE="(\d+)"[^>]*>([^<]*)<\/A>/g))items.push({url:decode(m[1]),title:decode(m[3]),date:new Date(+m[2]*1000).toISOString().slice(0,10),kind:'bookmark'});
  }else throw Error('Unknown option '+flag);
}
const dir=path.join(ROOT,'garden');
const pages=new Map(loadGarden(dir).map(t=>[t.file,t]));
const known=new Set([...pages.values()].flatMap(t=>t.links.map(l=>l.url.replace(/\/$/,'').toLowerCase())));
let added=0;
for(const x of curate(items)){
  const key=x.url.replace(/\/$/,'').toLowerCase();if(known.has(key))continue;
  const at=place(x.title,x.url);if(!at)continue;
  const file=categorySlug(at.category)+'/'+(at.topic?topicSlug(at.topic):'index')+'.md';
  if(!pages.has(file))pages.set(file,{title:at.topic||at.category,intro:'',links:[]});
  pages.get(file).links.push({title:x.title,url:x.url,month:x.month,note:''});known.add(key);added++;
}
for(const [file,t] of pages){fs.mkdirSync(path.dirname(path.join(dir,file)),{recursive:true});fs.writeFileSync(path.join(dir,file),serializeTopic(t));}
console.log(JSON.stringify({read:items.length,added,files:pages.size}));
