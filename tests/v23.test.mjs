import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addDays,
  defaultPlanning,
  parseBackup,
  movePlannedTask,
  prefsDefault,
  validateState,
  taskStatus,
} from '../src/domain.ts';
import { freshWorkspace } from '../src/seed.ts';
import { draft } from '../src/productivity.ts';
import { newAction, newPlan, repeat, entries } from '../src/daily/plans.ts';
import { queueFor, respond } from '../src/alert-actions.ts';
import { zonedTime } from '../src/reminder-plan.ts';

const day = '2027-05-12',
  now = new Date(day + 'T08:00Z'),
  at = (t) => zonedTime(day, t, 'UTC');
function sample(style = 'Balanced') {
  const s = freshWorkspace(day, 'UTC');
  s.reminderPermission = true;
  s.quietStart = '22:00';
  s.quietEnd = '07:00';
  s.prefs = { ...prefsDefault, style };
  s.tasks = [{ ...draft(s, day, 'Private call'), time: '09:00', alert: true }];
  return s;
}
const today = (s) => queueFor(s, now).rows.filter((r) => r.data.date === day);
function habit() {
  const s = sample();
  s.tasks = [];
  s.daily.plans = [
    {
      ...newPlan(day, {
        ...newAction(day, 'Water'),
        mode: 'Count',
        unit: 'cups',
        target: 3,
        reminder: '09:00',
        intervalHours: 2,
        untilTime: '14:00',
      }),
      title: 'Hydrate',
    },
  ];
  return s;
}
test('timed tasks respect individual overrides, reminder style and local quiet hours', () => {
  assert.deepEqual(
    today(sample()).map((r) => r.at),
    ['08:50', '09:00', '09:30'].map(at)
  );
  assert.equal(today(sample('Minimal')).length, 1);
  assert.equal(today(sample('Strict')).length, 5);
  const s = sample();
  s.quietEnd = '09:15';
  assert.equal(today(s).length, 1);
  s.tasks[0].alert = false;
  s.prefs.alerts = true;
  assert.equal(today(s).length, 0);
  assert.ok(Number.isNaN(zonedTime('2027-03-14', '02:30', 'America/New_York')));
});
test('snooze is scoped to a task occurrence and completion and moves cancel it', () => {
  const s = sample();
  s.tasks[0].repeat = 'Daily';
  const { data, group } = today(s)[0];
  const next = validateState(respond(s, data, 'later', now, at('09:45')));
  assert.deepEqual(
    today(next).map((r) => r.at),
    [at('09:45')]
  );
  assert.throws(() => respond(s, data, 'later', now, at('23:20')), /quiet/);
  assert.throws(() => respond(s, data, 'later', now, at('09:45') + 86400000), /quiet/);
  const done = respond(next, data, 'done', now);
  assert.equal(today(done).length, 0);
  assert.ok(!queueFor(done, now).active.includes(group));
  assert.throws(() => respond(done, data, 'done', now));
  assert.equal(queueFor(done, now).rows[0].data.date, addDays(day, 1));
  const moved = movePlannedTask(next, data.task, day, day, addDays(day, 1), false, '14:00');
  assert.equal(today(moved).length, 0);
  assert.throws(() => respond(moved, data, 'done', now));
  assert.equal(moved.tasks[0].snooze, undefined);
});
test('widget only completes the pending task with opt-in and no privacy or lock', () => {
  const s = sample();
  const { data } = today(s)[0];
  s.reminderPermission = false;
  assert.throws(() => respond(s, data, 'widget', now));
  s.prefs.widget = true;
  const next = respond(s, data, 'widget', now);
  assert.equal(taskStatus(next, s.tasks[0], day), 'Completed');
  s.prefs.privacy = true;
  assert.throws(() => respond(s, data, 'widget', now));
  s.prefs.privacy = false;
  s.profile.lock = true;
  assert.throws(() => respond(s, data, 'widget', now));
});
test('multiple times, intervals, partial progress, skips and holiday with automatic return', () => {
  const s = habit();
  const { data } = today(s)[0];
  assert.deepEqual(
    today(s).map((r) => r.at),
    ['09:00', '11:00', '13:00'].map(at)
  );
  const partial = respond(s, data, 'increment', now);
  assert.equal(today(partial)[0].body, '1 of 3 cups');
  for (const choice of ['done', 'skip']) assert.equal(today(respond(partial, data, choice, now)).length, 0);
  const p = s.daily.plans[0];
  p.actions[0].extraTimes = ['11:00', '12:00', '22:00'];
  assert.equal(today(s).length, 4);
  p.pauses = [{ start: day, resume: addDays(day, 2) }];
  assert.equal(entries([p], day).length, 0);
  assert.equal(queueFor(s, now).rows[0].data.date, addDays(day, 2));
  assert.throws(() => respond(s, data, 'done', now));
  s.daily.templates = [repeat(p, day)];
  assert.equal(validateState(s).daily.templates[0].actions[0].reminder, undefined);
});
test('summary counts refresh and privacy hides personal text for all scheduled alerts', () => {
  const s = sample();
  s.prefs.morning = '08:30';
  s.prefs.evening = '20:00';
  const rows = today(s);
  assert.match(rows[0].body, /1 item/);
  assert.equal(today(respond(s, rows[1].data, 'done', now)).length, 0);
  s.reminders = [
    { id: 'custom', title: 'Private dinner', day, time: '18:00', repeat: 'Once', route: '/', enabled: true, weekday: 0 },
  ];
  s.prefs.privacy = true;
  assert.ok(!JSON.stringify(today(s)).includes('Private'));
});
test('the queue stays bounded, sorted and unique on busy schedules', () => {
  const s = habit();
  for (let i = 0; i < 20; i++) s.daily.plans.push(habit().daily.plans[0]);
  const { rows } = queueFor(s, now, 23);
  assert.equal(rows.length, 23);
  assert.equal(new Set(rows.map((r) => r.key)).size, 23);
  assert.ok(rows.every((r, i) => !i || r.at >= rows[i - 1].at));
});
test('payment heads-up is opt-in and paid bills leave both days', () => {
  const s = sample();
  s.tasks = [];
  s.planning = { ...defaultPlanning, notify: true };
  s.records = [
    {
      id: 'bill',
      title: 'Private bill',
      kind: 'bills',
      programme: s.active,
      day: addDays(day, 1),
      updated: 'now',
      fields: { 'Amount (minor units)': '2100', State: 'Unpaid', Essential: 'Yes' },
    },
  ];
  assert.equal(today(s).length, 0);
  s.prefs.billLead = true;
  assert.deepEqual(
    queueFor(s, now).rows.map((r) => r.title),
    ['Review payments due tomorrow', 'Review payments due today']
  );
  s.records[0].fields.State = 'Paid';
  assert.equal(queueFor(s, now).rows.length, 0);
});
test('v2.3 schedules and templates round-trip through backup without changing their timing', () => {
  const s = habit();
  s.daily.templates = [repeat(s.daily.plans[0], day)];
  s.prefs.evening = '19:00';
  s.prefs.style = 'Strict';
  const next = respond(s, today(s)[0].data, 'later', now, at('10:00'));
  const restored = parseBackup(JSON.stringify(next));
  assert.deepEqual(restored.daily.templates, JSON.parse(JSON.stringify(next.daily.templates)));
  assert.deepEqual(today(restored), today(next));
  assert.deepEqual(
    today(restored).map((r) => r.at),
    ['10:00', '11:00', '13:00', '19:00'].map(at)
  );
});
