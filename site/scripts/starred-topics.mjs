// Group my starred GitHub topics (data/starred-topics.json) under the subjects of the interests page.
// A topic goes where most of my starred repositories that carry it went; failing that, where its own words point.
import {topicOf,TOPICS} from './topics.mjs';
export function groupTopics(tags, stars = []) {
  const votes = new Map();
  for (const s of stars) {
    const c = topicOf(s); if (c < 0) continue;
    for (const t of s.topics || []) { if (!votes.has(t)) votes.set(t, new Map()); const m = votes.get(t); m.set(c, (m.get(c) || 0) + 1); }
  }
  return tags.map(t => {
    const m = votes.get(t);
    let c = m ? [...m.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0] : -1;
    if (c < 0) c = topicOf({ name: 'x/' + t, topics: [t], description: t.replace(/-/g, ' ') });
    return [t, c < 0 ? -1 : TOPICS[c][1]];
  });
}
