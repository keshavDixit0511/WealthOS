import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixture, sample } from './db-fixture.mjs';
import { duplicateDetector, worthHistory } from '../src/analytics.ts';
import { addDays, immutable, netWorth, validateState, validateUpdate } from '../src/domain.ts';
import { historyIds, upgrade } from '../src/sql.ts';
import { reminderPlan } from '../src/reminder-plan.ts';

test('indexed SQLite pages maintain date and insertion order with a bounded result', async () => {
  const s = sample(2500);
  s.records = Array.from({ length: 81 }, (_, i) => ({ ...s.records[0], id: 'r' + i }));
  const { db, atomic, sql } = fixture(s);
  await atomic(upgrade);
  const expected = [...s.transactions].sort((a, b) => b.day.localeCompare(a.day)).slice(40, 80);
  assert.deepEqual(
    await historyIds(sql, { table: 'transactions' }, 1),
    expected.map((row) => row.id),
  );
  assert.deepEqual(await historyIds(sql, { table: 'records', programme: s.active, kind: s.records[0].kind }, 2), [
    'r80',
  ]);
  const plan = db
    .prepare(
      "EXPLAIN QUERY PLAN SELECT id FROM transactions ORDER BY json_extract(payload,'$.day') DESC, position LIMIT 40",
    )
    .all();
  assert.ok(plan.some((row) => row.detail.includes('transactions_recent')));
  db.close();
});

test('one-pass chart matches daily replay across transfers, gains and missing days', () => {
  const s = sample(100);
  s.transactions.push(
    { ...s.transactions[0], id: 'a', type: 'Investment contribution', to: 'fund' },
    { ...s.transactions[0], id: 'b', type: 'Value gain', from: '', to: 'fund' },
    { ...s.transactions[0], id: 'c', type: 'Value loss', from: 'fund' },
  );
  const days = 35,
    end = '2027-02-16';
  assert.deepEqual(
    worthHistory(s, end, days),
    Array.from({ length: days }, (_, i) => netWorth(s, addDays(end, i + 1 - days))),
  );
});

test('incremental repayment validation covers same-day append, earlier edits and account changes', () => {
  const s = sample(1);
  const purchase = { ...s.transactions[0], type: 'Card purchase', from: 'card' };
  s.transactions = [purchase];
  const start = immutable(validateState(s));
  const repay = { ...purchase, id: 'pay', type: 'Card repayment', from: 'bank', to: 'card' };
  const paid = validateUpdate(start, { ...start, transactions: [...start.transactions, repay] });
  assert.throws(
    () => validateUpdate(paid, { ...paid, transactions: [...paid.transactions, { ...repay, id: 'pay2' }] }),
    /outstanding/,
  );
  assert.throws(
    () => validateUpdate(paid, { ...paid, transactions: [{ ...purchase, amount: 1 }, repay] }),
    /outstanding/,
  );
  assert.throws(
    () => validateUpdate(paid, { ...paid, accounts: paid.accounts.map((a) => ({ ...a, opening: 0 })) }),
    /insufficient/,
  );
});

test('statement reference matching respects distinct references and unreferenced duplicates', () => {
  const tx = sample(1).transactions[0];
  const duplicate = duplicateDetector([{ ...tx, source: 'a' }]);
  assert.equal(duplicate({ ...tx, source: 'b' }), false);
  assert.equal(duplicate({ ...tx, source: 'b', amount: 900 }), true);
  assert.equal(duplicate(tx), true);
  assert.equal(duplicateDetector([tx])({ ...tx, source: 'a' }), true);
});

test('bounded reminders cover leap days and quarterly transitions', () => {
  const s = sample(0);
  s.profile.zone = 'UTC';
  s.reminders = [{ ...s.reminders[0], repeat: 'Month end' }];
  const now = new Date('2028-02-15T00:00:00Z');
  assert.deepEqual(
    reminderPlan(s, now, 3).map((r) => r.day),
    ['2028-02-29', '2028-03-31', '2028-04-30'],
  );
  s.reminders[0].repeat = 'Quarter end';
  assert.deepEqual(
    reminderPlan(s, now, 4).map((r) => r.day),
    ['2028-03-31', '2028-06-30', '2028-09-30', '2028-12-31'],
  );
});
