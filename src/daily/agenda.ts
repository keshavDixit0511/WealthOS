import {
  addDays,
  actionableTask,
  formatMoney,
  planOccurrences,
  taskStatus,
  todayKey,
  weekday,
  type State,
  type TaskOccurrence,
  type RecordItem,
  type Tx,
} from '../domain.ts';
import { cashEvents } from '../commitments.ts';
import { learningEntries } from '../learning.ts';
import { modules, type ModuleKey } from '../catalog.ts';
import { localClock } from '../productivity.ts';
import { queueFor, type Delivery } from '../alert-actions.ts';
import { done, entries, resting, type Entry } from './plans.ts';

export const filters = ['All', 'Tasks', 'Habits', 'Study', 'Bills', 'Reminders', 'Activity', 'Money'] as const;
export type Filter = (typeof filters)[number];
export type Item = {
  id: string;
  title: string;
  group: Exclude<Filter, 'All'>;
  day: string;
  time?: string;
  detail?: string;
  complete?: boolean;
  skip?: boolean;
  linked?: boolean;
  task?: TaskOccurrence;
  entry?: Entry;
  record?: RecordItem;
  tx?: Tx;
  reminder?: Delivery;
  alerts?: number;
};
export function commitments(s: State, day: string, visible = false) {
  const hidden = visible ? (s.daily?.layout?.hidden ?? []) : [];
  const list: Item[] = [];
  if (!hidden.includes('Tasks'))
    for (const row of planOccurrences(s, day)) {
      const status = taskStatus(s, row.task, row.original);
      if (status === 'Cancelled') continue;
      list.push({
        id: 'task' + row.task.id + row.original,
        day,
        title: row.task.title,
        time: row.task.time,
        group: 'Tasks',
        complete: status === 'Completed',
        skip: status !== 'Completed' && !actionableTask(status),
        detail: status,
        task: row,
      });
    }
  if (hidden.includes('My plans')) return list;
  for (const entry of entries(s.daily?.plans ?? [], day)) {
    const { a, p } = entry;
    if (resting(p, day) && a.logs[day] == null) continue;
    const detail =
      a.mode === 'Tick it off'
        ? p.title === a.title
          ? 'Habit'
          : p.title
        : Math.max(0, a.logs[day] ?? 0) + (a.target ? ' / ' + a.target : '') + ' ' + a.unit;
    list.push({
      id: 'plan' + a.id,
      day,
      title: a.title,
      time: a.logs[day] != null ? a.times?.[day] : a.time || a.reminder,
      group: 'Habits',
      complete: done(a, day),
      skip: a.logs[day] === -1,
      entry,
      detail,
    });
  }
  for (const h of s.habits)
    if (
      h.programme === s.active &&
      h.start <= day &&
      (!h.paused || h.paused > day) &&
      h.weekdays.includes(weekday(day))
    ) {
      const log = s.habitLogs.find((l) => l.habit === h.id && l.day === day);
      list.push({
        id: 'habit' + h.id,
        day,
        title: h.title,
        group: 'Habits',
        detail: log?.status,
        complete: log?.status === 'Complete',
        skip: !!log && ['Rest', 'Excused'].includes(log.status),
      });
    }
  return list;
}
export function progressOf(items: Item[]) {
  const planned = items.filter((i) => i.complete !== undefined && !i.skip);
  const count = planned.filter((x) => x.complete).length;
  return { planned, count, ratio: planned.length ? count / planned.length : 0 };
}
export function snoozed(s: State, row: Delivery) {
  const { daily, task, original } = row.data;
  if (daily) return s.daily?.plans.some((p) => p.actions.some((a) => a.id === daily && a.snoozed === row.at));
  if (task) return s.tasks.some((t) => t.id === task && t.snooze?.original === original && t.snooze?.at === row.at);
  return s.reminders.some((r) => r.later === row.at && row.group === r.id + ':' + row.data.date);
}
export function agenda(s: State, from: string, to: string, now = new Date()) {
  const zone = s.profile.zone,
    today = todayKey(zone, now),
    privateMode = s.prefs?.privacy;
  const days = new Map<string, Item[]>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    days.set(d, commitments(s, d));
    if (d === to) break;
  }
  const put = (item: Item) => days.get(item.day)?.push(item);
  const rows = s.records.filter((r) => r.programme === s.active);
  const logs = rows.filter((r) => days.has(r.day));
  const study = new Set(learningEntries(logs));
  const linked = new Set<string>();
  for (const r of rows)
    if (r.kind === 'syllabus' || r.kind === 'studyCard') {
      for (const key of ['Deadline', 'Due'])
        if (days.has(r.fields[key]))
          put({
            id: key + r.id,
            title: r.title,
            day: r.fields[key],
            group: 'Study',
            detail: key === 'Deadline' ? 'Exam or deadline' : 'Review',
            record: r,
          });
    }
  for (const r of logs) {
    const kind = modules[r.kind as ModuleKey];
    if (
      !kind ||
      ['studyPrefs', 'syllabus', 'studyCard', 'bills'].includes(r.kind) ||
      (!study.has(r) && ['attempt', 'study', 'dsa', 'round', 'assessment'].includes(r.kind) && +r.fields.Minutes)
    )
      continue;
    if (privateMode && ['finance', 'business'].includes(kind.pillar)) continue;
    if (r.fields.Action) linked.add('plan' + r.fields.Action + '|' + r.day);
    if (r.plan) linked.add('task' + r.plan.task + r.plan.occurrence + '|' + r.day);
    const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(r.fields.Time) ? r.fields.Time : undefined;
    put({
      id: 'log' + r.id,
      day: r.day,
      title: r.title,
      time,
      group: study.has(r) || ['mockTest', 'studyNote'].includes(r.kind) ? 'Study' : 'Activity',
      detail: kind.name + (+r.fields.Minutes ? ' · ' + r.fields.Minutes + ' min' : ''),
      record: r,
    });
  }
  for (const t of s.transactions)
    if (days.has(t.day))
      put({
        id: 'tx' + t.id,
        day: t.day,
        time: t.time,
        title: privateMode ? 'Private transaction' : t.title || t.type,
        group: 'Money',
        detail: privateMode ? '••••' : t.type + ' · ' + formatMoney(t.amount, s.currency),
        tx: privateMode ? undefined : t,
      });
  for (const e of cashEvents({ ...s, records: rows }, from, to).events)
    if (e.kind !== 'Ledger' && e.amount < 0)
      put({
        id: e.kind + e.id,
        day: e.day,
        title: privateMode ? 'Payment due' : e.title,
        group: 'Bills',
        detail: privateMode ? '••••' : 'Due · ' + formatMoney(-e.amount, s.currency),
      });
  if (to >= today)
    for (const r of queueFor(s, now, 256).rows) {
      const { date, task, original, daily } = r.data;
      const later = snoozed(s, r);
      const parent =
        !later &&
        days
          .get(date)
          ?.find((i) =>
            daily ? i.entry?.a.id === daily : task && i.task?.task.id === task && i.task.original === original
          );
      if (parent) parent.alerts = (parent.alerts ?? 0) + 1;
      put({
        linked: !!parent,
        id: r.key,
        day: r.data.date,
        title: privateMode || s.profile.lock ? 'WealthOS reminder' : r.title,
        time: localClock(zone, new Date(r.at)),
        group: 'Reminders',
        reminder: r,
        detail: later ? 'Snoozed' : undefined,
      });
    }
  const events = new Map(
    s.events.filter((e) => e.action === 'Completed' && days.has(e.day)).map((e) => [e.task + '|' + e.original, e])
  );
  for (const [day, items] of days) {
    for (const i of items) {
      if (i.complete && linked.has(i.id + '|' + day)) i.linked = true;
      if (i.complete && i.task) {
        const event = events.get(i.task.task.id + '|' + i.task.original);
        i.time =
          event?.day === day && Number.isFinite(Date.parse(event.at))
            ? localClock(zone, new Date(event.at))
            : undefined;
      }
    }
    items.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  }
  return days;
}
