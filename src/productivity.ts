import {
  actionableTask,
  addDays,
  clockTime,
  minuteIndex,
  occurrenceKey,
  planOccurrences,
  prefsDefault,
  span,
  taskEvent,
  taskStatus,
  todayKey,
  uid,
  savePlannedActivity,
  linkedActivities,
  activityKinds,
  movePlannedTask,
  taskOccurs,
  scheduledDate,
  weekday,
  type Task,
  type State,
  type TaskOccurrence as Item,
} from './domain.ts';

export const keyOf = (r: Item) => occurrenceKey(r.task.id, r.original);
export const settings = (s: Pick<State, 'prefs'>) => s.prefs ?? prefsDefault;
export const localClock = (zone: string, instant = new Date()) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(
    instant,
  );
export function blocked(s: State, r: Item) {
  const t = r.task.blockedBy && s.tasks.find((x) => x.id === r.task.blockedBy);
  if (!t) return '';
  let day = t.day;
  if (t.repeat !== 'Once') {
    day = r.date;
    for (let i = 0; i <= 365 && day >= t.day && !taskOccurs(t, day); i++) day = addDays(day, -1);
  }
  return day >= t.day && taskStatus(s, t, day) === 'Completed' ? '' : t.title;
}
export function statusChange(s: State, r: Item, status: Task['status'], reason = ''): State {
  const dep = blocked(s, r);
  if (dep && ['Completed', 'In progress', 'Partially completed'].includes(status))
    throw new Error('Finish ' + dep + ' first.');
  if (!s.tasks.some((t) => t.id === r.task.id && t.programme === s.active)) throw new Error('Choose an active task.');
  const next = taskEvent({ ...s, taskLogs: { ...s.taskLogs, [keyOf(r)]: status } }, r.task, r.original, status, reason);
  const habit = r.task.habit;
  if (status === 'Completed' && habit && s.habits.some((h) => h.id === habit && h.programme === s.active)) {
    const old = s.habitLogs.find((h) => h.habit === habit && h.day === r.date);
    if (!old)
      next.habitLogs = [
        ...s.habitLogs,
        { id: habit + ':' + r.date, habit, day: r.date, status: 'Complete', reason: r.task.title },
      ];
  }
  return next;
}
export function backlog(s: State, today: string) {
  const rows: Item[] = [];
  const p = s.programmes.find((p) => p.id === s.active)!;
  for (const t of s.tasks) {
    if (t.programme !== s.active || t.inbox) continue;
    const dates = new Set(Object.keys(t.moves ?? {}));
    if (t.repeat === 'Once') dates.add(t.day);
    else
      for (let d = t.day < p.start ? p.start : t.day; d <= p.end && d < today; d = addDays(d, 1))
        if (taskOccurs(t, d)) dates.add(d);
    for (const original of dates) {
      const date = scheduledDate(t, original);
      if (date < today && actionableTask(taskStatus(s, t, original)))
        rows.push({ task: { ...t, ...t.slots?.[original] }, original, date });
    }
  }
  return rows.sort(rank);
}
const rank = (a: Item, b: Item) =>
  ['High', 'Medium', 'Low'].indexOf(a.task.priority) - ['High', 'Medium', 'Low'].indexOf(b.task.priority) ||
  (a.task.deadline ?? '9999').localeCompare(b.task.deadline ?? '9999') ||
  a.date.localeCompare(b.date);
