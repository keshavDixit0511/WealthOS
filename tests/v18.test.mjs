import { dayReport } from '../src/review.ts';
import { alertsForDevice } from '../src/reminder-plan.ts';
import { verifiedBackup, restoreData } from '../src/safety.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sample } from './db-fixture.mjs';
import {
  validateState,
  immutable,
  validateUpdate,
  movePlannedTask,
  prefsDefault,
  savePlannedActivity,
  taskStatus,
  taskOccurs,
  plannedMinutes,
  addDays,
  cashFlow,
  defaultPlanning,
  balances,
} from '../src/domain.ts';
import {
  startTimer,
  finishTimer,
  correctSession,
  stepsFor,
  progressFor,
  hours,
  draft,
  copyTask,
} from '../src/productivity.ts';
import {
  saveLearning,
  record,
  careerStats,
  learningProgress,
  planLearning,
  addRoadmap,
  blockers,
} from '../src/learning.ts';
import { amortize, simulate, carryBudget, patterns } from '../src/scenarios.ts';
import { seal, unseal, unpack } from '../src/vault.ts';
import { relink, unlink } from '../src/reconcile.ts';
const day = '2027-01-06';
test('Clock span, goal link and persistent checklist identity', () => {
  const s = sample(0);
  const t = {
    ...draft(s, day, 'Practice'),
    minutes: 0,
    time: '09:00',
    end: '10:30',
    goalId: 'test',
    repeat: 'Daily',
    until: addDays(day, 1),
    ...stepsFor(undefined, 'A\nB\nC'),
    checked: { [day]: [1] },
  };
  const next = stepsFor(t, 'C\nD\nB\nA');
  assert.equal(t.stepIds[1], next.stepIds[2]);
  assert.deepEqual(next.checked[day], [2]);
  assert.equal(plannedMinutes(t), 90);
  assert.equal(taskOccurs(t, addDays(day, 2)), false);
  assert.equal(taskOccurs(copyTask(t, day, true), day), false);
  const p = savePlannedActivity({ ...s, tasks: [...s.tasks, t] }, t.id, day, 30, day);
  assert.equal(taskStatus(p, t, day), 'Partially completed');
  const done = savePlannedActivity(p, t.id, day, 90, day);
  assert.equal(progressFor(done, { id: 'test', unit: 'tasks', current: 2 }), 3);
  assert.equal(progressFor(done, { id: 'test', unit: 'hours', current: 0 }), 1.5);
});
test('Weekend overrides, cycles and linked focus time corrections', () => {
  let s = sample(0);
  s.prefs = { ...hours(s, day), weekend: { start: '12:00', end: '14:00', capacity: 80 } };
  assert.equal(hours(s, '2027-01-09').capacity, 80);
  const course = record(s, 'courses', 'Course', day, {});
  const chapter = record(s, 'chapter', 'Part 1', day, { 'Video minutes': '50', 'Playback speed': '2' }, course.id);
  s = saveLearning(saveLearning(s, course), chapter);
  s = planLearning(s, chapter, day, 25);
  const task = s.tasks.at(-1),
    now = Date.parse(day + 'T08:00:00Z');
  s = startTimer(s, { task, original: day, date: day }, 'Pomodoro', 25, 5, '', 'career', now, 5, 20);
  s = finishTimer(s, s.timer.id, now + 25 * 60000);
  assert.equal(learningProgress(s, course).progress, 100);
  assert.equal(s.timer.phase, 'Break');
  s = finishTimer(s, s.timer.id, now + 30 * 60000);
  assert.equal(s.timer.cycle, 2);
  s = correctSession(s, s.sessions.at(-1).id, 15);
  assert.equal(learningProgress(s, course).actual, 15);
  assert.equal(taskStatus(s, task, day), 'Partially completed');
  validateState(s);
});
test('Reviews adapt after success, assistance and retries. Roadmap unlocks in sequence', () => {
  let s = addRoadmap(sample(0), day);
  const topics = s.records.filter((x) => x.kind === 'topic');
  assert.equal(blockers(s, topics[1])[0].id, topics[0].id);
  const dsa = record(s, 'dsa', 'Arrays', day, { Minutes: '10' });
  s = saveLearning(s, dsa);
  const before = careerStats(s, day).recent;
  for (const [result, delay] of [
    ['Independent', 1],
    ['Independent', 3],
    ['Assisted', 1],
  ]) {
    s = saveLearning(
      s,
      record(s, 'attempt', 'Arrays', day, { Minutes: '12', Result: result, Confidence: '4' }, dsa.id),
    );
    assert.equal(s.records.find((x) => x.id === dsa.id).fields['Revision date'], addDays(day, delay));
  }
  assert.equal(careerStats(s, day).recent - before, 36);
  validateState(s);
});
test('Full and partial bill links undo without altering unrelated ledger items', () => {
  let s = sample(0);
  const bill = record(s, 'bills', 'Rent', day, { 'Amount (minor units)': '10000', State: 'Unpaid' });
  const tx = {
    id: 'rent',
    title: 'Rent',
    type: 'Expense',
    amount: 4000,
    day,
    from: 'bank',
    to: '',
    category: 'Housing',
    notes: '',
    essential: true,
    recurring: false,
    payment: '',
    source: '',
    subcategory: '',
  };
  s = { ...s, records: [...s.records, bill], transactions: [tx] };
  const next = relink(s, tx.id, 'Bill ' + bill.id + ' ' + day);
  assert.equal(next.records.at(-1).fields['Paid (minor units)'], '4000');
  assert.equal(unlink(next, tx.id).records.at(-1).fields['Paid (minor units)'], '0');
  assert.equal(unlink(next, tx.id, true).transactions.length, 0);
  const rule = {
    id: 'r',
    title: 'Rent',
    account: 'bank',
    destination: '',
    amount: 4000,
    day,
    type: 'Expense',
    category: 'Housing',
    essential: true,
    repeat: 'Monthly',
    anchor: 6,
    end: '',
  };
  s = { ...s, planning: { ...defaultPlanning, schedules: [rule] } };
  const after = relink(s, tx.id, 'Schedule r ' + day);
  assert.deepEqual(unlink(after, tx.id).planning, s.planning);
});
test('Category splits, refunds, carry, and projections use minor units', () => {
  const t = {
    type: 'Expense',
    from: 'bank',
    day,
    amount: 3000,
    title: 'Rent',
    split: [
      { category: 'A', amount: 1000 },
      { category: 'B', amount: 2000 },
    ],
  };
  const s = {
    ...sample(0),
    transactions: [t, { type: 'Income', to: 'bank', category: 'A', amount: 500, day, refundOf: 'x' }],
    budgets: [{ category: 'A', amount: 1000, month: '2027-01' }],
  };
  const f = cashFlow(s, day, day);
  assert.equal(f.expenses, 2500);
  assert.equal(f.categories.A, 500);
  assert.equal(f.income, 0);
  assert.equal(carryBudget(s, '2027-02').budgets.at(-1).amount, 1500);
  assert.equal(patterns([0, 31, 59].map((n) => ({ ...t, day: addDays(day, n) }))).length, 1);
  assert.equal(amortize(100000, 1200, 10000).rows[0].principal, 9000);
  assert.equal(amortize(10000, 1200, 100).months, null);
  const a = simulate(1200, 200, 500, 100, 200, 0, 600, 100, 400);
  assert.equal(a.months, 2);
  assert.equal(a.emergencyMonth, 2);
  assert.equal(a.goalMonth, 3);
});
test('Authenticated restore preserves ledger, remaps files and rejects wrong passwords', async () => {
  const s = sample(1),
    password = 'test passphrase only';
  const raw = await seal(
    JSON.stringify({ data: s, files: { 'first.pdf': 'YWJj' } }),
    password,
    crypto.getRandomValues(new Uint8Array(28)),
  );
  const result = unpack(await unseal(raw, password), s);
  assert.deepEqual(balances(result.incoming), balances(s));
  assert.notEqual(result.incoming.transactions[0].attachment, 'first.pdf');
  assert.equal(result.writes.size, 1);
  await assert.rejects(unseal(raw, password + 'x'));
  await assert.rejects(unseal(raw.slice(0, -8) + 'AAAAAAAA', password));
});
test('Moving an end-timed task keeps planned history and undo removes displacement', () => {
  const s = sample(0);
  const t = { ...draft(s, day, 'Workshop'), time: '09:00', end: '10:10', minutes: 0 };
  s.tasks = [t];
  const next = addDays(day, 1);
  const moved = movePlannedTask(s, t.id, day, day, next, false, '');
  assert.equal(moved.events.at(-1).planned, 70);
  assert.equal(dayReport(moved, day).planned, 0);
  assert.equal(dayReport(moved, day).movedOut, 1);
  assert.equal(dayReport(moved, next).planned, 70);
  const restored = movePlannedTask(moved, t.id, day, next, day, true, t.time);
  assert.equal(dayReport(restored, day).movedOut, 0);
  assert.equal(dayReport(restored, day).planned, 70);
});
test('Multiple dependencies and learning prerequisites reject cycles during import', () => {
  const s = sample(0);
  const [a, b, c] = ['One', 'Two', 'Three'].map((x) => draft(s, day, x));
  s.tasks = [a, b, { ...c, prerequisites: [a.id, b.id] }];
  validateState(s);
  b.blockedBy = c.id;
  assert.throws(() => validateState(s), /Circular/);
  const tree = addRoadmap(sample(0), day);
  const topics = tree.records.filter((x) => x.kind === 'topic');
  topics[0].links = [topics.at(-1).id];
  assert.throws(() => validateState(tree), /Circular/);
});
test('A linked course contributes once to its roadmap and to programme minutes', () => {
  const s = sample(0);
  const topic = record(s, 'topic', 'Java', day, { 'Estimated minutes': '100' });
  const course = record(s, 'courses', 'Course', day, {});
  course.links = [topic.id];
  topic.links = [course.id];
  const chapter = record(s, 'chapter', 'Classes', day, { 'Video minutes': '60', 'Playback speed': '2' }, course.id);
  const study = record(s, 'study', 'Reading', day, { Minutes: '15' }, chapter.id);
  const linked = immutable(validateState({ ...s, records: [topic, course, chapter, study] }));
  assert.equal(learningProgress(linked, course).progress, 50);
  assert.equal(learningProgress(linked, topic).progress, 15);
  assert.equal(careerStats(linked, day).recent, 15);
  assert.equal(blockers(linked, course).length, 0);
});
test('Partial scheduled matches survive restore and unwind latest-first', () => {
  const s = sample(0);
  const rule = {
    id: 'r',
    title: 'Rent',
    account: 'bank',
    destination: '',
    amount: 4000,
    day,
    type: 'Expense',
    category: 'Housing',
    essential: true,
    repeat: 'Monthly',
    anchor: 6,
    end: '',
  };
  s.planning = { ...defaultPlanning, schedules: [rule] };
  s.transactions = sample(2).transactions.map((t, i) => ({ ...t, day, title: 'Rent', amount: i ? 3000 : 1000 }));
  let a = immutable(validateState(s));
  for (const t of s.transactions) a = validateUpdate(a, relink(a, t.id, 'Schedule r ' + day));
  a = immutable(restoreData(a, verifiedBackup(a)));
  assert.throws(() => unlink(a, 'tx0'), /later/);
  a = validateUpdate(a, unlink(a, 'tx1', true));
  assert.equal(a.planning.schedules[0].paid, 1000);
  a = validateUpdate(a, unlink(a, 'tx0', true));
  assert.equal(a.planning.schedules[0].day, day);
  assert.equal(a.planning.schedules[0].paid, undefined);
  assert.equal(a.transactions.length, 0);
});
test('Reject malformed splits, over-refunds and cross-account refund destinations', () => {
  const s = sample(1);
  const original = s.transactions[0];
  original.amount = 5000;
  original.split = [
    { category: 'Food', amount: 1000 },
    { category: 'Travel', amount: 4000 },
  ];
  const refund = {
    ...original,
    id: 'r',
    type: 'Income',
    from: '',
    to: 'bank',
    amount: 800,
    category: 'Food',
    refundOf: original.id,
    split: undefined,
  };
  s.transactions.push(refund);
  validateState(s);
  refund.amount = 1200;
  assert.throws(() => validateState(s), /category/);
  refund.amount = 800;
  refund.to = 'card';
  assert.throws(() => validateState(s));
  refund.to = 'bank';
  original.split[1].amount = 3999;
  assert.throws(() => validateState(s), /Split amounts/);
});
test('Private review alerts hide titles and route to career. Backups route to settings', () => {
  const s = sample(0);
  s.tasks = [];
  s.reminders = [];
  s.records = [record(s, 'question', 'Private interview', day, { 'Revision date': day })];
  s.profile.zone = 'UTC';
  s.prefs = { ...prefsDefault, alerts: true, privacy: true, backupDay: addDays(day, -7) };
  s.quietStart = '22:00';
  s.quietEnd = '06:00';
  const reminders = alertsForDevice(s, new Date(day + 'T07:00:00Z')).map((x) => x.reminder);
  assert.ok(reminders.some((r) => r.title === 'Learning review' && r.route === '/track?pillar=career'));
  assert.ok(reminders.some((r) => r.route === '/more' && r.day === day));
  assert.ok(!JSON.stringify(reminders).includes('Private interview'));
});
