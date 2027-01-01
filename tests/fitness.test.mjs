import test from 'node:test';
import assert from 'node:assert/strict';
import { freshWorkspace } from '../src/seed.ts';
import { immutable, parseBackup, recordSchema, validateState, validateUpdate } from '../src/domain.ts';
import { changes } from '../src/rows.ts';
import { setDefaults, summary, goalPeriod, replaceEntries, validateEntry } from '../src/fitness/model.ts';

const day = '2026-06-17';
const s = immutable(validateState(freshWorkspace(day, 'UTC')));
const row = (id, kind, fields, date = day) =>
  recordSchema.parse({ id, kind, fields, day: date, programme: s.active, updated: day, title: 'Test' });
const walk = row('walk', 'workoutSessions', { Minutes: '30' });
const run = row('run', 'workoutSessions', { Minutes: '25' });
const sets = { ...row('sets', 'workouts', { Sets: '3', Reps: '10' }), parent: run.id };
const meal = row('lunch', 'meals', { 'Protein (g)': '18', Calories: '480' });
const goal = {
  id: 'days',
  title: 'Workout days',
  programme: s.active,
  start: '2026-06-01',
  target: 4,
  metric: 'Workout days',
  frequency: 'Every week',
};

test('fitness summary excludes unreported nutrition, future entries and counts distinct days', () => {
  const rows = [
    walk,
    run,
    sets,
    meal,
    row('snack', 'meals', {}),
    row('tea', 'meals', { Calories: '0' }, '2026-06-11'),
    { ...walk, day: '2026-06-10' },
    { ...walk, day: '2026-06-18' },
  ];
  assert.deepEqual(summary(rows, day), { progress: [1, 2, 2], trained: 55, calories: 240, protein: 18 });
  assert.equal(summary([sets], day).calories, null);
  assert.deepEqual(goalPeriod(goal, day, rows), {
    first: '2026-06-15',
    start: '2026-06-15',
    end: '2026-06-21',
    value: 1,
  });
  assert.equal(goalPeriod({ ...goal, metric: 'Minutes', frequency: 'Every month' }, day, rows).value, 85);
  assert.equal(goalPeriod({ ...goal, metric: 'Custom', totals: { '2026-06-15': 2 } }, day, rows).value, 2);
  assert.equal(goalPeriod({ ...goal, metric: 'Custom', totals: { '2026-06-15': 2 } }, '2026-06-22', rows).value, 0);
});

test('workout and sets undo atomically, retaining other records and rejecting stale edits', () => {
  const save = (state, before, after) => validateUpdate(state, replaceEntries(state, before, after));
  const batch = [run, sets];
  const one = save(s, [], batch);
  const two = save(one, [], [meal]);
  assert.deepEqual(save(two, batch, []).records, [meal, ...s.records]);
  const changed = save(two, [run], [{ ...run, title: 'Updated' }]);
  assert.throws(() => save(changed, batch, []), /changed/);
  assert.throws(() => save(two, [run], []));
});

test('optional fitness goals persist and validate across upgrades and backup', () => {
  const next = validateUpdate(s, { ...s, fitnessGoals: [goal] });
  assert.deepEqual(parseBackup(JSON.stringify(next)).fitnessGoals, [goal]);
  assert.ok(changes(s, next).some((p) => p.table === 'profiles'));
  for (const bad of [{ target: 8 }, { programme: 'missing' }, { end: '2026-05-01' }])
    assert.throws(() => validateUpdate(s, { ...s, fitnessGoals: [{ ...goal, ...bad }] }));
});

test('minimal entries and numeric limits', () => {
  for (const [kind, fields] of [
    ['meals', {}],
    ['measurements', { 'Waist (cm)': '80' }],
    ['recovery', { Pain: '0' }],
    ['supplements', {}],
    ['exercises', {}],
  ])
    validateEntry(kind, 'New', fields, 'INR');
  for (const [kind, fields] of [
    ['workoutSessions', { Minutes: '1.5' }],
    ['workouts', { Sets: '1', Reps: '8', Load: 'Weighted' }],
    ['recovery', { Pain: '3' }],
    ['measurements', {}],
    ['meals', { Servings: '0' }],
    ['supplements', { Expiry: '2026-02-29' }],
  ])
    assert.throws(() => validateEntry(kind, 'New', fields, 'INR'));
});

test('use last copies the exercise numbers without carrying pain or notes forward', () => {
  const prev = { ...sets, fields: { ...sets.fields, 'Weight (kg)': '8', Pain: '5', Notes: 'one session only' } };
  assert.deepEqual(setDefaults([prev], sets.title), {
    Sets: '3',
    Reps: '10',
    'Weight (kg)': '8',
    'Muscle group': '',
    Load: 'Weighted',
  });
});
