import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshWorkspace } from '../src/seed.ts';
import { addDays, movePlannedTask, parseBackup, prefsDefault, todayKey } from '../src/domain.ts';
import { newPlan, newAction, entries, log } from '../src/daily/plans.ts';
import { activity, spend } from '../src/daily/quick.ts';
import { agenda, commitments, progressOf, snoozed } from '../src/daily/agenda.ts';
import { draft, statusChange } from '../src/productivity.ts';
import { queueFor, respond } from '../src/alert-actions.ts';
import { record } from '../src/learning.ts';

const day = '2025-05-14',
  next = addDays(day, 1),
  now = new Date(day + 'T08:00Z');
const restore = (s) => parseBackup(JSON.stringify(s));
function sample() {
  const s = freshWorkspace(day, 'UTC');
  s.daily.layout = { order: ['My plans', 'Tasks', 'Activities'], hidden: [], pin: 'Finance' };
  s.tasks = [{ ...draft(s, day, 'Call'), time: '09:00', alert: true }];
  s.prefs = { ...prefsDefault };
  s.reminderPermission = true;
  s.daily.plans = [{ ...newPlan(day, newAction(day, 'Walk')), title: 'Walk' }];
  return s;
}

test('Legacy shortcut and four new shortcuts survive restore. Invalid selections fail', () => {
  const s = sample(),
    layout = s.daily.layout;
  assert.deepEqual(restore(s).daily.layout, layout);
  Object.assign(layout, { pins: ['Study now', 'Business', 'Expense', 'Calendar'], large: true, reduce: true });
  assert.deepEqual(restore(s).daily.layout, layout);
  layout.pins.push('Finance');
  assert.throws(() => restore(s));
  layout.pins = ['Career', 'Career'];
  assert.throws(() => restore(s));
});
test('Daily progress only counts visible, actionable and completed occurrences once', () => {
  const s = sample();
  const moved = movePlannedTask(s, s.tasks[0].id, day, day, next, false, '14:00');
  const skipped = log(moved, entries(s.daily.plans, day)[0], -1, day);
  assert.equal(progressOf(commitments(skipped, day)).planned.length, 0);
  const items = commitments(skipped, next);
  assert.equal(items.length, 2);
  const complete = statusChange(skipped, items.find((i) => i.task).task, 'Completed');
  assert.equal(progressOf(commitments(complete, next)).ratio, 0.5);
  complete.daily.layout.hidden = ['Tasks'];
  assert.equal(progressOf(commitments(complete, next, true)).count, 0);
  assert.equal(progressOf(commitments(complete, next)).count, 1);
});
test('Timeline sorts by time and keeps a linked habit in the Habits filter only', () => {
  const s = sample();
  const first = activity(s, day, '11:20', 'Park', '20', '', entries(s.daily.plans, day)[0]);
  const second = activity(first, day, '07:30', 'Breakfast', '', '');
  const items = agenda(second, day, day, now).get(day);
  assert.deepEqual(
    items.filter((i) => !i.linked && i.group !== 'Reminders').map((i) => i.title),
    ['Breakfast', 'Call', 'Park']
  );
  assert.equal(items.find((i) => i.group === 'Habits').linked, true);
});
test('Bill, transaction and reminder details stay hidden in privacy mode', () => {
  const s = sample();
  s.records.push(record(s, 'bills', 'Rent', day, { 'Amount (minor units)': '10000', State: 'Unpaid' }));
  const state = spend(s, day, '2', s.currency, '', 'Lunch');
  const rows = () => agenda(state, day, day, now).get(day);
  assert.ok(rows().some((i) => i.title === 'Rent'));
  assert.ok(rows().some((i) => i.title === 'Lunch'));
  state.prefs.privacy = true;
  const hidden = rows().filter((i) => ['Money', 'Bills', 'Reminders'].includes(i.group));
  assert.ok(hidden.every((i) => !i.tx && !/Rent|Lunch|Call/.test(i.title)));
  assert.ok(hidden.filter((i) => i.group !== 'Reminders').every((i) => i.detail === '••••'));
});
test('A snooze is distinguished from the normal upcoming alert and cleared on completion', () => {
  const s = sample(),
    due = queueFor(s, now).rows.find((r) => r.data.task);
  assert.ok(!snoozed(s, due));
  const later = respond(s, due.data, 'later', now, Date.parse(day + 'T10:00Z'));
  const pending = queueFor(later, now).rows.filter((r) => snoozed(later, r));
  assert.equal(pending.length, 1);
  const done = respond(later, pending[0].data, 'done', now);
  assert.ok(!queueFor(done, now).rows.some((r) => snoozed(done, r)));
});
test('New entries retain local times on restore. Clearing a habit clears its time', () => {
  const date = todayKey('Asia/Kolkata');
  let s = freshWorkspace(date, 'Asia/Kolkata');
  s.daily.plans = [{ ...newPlan(date, newAction(date, 'Read')), title: 'Read' }];
  const row = entries(s.daily.plans, date)[0];
  s = restore(spend(log(s, row, 1), date, '3', s.currency, '', 'Coffee'));
  assert.match(s.transactions[0].time, /^\d\d:\d\d$/);
  assert.match(s.daily.plans[0].actions[0].times[date], /^\d\d:\d\d$/);
  assert.equal(log(s, row, 0).daily.plans[0].actions[0].times, undefined);
});
