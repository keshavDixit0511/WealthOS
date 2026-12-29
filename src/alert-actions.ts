import { actionableTask, planOccurrences, taskStatus, todayKey, type State } from './domain.ts';
import { entries, pending, changeAction, log, target } from './daily/plans.ts';
import { localClock, settings, statusChange } from './productivity.ts';
import { alertsForDevice, inQuietHours, type AlertState, type TaskLink } from './reminder-plan.ts';

export type AlertData = { route: string; date: string; daily?: string; task?: string; original?: string };
export type Delivery = {
  key: string;
  group: string;
  title: string;
  body: string;
  at: number;
  data: AlertData;
  buttons: { action: string; label: string }[];
};
export type Health = {
  history: (Delivery & { status: string })[];
  count: number;
  exact?: boolean;
  restricted?: boolean;
  muted?: boolean;
  optimized?: boolean;
  granted: boolean;
};
const taskGroup = ({ task, original, date }: TaskLink) => JSON.stringify([task, original, date]);
const planGroup = (id: string, date: string) => JSON.stringify([id, date]);
export function queueFor(s: AlertState, now: Date, limit = 54) {
  const prefs = settings(s);
  const date = todayKey(s.profile.zone, now);
  const done = { action: 'done', label: 'Done' },
    later = { action: 'later', label: 'Snooze ' + prefs.snooze + 'm' };
  const rows: Delivery[] = alertsForDevice(s, now, limit).map(({ reminder: r, day, at, link, daily, body }) => ({
    key: JSON.stringify([r.id, day, at]),
    group: link ? taskGroup(link) : daily ? planGroup(daily, day) : r.id + ':' + day,
    title: r.title,
    body: body ?? 'Open WealthOS',
    at,
    data: { route: r.route, date: day, ...link, daily },
    buttons: link
      ? [done, later, { action: 'move', label: 'Move' }]
      : daily
        ? [done, later, { action: 'skip', label: 'Skip today' }]
        : [],
  }));
  const active = new Set(rows.map((r) => r.group));
  for (const { task, original } of planOccurrences(s, date))
    if (task.time && (task.alert ?? prefs.alerts) && actionableTask(taskStatus(s, task, original)))
      active.add(taskGroup({ task: task.id, original, date }));
  for (const { a, p } of entries(s.daily?.plans ?? [], date)) if (pending(p, a, date)) active.add(planGroup(a.id, date));
  for (const r of s.reminders) if (r.enabled) active.add(r.id + ':' + date);
  if (prefs.morning) active.add('morning:' + date);
  if (prefs.evening) active.add('evening:' + date);
  if (s.planning?.notify) for (const id of ['due-', 'ahead-']) active.add(id + date + ':' + date);
  if (prefs.alerts)
    for (const r of s.records)
      if (['applications', 'round', 'question', 'dsa', 'topic', 'projects'].includes(r.kind) && r.programme === s.active)
        active.add('review-' + r.id + ':' + date);
  if (s.timer && prefs.focusAlerts) for (const t of ['timer-', 'rest-']) active.add(t + s.timer.id + ':' + date);
  return { rows, active: [...active] };
}
export function respond(
  s: State,
  data: AlertData,
  choice: string,
  now = new Date(),
  at = +now + settings(s).snooze * 60000
): State {
  const { date, task, original, daily } = data;
  const zone = s.profile.zone;
  const stale = Error('This item is no longer due. Check Today.');
  const widget = choice === 'widget';
  if (date !== todayKey(zone, now) || (widget ? !s.prefs?.widget || s.profile.lock || s.prefs.privacy : !s.reminderPermission))
    throw stale;
  if (
    choice === 'later' &&
    (!(at > +now) ||
      todayKey(zone, new Date(at)) !== date ||
      inQuietHours(localClock(zone, new Date(at)), s.quietStart, s.quietEnd))
  )
    throw Error('Choose a later time today outside quiet hours.');
  if (daily && !widget) {
    const row = entries(s.daily?.plans ?? [], date).find((r) => r.a.id === daily);
    if (!row || !pending(row.p, row.a, date)) throw stale;
    if (choice === 'later') return changeAction(s, row, (a) => ({ ...a, snoozed: at }));
    if (choice === 'done' || choice === 'skip' || choice === 'increment')
      return log(
        s,
        row,
        choice === 'skip' ? -1 : choice === 'increment' ? (row.a.logs[date] ?? 0) + 1 : (target(row.a) ?? 1),
        date
      );
  }
  if (task && original) {
    const row = planOccurrences(s, date).find((r) => r.task.id === task && r.original === original);
    if (!row || !actionableTask(taskStatus(s, row.task, original)) || (!widget && !(row.task.alert ?? settings(s).alerts)))
      throw stale;
    if (choice === 'done' || widget) return statusChange(s, row, 'Completed', widget ? 'Widget' : 'Reminder');
    if (choice === 'later')
      return { ...s, tasks: s.tasks.map((t) => (t.id === task ? { ...t, snooze: { original, date, at } } : t)) };
  }
  throw stale;
}
