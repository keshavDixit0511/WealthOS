import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cashEvents, cashWindow, cardDue, nextDue, projectCash } from '../src/commitments.ts';
import { alerts, merchantCategories, annualReturn, payoff, performance, revalue, settle } from '../src/money.ts';
import {
  balances,
  cashFlow,
  defaultPlanning,
  immutable,
  validateState,
  validateTransaction,
  validateUpdate,
} from '../src/domain.ts';
import { verifiedBackup, restoreData, spendable } from '../src/safety.ts';
import { reminderPlan, withBillReminders } from '../src/reminder-plan.ts';
import { fixture, sample } from './db-fixture.mjs';
import { changes, decode } from '../src/rows.ts';
import { upgrade, commit, readRows } from '../src/sql.ts';

const today = '2027-01-25';
const rent = {
  id: 'rent',
  account: 'bank',
  destination: '',
  title: 'Rent',
  type: 'Expense',
  repeat: 'Monthly',
  day: '2027-01-31',
  anchor: 31,
  end: '',
  amount: 2000,
  essential: true,
  category: 'Rent',
};
const salary = { ...rent, id: 'salary', title: 'Pay', type: 'Salary', day: '2027-02-02', anchor: 2, amount: 10000 };
const card = { account: 'card', close: '2027-01-20', due: '2027-02-01', limit: 20000, balance: 4000, minimum: 1000 };
function setup() {
  const s = sample(0);
  s.accounts.forEach((a) => {
    a.provisional = false;
    a.opening = { bank: 10000, loan: -8000, emergency: 999999, card: -4000 }[a.id] ?? 0;
  });
  s.records = [
    {
      id: 'a',
      title: 'Old bill',
      kind: 'bills',
      programme: s.active,
      day: '2026-12-31',
      updated: 'now',
      fields: { 'Amount (minor units)': '1000', State: 'Unpaid', Essential: 'Yes' },
    },
  ];
  s.reserve = 1000;
  s.planning = { ...defaultPlanning, schedules: [rent, salary], statements: [card] };
  return s;
}
const tx = { ...sample(1).transactions[0], day: today, type: 'Debt repayment', to: 'loan', amount: 2000 };
test('payday crosses months and shields reserves, overdue bills and statements without counting emergency savings', () => {
  const s = setup();
  assert.deepEqual(spendable(s, today, 10000), { bills: 7000, available: 2000 });
  assert.equal(cashWindow(s, today).payday, '2027-02-02');
  assert.equal(validateTransaction(s, tx), 0);
  assert.throws(() => validateTransaction(s, { ...tx, amount: 2001 }), /protected reserve/);
  assert.equal(validateTransaction(s, { ...tx, amount: 2001 }, false), 1);
  s.records[0].fields.State = 'Paid';
  assert.equal(spendable(s, today, 10000).available, 3000);
});
test('month end, leap day, weekly, end date and pay cycle on payday', () => {
  const feb = nextDue(rent);
  assert.equal(feb, '2027-02-28');
  assert.equal(nextDue({ ...rent, day: feb }), '2027-03-31');
  assert.equal(nextDue({ ...rent, day: '2028-01-31' }), '2028-02-29');
  assert.equal(nextDue({ ...rent, repeat: 'Yearly', anchor: 29, day: '2028-02-29' }), '2029-02-28');
  assert.equal(nextDue({ ...rent, repeat: 'Fortnightly' }), '2027-02-14');
  const s = setup();
  assert.equal(cashWindow(s, salary.day).end, '2027-03-02');
  s.planning.schedules = [{ ...rent, repeat: 'Weekly', end: '2027-02-07' }];
  assert.equal(cashEvents(s, today, '2027-04-25').events.filter((e) => e.id === 'rent').length, 2);
});
test('scheduled entries advance atomically, reject double taps and skip without a ledger entry', () => {
  const s = immutable(validateState(setup()));
  const row = s.planning.schedules[0];
  const next = validateUpdate(s, settle(s, row, rent.day, 'post', 2300));
  assert.equal(next.transactions.length, 1);
  assert.equal(balances(next).bank, 7700);
  assert.equal(next.planning.schedules[0].day, '2027-02-28');
  assert.throws(() => settle(next, row, rent.day, 'post'), /occurrence/);
  assert.throws(() => settle(s, row, today, 'post', 2000, rent.day), /after it happens/);
  assert.equal(settle(s, row, today, 'skip').transactions.length, 0);
  assert.equal(balances(settle(s, s.planning.schedules[1], salary.day, 'post')).bank, 20000);
});
test('forecast projects posted flows, carries unpaid expenses and excludes overdue income', () => {
  const s = setup();
  s.transactions = [{ ...tx, type: 'Transfer', day: '2027-01-27', to: 'emergency', amount: 500 }];
  const f = projectCash(s, today, 10000, 3000);
  assert.equal(f.days[0].balance, 9000);
  assert.equal(f.days[7].balance, 2500);
  assert.equal(f.breach.day, '2027-02-01');
  assert.equal(f.days[8].balance, 12500);
  assert.equal(f.days.length, 91);
  assert.equal(projectCash(s, '2027-02-05', 10000, 1000).days[0].balance, 3000);
});
test('current statement applies partial repayments after closing once and ignores later purchases', () => {
  const s = setup();
  s.transactions = [
    { ...tx, type: 'Card repayment', to: 'card', amount: 750 },
    { ...tx, id: 'buy', type: 'Card purchase', from: 'card', to: '', amount: 800 },
  ];
  assert.deepEqual(cardDue(card, s.transactions, today), { paid: 750, balance: 3250, minimum: 250 });
  assert.equal(cashWindow(s, today).bills, 6250);
  assert.equal(cardDue(card, [{ ...s.transactions[0], day: card.close }], today).paid, 0);
  s.planning.statements = [{ ...card, minimum: 4001 }];
  assert.throws(() => validateState(s));
});
test('payoff applies minimums before avalanche or snowball and bounds unaffordable plans', () => {
  const ds = [
    { name: 'A', apr: 2400, balance: 50000, minimum: 500 },
    { name: 'B', apr: 0, balance: 10000, minimum: 500 },
  ];
  const a = payoff(ds, 4000, 'Avalanche'),
    b = payoff(ds, 4000, 'Snowball');
  assert.equal(a.order[0], 'A');
  assert.equal(b.order[0], 'B');
  assert.ok(a.interest < b.interest);
  assert.match(payoff(ds, 900, 'Snowball').error, /minimum/);
  assert.equal(payoff([{ ...ds[0], apr: 0 }], 10000, 'Avalanche').months, 5);
  assert.ok(payoff(ds, 8000, 'Avalanche').months < a.months);
});
test('dated performance and manual valuations preserve cost and exclude market moves from spending', () => {
  const s = setup(),
    fund = s.accounts.find((a) => a.id === 'fund');
  fund.opening = 10000;
  assert.equal(performance(s, fund, today).rate, null);
  s.planning.bases = [{ account: 'fund', day: '2026-01-25', cost: 10000 }];
  const updated = revalue(s, 'fund', 11000, today);
  const p = performance(updated, fund, today);
  assert.equal(p.gain, 1000);
  assert.ok(Math.abs(p.rate - 0.1) < 1e-9);
  assert.equal(annualReturn([{ day: today, amount: 100 }], today, 200), null);
  assert.equal(alerts(revalue(updated, 'fund', 8000, today), '2027-01', today).trends.length, 0);
});
test('budget threshold is inclusive and category matching ignores case', () => {
  const s = setup();
  s.budgets = [{ id: 'b', category: 'FOOD', month: '2027-01', amount: 1000 }];
  s.transactions = [
    { ...tx, type: 'Expense', to: '', amount: 800 },
    { ...tx, id: 'old', day: '2026-12-02', type: 'Expense', to: '', amount: 600 },
  ];
  const report = alerts(s, '2027-01', today);
  assert.equal(report.budgets[0].warning, true);
  assert.equal(report.trends[0].delta, 200);
  s.planning.alert = 81;
  assert.equal(alerts(s, '2027-01', today).budgets[0].warning, false);
});
test('private bill reminders group by day, respect quiet hours and disappear when disabled', () => {
  const s = setup(),
    now = new Date('2027-01-25T06:00:00Z');
  s.profile.zone = 'UTC';
  s.reminders = [];
  s.planning.notify = true;
  s.planning.statements = [];
  s.records[0].day = rent.day;
  const due = reminderPlan(withBillReminders(s, now), now);
  assert.equal(due.filter((d) => d.day === rent.day).length, 1);
  assert.ok(due.every((d) => d.reminder.title === 'Review payments due today'));
  s.planning.time = '01:00';
  s.quietStart = '22:00';
  s.quietEnd = '06:00';
  assert.equal(reminderPlan(withBillReminders(s, now), now).length, 0);
  s.planning.notify = false;
  assert.equal(withBillReminders(s, now).reminders.length, 0);
});
test('v1.5 SQLite upgrade retains ledger and supports restoring both old and new backups', async () => {
  const old = sample(2),
    { atomic, sql } = fixture(old);
  const read = async () => decode(await readRows(sql));
  await atomic(upgrade);
  const before = await read();
  const next = validateState({ ...before, planning: setup().planning });
  await atomic((t) => commit(t, 0, before, changes(before, next), 'save'));
  const saved = await read();
  assert.deepEqual(saved.planning, next.planning);
  assert.deepEqual(balances(saved), balances(old));
  const backup = verifiedBackup(saved);
  assert.deepEqual(restoreData(before, backup).planning, next.planning);
  assert.throws(() => restoreData(before, backup.replace('"account":"bank"', '"account":"missing"')), /accounts/);
  const previous = restoreData(saved, verifiedBackup(old));
  await atomic((t) => commit(t, 1, saved, changes(saved, previous), 'restore'));
  assert.equal((await read()).planning, undefined);
});
test('scheduled principal stops at payoff and never exceeds the loan balance', () => {
  const s = setup();
  const loan = { ...rent, type: 'Debt repayment', destination: 'loan', amount: 5000, day: today, anchor: 25 };
  s.planning.schedules = [loan];
  s.planning.statements = [];
  s.reserve = 0;
  const f = projectCash(s, today, 10000, 0);
  assert.deepEqual(
    f.events.filter((e) => e.kind === 'Schedule').map((e) => e.amount),
    [-5000, -3000],
  );
  const partly = settle(s, loan, today, 'post');
  const finished = settle(partly, partly.planning.schedules[0], '2027-02-25', 'post', 3000);
  assert.equal(balances(finished).loan, 0);
  assert.equal(finished.planning.schedules.length, 0);
});

