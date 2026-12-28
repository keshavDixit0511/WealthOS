import { actionableTask, planOccurrences, taskStatus, todayKey, type State } from './domain.ts';
import { fieldDue } from './learning.ts';
export function widgetText(s: State, now = new Date()) {
  if (!s.prefs?.widget || s.profile.lock || s.prefs.privacy) return '';
  const day = todayKey(s.profile.zone, now);
  const tasks = planOccurrences(s, day).filter((r) => actionableTask(taskStatus(s, r.task, r.original))).length;
  const focus = s.sessions
    .filter((r) => r.day === day && r.programme === s.active)
    .reduce((n, x) => n + x.minutes, 0);
  const reviews = s.records.filter(
    (x) => x.programme === s.active && ['dsa', 'question'].includes(x.kind) && fieldDue(x) && fieldDue(x) <= day,
  ).length;
  return [s.profile.zone, day, tasks + ' open tasks   ·   ' + focus + ' min focus   ·   ' + reviews + ' reviews due'].join('\n');
}
