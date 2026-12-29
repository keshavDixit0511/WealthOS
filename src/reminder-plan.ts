import { asOf, done, due, resting, target } from './daily/plans.ts';
import { studyData } from './study.ts';
import { fieldDue } from './learning.ts';
import { duration, localClock, settings } from './productivity.ts';
import { minuteIndex, clockTime, diffDays, validDay, planOccurrences, taskStatus, span, actionableTask } from './domain.ts';
import { cashEvents, type CashData } from './commitments.ts';
import { addDays, todayKey, weekday, type State } from './domain.ts';

const instants = new Map<string, number>();
const zonedClock = new Map<string, Intl.DateTimeFormat>();

export function zonedTime(day: string, time: string, zone: string) {
  const key = zone + ' ' + day + ' ' + time;
  const cached = instants.get(key);
  if (cached !== undefined) return cached;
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
    const shown = Date.parse([parts.year, parts.month, parts.day].join('-') + 'T' + parts.hour + ':' + parts.minute + ':00Z');
    if (shown === target) {
      if (instants.size >= 2048) instants.clear();
      instants.set(key, instant);
      return instant;
    }
    instant += target - shown;
  }
  return NaN;
}
export function inQuietHours(time: string, start: string, end: string) {
  if (start === end) return false;
  return start < end ? time >= start && time < end : time >= start || time < end;
}
export function reminderPlan(
  state: Pick<State, 'profile' | 'reminders' | 'reminderPermission' | 'quietStart' | 'quietEnd'>,
  now: Date,
  limit = 54
) {
  const today = todayKey(state.profile.zone, now);
  const byReminder = state.reminders
    .filter((item) => item.enabled)
    .map((reminder) => {
      const rows: { reminder: typeof reminder; day: string; at: number }[] = [];
      if (reminder.later && reminder.later > +now) {
        const date = new Date(reminder.later);
        if (!inQuietHours(localClock(state.profile.zone, date), state.quietStart, state.quietEnd))
          rows.push({ reminder, day: todayKey(state.profile.zone, date), at: reminder.later });
      }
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
        if (at > +now && at !== reminder.later) rows.push({ reminder, day, at });
        if (reminder.repeat === 'Once') break;
        day = addDays(day, reminder.repeat === 'Weekly' ? 7 : 1);
      }
      return rows;
    });
  const first = byReminder.flatMap((rows) => rows.slice(0, 1)).sort((a, b) => a.at - b.at);
  const rest = byReminder.flatMap((rows) => rows.slice(1)).sort((a, b) => a.at - b.at);
  return [...first, ...rest].slice(0, limit);
}

export type NotificationState = CashData & Parameters<typeof reminderPlan>[0] & Pick<State, 'prefs'>;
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
  if (state.prefs?.billLead) {
    for (const bill of [...bills]) {
      const day = addDays(bill.day, -1);
      if (day >= today) bills.push({ ...bill, id: 'ahead-' + day, day, title: 'Review payments due tomorrow' });
    }
  }
  return { ...state, reminders: [...state.reminders, ...bills] };
}

export type AlertState = NotificationState &
  Pick<State, 'daily' | 'active' | 'programmes' | 'tasks' | 'taskLogs' | 'prefs' | 'timer'> &
  Partial<Pick<State, 'habits'>>;
export type TaskLink = { task: string; original: string; date: string };

