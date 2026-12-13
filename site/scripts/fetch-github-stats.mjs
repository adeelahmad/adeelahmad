// Count a few GitHub numbers for the home page ("On GitHub") and write data/github-stats.json.
// Runs in the Site workflow before the build, with the workflow's own GITHUB_TOKEN (GitHub's GraphQL API needs a
// token even for public data). The file is not committed: every build counts afresh, and a build without it simply
// leaves the section out. Only totals are kept, nothing about any single repository or day.
//
//   GITHUB_TOKEN=... node scripts/fetch-github-stats.mjs [login]
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, 'data/github-stats.json');
const API = 'https://api.github.com/graphql';

const QUERY = `query($login:String!,$after:String){user(login:$login){
  pullRequests{totalCount}
  repositories(ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC,first:100,after:$after){nodes{stargazerCount} pageInfo{hasNextPage endCursor}}
  contributionsCollection{totalCommitContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}
}}`;

// The numbers from GitHub's answer. `today` is a YYYY-MM-DD string (UTC), so tests can pin it.
export function compute({stars, pullRequests, commitsYear, calendar}, today) {
  const days = calendar.weeks.flatMap(w => w.contributionDays).filter(d => d.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  // Current streak: consecutive days with a contribution, ending today, or yesterday when today has none yet.
  let i = days.length - 1, streak = 0;
  if (i >= 0 && days[i].date === today && days[i].contributionCount === 0) i--;
  for (; i >= 0 && days[i].contributionCount > 0; i--) streak++;
  // This week: Sunday to today, as GitHub's calendar draws it.
  const week = calendar.weeks.length ? calendar.weeks[calendar.weeks.length - 1].contributionDays.filter(d => d.date <= today) : [];
  const total = calendar.totalContributions;
  return {
    asOf: today,
    stars,
    commitsYear,
    pullRequests,
    contributionsYear: total,
    streak,
    perDay: days.length ? Math.round(total / days.length * 10) / 10 : 0,
    thisWeek: week.reduce((s, d) => s + d.contributionCount, 0)
  };
}

async function ask(token, variables) {
  const res = await fetch(API, {
    method: 'POST',
    headers: {authorization: 'bearer ' + token, 'content-type': 'application/json', 'user-agent': 'adeelahmad.net site build'},
    body: JSON.stringify({query: QUERY, variables})
  });
  if (!res.ok) throw Error('GitHub answered ' + res.status);
  const body = await res.json();
  if (body.errors || !body.data || !body.data.user) throw Error('GitHub query failed: ' + JSON.stringify(body.errors || 'no user').slice(0, 200));
  return body.data.user;
}

export async function fetchStats(login, token, today = new Date().toISOString().slice(0, 10)) {
  let after = null, stars = 0, first = null;
  for (let page = 0; page < 20; page++) {  // 2,000 repositories is plenty
    const u = await ask(token, {login, after});
    first = first || u;
    stars += u.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0);
    if (!u.repositories.pageInfo.hasNextPage) break;
    after = u.repositories.pageInfo.endCursor;
  }
  const c = first.contributionsCollection;
  return compute({stars, pullRequests: first.pullRequests.totalCount, commitsYear: c.totalCommitContributions, calendar: c.contributionCalendar}, today);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) { console.error('GITHUB_TOKEN is not set; skipping GitHub stats'); process.exit(1); }
  const stats = await fetchStats(process.argv[2] || 'adeelahmad', token);
  fs.writeFileSync(OUT, JSON.stringify(stats, null, 1) + '\n');
  console.log(JSON.stringify(stats));
}
