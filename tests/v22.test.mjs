import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, immutable, parseBackup, planOccurrences, validateState, validateUpdate } from '../src/domain.ts';
import { freshWorkspace, starterForYear } from '../src/seed.ts';
import { alertsForDevice } from '../src/reminder-plan.ts';
import {
  asOf,
  done,
  due,
  entries,
  log,
  move,
  newAction,
  newPlan,
  repeat,
  revise,
  suggestion,
  updatePlan,
  weekStats,
} from '../src/daily/plans.ts';
import { review, starters } from '../src/daily/starters.ts';
import { activity, adjustLink, spend } from '../src/daily/quick.ts';
import { changes, decode, tables } from '../src/rows.ts';

const start = '2027-05-01',
  today = '2027-05-12';
const blank = () => freshWorkspace(today, 'UTC');
const walk = { ...newAction(start, 'Walk'), days: [1, 3, 5], reminder: '08:30' };
const read = { ...newAction(start, 'Read'), mode: 'Time', unit: 'min', target: 10, weekly: 3 };
const water = { ...newAction(start, 'Drink'), mode: 'Count', unit: 'glasses', target: 8 };
const plan = { ...newPlan(start), title: 'My 30 days', end: addDays(start, 29), actions: [walk, read, water] };
const workspace = () => immutable(validateState(updatePlan(blank(), plan)));
const row = (s, title, d = today) => entries(s.daily.plans, d).find((x) => x.a.title === title);

