import { validateFields } from '../catalog.ts';
import { addDays, amountMinor, validDay, type FitnessGoal, type RecordItem, type State } from '../domain.ts';
import { weekStart } from '../daily/plans.ts';

export const kinds = [
  'workoutSessions',
  'workouts',
  'meals',
  'measurements',
  'recovery',
  'exercises',
  'supplements',
] as const;
export type Kind = (typeof kinds)[number];
export type Fields = Record<string, string>;
export const bodyKeys = ['Waist', 'Chest', 'Arms', 'Thigh', 'Shoulders'];
export const kg = 'Weight (kg)';
export const count = 'Remaining quantity';
export const byDate = (a: RecordItem, b: RecordItem) =>
  b.day.localeCompare(a.day) || b.updated.localeCompare(a.updated);
export const sessions = (rows: RecordItem[]) => rows.filter((r) => r.kind === 'workoutSessions');
const distinctDays = (rows: RecordItem[]) => new Set(rows.map((r) => r.day)).size;
const minutes = (rows: RecordItem[]) => rows.reduce((sum, r) => sum + (Number(r.fields.Minutes) || 0), 0);
export function summary(rows: RecordItem[], today: string) {
  const from = addDays(today, -6);
  const week = rows.filter((r) => r.day >= from && r.day <= today);
  const trained = sessions(week);
  const meals = week.filter((r) => r.kind === 'meals');
  const average = (k: string) => {
    const values = meals
      .filter((r) => r.fields[k]?.trim())
      .map((r) => Number(r.fields[k]))
      .filter(Number.isFinite);
    return values.length ? +(values.reduce((n, v) => n + v, 0) / values.length).toFixed(1) : null;
  };
  return {
    progress: [distinctDays(trained), distinctDays(meals), distinctDays(week)],
    trained: minutes(trained),
    calories: average('Calories'),
    protein: average('Protein (g)'),
  };
}

export function goalPeriod(g: FitnessGoal, today: string, rows: RecordItem[]) {
  const day = today < g.start ? g.start : g.end && g.end < today ? g.end : today;
  const weekly = g.frequency === 'Every week';
  const first = weekly ? weekStart(day) : day.slice(0, 7) + '-01';
  const last = weekly ? addDays(first, 6) : addDays(addDays(first, 32).slice(0, 7) + '-01', -1);
  const start = first < g.start ? g.start : first,
    end = g.end && g.end < last ? g.end : last;
  const eligible = rows.filter(
    (r) =>
      r.kind === 'workoutSessions' && r.programme === g.programme && r.day >= start && r.day <= end && r.day <= today
  );
  const value =
    g.metric === 'Custom'
      ? (g.totals?.[first] ?? 0)
      : g.metric === 'Minutes'
        ? minutes(eligible)
        : distinctDays(eligible);
  return { first, start, end, value };
}
export function validateEntry(kind: Kind, title: string, f: Fields, currency: State['currency']) {
  if (!title.trim()) throw Error(kind === 'meals' ? 'Enter a food or choose a recent meal.' : 'Enter a name.');
  const whole = (k: string) => {
    if (!/^\d+$/.test(f[k] ?? '') || +f[k] < 1)
      throw Error('Enter a positive whole number for ' + k.toLowerCase() + '.');
  };
  if (kind === 'workoutSessions') whole('Minutes');
  if (kind === 'workouts') {
    whole('Sets');
    whole('Reps');
    if (f.Load === 'Weighted' && !(+f[kg] > 0)) throw Error('Enter a weight or choose Bodyweight.');
  }
  if (kind === 'measurements') {
    const numbers = [kg, ...bodyKeys.map((k) => k + ' (cm)')].filter((k) => f[k]?.trim());
    if (!numbers.length || numbers.some((k) => !(Number(f[k]) > 0)))
      throw Error('Enter a positive weight or measurement.');
  }
  if (kind === 'recovery') {
    if (!f.Pain) throw Error('Choose No pain or Some pain.');
    if (+f.Pain > 0 && !f.Area?.trim()) throw Error('Choose the area that hurts.');
  }
  if (kind === 'meals' && f.Servings && !(+f.Servings > 0 && +f.Servings <= 1000))
    throw Error('Check the number of servings.');
  if (kind === 'supplements')
    for (const key of ['Expiry', 'Replacement date'])
      if (f[key] && !validDay(f[key])) throw Error('Check ' + key.toLowerCase() + '.');
  if (f.Cost?.trim()) amountMinor(f.Cost, currency);
  validateFields(kind, f);
}
export function setDefaults(rows: RecordItem[], name: string): Fields {
  const group = rows.find((r) => r.kind === 'exercises' && r.title === name)?.fields.Group;
  const last = rows.find((r) => r.kind === 'workouts' && r.title === name)?.fields;
  return {
    'Muscle group': group || last?.['Muscle group'] || '',
    Sets: last?.Sets || '1',
    Reps: last?.Reps || '',
    Load: last?.Load || (last?.[kg] === '0' ? 'Bodyweight' : 'Weighted'),
    [kg]: last?.[kg] || '',
  };
}
export function details(r: RecordItem) {
  const f = r.fields;
  switch (r.kind) {
    case 'workoutSessions':
      return f.Minutes + ' min';
    case 'workouts':
      return [
        f.Sets && f.Reps ? f.Sets + ' × ' + f.Reps : '',
        f.Load === 'Bodyweight' ? 'Bodyweight' : f[kg] ? f[kg] + ' kg' : '',
      ]
        .filter(Boolean)
        .join(' · ');
    case 'measurements':
      return [f[kg] && f[kg] + ' kg', ...bodyKeys.map((k) => f[k + ' (cm)'] && k + ' ' + f[k + ' (cm)'] + ' cm')]
        .filter(Boolean)
        .join(' · ');
    case 'meals':
      return [f.Meal, f.Calories && f.Calories + ' kcal', f['Protein (g)'] && f['Protein (g)'] + ' g protein']
        .filter(Boolean)
        .join(' · ');
    case 'recovery':
      return f.Pain === '0' ? 'No pain' : [f.Area, f.Pain && f.Pain + '/10'].filter(Boolean).join(' · ');
    case 'exercises':
      return f.Group;
    case 'supplements':
      return f[count] ? f[count] + ' ' + (f.Unit || 'remaining') : f.Brand;
  }
}

// A batch covers a workout and its sets. Reversing it must leave unrelated edits alone.
export function replaceEntries(s: State, before: RecordItem[], after: RecordItem[]): State {
  const old = new Map(before.map((r) => [r.id, r]));
  const ids = new Set([...old.keys(), ...after.map((r) => r.id)]);
  const current = s.records.filter((r) => ids.has(r.id));
  if (
    current.length !== before.length ||
    current.some((r) => r.programme !== s.active || JSON.stringify(r) !== JSON.stringify(old.get(r.id))) ||
    after.some((r) => r.programme !== s.active)
  )
    throw Error('This entry changed. Reopen it and try again.');
  const next = new Map(after.map((r) => [r.id, r]));
  const records = s.records.flatMap((r) => (old.has(r.id) ? (next.get(r.id) ?? []) : r));
  return { ...s, records: [...after.filter((r) => !old.has(r.id)), ...records] };
}
