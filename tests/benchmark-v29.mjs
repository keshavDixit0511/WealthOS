import assert from 'node:assert/strict';
import { sample, fixture } from './db-fixture.mjs';
import { immutable, validateUpdate } from '../src/domain.ts';
import { readRows, upgrade, commit } from '../src/sql.ts';
import { decode, changes } from '../src/rows.ts';
import { search } from '../src/search.ts';
import { profileFor, makeEntry, books, changeEntry } from '../src/business/model.ts';
const timing = process.argv.includes('--timing');
for (const size of [1000, 10000]) {
  const seed = sample(size);
  const owners = ['Bakery', 'Studio'].map((t) => profileFor([], seed.active, t, '', true));
  seed.businesses = owners;
  const date = '2027-02-28';
  const row = makeEntry(owners[0], 'Revenue', '100', date, 'Order', seed.currency);
  seed.records = Array.from({ length: size }, (_, i) => ({
    ...row,
    id: 'entry-' + i,
    business: owners[i % 2].id,
    day: '2027-' + String(1 + (i % 6)).padStart(2, '0') + '-15',
  }));
  const { db, sql, atomic } = fixture();
  await atomic(upgrade);
  await atomic((tx) => commit(tx, 0, null, changes(null, seed), 'save'));
  const times = {};
  for (let n = 0; n < 8; n++) {
    let start = performance.now();
    const mark = (key) => {
      const now = performance.now();
      if (n) (times[key] ??= []).push(now - start);
      start = now;
    };
    const data = await readRows(sql);
    mark('readRows');
    const s = immutable(decode(data));
    mark('decodeAndFreeze');
    assert.equal(s.transactions.length, size);
    assert.equal(s.records.length, size);
    const results = search(s, 'Coffee ' + (size - 1));
    mark('firstSearch');
    assert.equal(results.length, 1);
    assert.equal(search(s, 'Coffee ' + (size - 2)).length, 1);
    mark('cachedSearch');
    const b = books(s.businesses, s.records, '2027-02', s.currency);
    mark('businessTotals');
    assert.equal(b.all.income, Math.floor((size + 4) / 6) * 10000);
    const next = validateUpdate(s, changeEntry(s, undefined, row));
    mark('entryValidation');
    const delta = changes(s, next);
    mark('entryDiff');
    assert.equal(delta.length, 1);
    assert.equal(delta[0].put.length, 1);
    assert.equal(next.records.length, size + 1);
  }
  db.close();
  console.log(size, 'transactions and', size, 'business entries passed');
  if (timing)
    console.log(
      JSON.stringify(
        Object.fromEntries(Object.entries(times).map(([k, v]) => [k, +v.sort((a, b) => a - b)[3].toFixed(3)]))
      )
    );
}
