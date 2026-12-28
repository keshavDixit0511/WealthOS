import { pending } from './daily/plans.ts';
import { fieldDue } from './learning.ts';
import { duration, localClock } from './productivity.ts';
import { diffDays, validDay, planOccurrences, taskStatus, span, actionableTask } from './domain.ts';
import { cashEvents, type CashData } from './commitments.ts';
import { addDays, todayKey, weekday, type State } from './domain.ts';

const zonedClock = new Map<string, Intl.DateTimeFormat>();

export function zonedTime(day: string, time: string, zone: string) {
  const target = Date.parse(day + 'T' + time + ':00Z');
  const formatter =
    zonedClock.get(zone) ??
    new Intl.DateTimeFormat('en', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  zonedClock.set(zone, formatter);
  let instant = target;
  for (let i = 0; i < 4; i++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map((part) => [part.type, part.value]));
    const shown = Date.parse(
      [parts.year, parts.month, parts.day].join('-') + 'T' + parts.hour + ':' + parts.minute + ':00Z',
    );
    if (shown === target) return instant;
    instant += target - shown;
  }
  return instant;
}
export function inQuietHours(time: string, start: string, end: string) {
  if (start === end) return false;
  return start < end ? time >= start && time < end : time >= start || time < end;
}
export function reminderPlan(
  state: Pick<State, 'profile' | 'reminders' | 'reminderPermission' | 'quietStart' | 'quietEnd'>,
  now: Date,
  limit = 54,
) {
  const today = todayKey(state.profile.zone, now);
  const byReminder = state.reminders
    .filter((item) => item.enabled)
    .map((reminder) => {
      const rows: { reminder: typeof reminder; day: string; at: number }[] = [];
      if (inQuietHours(reminder.time, state.quietStart, state.quietEnd)) return rows;
      let day = reminder.repeat === 'Once' ? reminder.day : today;
      if (reminder.repeat === 'Weekly') day = addDays(day, (7 + reminder.weekday - weekday(day)) % 7);
      const until = addDays(today, 370);
      while (rows.length < limit) {
        if (reminder.repeat === 'Month end' || reminder.repeat === 'Quarter end') {
          const first = day.slice(0, 7) + '-01';
          const month =
            reminder.repeat === 'Month end'
              ? first
              : addDays(first, (2 - ((Number(first.slice(5, 7)) - 1) % 3)) * 31).slice(0, 7) + '-01';
          day = addDays(addDays(month, 32).slice(0, 7) + '-01', -1);
        }
        if (reminder.repeat !== 'Once' && day >= until) break;
        const at = zonedTime(day, reminder.time, state.profile.zone);
        if (at > +now) rows.push({ reminder, day, at });
        if (reminder.repeat === 'Once') break;
        day = addDays(day, reminder.repeat === 'Weekly' ? 7 : 1);
      }
      return rows;
    });
  const first = byReminder.flatMap((rows) => rows.slice(0, 1)).sort((a, b) => a.at - b.at);
  const rest = byReminder.flatMap((rows) => rows.slice(1)).sort((a, b) => a.at - b.at);
  return [...first, ...rest].slice(0, limit);
}

export type NotificationState = CashData & Parameters<typeof reminderPlan>[0];
export function withBillReminders(state: NotificationState, now: Date) {
  if (!state.planning?.notify) return state;
  const today = todayKey(state.profile.zone, now);
  const { events } = cashEvents(state, today, addDays(today, 90));
  const dates = new Set(events.filter((e) => e.amount < 0 && e.day >= today && e.kind !== 'Ledger').map((e) => e.day));
  const bills: State['reminders'] = Array.from(dates, (day) => ({
    id: 'due-' + day,
    day,
    time: state.planning!.time,
    enabled: true,
    weekday: 0,
    repeat: 'Once',
    title: 'Review payments due today',
    route: '/track?pillar=finance',
  }));
  return { ...state, reminders: [...state.reminders, ...bills] };
}

export type AlertState = NotificationState &
  Pick<State, 'daily' | 'active' | 'programmes' | 'tasks' | 'taskLogs' | 'prefs' | 'timer'> & Partial<Pick<State,'habits'>>;
