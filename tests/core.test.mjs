import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addDays, amountMinor, balances, cashFlow, criteria, findOverlap, linkedActivities, loggedMinutes, movePlannedTask, netWorth, officialDay, planOccurrences, savePlannedActivity, taskStatus,
  parseBackup, scorePeriod, scoreStreaks, scoreValue, taskOccurs, validateTransaction, validDay,
} from '../src/domain.ts';
import { freshWorkspace, initialState } from '../src/seed.ts';
import { parseCsv, csv, escapeHtml } from '../src/transfer.ts';
import { inQuietHours, reminderPlan, zonedTime } from '../src/reminder-plan.ts';
import { validateFields, weighted } from '../src/catalog.ts';

const makeTx = (id, type, amount, from, to, day = '2027-01-03') => ({
  id, type, amount, from, to, day, title: id, category: 'Food', subcategory: '', essential: true, recurring: false, notes: '', payment: '', source: '',
});

function financialFixture() {
  const state = initialState();
  const opening = { bank: 900000, loan: -600000, card: -250000, fund: 350000 };
  state.accounts = state.accounts.map(account => ({ ...account, opening: opening[account.id] ?? 0 }));
  state.reserve = 800000;
  state.records.push({
    id: 'fixture-bill', programme: state.active, kind: 'bills', day: '2027-01-20', title: 'Example essential bill',
    fields: { 'Amount (minor units)': '50000', State: 'Unpaid', Essential: 'Yes' }, updated: '2027-01-01T00:00:00Z',
  });
  return state;
}

test('credit card purchase and repayment affect expenses exactly once', () => {
  const state = financialFixture();
  const purchase = makeTx('purchase', 'Card purchase', 120000, 'card', '');
  validateTransaction(state, purchase);
  state.transactions.push(purchase);
  assert.equal(balances(state).card, -370000);
  const repayment = makeTx('repayment', 'Card repayment', 120000, 'bank', 'card', '2027-01-05');
  validateTransaction(state, repayment);
  const worth = netWorth(state);
  state.transactions.push(repayment);
  assert.equal(balances(state).card, -250000);
  assert.equal(balances(state).bank, 780000);
  assert.equal(cashFlow(state, '2027-01-01', '2027-01-31').expenses, 120000);
  assert.equal(netWorth(state), worth);
});

test('cash transfers and SIP funding preserve net worth', () => {
  const state = financialFixture();
  const worth = netWorth(state);
  for (const tx of [makeTx('transfer', 'Transfer', 100000, 'bank', 'emergency'),
    makeTx('sip', 'Investment contribution', 210000, 'bank', 'fund')]) {
    validateTransaction(state, tx);
    state.transactions.push(tx);
  }
  assert.equal(netWorth(state), worth);
  assert.equal(cashFlow(state, '2027-01-01', '2027-01-31').expenses, 0);
  assert.equal(balances(state).fund, 560000);
});

test('reserve plus upcoming essential bills protect discretionary debt repayments', () => {
  const state = financialFixture();
  const payment = makeTx('debt', 'Debt repayment', 100000, 'bank', 'loan');
  assert.throws(() => validateTransaction(state, payment), /protected reserve/);
  state.records = state.records.filter(row => row.kind !== 'bills');
  validateTransaction(state, payment);
  assert.throws(() => validateTransaction(state, { ...payment, amount: 100001 }), /protected reserve/);
  state.transactions.push(payment);
  assert.equal(balances(state).loan, -500000);
});

test('strict integer money conversions include JPY and pending debt', () => {
  assert.equal(amountMinor('17500.10', 'INR'), 1750010);
  assert.equal(amountMinor('-0.87', 'INR'), -87);
  assert.equal(amountMinor('4500', 'JPY'), 4500);
  assert.throws(() => amountMinor('1.01', 'JPY'));
  assert.throws(() => amountMinor('12.001', 'INR'));
});