export type Alert = ReturnType<typeof reminderPlan>[number] & { link?: TaskLink; daily?: string; body?: string };
export function alertsForDevice(state: AlertState, now: Date, limit = 54) {
  const prefs = settings(state),
    privateMode = state.profile.lock || prefs.privacy;
  const muted = new Set(state.habits?.filter((h) => h.paused).map((h) => h.title));
  const normal: Alert[] = reminderPlan(
    withBillReminders(
      { ...state, reminders: state.reminders.filter((r) => !(r.id.startsWith('check-') && muted.has(r.title))) },
      now
    ),
    now,
    limit
  ).map((row) => (privateMode ? { ...row, reminder: { ...row.reminder, title: 'WealthOS reminder' } } : row));
  const extra: Alert[] = [];
  const zone = state.profile.zone;
  function add(at: number, id: string, title: string, link?: TaskLink, daily?: string, body?: string) {
    if (!(at > +now)) return;
    const time = localClock(zone, new Date(at)),
      day = todayKey(zone, new Date(at));
    if ((link && link.date !== day) || inQuietHours(time, state.quietStart, state.quietEnd)) return;
    extra.push({
      at,
      day,
      link,
      daily,
      body: privateMode ? undefined : body,
      reminder: {
        id,
        day,
        time,
        weekday: 0,
        enabled: true,
        repeat: 'Once',
        title,
        route: id.startsWith('study-') ? '/study' : id.startsWith('review-') ? '/track?pillar=career' : id.startsWith('backup-') ? '/more' : '/',
      },
    });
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
      if (r.programme !== state.active || !['applications', 'round', 'question', 'dsa', 'topic', 'projects'].includes(r.kind))
        continue;
      const day = fieldDue(r);
      if (day && day >= today && day <= addDays(today, 30) && validDay(day)) {
        const label = ['applications', 'round'].includes(r.kind) ? 'Follow-up' : 'Learning review';
        add(
          zonedTime(day, '09:00', zone),
          'review-' + r.id,
          state.profile.lock || state.prefs.privacy ? label : label + ' · ' + r.title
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
  }
  const today = todayKey(zone, now);
  const study = state.records.find(r => r.kind === 'studyPrefs' && r.programme === state.active)?.fields;
  if (study && (study.Session || study.Revision || study.Exam)) {
    const data = studyData(state.records, state.active, today);
    const alert = (day: string, key: string, title: string) =>
      add(zonedTime(day, study[key], zone), 'study-' + key, privateMode ? 'WealthOS reminder' : title);
    if (study.Session)
      for (let i = data.studied >= data.target ? 1 : 0; i < 54; i++)
        alert(addDays(today, i), 'Session', 'Time to study');
    if (study.Revision) {
      const dates = new Set(data.reviews.map(r => r.fields.Due < today ? today : r.fields.Due));
      for (const day of dates) alert(day, 'Revision', 'Your study reviews are ready');
    }
    if (study.Exam) {
      const dates = new Set<string>();
      for (const p of data.plans) for (const lead of [7, 1, 0])
        if (p.left >= lead) dates.add(addDays(p.root.fields.Deadline, -lead));
      for (const day of dates) alert(day, 'Exam', 'Check your study deadlines');
    }
  }
  const plans = state.daily?.plans ?? [];
  const summaries = !!(prefs.morning || prefs.evening);
  const hasTasks = prefs.alerts || summaries || state.tasks.some((t) => t.alert);
  const actions = plans.flatMap((p) => p.actions.filter((a) => !a.until && (a.reminder || summaries)).map((a) => ({ p, a })));
  const base = extra.length;
  for (let i = 0; i < 54 && (hasTasks || actions.length) && extra.length - base < limit; i++) {
    const date = addDays(today, i);
    let open = 0;
    for (const { p, a } of actions) {
      if (resting(p, date) || a.logs[date] === -1 || done(asOf(a, date), date) || !due(p, a, date)) continue;
      open++;
      if (!a.reminder || (p.end && date > p.end)) continue;
      const times = new Set([a.reminder, ...(a.extraTimes ?? [])]);
      if (a.intervalHours && a.untilTime)
        for (let m = minuteIndex(a.reminder) + 60 * a.intervalHours; m <= minuteIndex(a.untilTime); m += 60 * a.intervalHours)
          times.add(clockTime(m));
      const snoozed = a.snoozed && todayKey(zone, new Date(a.snoozed)) === date ? a.snoozed : 0;
      const alerts = new Set<number>();
      const first = zonedTime(date, a.reminder, zone);
      for (const time of times) {
        const at = time === a.reminder ? first : zonedTime(date, time, zone);
        if (!snoozed || (at > snoozed && at !== first)) alerts.add(at);
      }
      if (snoozed) alerts.add(snoozed);
      if (prefs.style === 'Strict' && times.size === 1 && !a.intervalHours) {
        for (const mins of [30, 60]) {
          const at = (snoozed || first) + mins * 60000;
          if (Number.isFinite(at) && todayKey(zone, new Date(at)) === date) alerts.add(at);
        }
      }
      const goal = target(a);
      const body = goal && goal > 1 ? (a.logs[date] ?? 0) + ' of ' + goal + ' ' + a.unit : 'Ready when you are.';
      for (const at of alerts) add(at, 'daily-' + a.id, privateMode ? 'Plan reminder' : a.title, undefined, a.id, body);
    }
    if (hasTasks)
      for (const { task, original } of planOccurrences(state, date)) {
        if (!actionableTask(taskStatus(state, task, original))) continue;
        open++;
        if (!task.time || !(task.alert ?? prefs.alerts)) continue;
        const start = zonedTime(date, task.time, zone);
        const link = { task: task.id, original, date };
        const id = 'task-' + task.id + original;
        const title = privateMode ? 'Planned task' : task.title;
        const snooze = task.snooze?.original === original && task.snooze.date === date ? task.snooze.at : 0;
        if (snooze) add(snooze, id + '-snooze', title, link);
        else {
          if (prefs.style !== 'Minimal' && prefs.lead) add(start - prefs.lead * 60000, id + '-soon', 'Upcoming · ' + title, link);
          add(start, id + '-now', 'Start · ' + title, link);
        }
        if (prefs.style !== 'Minimal') {
          const late = start + ((task.minutes || task.end ? span(task) : 25) + 5) * 60000;
          for (const mins of prefs.style === 'Strict' ? [0, 30, 60] : [0]) {
            const at = late + mins * 60000;
            if (at > snooze) add(at, id + '-late' + mins, 'Still open · ' + title, link);
          }
        }
      }
    if (open)
      for (const key of ['morning', 'evening'] as const) {
        const time = prefs[key];
        if (time)
          add(
            zonedTime(date, time, zone),
            key,
            key === 'morning' ? 'Your day ahead' : 'Evening check-in',
            undefined,
            undefined,
            open + (open === 1 ? ' item' : ' items') + ' still open today.'
          );
      }
  }
  return [...normal, ...extra].sort((a, b) => a.at - b.at).slice(0, limit);
}
