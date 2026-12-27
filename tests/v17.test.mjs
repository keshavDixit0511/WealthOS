import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultPlanning,
  prefsDefault,
  taskOccurs,
  planOccurrences,
  taskStatus,
  validateState,
  validateUpdate,
  immutable,
  movePlannedTask,
  findOverlap,
  linkedActivities,
} from '../src/domain.ts';
import { sample, fixture } from './db-fixture.mjs';
import { upgrade, revision, sqlVersion, readRows, commit } from '../src/sql.ts';
import { changes, decode } from '../src/rows.ts';
import { verifiedBackup } from '../src/safety.ts';
import { alertsForDevice } from '../src/reminder-plan.ts';
import {
  startTimer,
  finishTimer,
  statusChange,
  blocked,
  split,
  backlog,
  applyMoves,
  suggest,
  routinePreview,
  capacity,
} from '../src/productivity.ts';
import { dayReport, weekReport } from '../src/review.ts';
import { reconcile, matches, duplicateCommitment, saveStatement } from '../src/reconcile.ts';
import { cashEvents } from '../src/commitments.ts';
const day = '2027-01-06',
  now = Date.parse(day + 'T08:00:00Z');
function workspace() {
  const s = sample(0);
  s.profile.zone = 'UTC';
  s.tasks = [{ ...s.tasks[2], id: 'work', time: '09:00', day, minutes: 60 }];
  return s;
}
test('focus survives reopen and separate sessions accumulate exactly once', () => {
  let s = immutable(validateState(workspace()));
  const row = planOccurrences(s, day)[0];
  for (let i = 0; i < 2; i++) {
    s = validateUpdate(s, startTimer(s, row, 'Custom', 30, 5, '', 'career', now + i * 3600000));
    s = immutable(validateState(JSON.parse(verifiedBackup(s))));
    const id = s.timer.id;
    s = validateUpdate(s, finishTimer(s, id, now + i * 3600000 + 1800000));
    assert.equal(s.timer.phase, 'Break');
    assert.equal(finishTimer(s, id), s);
    s = validateUpdate(s, finishTimer(s, s.timer.id));
  }
  assert.equal(s.sessions.length, 2);
  assert.equal(linkedActivities(s, 'work', day)[0].fields.Minutes, '60');
  assert.equal(taskStatus(s, row.task, day), 'Completed');
  assert.equal(dayReport(s, day).actual, 60);
  assert.equal(weekReport(s, day).focus, 60);
  assert.equal(weekReport(s, day), weekReport(s, day));
  assert.equal(dayReport(s, day).done, 1);
});
test('fixed commitments, time overrides, recurrence, dependency cycles and splits', () => {
  const s = workspace(),
    t = s.tasks[0];
  assert.ok(taskOccurs({ ...t, repeat: 'Monthly', day: '2027-01-31' }, '2027-02-28'));
  assert.ok(taskOccurs({ ...t, repeat: 'Interval', interval: 3 }, '2027-01-09'));
  assert.ok(taskOccurs({ ...t, repeat: 'Custom', days: [0] }, '2027-01-10'));
  t.repeat = 'Daily';
  const moved = movePlannedTask(s, t.id, day, day, day, false, '10:00');
  assert.equal(planOccurrences(moved, day)[0].task.time, '10:00');
  assert.equal(planOccurrences(moved, '2027-01-07')[0].task.time, '09:00');
  assert.ok(findOverlap(moved, { ...t, id: 'second', time: '10:30' }));
  const cut = split(s, planOccurrences(s, day)[0], 20);
  assert.deepEqual(
    planOccurrences(cut, day).map((x) => x.task.minutes),
    [20, 40],
  );
  const second = { ...t, id: 'second', blockedBy: t.id, day, time: '12:00' };
  s.tasks.push(second);
  const row = planOccurrences(s, day)[1];
  assert.equal(blocked(s, row), t.title);
  assert.throws(() => statusChange(s, row, 'Completed'), /Finish/);
  assert.throws(() => validateState({ ...s, tasks: [{ ...t, blockedBy: 'second' }, second] }), /Circular/);
  t.fixed = true;
  assert.throws(() => movePlannedTask(s, t.id, day, day, '2027-01-07'), /flexible/);
});
test('recovery previews avoid occupied hours, allocate work across days and undo without touching scores', () => {
  const s = workspace();
  s.prefs = { ...prefsDefault, start: '09:00', capacity: 120 };
  s.tasks.push(...['a', 'b', 'c'].map((id) => ({ ...s.tasks[0], id, day: '2027-01-02' })));
  s.tasks[0].fixed = true;
  const rows = backlog(s, day);
  const changes = suggest(s, rows, day, 7, new Date(now));
  assert.equal(changes.length, 3);
  assert.equal(new Set(changes.map((x) => x.date)).size, 3);
  assert.equal(s.events.length, 0);
  const moved = applyMoves(s, changes, 'Recovery');
  assert.equal(backlog(moved, day).length, 0);
  for (const x of changes) assert.ok(capacity(moved, x.date).used <= 120);
  const undone = applyMoves(moved, changes, 'Recovery', true);
  assert.equal(backlog(undone, day).length, 3);
  assert.equal(undone.scores, s.scores);
});
test('routine preview checks durations and buffers while retaining block details', () => {
  const s = workspace();
  const b = {
    title: 'Reading',
    time: '08:45',
    pillar: 'career',
    priority: 'High',
    minutes: 30,
    habit: '',
    goal: '',
    fixed: false,
  };
  const r = { days: [3], blocks: [b] };
  assert.ok(routinePreview(s, r, day, 1, false)[0].issue);
  const [x] = routinePreview(s, r, day, 1, true);
  assert.equal(x.issue, '');
  assert.equal(x.task.priority, 'High');
  assert.equal(x.task.pillar, 'career');
  assert.equal(x.task.minutes, 30);
  assert.equal(s.tasks.length, 1);
});
test('quiet hours and status gate mobile alerts', () => {
  const s = workspace();
  s.prefs = { ...prefsDefault, alerts: true, focusAlerts: true };
  s.quietStart = '22:00';
  s.quietEnd = '08:55';
  const t = startTimer(s, undefined, 'Deep work', 50, 10, 'Reading', 'career', now);
  const all = alertsForDevice(t, new Date(now));
  assert.equal(all.filter((x) => x.link).length, 2);
  assert.ok(all.some((x) => x.reminder.title === 'Break complete'));
  assert.ok(!all.some((x) => x.reminder.title === 'Focus session complete'));
  const completed = statusChange(t, planOccurrences(t, day)[0], 'Completed');
  assert.equal(alertsForDevice(completed, new Date(now)).filter((x) => x.link).length, 0);
});
const rule = {
  id: 'rent',
  title: 'Rent',
  type: 'Expense',
  category: 'Home',
  amount: 10000,
  day,
  account: 'bank',
  repeat: 'Monthly',
  anchor: 6,
  destination: '',
  essential: true,
  end: '',
};
test('ledger reconciliation reduces commitments once, handles partial amounts and advances schedules', () => {
  const s = workspace();
  s.planning = { ...defaultPlanning, schedules: [rule] };
  const tx = { ...sample(1).transactions[0], title: 'Rent', amount: 3500, day };
  assert.equal(duplicateCommitment(s, ' RENT ', day, 10000, 'x'), true);
  const match = matches(s, tx)[0];
  const partial = validateState(reconcile(s, tx, match.key));
  assert.equal(cashEvents(partial, day, day).events[0].amount, -6500);
  assert.equal(partial.transactions.length, 0);
  const paid = validateState(reconcile(partial, { ...tx, amount: 6500 }, match.key));
  assert.equal(paid.planning.schedules[0].day, '2027-02-06');
  assert.equal(cashEvents(paid, day, '2027-02-06').events[0].amount, -10000);
  assert.throws(() => reconcile(paid, tx, match.key));
  s.planning = undefined;
  s.records = [
    {
      id: 'bill',
      kind: 'bills',
      day,
      programme: s.active,
      title: 'Rent',
      updated: '',
      fields: { State: 'Unpaid', 'Amount (minor units)': '10000' },
    },
  ];
  const key = matches(s, tx)[0].key;
  const next = reconcile(s, tx, key);
  assert.equal(cashEvents(next, day, day).events[0].amount, -6500);
  assert.equal(reconcile(next, { ...tx, amount: 6500 }, key).records[0].fields.State, 'Paid');
});
test('older card closes stay in history and do not inflate the forecast', () => {
  const s = workspace();
  const old = { account: 'card', close: '2026-12-01', due: '2026-12-20', balance: 2000, minimum: 100, limit: 10000 };
  const latest = { ...old, close: '2027-01-01', due: '2027-01-20' };
  s.planning = saveStatement(saveStatement(defaultPlanning, old), latest);
  assert.deepEqual(s.planning.history, [old]);
  assert.equal(cashEvents(validateState(s), day, '2027-01-30').events.length, 1);
});
test('v1.6 SQLite upgrade preserves revision, timer writes and linked data', async () => {
  const s = workspace();
  const { db, sql, atomic } = fixture(s);
  await atomic(upgrade);
  db.exec(
    'DROP TABLE task_events; DROP TABLE routines; DROP TABLE focus_sessions; DROP INDEX tasks_dependency; UPDATE revision SET value=12; PRAGMA user_version=2',
  );
  await atomic(upgrade);
  assert.equal(await sqlVersion(sql), 3);
  assert.equal(await revision(sql), 12);
  const loaded = decode(await readRows(sql));
  assert.deepEqual(loaded, s);
  const next = startTimer(loaded, planOccurrences(loaded, day)[0], 'Pomodoro', 25, 5, '', 'career', now);
  await atomic((tx) => commit(tx, 12, loaded, changes(loaded, next), 'save'));
  assert.deepEqual(decode(await readRows(sql)).timer, next.timer);
  db.close();
});