test('scores remove excused and rest criteria, preserve unreported days and allow partial completion', () => {
  const state = initialState();
  const empty = criteria.map(item => ({ ...item, status: 'Rest', fraction: 0 }));
  const row = { id: 'score', programme: state.active, day: '2027-01-02', savedAt: '2027-01-02T23:00:00Z', rule: 'initial', note: '', components: empty };
  assert.equal(scoreValue(row).percentage, null);
  const components = empty.map((item, i) => ({ ...item, status: ['Complete', 'Partial', 'Excused', 'Unreported'][i] ?? 'Rest', fraction: 0.5 }));
  state.scores.push({ ...row, components });
  assert.deepEqual(scoreValue(state.scores[0]), { percentage: 66.7, reported: 2, applicable: 3 });
  assert.equal(scorePeriod(state, '2027-01-01', '2027-01-07').count, 1);
  assert.equal(scorePeriod(state, '2027-01-01', '2027-01-07').days, 7);
  state.weights.career0 = 0;
  assert.equal(scoreValue(state.scores[0]).percentage, 66.7);
  assert.equal(officialDay(state.programmes[0], '2026-12-31'), false);
});

test('calendar handles leap-year and recurring overlap', () => {
  assert.equal(validDay('2028-02-29'), true);
  assert.equal(validDay('2027-02-29'), false);
  assert.equal(addDays('2028-02-28', 2), '2028-03-01');
  const state = initialState();
  const work = { id: 'work', programme: state.active, title: 'Office', notes: '', pillar: 'career',
    day: '2027-01-01', time: '11:00', end: '20:00', priority: 'High', status: 'Planned', repeat: 'Weekdays', minutes: 0, actual: 0, eligibility: true, goal: '', dependency: '' };
  state.tasks.push(work);
  assert.equal(taskOccurs(work, '2027-01-02'), false);
  assert.equal(findOverlap(state, { ...work, id: 'gym', day: '2027-01-04', time: '19:30', end: '21:00' })?.id, 'work');
  assert.equal(findOverlap(state, { ...work, id: 'gym', day: '2027-01-04', time: '20:00', end: '21:00' }), undefined);
});

test('backup validates known version, unique IDs and referential integrity', () => {
  const state = initialState();
  assert.deepEqual(parseBackup(JSON.stringify(state)), state);
  assert.throws(() => parseBackup(JSON.stringify({ ...state, version: 99 })));
  assert.throws(() => parseBackup(JSON.stringify({ ...state, accounts: [...state.accounts, state.accounts[0]] })), /Duplicate/);
  assert.throws(() => parseBackup(JSON.stringify({ ...state, transactions: [makeTx('bad', 'Expense', 100, 'none', '')] })), /missing account/);
});

test('reminders use programme timezone, deduplicated dates, month end and quiet hours', () => {
  const state = initialState();
  assert.equal(new Date(zonedTime('2027-01-01', '08:15', 'Asia/Kolkata')).toISOString(), '2027-01-01T02:45:00.000Z');
  assert.equal(inQuietHours('02:15', '23:00', '07:00'), true);
  const reminders = reminderPlan(state, new Date('2027-01-01T00:00:00Z'));
  assert.ok(reminders.some(item => item.reminder.repeat === 'Month end' && item.day === '2027-01-31'));
  assert.ok(reminders.some(item => item.reminder.repeat === 'Quarter end' && item.day === '2027-03-31'));
  assert.equal(reminders.length, new Set(reminders.map(item => item.reminder.id + ':' + item.day)).size);
});