test('empty first launch and an inclusive 30-day programme survive storage and backup', () => {
  const s = blank();
  assert.deepEqual([s.tasks, s.reminders, s.habits, s.daily.plans], [[], [], [], []]);
  const next = workspace();
  assert.equal(plan.end, '2027-05-30');
  assert.deepEqual(
    entries([plan], start).map((x) => x.a.title),
    ['Read', 'Drink']
  );
  assert.equal(Array.from({ length: 30 }, (_, i) => due(plan, walk, addDays(start, i))).filter(Boolean).length, 12);
  assert.equal(entries([plan], addDays(start, 30)).length, 0);
  const rows = Object.fromEntries(tables.map((t) => [t, []]));
  for (const patch of changes(null, next)) rows[patch.table] = patch.put;
  assert.deepEqual(decode(rows), next);
  assert.deepEqual(parseBackup(JSON.stringify(next)), next);
  assert.throws(() => updatePlan(next, plan));
  assert.throws(() => validateState(updatePlan(s, { ...plan, end: '2027-04-30' })));
  assert.throws(() => validateState(updatePlan(s, { ...plan, actions: [read, read] })));
});
test('partial weeks, rest dates, skipped days, flexible weekly goals and undo', () => {
  assert.deepEqual(weekStats(plan, read, start), { goal: 2, count: 0 });
  const a = { ...read, logs: { '2027-05-10': 10, '2027-05-11': 12, [today]: 5 } };
  assert.equal(due(plan, a, '2027-05-13'), true);
  a.logs[today] = 10;
  assert.equal(due(plan, a, '2027-05-13'), false);
  assert.equal(due(plan, a, '2027-05-17'), true);
  assert.deepEqual(weekStats(plan, { ...walk, logs: { [today]: -1 } }, today), { goal: 2, count: 0 });
  const s = workspace(),
    r = row(s, 'Walk');
  const next = validateUpdate(s, log(s, r, 1, today));
  assert.equal(done(row(next, 'Walk').a, today), true);
  assert.deepEqual(validateUpdate(next, log(next, r, 0, today)).daily.plans[0].actions[0].logs, {});
  assert.throws(() => log(s, r, 1, start));
});
test('move one walk without changing the series, pause, preserve logs, repeat as a new plan', () => {
  const s = workspace(),
    r = row(s, 'Walk');
  const next = move(s, r, '2027-05-13');
  assert.equal(row(next, 'Walk'), undefined);
  assert.ok(row(next, 'Walk', '2027-05-13'));
  assert.ok(row(next, 'Walk', '2027-05-14'));
  assert.throws(() => move(s, r, '2027-05-14'));
  const p = { ...plan, pauses: [{ start: today, resume: '2027-05-19' }] };
  assert.equal(due(p, walk, '2027-05-17'), false);
  assert.equal(due(p, walk, '2027-05-19'), true);
  const old = { ...walk, logs: { [today]: 1 } };
  const action = revise(old, { ...old, days: [4], title: 'Cycle' }, today);
  assert.equal(asOf(action, today).title, 'Walk');
  assert.equal(asOf(action, '2027-05-13').title, 'Cycle');
  const copy = repeat({ ...p, actions: [action] }, '2027-06-01');
  assert.equal(copy.end, '2027-06-30');
  assert.deepEqual(copy.actions[0].logs, {});
  assert.notEqual(copy.id, p.id);
});
test('only original, unchanged starter items can be paused and resumed', () => {
  const s = starterForYear(2027);
  s.tasks[0].notes = 'Personal note';
  s.habits[0].title = 'My day';
  const old = immutable(validateState(s));
  const ids = starters(old).map((x) => x.id);
  assert.equal(ids.length, 14);
  assert.ok(!ids.includes('planned-0') && !ids.includes('habit-0'));
  const selected = ['planned-1', 'habit-2'];
  const next = validateUpdate(old, review(old, selected, '2026-12-31'));
  assert.ok(!planOccurrences(next, '2027-01-01').some((x) => x.task.id === 'planned-1'));
  assert.ok(!alertsForDevice(next, new Date('2027-01-01T00:00:00Z')).some((r) => r.reminder.title === 'Morning briefing'));
  assert.deepEqual(next.records, old.records);
  assert.deepEqual(next.scoreAudit, old.scoreAudit);
  assert.throws(() => review(old, ['planned-0'], today));
  assert.equal(validateUpdate(next, review(next, selected, today, true)).habits[2].paused, undefined);
});
test('a plan reminder respects time zone, quiet hours, privacy, completion, snooze, pause and end', () => {
  const now = new Date('2027-05-12T08:00:00Z');
  const s = workspace();
  const alerts = (state) => alertsForDevice(state, now).filter((x) => x.day === today);
  assert.equal(alerts(s).length, 1);
  assert.equal(alerts({ ...s, profile: { ...s.profile, lock: true } })[0].reminder.title, 'Plan reminder');
  assert.equal(alerts({ ...s, quietEnd: '09:00' }).length, 0);
  assert.equal(alerts(log(s, row(s, 'Walk'), 1, today)).length, 0);
  assert.equal(alerts(log(s, row(s, 'Walk'), -1, today)).length, 0);
  assert.equal(alerts(updatePlan(blank(), { ...plan, pauses: [{ start: today }] })).length, 0);
  assert.equal(alerts(updatePlan(blank(), { ...plan, actions: [{ ...walk, snoozed: +now + 900000 }] }))[0].at, +now + 900000);
  assert.equal(alertsForDevice(s, new Date('2027-05-31T00:00Z')).length, 0);
});
test('local suggestions preserve ambiguous times and ignore unrecognised phrases', () => {
  const r = suggestion('Gym tomorrow at 6 pm', today);
  assert.deepEqual([r.title, r.day, r.time], ['Gym', '2027-05-13', '18:00']);
  assert.deepEqual(suggestion('Gym at 6', today).ambiguous, ['06:00', '18:00']);
  assert.equal(suggestion('Tea at 12 am', today).time, '00:00');
  assert.equal(suggestion('Meet at 99', today), undefined);
  assert.equal(suggestion('Call Mum', today), undefined);
});
test('quick cash expenses use minor units, keep existing money safe and require no bank account', () => {
  const s = workspace();
  const first = validateUpdate(s, spend(s, today, '12.05', 'USD', '', ''));
  assert.equal(first.transactions[0].amount, 1205);
  assert.equal(first.accounts[0].type, 'Cash');
  assert.throws(() => spend(first, today, '22', 'JPY', first.accounts[0].id, 'Lunch'));
  assert.throws(() => spend(first, today, '0', 'USD', '', ''));
});
test('only a confirmed link credits activity time, once, through an atomic write', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(today + 'T12:00Z') });
  const s = workspace();
  const first = validateUpdate(s, activity(s, start, '08:00', 'Read', '5', ''));
  assert.equal(row(first, 'Read', start).a.logs[start], undefined);
  const second = validateUpdate(first, activity(first, start, '09:00', 'Read', '5', '', row(first, 'Read', start)));
  assert.equal(row(second, 'Read', start).a.logs[start], 5);
  assert.equal(second.records.length, 2);
  const record = second.records[0];
  const corrected = adjustLink(second, record, { ...record, fields: { ...record.fields, Minutes: '8' } });
  assert.equal(row(corrected, 'Read', start).a.logs[start], 8);
  assert.equal(row(adjustLink(second, record), 'Read', start).a.logs[start], undefined);
  assert.throws(() => activity(s, today, '09:00', 'Read', '0', '', row(s, 'Read')));
});