const cost = (t: Task) => (t.end ? span(t) : t.minutes || 25);
export function capacity(s: State, date: string) {
  const p = settings(s);
  const rows = planOccurrences(s, date).filter(
    (r) => !['Cancelled', 'Excused', 'Deferred'].includes(taskStatus(s, r.task, r.original)),
  );
  const limit = Math.min(p.capacity, minuteIndex(p.end) - minuteIndex(p.start));
  const used = rows.reduce((sum, r) => sum + cost(r.task), 0) + Math.max(0, rows.length - 1) * p.buffer;
  const ranges = rows
    .filter((r) => r.task.time)
    .map(({ task: t }) => ({ start: minuteIndex(t.time), end: minuteIndex(t.time) + cost(t), title: t.title }));
  let end = minuteIndex(p.start);
  const conflicts: string[] = [],
    free: { start: number; end: number }[] = [];
  for (const r of ranges) {
    if (r.start < end || r.end > minuteIndex(p.end)) conflicts.push(r.title);
    if (r.start - p.buffer > end) free.push({ start: end, end: r.start - p.buffer });
    end = Math.max(end, r.end + p.buffer);
  }
  if (end < minuteIndex(p.end)) free.push({ start: end, end: minuteIndex(p.end) });
  return { used, limit, conflicts, free, rows };
}
export type Suggestion = { row: Item; date: string; time: string };
export function suggest(s: State, rows: Item[], start: string, days = 7, now = new Date()) {
  const p = settings(s),
    today = todayKey(s.profile.zone, now);
  const slots = Array.from({ length: days }, (_, i) => {
    const date = addDays(start, i);
    const c = capacity(s, date);
    return {
      ...c,
      date,
      free: c.free.map((f) => ({
        ...f,
        start:
          date === today ? Math.max(f.start, Math.ceil(minuteIndex(localClock(s.profile.zone, now)) / 5) * 5) : f.start,
      })),
    };
  });
  const proposals: Suggestion[] = [];
  for (const row of [...rows].sort(rank)) {
    const t = row.task;
    if (t.fixed || blocked(s, row)) continue;
    const n = cost(t);
    for (const d of [...slots].sort(
      (a, b) =>
        Number(a.date > (t.deadline ?? '9999')) - Number(b.date > (t.deadline ?? '9999')) ||
        a.used - b.used ||
        a.date.localeCompare(b.date),
    )) {
      if (d.date < today || (d.date === row.date && !!t.time)) continue;
      const already = d.rows.some((x) => keyOf(x) === keyOf(row));
      const extra = already ? 0 : n + (d.used ? p.buffer : 0);
      if (d.used + extra > d.limit) continue;
      const slot = d.free.find((f) => f.end - f.start >= n);
      if (!slot) continue;
      proposals.push({ row, date: d.date, time: clockTime(slot.start) });
      slot.start += n + p.buffer;
      d.used += extra;
      break;
    }
  }
  return proposals;
}
export function applyMoves(s: State, moves: Suggestion[], reason: string, undo = false) {
  return moves.reduce(
    (state, { row, date, time }) =>
      movePlannedTask(
        state,
        row.task.id,
        row.original,
        undo ? date : row.date,
        undo ? row.date : date,
        undo,
        undo ? row.task.time : time,
        reason,
      ),
    s,
  );
}
export function draft(s: State, day: string, title: string): Task {
  return {
    id: uid(),
    title,
    programme: s.active,
    day,
    pillar: 'discipline',
    time: '',
    end: '',
    minutes: 25,
    repeat: 'Once',
    status: 'Planned',
    priority: 'Medium',
    eligibility: false,
    actual: 0,
    goal: '',
    dependency: '',
    notes: '',
  };
}
export function split(s: State, r: Item, n: number) {
  const t = r.task;
  if (
    t.fixed ||
    !Number.isInteger(n) ||
    n <= 0 ||
    n >= t.minutes ||
    linkedActivities(s, t.id, r.original).length ||
    !actionableTask(taskStatus(s, t, r.original))
  )
    throw new Error('Split an unstarted flexible task into two positive durations.');
  const first = { time: t.time, end: t.time ? clockTime(minuteIndex(t.time) + n) : '', minutes: n };
  const second: Task = {
    ...draft(s, r.date, t.title.slice(0, 110) + ' · 2'),
    priority: t.priority,
    pillar: t.pillar,
    goal: t.goal,
    deadline: t.deadline,
    minutes: t.minutes - n,
    blockedBy: t.blockedBy,
  };
  return taskEvent(
    {
      ...s,
      tasks: [
        ...s.tasks.map((x) => (x.id === t.id ? { ...x, slots: { ...x.slots, [r.original]: first } } : x)),
        second,
      ],
    },
    t,
    r.original,
    'Split',
    n + ' + ' + second.minutes + ' min',
  );
}
export const elapsed = (timer: NonNullable<State['timer']>, now: number) =>
  timer.elapsed + (timer.since ? Math.max(0, now - timer.since) : 0);
export const duration = (timer: NonNullable<State['timer']>) =>
  (timer.phase === 'Work' ? timer.work : timer.rest) * 60000;
