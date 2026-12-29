import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshWorkspace } from '../src/seed.ts';
import { addDays, immutable, parseBackup, validateState, validateUpdate } from '../src/domain.ts';
import { careerStats } from '../src/learning.ts';
import { correctSession, finishTimer, startTimer } from '../src/productivity.ts';
import { adjustLink } from '../src/daily/quick.ts';
import { portableData } from '../src/safety.ts';
import { queueFor } from '../src/alert-actions.ts';
import { addStudy } from '../src/study-log.ts';
import { analytics, changeStudy, putStudy, removeStudy, review, saveSubject, studyData } from '../src/study.ts';

const day = '2025-06-18',
  next = addDays(day, 1),
  end = addDays(day, 2);
const now = new Date(day + 'T08:00:00Z');
const data = (s, today = day) => studyData(s.records, s.active, today);
function setup(cap = 60) {
  let s = saveSubject(
    freshWorkspace(day, 'UTC'),
    'Biology',
    day,
    { Level: 'Subject', Estimate: '30', Capacity: String(cap), Deadline: end },
    undefined,
    30
  );
  for (const [Level, title] of [
    ['Chapter', 'Cells'],
    ['Topic', 'DNA'],
    ['Subtopic', 'Replication'],
  ])
    s = putStudy(s, 'syllabus', title, day, { Level, Estimate: '60' }, s.records.at(-1).id);
  return immutable(validateState(s));
}
test('Study rolls up leaf topics, redistributes missed minutes, and flags impossible deadlines', () => {
  let s = setup();
  const leaf = s.records.at(-1);
  assert.equal(data(s).label(leaf), 'Biology › Cells › DNA › Replication');
  assert.deepEqual(
    data(s).plans[0].blocks.map((b) => b.minutes),
    [20, 20, 20]
  );
  const plan = data(s, next).plans[0];
  assert.ok(plan.missed);
  assert.deepEqual(
    plan.blocks.map((b) => [b.day, b.minutes]),
    [
      [next, 30],
      [end, 30],
    ]
  );
  s = validateUpdate(s, addStudy(s, leaf.id, day, 15, '07:00', 'page 7', now));
  assert.deepEqual(
    data(s).plans[0].blocks.map((b) => b.minutes),
    [5, 20, 20]
  );
  assert.equal(data(s, next).plans[0].required, 23);
  assert.equal(data(s, next).plans[0].missed, false);
  assert.equal(data(s, next).due.length, 1);
  assert.equal(data(setup(10)).plans[0].shortfall, 30);
  assert.equal(data(s, addDays(end, 1)).plans[0].blocks.length, 0);
  const node = data(s).pending[0];
  const done = changeStudy(s, node, { ...node.fields, Done: day });
  assert.equal(data(done).plans[0].complete, 1);
  assert.equal(data(done).pending.length, 0);
  assert.equal(data(done).plans[0].blocks.length, 0);
});
test('Timer survives restart, credits Plans and Career once and keeps corrections in sync', () => {
  let s = setup();
  const id = s.records.at(-1).id;
  s = startTimer(s, undefined, 'Countdown', 25, 0, 'Replication', 'career', +now);
  s.timer = { ...s.timer, studyId: id, distractions: ['Phone'] };
  s = parseBackup(JSON.stringify(s));
  assert.throws(() => validateState(removeStudy(s, s.records.at(-1))), /timer/);
  const timer = s.timer.id;
  s = validateState(finishTimer(s, timer, +now + 27 * 60000));
  assert.equal(finishTimer(s, timer), s);
  const logged = (s) => s.daily.plans[0].actions[0].logs[day];
  assert.equal(logged(s), 25);
  assert.equal(s.sessions.length, 1);
  assert.equal(s.sessions[0].record, s.records.at(-1).id);
  assert.equal(careerStats(s, day).recent, 25);
  assert.equal(data(s).studied, 25);
  assert.deepEqual(analytics(data(s), s.sessions, 7).hours, [['08:00', 25]]);
  assert.deepEqual(analytics(data(s), s.sessions, 7).interruptions, ['Phone']);
  s = validateState(correctSession(s, timer, 20));
  assert.deepEqual([logged(s), data(s).studied, s.sessions[0].minutes], [20, 20, 20]);
  s = addStudy(s, id, day, 10, '', '', now);
  assert.equal(logged(s), 30);
  assert.equal(data(s).studied, 30);
  const removed = adjustLink(s, s.records.at(-2));
  assert.equal(logged(removed), 10);
  assert.equal(removed.sessions.length, 0);
  assert.equal(
    data(
      removeStudy(
        s,
        s.records.find((r) => r.id === id)
      )
    ).studied,
    30
  );
});
test('Pomodoro keeps the topic across cycles, excludes breaks and ignores stale completion events', () => {
  let s = setup();
  const studyId = s.records.at(-1).id;
  s = startTimer(s, undefined, 'Pomodoro', 25, 5, 'Biology', 'career', +now, 2);
  s.timer = { ...s.timer, studyId };
  for (const min of [25, 30, 55]) {
    const id = s.timer.id;
    s = validateState(finishTimer(s, id, +now + min * 60000));
    assert.equal(finishTimer(s, id), s);
  }
  assert.equal(data(s).byTopic.get(studyId), 50);
  assert.deepEqual(
    s.sessions.map((x) => x.minutes),
    [25, 25]
  );
});
test('Review intervals respond to recall and keep flashcards separate from learning minutes', () => {
  let s = setup();
  const id = s.records.at(-1).id;
  s = putStudy(s, 'studyCard', 'What is DNA?', day, { Due: day, Answer: 'Genetic material' }, id);
  let row = data(s).due[0];
  for (const interval of [1, 3, 7, 14, 30, 30]) {
    const fields = review(row, day, interval === 1 ? 'Again' : 'Good');
    assert.equal(fields.Due, addDays(day, interval));
    row = { ...row, fields };
  }
  assert.equal(review(data(s).due[0], day, 'Easy').Due, addDays(day, 3));
  assert.equal(data(s).studied, 0);
});
test('Alerts open Study, group due cards, honour quiet hours, hide titles and stop after target', () => {
  let s = setup();
  const id = s.records.at(-1).id;
  for (const title of ['A', 'B']) s = putStudy(s, 'studyCard', title, day, { Answer: 'Private answer', Due: day }, id);
  s = putStudy(s, 'studyPrefs', 'Study settings', day, {
    Target: '30',
    Session: '09:00',
    Revision: '10:00',
    Exam: '11:00',
  });
  s = validateState({ ...s, reminderPermission: true, profile: { ...s.profile, lock: true } });
  const alerts = (s) => queueFor(s, now).rows.filter((r) => r.data.route === '/study');
  const due = (s) => alerts(s).filter((r) => r.data.date === day);
  assert.equal(due(s).length, 2);
  assert.ok(alerts(s).every((r) => r.title === 'WealthOS reminder'));
  assert.ok(alerts(s).some((r) => r.data.date === next && new Date(r.at).getUTCHours() === 11));
  assert.equal(due({ ...s, quietStart: '08:00', quietEnd: '11:00' }).length, 0);
  assert.equal(due(addStudy(s, id, day, 30, '', '', now)).length, 1);
});
test('Backup keeps study history and validates links, syllabus, dates and weighted test accuracy', () => {
  let s = setup();
  const id = s.records.at(-1).id;
  s = putStudy(
    s,
    'studyNote',
    'Reference',
    day,
    { Link: 'https://example.org', Notes: 'Read' },
    id,
    undefined,
    'private.pdf'
  );
  for (const [Correct, Total] of [
    ['1', '2'],
    ['7', '8'],
  ])
    s = putStudy(s, 'mockTest', 'Quiz', day, { Correct, Total }, id);
  const restored = parseBackup(JSON.stringify(portableData(s)));
  assert.equal(restored.records.find((r) => r.kind === 'studyNote').attachment, undefined);
  assert.equal(analytics(data(restored), [], 30).weak[0].accuracy, 80);
  for (const [kind, fields] of [
    ['studyNote', { Link: 'javascript:bad' }],
    ['mockTest', { Correct: '9', Total: '8' }],
    ['studyCard', { Due: '2026-02-31', Answer: 'X' }],
    ['syllabus', { Level: 'Subject', Estimate: '30' }],
  ]) {
    assert.throws(() => parseBackup(JSON.stringify(putStudy(s, kind, 'Bad', day, fields, id))));
  }
  assert.throws(() => addStudy(s, id, next, 15, '', '', now), /earlier/);
  assert.throws(() => addStudy(s, id, day, -1), /whole minutes/);
  assert.throws(() => removeStudy(s, s.records[0]), /nested/);
  assert.equal(studyData(s.records, 'different', day).nodes.length, 0);
});

test('Long schedules retain every minute without allocating a row for every day', () => {
  let s = setup(15);
  const [root, , , leaf] = s.records;
  s = changeStudy(s, root, { ...root.fields, Deadline: addDays(day, 999) });
  s = changeStudy(s, leaf, { ...leaf.fields, Estimate: '14999' });
  const { blocks, shortfall } = data(s).plans[0];
  assert.equal(shortfall, 0);
  assert.equal(blocks.length, 3);
  assert.equal(blocks[1].until, addDays(day, 998));
  assert.equal(blocks[2].minutes, 14);
  assert.equal(blocks[2].day, addDays(day, 999));
});
