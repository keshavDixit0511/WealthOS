import { addDays, todayKey, weekday, type State } from './domain.ts';

const zonedClock = new Map<string, Intl.DateTimeFormat>();

export function zonedTime(day: string, time: string, zone: string) {
  const target = Date.parse(day + 'T' + time + ':00Z');
  const formatter = zonedClock.get(zone) ?? new Intl.DateTimeFormat('en', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  });
  zonedClock.set(zone, formatter);
  let instant = target;
  for (let i = 0; i < 4; i++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(part => [part.type, part.value]));
    const shown = Date.parse([parts.year, parts.month, parts.day].join('-') + 'T' + parts.hour + ':' + parts.minute + ':00Z');
    if (shown === target) return instant;
    instant += target - shown;
  }
  return instant;
}
export function inQuietHours(time: string, start: string, end: string) {
  if (start === end) return false;
  return start < end ? time >= start && time < end : time >= start || time < end;
}
export function reminderPlan(state: State, now: Date, limit = 54) {
  const today = todayKey(state.profile.zone, now);
  const byReminder = state.reminders.filter(item => item.enabled).map(reminder => {
    if (inQuietHours(reminder.time, state.quietStart, state.quietEnd)) return [];
    const days = reminder.repeat === 'Once' ? [reminder.day] : Array.from({ length: 370 }, (_, i) => addDays(today, i));
    return days.flatMap(day => {
      const monthEnd = day.slice(0, 7) !== addDays(day, 1).slice(0, 7);
      if (reminder.repeat === 'Weekly' && weekday(day) !== reminder.weekday) return [];
      if (reminder.repeat === 'Month end' && !monthEnd) return [];
      if (reminder.repeat === 'Quarter end' && (!monthEnd || !['03', '06', '09', '12'].includes(day.slice(5, 7)))) return [];
      const at = zonedTime(day, reminder.time, state.profile.zone);
      return at > +now ? [{ reminder, day, at }] : [];
    });
  });
  const first = byReminder.flatMap(rows => rows.slice(0, 1)).sort((a, b) => a.at - b.at);
  const rest = byReminder.flatMap(rows => rows.slice(1)).sort((a, b) => a.at - b.at);
  return [...first, ...rest].slice(0, limit);
}
