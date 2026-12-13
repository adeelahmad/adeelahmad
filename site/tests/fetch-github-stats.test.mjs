// Offline checks for the GitHub numbers (scripts/fetch-github-stats.mjs): node --test tests/fetch-github-stats.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {compute} from '../scripts/fetch-github-stats.mjs';

const day = (date, n) => ({date, contributionCount: n});
const calendar = (days, total) => {
  const weeks = [];
  for (let i = 0; i < days.length; i += 7) weeks.push({contributionDays: days.slice(i, i + 7)});
  return {totalContributions: total ?? days.reduce((s, d) => s + d.contributionCount, 0), weeks};
};
const dates = (from, n) => Array.from({length: n}, (_, i) => new Date(Date.parse(from + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10));

test('streak counts back from today', () => {
  const ds = dates('2026-12-06', 8).map((d, i) => day(d, [0, 2, 0, 1, 3, 1, 4, 2][i]));  // Sun 6 Dec .. Sun 13 Dec
  const s = compute({stars: 5, pullRequests: 3, commitsYear: 9, calendar: calendar(ds)}, '2026-12-13');
  assert.equal(s.streak, 5);
  assert.equal(s.contributionsYear, 13);
  assert.equal(s.perDay, 1.6);
  assert.equal(s.thisWeek, 2, 'the last calendar week holds only Sunday 13 December');
  assert.deepEqual([s.asOf, s.stars, s.pullRequests, s.commitsYear], ['2026-12-13', 5, 3, 9]);
});

test('a quiet today does not break the streak yet', () => {
  const ds = dates('2026-12-10', 4).map((d, i) => day(d, [1, 1, 1, 0][i]));
  assert.equal(compute({stars: 0, pullRequests: 0, commitsYear: 0, calendar: calendar(ds)}, '2026-12-13').streak, 3);
});

test('a quiet yesterday ends it, and future days are ignored', () => {
  const ds = dates('2026-12-10', 6).map((d, i) => day(d, [1, 1, 0, 0, 5, 5][i]));
  const s = compute({stars: 0, pullRequests: 0, commitsYear: 0, calendar: calendar(ds, 2)}, '2026-12-13');
  assert.equal(s.streak, 0);
  assert.equal(s.perDay, 0.5);
});

test('only totals are kept', () => {
  const s = compute({stars: 1, pullRequests: 1, commitsYear: 1, calendar: calendar([day('2026-12-13', 1)])}, '2026-12-13');
  assert.deepEqual(Object.keys(s).sort(), ['asOf', 'commitsYear', 'contributionsYear', 'perDay', 'pullRequests', 'stars', 'streak', 'thisWeek']);
  for (const [k, v] of Object.entries(s)) if (k !== 'asOf') assert.ok(Number.isFinite(v) && v >= 0, k);
});