test('CSV handles escaped quotes, line breaks and spreadsheet injection', () => {
  assert.deepEqual(parseCsv('Title,Note\r\n"Java, SQL","He said ""yes""\nlast"'), [{ title: 'Java, SQL', note: 'He said "yes"\nlast' }]);
  assert.throws(() => parseCsv('date,date\na,b'), /unique/);
  assert.match(csv([['=SUM(A1:A2)', 5]]), /'=SUM/);
  assert.equal(escapeHtml('<body> & "'), '&lt;body&gt; &amp; &quot;');
});

test('opportunity criteria require evidence and paid validation', () => {
  assert.equal(weighted(['8', '10'], [50, 50]), 90);
  assert.throws(() => validateFields('opportunities', { 'Demand evidence': '8' }), /evidence notes/);
  assert.throws(() => validateFields('opportunities', { Stage: 'Paid pilot' }), /paid customer evidence/);
});

test('ledger replay rejects editing a past transaction that would overpay a credit card', () => {
  const state = financialFixture();
  state.transactions = [
    makeTx('purchase', 'Card purchase', 50000, 'card', ''),
    makeTx('repayment', 'Card repayment', 300000, 'bank', 'card'),
  ];
  assert.doesNotThrow(() => parseBackup(JSON.stringify(state)));
  state.transactions[0].amount = 100;
  assert.throws(() => parseBackup(JSON.stringify(state)), /exceeds the outstanding balance/);
});

test('a fresh distribution workspace omits the private baseline and supports a leap year', () => {
  const state = freshWorkspace('2028-03-01', 'Asia/Kolkata');
  assert.equal(state.programmes[0].end, '2028-12-31');
  assert.equal(state.profile.name, 'My programme');
  assert.equal(state.accounts.length, 0);
  assert.equal(state.records.length, 0);
  assert.equal(state.tasks.length, 0);
  assert.deepEqual(parseBackup(JSON.stringify(state)), state);
});

test('reporting streaks bridge logged rest days without counting them as scored days', () => {
  const state = initialState();
  state.scores = ['2027-01-01', '2027-01-02', '2027-01-03'].map((day, index) => ({
    id: 'streak-' + index, programme: state.active, day, savedAt: day + 'T00:00:00Z', rule: 'initial', note: '',
    components: criteria.map(item => ({ ...item, status: index === 1 ? 'Rest' : 'Complete', fraction: 1 })),
  }));
  assert.deepEqual(scoreStreaks(state, '2027-01-03'), { current: 2, best: 2 });
  assert.equal(scorePeriod(state, '2027-01-01', '2027-01-03').count, 2);
  assert.equal(scoreStreaks(state, '2027-01-05').current, 0);
});

test('linked logs update an occurrence once per day and retain actual dates after a move', () => {
  const state = initialState();
  const task = { ...state.tasks[2], day: '2027-01-06', minutes: 45 };
  state.tasks = [task];
  const first = savePlannedActivity(state, task.id, task.day, 35, task.day);
  assert.equal(taskStatus(first, task, task.day), 'Partially completed');
  const edit = savePlannedActivity(first, task.id, task.day, 30, task.day);
  assert.equal(linkedActivities(edit, task.id, task.day).length, 1);
  assert.equal(linkedActivities(edit, task.id, task.day)[0].kind, 'study');
  assert.equal(loggedMinutes(linkedActivities(edit, task.id, task.day)), 30);
  const tomorrow = '2027-01-07';
  const moved = movePlannedTask(edit, task.id, task.day, task.day, tomorrow);
  const next = savePlannedActivity(moved, task.id, task.day, 15, tomorrow);
  const restored = parseBackup(JSON.stringify(next));
  assert.equal(taskStatus(restored, task, task.day), 'Completed');
  assert.deepEqual(linkedActivities(restored, task.id, task.day).map(row => row.day).sort(), [task.day, tomorrow]);
  assert.throws(() => savePlannedActivity(first, task.id, task.day, 3.5, task.day), /whole minutes/);
});

test('quick move and undo preserve recurring instances and check active overlaps', () => {
  const state = initialState();
  const task = { ...state.tasks[2], day: '2027-01-06', repeat: 'Weekly', minutes: 45 };
  const clash = { ...task, id: 'clash', title: 'A meeting', repeat: 'Once', day: '2027-01-07', time: '20:45' };
  state.tasks = [task, clash];
  assert.throws(() => movePlannedTask(state, task.id, task.day, task.day, clash.day), /A meeting/);
  const moved = movePlannedTask(state, task.id, task.day, task.day, '2027-01-08');
  assert.equal(planOccurrences(moved, '2027-01-06').length, 0);
  assert.equal(planOccurrences(moved, '2027-01-08')[0].original, task.day);
  assert.equal(planOccurrences(moved, '2027-01-13')[0].original, '2027-01-13');
  const undone = movePlannedTask(moved, task.id, task.day, '2027-01-08', task.day, true);
  assert.equal(planOccurrences(undone, '2027-01-06')[0].task.id, task.id);
  assert.equal(planOccurrences(undone, '2027-01-08').length, 0);
  assert.throws(() => movePlannedTask(undone, task.id, task.day, '2027-01-08', task.day, true), /schedule changed/);
});

test('statement imports quantify the same reserve gap that blocks manual repayment', () => {
  const state = financialFixture();
  const tx = makeTx('debt', 'Debt repayment', 100000, 'bank', 'loan');
  assert.equal(validateTransaction(state, tx, false), 50000);
  assert.throws(() => validateTransaction(state, { ...tx, amount: 700000 }, false), /outstanding/);
});
