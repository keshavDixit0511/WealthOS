import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, fixture } from './db-fixture.mjs';
import { immutable, validateState, validateUpdate, validDay, addDays, prefsDefault } from '../src/domain.ts';
import { indexSearchBatch, search } from '../src/search.ts';
import { profileFor, makeEntry, changeEntry } from '../src/business/model.ts';
import { changes, decode } from '../src/rows.ts';
import { commit, readRows, upgrade } from '../src/sql.ts';

test('Date cache preserves calendar boundaries across eviction', () => {
  for (let i = 0; i < 2; i++) {
    for (const day of ['0000-02-29', '2000-02-29', '9999-12-31']) assert.ok(validDay(day));
    for (const day of ['1900-02-29', '2100-02-29', '2027-04-31', '2027-2-03', '2027-00-01', ''])
      assert.ok(!validDay(day));
    for (let n = 0; n < 600; n++) assert.ok(validDay(addDays('2026-01-01', n)));
  }
});

test('Search covers the unindexed tail, narrowing, privacy, edits and cache eviction', () => {
  const s = immutable(sample(1000));
  assert.equal(indexSearchBatch(s), false);
  assert.equal(search(s, 'Coffee 999')[0].row.id, 'tx999');
  assert.equal(indexSearchBatch(s), true);
  for (const q of [
    'cof',
    'coff',
    'Coffee',
    'fee 1',
    ...Array.from({ length: 25 }, (_, i) => 'coffee ' + i),
    'ffee 2',
  ]) {
    assert.deepEqual(
      search(s, q).map((h) => h.row.id),
      s.transactions.filter((t) => t.title.toLowerCase().includes(q.toLowerCase())).map((t) => t.id)
    );
  }
  const hidden = { ...s, prefs: { ...prefsDefault, privacy: true } };
  indexSearchBatch(hidden);
  assert.equal(search(hidden, 'Coffee').length, 0);
  const edited = immutable({ ...s, transactions: s.transactions.slice(0, -1) });
  assert.equal(indexSearchBatch(edited), false);
  assert.equal(search(edited, 'Coffee 999').length, 0);
  assert.equal(search(s, 'Coffee 999').length, 1);
});

const seed = sample(1);
const owner = profileFor([], seed.active, 'Bakery', '', true);
const day = '2027-02-01';
const entry = makeEntry(owner, 'Revenue', '20.10', day, 'Sale', 'INR');
const initial = immutable(validateState({ ...seed, businesses: [owner] }));

test('Incremental checks agree with full validation on owners, ledger edits and broken links', () => {
  const invoice = { ...entry, id: 'invoice', fields: { Type: 'Invoice', Amount: '30' } };
  const payment = { ...entry, parent: invoice.id };
  const s = validateUpdate(initial, { ...initial, records: [invoice, payment] });
  for (const rows of [
    [payment],
    [{ ...invoice, fields: { Type: 'Invoice', Amount: '10' } }, payment],
    [{ ...entry, id: 'unrelated', business: 'missing' }, ...s.records],
    [{ ...entry, id: 'bad', programme: 'missing' }, ...s.records],
    [{ ...entry, id: 'bad', fields: { ...entry.fields, Amount: '-1' } }, ...s.records],
    [{ ...entry, id: 'bad', links: ['missing'] }, ...s.records],
    [{ ...entry, id: 'bad', plan: { task: 'missing', occurrence: day, target: 10 } }, ...s.records],
    [entry, ...s.records],
  ]) {
    const next = { ...s, records: rows };
    assert.throws(() => validateState(next));
    assert.throws(() => validateUpdate(s, next));
  }
  const next = { ...s, records: [s.records[0], entry] };
  assert.deepEqual(validateUpdate(s, next), validateState(next));
  assert.throws(() => validateUpdate(s, { ...s, currency: 'JPY' }));
});

test('Removing or reclassifying a paid bill still checks linked payments', () => {
  const t = seed.transactions[0];
  const bill = {
    ...entry,
    business: undefined,
    kind: 'bills',
    id: 'rent',
    fields: { 'Amount (minor units)': String(t.amount), 'Paid (minor units)': String(t.amount) },
  };
  const s = immutable(
    validateState({
      ...seed,
      records: [bill],
      transactions: [{ ...t, match: { kind: 'Bill', bill: 'rent', day, amount: t.amount } }],
    })
  );
  for (const records of [
    [],
    [{ ...bill, kind: 'journal' }],
    [{ ...bill, fields: { ...bill.fields, 'Paid (minor units)': '0' } }],
  ]) {
    assert.throws(() => validateUpdate(s, { ...s, records }), /Undo linked payments/);
  }
});

test('Prepending after a deletion retains stored positions and survives repeated SQLite loads', async () => {
  const { db, sql, atomic } = fixture(initial);
  try {
    await atomic(upgrade);
    let s = immutable(decode(await readRows(sql)));
    for (let rev = 0; rev < 6; rev++) {
      const remove = rev === 3 ? s.records[1] : undefined;
      const next = validateUpdate(s, changeEntry(s, remove, remove ? undefined : { ...entry, id: 'row-' + rev }));
      const delta = changes(s, next);
      assert.equal(delta[0].put.length, remove ? 0 : 1);
      await atomic((tx) => commit(tx, rev, s, delta, 'save'));
      s = immutable(decode(await readRows(sql)));
      assert.deepEqual(s, next);
    }
  } finally {
    db.close();
  }
});