test('subscriptions generate expenses and merchant suggestions stay local and exact', async () => {
  const { merchantCategories } = await import('../src/money.ts');
  const s = setup();
  const rule = { ...rent, type: 'Subscription', title: 'Studio', category: 'Software' };
  s.planning.schedules = [rule];
  const next = settle(s, rule, rent.day, 'post');
  assert.equal(next.transactions[0].type, 'Expense');
  const lookup = merchantCategories(next.transactions);
  assert.equal(lookup(' Studio '), 'Software');
  assert.equal(lookup('Studio 2'), undefined);
});
test('a late future card payment preserves its due alert without double deduction', () => {
  const s = setup();
  s.transactions = [{ ...tx, type: 'Card repayment', to: 'card', day: '2027-02-03', amount: 4000 }];
  const forecast = projectCash(s, today, 10000, 0);
  assert.ok(forecast.events.some((e) => e.kind === 'Statement' && e.day === card.due));
  assert.equal(forecast.days[9].balance, 13000);
});

test('finance overview reuses cash flow totals and refreshes suggestions after a change', () => {
  const s = setup();
  const expense = { ...tx, type: 'Expense', to: '', amount: 800 };
  s.transactions = immutable([
    { ...expense, split: [{ category: 'Food', amount: 600 }, { category: 'Travel', amount: 200 }] },
    { ...expense, id: 'refund', category: 'food', type: 'Income', from: '', to: 'bank', refundOf: expense.id, amount: 100 },
    { ...expense, id: 'last', day: '2026-12-02' },
  ]);
  const flow = cashFlow(s, '2027-01-01', today);
  const report = alerts(s, '2027-01', today, flow.categories);
  assert.deepEqual(report, alerts(s, '2027-01', today));
  assert.equal(report.trends[0].amount, 500);
  assert.equal(merchantCategories(s.transactions)(expense.title), 'Food');
  const updated = immutable([...s.transactions, { ...expense, id: 'latest', category: 'Coffee' }]);
  assert.equal(merchantCategories(updated)(expense.title), 'Coffee');
});
