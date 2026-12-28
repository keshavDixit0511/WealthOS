import { search } from '../src/search.ts';
// Local SQLite microbenchmark. This excludes Expo bridge and device filesystem costs.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { fixture, sample } from './db-fixture.mjs';
import { planOccurrences, addDays, immutable, netWorth, validateState, validateUpdate } from '../src/domain.ts';
import { weekReport, dayReport } from '../src/review.ts';
import { changes, decode } from '../src/rows.ts';
import { upgrade, commit, readRows } from '../src/sql.ts';
import { saveWorkspace } from '../src/migration.ts';
import { worthHistory } from '../src/analytics.ts';

async function median(work) {
  const times = [];
  for (let i = 0; i < 8; i++) {
    const start = performance.now();
    await work(i);
    if (i) times.push(performance.now() - start);
  }
  return +times.sort((a, b) => a - b)[3].toFixed(3);
}

const seed = sample(10000);
const old = fixture(seed);
const fresh = fixture(seed);
await fresh.atomic(upgrade);
let state = immutable(decode(await readRows(fresh.sql)));
const startSearch = performance.now();
assert.equal(search(state, 'Coffee 9999').length, 1);
console.log({ transactions: state.transactions.length, buildAndSearchMs: +(performance.now() - startSearch).toFixed(3),
  cachedSearchMs: await median(i => assert.equal(search(state, 'Coffee ' + (9999 - i)).length, 1)) });
const edit = (s, i) => ({ ...s, profile: { ...s.profile, name: 'Profile ' + i } });
const legacy = await median((i) => {
  const next = validateState(edit(seed, i));
  old.db.prepare(saveWorkspace).run(JSON.stringify(next), 'now');
});
let rev = 0;
const incremental = await median(async (i) => {
  const next = validateUpdate(state, edit(state, i));
  const delta = changes(state, next);
  assert.deepEqual(
    delta.map((p) => p.table),
    ['profiles'],
  );
  await fresh.atomic((tx) => commit(tx, rev++, state, delta, 'save'));
  state = next;
});
const append = await median(async (i) => {
  const row = { ...state.transactions[1], day: '2027-03-01', id: 'appended' + i };
  const next = validateUpdate(state, { ...state, transactions: [...state.transactions, row] });
  const delta = changes(state, next);
  assert.equal(delta[0].put.length, 1);
  await fresh.atomic((tx) => commit(tx, rev++, state, delta, 'save'));
  state = next;
});
const end = '2027-02-28';
const repeated = () => Array.from({ length: 30 }, (_, i) => netWorth(seed, addDays(end, i - 29)));
const single = () => worthHistory(seed, end, 30);
assert.deepEqual(single(), repeated());
console.log({
  transactions: seed.transactions.length,
  medianMs: {
    fullProfileSave: legacy,
    incrementalProfileSave: incremental,
    incrementalAppend: append,
    repeatedChart: await median(repeated),
    singlePassChart: await median(single),
  },
});
old.db.close();
fresh.db.close();

const planner = sample(0);
planner.tasks = Array.from({ length: 10000 }, (_, i) => ({
  ...planner.tasks[0],
  id: 'task-' + i,
  minutes: 25,
  day: addDays('2027-01-01', i % 365),
}));
planner.sessions = planner.tasks.map((t) => ({
  id: 'session-' + t.id,
  task: t.id,
  title: t.title,
  original: t.day,
  day: t.day,
  programme: t.programme,
  pillar: t.pillar,
  mode: 'Pomodoro',
  distractions: [],
  work: 25,
  rest: 5,
  minutes: 25,
  finished: t.day + 'T09:00:00.000Z',
}));
const frozen = immutable(validateState(planner));
const calendar = () => Array.from({ length: 42 }, (_, i) => planOccurrences(frozen, addDays(end, i - 41)));
const report = () => Array.from({ length: 12 }, (_, i) => weekReport(frozen, addDays(end, -7 * i)));
const cold = performance.now();
const days = calendar();
const weeks = report();
const coldMs = performance.now() - cold;
assert.equal(weeks[0].focus, days.slice(-7).flat().length * 25);
assert.equal(dayReport(frozen, end), dayReport(frozen, end));
console.log({
  tasks: planner.tasks.length,
  sessions: planner.sessions.length,
  coldCalendarAndReviewMs: +coldMs.toFixed(3),
  cachedSixWeekCalendarMs: await median(calendar),
  cachedTwelveWeekReviewMs: await median(report),
});
