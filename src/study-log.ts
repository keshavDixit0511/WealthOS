import { addDays, todayKey, timeSchema, uid, type RecordItem as R, type State } from './domain.ts';
import { entries, log } from './daily/plans.ts';

export function addStudy(
  s: State,
  id: string | undefined,
  day: string,
  minutes: number,
  time = '',
  notes = '',
  at = new Date(),
  title = 'Study'
): State {
  const today = todayKey(s.profile.zone, at);
  if (day > today) throw Error('Choose today or an earlier date.');
  if (time) timeSchema.parse(time);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw Error('Enter 1 to 1,440 whole minutes.');
  const nodes = new Map(
    s.records.filter((r) => r.programme === s.active && r.kind === 'syllabus').map((r) => [r.id, r])
  );
  const topic = nodes.get(id ?? '');
  if (id && !topic) throw Error('Choose an existing topic.');
  let root = topic;
  while (root?.parent) root = nodes.get(root.parent);
  const action = root?.fields.Action;
  const link =
    action &&
    entries(s.daily?.plans ?? [], day).find(({ a }) => a.id === action && a.mode === 'Time' && a.logs[day] !== -1);
  const next = link ? log(s, link, (link.a.logs[day] ?? 0) + minutes, today) : s;
  const updated = at.toISOString();
  const row: R = {
    id: uid(),
    programme: s.active,
    day,
    kind: 'study',
    title: topic?.title ?? title,
    parent: id,
    fields: { Minutes: String(minutes), Time: time, Notes: notes, Action: link ? link.a.id : '' },
    updated,
  };
  const records =
    topic && !topic.fields.Due
      ? s.records.map((r) =>
          r === topic ? { ...r, updated, fields: { ...r.fields, Due: addDays(day, 1), Stage: '0' } } : r
        )
      : s.records;
  return { ...next, records: [...records, row] };
}
