import { localClock, addDays, diffDays, todayKey, uid, validDay, weekday, type State } from '../domain.ts';
import type { Action, Plan } from './schema.ts';

export const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const weekStart = (d: string) => addDays(d, -(weekday(d) + 6) % 7);
export const week = (day: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(day), i));
export const paused = (p: Plan) => p.pauses.some((b) => !b.resume);
export const finished = (p: Plan, day: string) => !!p.end && p.end < day;
export const live = (p: Plan) => p.actions.filter((a) => !a.until);
export const schedule = (a: Action) =>
  a.weekly ? 'Any ' + a.weekly + ' days a week' : a.days.length === 7 ? 'Every day' : a.days.map((i) => weekdays[i]).join(', ');
export const target = (a: Action) => (a.mode === 'Tick it off' ? 1 : a.target);
export const done = (a: Action, d: string) => (a.logs[d] ?? 0) >= (target(a) ?? 1);
export const newAction = (start: string, title = ''): Action => ({
  id: uid(),
  title,
  start,
  mode: 'Tick it off',
  time: '',
  unit: 'times',
  days: [1, 2, 3, 4, 5, 6, 0],
  logs: {},
});
export function newPlan(start: string, action = newAction(start)): Plan {
  return { id: uid(), start, title: '', actions: [action], pauses: [] };
}
export function repeat(p: Plan, start: string): Plan {
  return {
    ...newPlan(start),
    title: p.title,
    end: p.end && addDays(start, diffDays(p.start, p.end)),
    actions: live(p).map(({ title, mode, unit, target, time, days, weekly }) => ({
      ...newAction(start, title),
      mode,
      unit,
      target,
      time,
      days,
      weekly,
    })),
  };
}
export function asOf(a: Action, day: string): Action {
  const past = a.past?.find((v) => day < v.until);
  return past ? { ...a, weekly: undefined, target: undefined, reminder: undefined, ...past.config } : a;
}
export function revise(old: Action, next: Action, today: string): Action {
  const { title, mode, time, days, weekly, unit, target, reminder } = old;
  const until = old.logs[today] != null ? addDays(today, 1) : today;
  const past = old.past ?? [];
  return {
    ...next,
    snoozed: undefined,
    past:
      until <= (past.at(-1)?.until ?? old.start)
        ? past
        : [...past, { until, config: { title, mode, time, days, weekly, unit, target, reminder } }],
  };
}
export const resting = (p: Plan, d: string) => p.pauses.some((b) => d >= b.start && (!b.resume || d < b.resume));
function available(p: Plan, a: Action, d: string) {
  if (a.logs[d] != null) return true;
  if (
    d < p.start ||
    d < a.start ||
    finished(p, d) ||
    (a.until && d >= a.until) ||
    resting(p,d) ||
    a.moves?.[d]
  )
    return false;
  const config = asOf(a, d);
  return !!config.weekly || config.days.includes(weekday(d)) || Object.values(a.moves ?? {}).includes(d);
}
export function weekStats(p: Plan, a: Action, d: string) {
  const days = week(d).filter((x) => available(p, a, x) && a.logs[x] !== -1);
  const goal = Math.min(asOf(a, d).weekly ?? days.length, days.length);
  return { goal, count: days.filter((x) => done(asOf(a, x), x)).length };
}
export function due(p: Plan, a: Action, day: string) {
  if (!available(p, a, day)) return false;
  if (!asOf(a, day).weekly || a.logs[day] != null) return true;
  const { count, goal } = weekStats(p, a, day);
  return count < goal;
}
export function entries(plans: Plan[], day: string) {
  return plans.flatMap((p) => p.actions.filter((a) => due(p, a, day)).map((a) => ({ p, a: asOf(a, day), day })));
}
export type Entry = ReturnType<typeof entries>[number];
export function pending(p: Plan, a: Action, day: string) {
  return (
    !resting(p,day) &&
    !finished(p, day) &&
    !a.until &&
    !!a.reminder &&
    due(p, a, day) &&
    a.logs[day] !== -1 &&
    !done(asOf(a, day), day)
  );
}
export function updatePlan(s: State, p: Plan, original?: Plan): State {
  const list = s.daily?.plans ?? [];
  const current = list.find((item) => item.id === p.id);
  if (current !== original) throw Error('This plan changed. Reopen it and try again.');
  return { ...s, daily: { ...s.daily, plans: original ? list.map((row) => (row === original ? p : row)) : [...list, p] } };
}
export function changeAction(s: State, row: Entry, change: (a: Action) => Action): State {
  const p = s.daily?.plans.find((item) => item.id === row.p.id);
  const a = p?.actions.find((item) => item.id === row.a.id);
  if (!p || !a || !due(p, a, row.day)) throw Error('Check the date and action again.');
  return updatePlan(s, { ...p, actions: p.actions.map((item) => (item === a ? change(item) : item)) }, p);
}
export function log(s: State, row: Entry, value: number, today = todayKey(s.profile.zone)) {
  if (!Number.isInteger(value) || value < -1) throw Error('Enter a whole number.');
  if (row.day > today) throw Error('Choose today or an earlier date.');
  return changeAction(s, row, (a) => {
    const logs = { ...a.logs };
    if (value === 0) delete logs[row.day];
    else logs[row.day] = value;
    const times = { ...a.times };
    if (value <= 0) delete times[row.day];
    else if (row.day === todayKey(s.profile.zone)) times[row.day] = localClock(s.profile.zone);
    return { ...a, logs, times: Object.keys(times).length ? times : undefined, snoozed: undefined };
  });
}
export function move(s: State, row: Entry, date: string) {
  if (!validDay(date) || date <= row.day || resting(row.p,date) || finished(row.p, date)) throw Error('Choose a later day inside the plan.');
  if (row.a.logs[row.day] != null || paused(row.p)) throw Error('Only an open action can move.');
  if (row.a.weekly ? weekStart(date) !== weekStart(row.day) || row.a.logs[date] != null : available(row.p, row.a, date))
    throw Error('Choose a free day in the same week for a weekly goal, or a rest day for a fixed routine.');
  return changeAction(s, row, (a) => {
    const moves = { ...a.moves };
    const from = Object.keys(moves).find((key) => moves[key] === row.day) ?? row.day;
    moves[from] = date;
    return { ...a, moves, snoozed: undefined };
  });
}
export function suggestion(input: string, today: string) {
  const match = /^(.+?)(?:\s+(today|tomorrow))?(?:\s+at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)?$/i.exec(input.trim());
  if (!match || (!match[2] && !match[3])) return;
  const [, title, word, hour, minute = '00', period] = match;
  const h = Number(hour);
  if (Number(minute) > 59 || h > 23 || (period && (h < 1 || h > 12))) return;
  const day = word?.toLowerCase() === 'tomorrow' ? addDays(today, 1) : today;
  const time = (pm: boolean) => String((h % 12) + (pm ? 12 : 0)).padStart(2, '0') + ':' + minute;
  return {
    day,
    title,
    time: !hour ? '' : period ? time(period.toLowerCase() === 'pm') : hour.padStart(2, '0') + ':' + minute,
    ambiguous: !period && h > 0 && h <= 12 ? [time(false), time(true)] : undefined,
  };
}
