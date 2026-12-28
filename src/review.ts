import { activityKinds, addDays, span, pillarIds, taskStatus, weekday, type State, type Pillar } from './domain.ts';
import { capacity, recoveryMoves } from './productivity.ts';
const indexed = new WeakMap<object, Map<string, unknown[]>>();
function onDay<T extends { day: string }>(rows: T[], day: string): T[] {
  if (!Object.isFrozen(rows)) return rows.filter((r) => r.day === day);
  let map = indexed.get(rows);
  if (!map) {
    map = new Map();
    for (const row of rows) {
      const list = map.get(row.day) ?? [];
      list.push(row);
      map.set(row.day, list);
    }
    indexed.set(rows, map);
  }
  return (map.get(day) ?? []) as T[];
}
export const isLearning = (kind: string) => ['study', 'dsa', 'attempt', 'round', 'assessment'].includes(kind);
function calculateDay(s: State, day: string) {
  const plan = capacity(s, day);
  const displaced = new Map<string, { minutes: number; timed: boolean }>();
  for (const e of s.events) {
    if (e.programme !== s.active || !['Move', 'Undo'].includes(e.action)) continue;
    const key = e.task + ':' + e.original;
    if (e.from.slice(0, 10) === day && e.to.slice(0, 10) !== day)
      displaced.set(key, { minutes: e.planned ?? 0, timed: e.timed ?? !!e.from.trim().slice(10) });
    if (e.to.slice(0, 10) === day) displaced.delete(key);
  }
  const moved = [...displaced.values()];
  const done = plan.rows.filter((r) => taskStatus(s, r.task, r.original) === 'Completed');
  const sessions = onDay(s.sessions, day).filter((x) => x.programme === s.active);
  const events = onDay(s.events, day).filter((x) => x.programme === s.active);
  const records = onDay(s.records, day).filter((r) => r.programme === s.active);
  const minutes = Object.fromEntries(pillarIds.map((p) => [p, 0])) as Record<Pillar, number>;
  let actual = 0;
  for (const r of records) {
    const pillar = isLearning(r.kind) ? 'career' : pillarIds.find((p) => activityKinds[p] === r.kind);
    if (!pillar) continue;
    const n = Number(r.fields.Minutes) || 0;
    minutes[pillar] += n;
    actual += n;
  }
  const logs = new Map(onDay(s.habitLogs, day).map((x) => [x.habit, x.status]));
  const habits = s.habits.filter(
    (h) =>
      h.programme === s.active &&
      h.start <= day &&
      h.weekdays.includes(weekday(day)) &&
      !['Rest', 'Excused'].includes(logs.get(h.id) ?? ''),
  );
  return {
    day,
    done: done.length,
    total: plan.rows.length + moved.length,
    movedOut: moved.length,
    planned:
      moved.reduce((a, b) => a + b.minutes, 0) +
      plan.rows.reduce((a, x) => a + (x.task.end ? span(x.task) : x.task.minutes), 0),
    actual,
    minutes,
    overload: plan.used > plan.limit,
    focus: sessions.reduce((a, t) => a + t.minutes, 0),
    sessions,
    events,
    scheduled: moved.filter((x) => x.timed).length + plan.rows.filter((r) => r.task.time).length,
    adherent: done.filter((r) => r.task.time && r.date === r.original && !r.task.slots?.[r.original]).length,
    habits: habits.length,
    kept: habits.filter((h) => logs.get(h.id) === 'Complete').length,
  };
}
type Day = ReturnType<typeof calculateDay>;
type Week = ReturnType<typeof calculateWeek>;
const caches = new WeakMap<State['tasks'], { state: State; days: Map<string, Day>; weeks: Map<string, Week> }>();
function cache(s: State) {
  const old = caches.get(s.tasks);
  if (
    old &&
    (
      ['active', 'taskLogs', 'records', 'programmes', 'prefs', 'sessions', 'events', 'habits', 'habitLogs'] as const
    ).every((k) => old.state[k] === s[k])
  )
    return old;
  const empty = { state: s, days: new Map<string, Day>(), weeks: new Map<string, Week>() };
  if (Object.isFrozen(s.tasks)) caches.set(s.tasks, empty);
  return empty;
}
export function dayReport(s: State, day: string): Day {
  const { days } = cache(s);
  if (!days.has(day)) days.set(day, calculateDay(s, day));
  return days.get(day)!;
}
function calculateWeek(s: State, end: string) {
  const days = Array.from({ length: 7 }, (_, i) => dayReport(s, addDays(end, i - 6)));
  const events = days.flatMap((d) => d.events);
  const moves = events.filter((e) => e.action === 'Move');
  const recovery = recoveryMoves(events);
  const distractions = days.flatMap((d) => d.sessions.flatMap((t) => t.distractions));
  const sum = (get: (day: Day) => number) => days.reduce((a, b) => a + get(b), 0);
  return {
    days,
    moves: moves.length,
    recovered: [...recovery.keys()].filter((k) => s.taskLogs[k] === 'Completed').length,
    recovery: recovery.size,
    done: sum((d) => d.done),
    total: sum((d) => d.total),
    planned: sum((d) => d.planned),
    actual: sum((d) => d.actual),
    focus: sum((d) => d.focus),
    kept: sum((d) => d.kept),
    habits: sum((d) => d.habits),
    scheduled: sum((d) => d.scheduled),
    adherent: sum((d) => d.adherent),
    overload: days.filter((d) => d.overload).length,
    distractions,
    reasons: events.filter((e) => e.action === 'Missed').map((e) => e.reason || 'Unspecified'),
  };
}
export function weekReport(s: State, end: string) {
  const { weeks } = cache(s);
  if (!weeks.has(end)) weeks.set(end, calculateWeek(s, end));
  return weeks.get(end)!;
}