export type TaskLink = { task: string; original: string; date: string };
export function alertsForDevice(state: AlertState, now: Date) {
  type Alert = ReturnType<typeof reminderPlan>[number] & { link?: TaskLink };
  const muted = new Set(state.habits?.filter(h=>h.paused).map(h=>h.title));
  const normal: Alert[] = reminderPlan(withBillReminders({...state,reminders:state.reminders.filter(r=>
    !(r.id.startsWith('check-') && muted.has(r.title)))}, now), now);
  const extra: Alert[] = [];
  const zone = state.profile.zone;
  function add(at: number, id: string, title: string, link?: TaskLink) {
    if (at <= +now) return;
    const time = localClock(zone, new Date(at)),
      day = todayKey(zone, new Date(at));
    if (inQuietHours(time, state.quietStart, state.quietEnd)) return;
    extra.push({
      at,
      day,
      link,
      reminder: {
        id,
        day,
        time,
        weekday: 0,
        enabled: true,
        repeat: 'Once',
        title,
        route: link
          ? '/plan'
          : id.startsWith('review-')
            ? '/track?pillar=career'
            : id.startsWith('backup-')
              ? '/more'
              : '/',
      },
    });
  }
  const localDay = todayKey(zone,now);
  for (const plan of state.daily?.plans ?? []) {
    for (const a of plan.actions) {
      if (!a.reminder) continue;
      for (let i=0; i<54; i++) {
        const day=addDays(localDay,i);
        if (plan.end && day>plan.end) break;
        if (!pending(plan,a,day)) continue;
        const at=a.snoozed && todayKey(zone,new Date(a.snoozed))===day ? a.snoozed : zonedTime(day,a.reminder,zone);
        add(at,'daily-'+a.id,state.profile.lock || state.prefs?.privacy?'Plan reminder':a.title);
      }
    }
  }
  const t = state.timer;
  if (state.prefs?.focusAlerts && t?.since && duration(t)) {
    const end = t.since + duration(t) - t.elapsed;
    add(end, 'timer-' + t.id, t.phase === 'Work' ? 'Focus session complete' : 'Break complete');
    if (t.phase === 'Work' && t.rest)
      add(end + (t.cycle && t.cycle % 4 === 0 ? (t.long ?? 15) : t.rest) * 60000, 'rest-' + t.id, 'Break complete');
  }
  if (state.prefs?.alerts) {
    const today = todayKey(zone, now);
    for (const r of state.records) {
      if (
        r.programme !== state.active ||
        !['applications', 'round', 'question', 'dsa', 'topic', 'projects'].includes(r.kind)
      )
        continue;
      const day = fieldDue(r);
      if (day && day >= today && day <= addDays(today, 30) && validDay(day)) {
        const label = ['applications', 'round'].includes(r.kind) ? 'Follow-up' : 'Learning review';
        add(
          zonedTime(day, '09:00', zone),
          'review-' + r.id,
          state.profile.lock || state.prefs.privacy ? label : label + ' · ' + r.title,
        );
      }
    }
    if (state.prefs.backupDay) {
      let due = addDays(state.prefs.backupDay, 7);
      if (due < today) due = addDays(due, 7 * Math.ceil(diffDays(due, today) / 7));
      if (zonedTime(due, '18:00', zone) <= +now) due = addDays(due, 7);
      for (let i = 0; i < 4; i++)
        add(zonedTime(addDays(due, 7 * i), '18:00', zone), 'backup-week-' + i, 'Back up your workspace');
    }
    for (let i = 0; i < 7; i++) {
      const date = addDays(todayKey(zone, now), i);
      for (const { task, original } of planOccurrences(state, date)) {
        if (!task.time || !actionableTask(taskStatus(state, task, original))) continue;
        const start = zonedTime(date, task.time, zone);
        const link = { task: task.id, original, date };
        const id = 'task-' + task.id + original;
        const title = state.profile.lock || state.prefs.privacy ? 'Planned task' : task.title;
        if (state.prefs.lead) add(start - state.prefs.lead * 60000, id + '-soon', 'Upcoming · ' + title, link);
        add(start, id + '-now', 'Start · ' + title, link);
        add(
          start + ((task.minutes || task.end ? span(task) : 25) + 5) * 60000,
          id + '-late',
          'Overdue · ' + title,
          link,
        );
      }
      if (extra.length > 120) break;
    }
  }
  // Leave space for check-ins and bills as well as time-sensitive focus alerts.
  const regular = normal.slice(0, 12);
  return [...regular, ...[...extra, ...normal.slice(12)].sort((a, b) => a.at - b.at).slice(0, 54 - regular.length)];
}
