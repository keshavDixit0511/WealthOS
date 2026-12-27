// Local SQLite microbenchmark. This excludes Expo bridge and device filesystem costs.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { fixture, sample } from './db-fixture.mjs';
import { addDays, immutable, netWorth, validateState, validateUpdate } from '../src/domain.ts';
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