export function startTimer(
  s: State,
  r: Item | undefined,
  mode: string,
  work: number,
  rest: number,
  title: string,
  pillar: Task['pillar'],
  now = Date.now(),
): State {
  if (s.timer) throw new Error('Finish the active session first.');
  if (r && !actionableTask(taskStatus(s, r.task, r.original)) && taskStatus(s, r.task, r.original) !== 'Completed')
    throw new Error('Reopen this task first.');
  if (r && blocked(s, r)) throw new Error('Finish ' + blocked(s, r) + ' first.');
  if (work > 1440 || rest > 180 || (mode !== 'Stopwatch' && !work))
    throw new Error('Choose 1–1440 work minutes and 0–180 break minutes.');
  return {
    ...s,
    timer: {
      id: uid(),
      programme: s.active,
      title: r?.task.title ?? title,
      pillar: r?.task.pillar ?? pillar,
      task: r?.task.id,
      original: r?.original,
      work,
      rest,
      mode,
      phase: 'Work',
      since: now,
      elapsed: 0,
      distractions: [],
    },
  };
}
export function finishTimer(s: State, id: string, now = Date.now()): State {
  const t = s.timer;
  if (!t || t.id !== id) return s;
  if (t.phase === 'Break') return { ...s, timer: undefined };
  const ms = elapsed(t, now);
  const minutes = Math.min(1440, Math.round(Math.min(duration(t) || Infinity, ms) / 60000));
  if (!minutes) throw new Error('Focus for at least 30 seconds to log a minute.');
  const at = new Date(now - (duration(t) ? Math.max(0, ms - duration(t)) : 0));
  const day = todayKey(s.profile.zone, at);
  let next = s;
  const task = s.tasks.find((x) => x.id === t.task);
  if (task && t.original && !['Cancelled', 'Excused'].includes(taskStatus(s, task, t.original))) {
    const prior = linkedActivities(s, task.id, t.original).find((x) => x.day === day);
    next = {
      ...savePlannedActivity(
        { ...s, active: t.programme },
        task.id,
        t.original,
        minutes + Number(prior?.fields.Minutes ?? 0),
        day,
      ),
      active: s.active,
    };
    const occurrence = { task, original: t.original, date: scheduledDate(task, t.original) };
    if (taskStatus(s, task, t.original) === 'Completed' || taskStatus(next, task, t.original) === 'Completed') {
      const scoped = { ...next, active: t.programme };
      if (!blocked(scoped, occurrence))
        next = { ...statusChange(scoped, occurrence, 'Completed', 'Focus'), active: s.active };
    }
  } else
    next = {
      ...s,
      records: [
        ...s.records,
        {
          id: uid(),
          programme: t.programme,
          day,
          kind: activityKinds[t.pillar],
          title: t.title,
          fields: { Minutes: String(minutes) },
          updated: at.toISOString(),
        },
      ],
    };
  return {
    ...next,
    sessions: [...s.sessions, { ...t, day, minutes, finished: at.toISOString() }],
    timer:
      t.rest && +at + t.rest * 60000 > now ? { ...t, id: uid(), phase: 'Break', since: +at, elapsed: 0 } : undefined,
  };
}
// Ignore a recovery move once its corresponding Undo event has been recorded.
export function recoveryMoves(events: State['events']) {
  const moves = new Map<string, State['events'][number]>();
  for (const e of events) {
    const key = occurrenceKey(e.task, e.original);
    if (e.action === 'Move' && e.reason.startsWith('Recovery')) moves.set(key, e);
    if (e.action === 'Undo' && e.reason.startsWith('Recovery')) moves.delete(key);
  }
  return moves;
}
export function routinePreview(s: State, r: State['routines'][number], start: string, count: number, shift: boolean) {
  const tasks = [...s.tasks],
    preview: { task: Task; issue: string }[] = [];
  for (let i = 0; i < count; i++) {
    const day = addDays(start, i);
    if (!r.days.includes(weekday(day))) continue;
    for (const block of r.blocks) {
      const task = { ...draft(s, day, block.title), ...block, habit: block.habit || undefined, routine: r.id };
      const state = { ...s, tasks };
      const c = capacity(state, day);
      let issue = '';
      if (c.rows.some((x) => x.task.title === task.title && (x.task.time === task.time || x.task.routine === r.id)))
        issue = 'Already planned';
      else {
        const wanted = minuteIndex(task.time);
        if (!c.free.some((f) => f.start <= wanted && f.end >= wanted + task.minutes)) {
          const free = c.free.find((f) => f.end - f.start >= task.minutes);
          if (free && shift && !task.fixed) task.time = clockTime(free.start);
          else issue = 'Conflict or outside hours';
        }
      }
      preview.push({ task, issue });
      if (!issue) tasks.push(task);
    }
  }
  return preview;
}
