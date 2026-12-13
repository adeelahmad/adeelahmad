// Turns GitHub's API answer into the few public numbers the site shows, and draws the README card.
// Only totals and language shares are kept: no repository names, no private activity.
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const fmt=n=>Number(n).toLocaleString('en-AU');

export function summarize(user,repos,asOf){
  const bytes=new Map(), colors={};
  for(const r of repos)for(const e of r.languages.edges){bytes.set(e.node.name,(bytes.get(e.node.name)||0)+e.size);colors[e.node.name]=e.node.color||'#80868B';}
  const total=[...bytes.values()].reduce((a,b)=>a+b,0)||1;
  const languages=[...bytes.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6)
    .map(([name,b])=>({name,share:Math.round(b/total*1000)/10,color:colors[name]}));
  return {asOf,
    since:user.createdAt.slice(0,4),
    repos:repos.length,
    stars:repos.reduce((a,r)=>a+r.stargazerCount,0),
    contributions:user.contributionsCollection.contributionCalendar.totalContributions,
    pullRequests:user.pullRequests.totalCount,
    issues:user.issues.totalCount,
    contributedTo:user.repositoriesContributedTo.totalCount,
    languages};
}

// Plain words for what each number counts. Shared by the site and the README card so they match.
export function rows(s){
  return [
    [fmt(s.contributions),'contributions in the last year','commits, pull requests, issues and reviews'],
    [fmt(s.pullRequests),'pull requests opened','since '+s.since],
    [fmt(s.repos),'public repositories','my own, not forks'],
    [fmt(s.stars),'stars','on those repositories'],
    [fmt(s.contributedTo),'other repositories contributed to','in the last year'],
  ];
}

export function renderSvg(s){
  const W=640,pad=24,r=rows(s);
  const rowH=26,top=64,barY=top+r.length*rowH+18,legendY=barY+34,H=legendY+Math.ceil(s.languages.length/3)*22+22;
  let x=pad;const barW=W-2*pad,sum=s.languages.reduce((a,l)=>a+l.share,0)||1;
  const segs=s.languages.map(l=>{const w=Math.max(2,barW*l.share/sum);const seg=`<rect x="${x.toFixed(1)}" y="${barY}" width="${w.toFixed(1)}" height="8" fill="${esc(l.color)}"/>`;x+=w;return seg;}).join('');
  const legend=s.languages.map((l,i)=>{const lx=pad+(i%3)*200,ly=legendY+Math.floor(i/3)*22;return `<circle cx="${lx+5}" cy="${ly-4}" r="5" fill="${esc(l.color)}"/><text x="${lx+16}" y="${ly}" class="t">${esc(l.name)} <tspan class="m">${l.share}%</tspan></text>`;}).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">
<title id="t">Adeel Ahmad on GitHub</title>
<desc id="d">${esc(r.map(x=>x[0]+' '+x[1]).join(', '))}. Languages: ${esc(s.languages.map(l=>l.name+' '+l.share+'%').join(', '))}. As of ${esc(s.asOf)}.</desc>
<style>.t{font:400 14px -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;fill:#202124}.n{font:600 14px -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;fill:#202124}.m{fill:#5F6368}.h{font:600 16px -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;fill:#202124}.s{font:400 12px -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;fill:#5F6368}</style>
<rect x="0.5" y="0.5" width="${W-1}" height="${H-1}" rx="10" fill="#FFFFFF" stroke="#DADCE0"/>
<text x="${pad}" y="36" class="h">On GitHub</text><text x="${W-pad}" y="36" class="s" text-anchor="end">Public activity, as of ${esc(s.asOf)}</text>
${r.map((x,i)=>`<text x="${pad}" y="${top+i*rowH}" class="t"><tspan class="n">${esc(x[0])}</tspan> ${esc(x[1])} <tspan class="m">(${esc(x[2])})</tspan></text>`).join('\n')}
<text x="${pad}" y="${barY-8}" class="s">Languages, by share of code in my public repositories</text>
<clipPath id="bar"><rect x="${pad}" y="${barY}" width="${barW}" height="8" rx="4"/></clipPath><g clip-path="url(#bar)">${segs}</g>
${legend}
</svg>
`;
}
