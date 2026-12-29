import { addDays, diffDays, type RecordItem as R, type State } from './domain.ts';
import { newAction, newPlan, updatePlan } from './daily/plans.ts';
import { learningEntries, minutes, record, percent } from './learning.ts';
import { studyKinds, type ModuleKey } from './catalog.ts';

export const spanText = (m: number) =>
  m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '');
export const total = (rows: R[]) => rows.reduce((n, r) => n + minutes(r), 0);
export const confidence = ['Again', 'Good', 'Easy'] as const;
export function review(row: R, today: string, answer: (typeof confidence)[number]) {
  const stage = answer === 'Again' ? 0 : Math.min(4, Number(row.fields.Stage ?? -1) + (answer === 'Easy' ? 2 : 1));
  return { ...row.fields, Due: addDays(today, [1, 3, 7, 14, 30][stage]), Stage: String(stage) };
}
export function putStudy(
  s: State,
  kind: ModuleKey,
  title: string,
  day: string,
  fields: R['fields'],
  parent?: string,
  old?: R,
  attachment?: string
): State {
  if (!studyKinds.includes(kind) || !title.trim()) throw Error('Enter a name or question.');
  if (old && !s.records.includes(old)) throw Error('This item changed. Open it again.');
  if (
    kind === 'syllabus' &&
    s.records.some(
      (r) =>
        r !== old &&
        r.programme === s.active &&
        r.kind === kind &&
        r.parent === parent &&
        r.title.toLowerCase() === title.trim().toLowerCase()
    )
  )
    throw Error('This name is already in use here.');
  const row = { ...record(s, kind, title.trim(), day, fields, parent), attachment };
  if (old) row.id = old.id;
  return { ...s, records: old ? s.records.map((r) => (r === old ? row : r)) : [...s.records, row] };
}
export function saveSubject(s: State, title: string, day: string, fields: R['fields'], old?: R, target?: number) {
  if (target !== undefined) {
    if (!Number.isInteger(target) || target < 1 || target > 1440) throw Error('Choose 1–1440 minutes for the plan.');
    const action = { ...newAction(day, title), mode: 'Time' as const, target, unit: 'min' };
    s = updatePlan(s, { ...newPlan(day, action), title });
    fields = { ...fields, Action: action.id };
  }
  return putStudy(s, 'syllabus', title, old?.day ?? day, fields, undefined, old);
}
export function changeStudy(s: State, row: R, fields: R['fields']) {
  return putStudy(s, row.kind as ModuleKey, row.title, row.day, fields, row.parent, row, row.attachment);
}
export function removeStudy(s: State, row: R) {
  if (s.records.some((r) => r.parent === row.id && r.kind !== 'study'))
    throw Error('Remove nested topics, notes, cards and tests first.');
  return {
    ...s,
    records: s.records.filter((r) => r !== row).map((r) => (r.parent === row.id ? { ...r, parent: undefined } : r)),
  };
}

export function studyData(records: R[], active: string, today: string) {
  const previousDay = addDays(today, -1);
  const rows = records.filter((r) => r.programme === active);
  const logs = learningEntries(rows.filter((r) => r.day <= today)).sort(
    (a, b) => b.day.localeCompare(a.day) || b.updated.localeCompare(a.updated)
  );
  const prefs = rows.find((r) => r.kind === 'studyPrefs');
  const nodes = rows.filter((r) => r.kind === 'syllabus');
  const byId = new Map(nodes.map((r) => [r.id, r]));
  const kids = new Map<string, R[]>();
  for (const r of nodes) {
    const key = r.parent ?? '';
    if (!kids.has(key)) kids.set(key, []);
    kids.get(key)!.push(r);
  }
  const children = (r: R) => kids.get(r.id) ?? [];
  const leaves = (r: R): R[] => (children(r).length ? children(r).flatMap(leaves) : [r]);
  const path = (r: R): R[] => (r.parent && byId.has(r.parent) ? [...path(byId.get(r.parent)!), r] : [r]);
  const label = (r: R) =>
    path(r)
      .map((x) => x.title)
      .join(' › ');
  const roots = kids.get('') ?? [];
  const byTopic = new Map<string, number>(),
    before = new Map<string, number>(),
    doneToday = new Map<string, number>(),
    yesterday = new Set<string>();
  for (const log of logs) {
    const node = byId.get(log.parent ?? '');
    if (!node) continue;
    const root = path(node)[0].id;
    byTopic.set(node.id, (byTopic.get(node.id) ?? 0) + minutes(log));
    if (log.day < today) before.set(node.id, (before.get(node.id) ?? 0) + minutes(log));
    else doneToday.set(root, (doneToday.get(root) ?? 0) + minutes(log));
    if (log.day === previousDay) yesterday.add(root);
  }
  const plans = roots
    .filter((r) => r.fields.Deadline)
    .sort((a, b) => a.fields.Deadline.localeCompare(b.fields.Deadline))
    .map((root) => {
      const { Deadline, Capacity } = root.fields;
      const left = diffDays(today, Deadline);
      const units = leaves(root),
        pending = units.filter((r) => !r.fields.Done);
      const remaining = (r: R, map: Map<string, number>) => Math.max(0, +r.fields.Estimate - (map.get(r.id) ?? 0));
      const work = pending.reduce((n, r) => n + remaining(r, before), 0);
      const used = doneToday.get(root.id) ?? 0;
      const days = Math.max(0, left + 1);
      const daily = days ? Math.min(+Capacity, Math.ceil(work / days)) : 0;
      const outstanding = pending.reduce((n, r) => n + remaining(r, byTopic), 0);
      const todayLeft = Math.min(outstanding, Math.max(0, daily - used));
      const later = Math.ceil((outstanding - todayLeft) / Math.max(1, left));
      const required = left > 0 ? Math.max(todayLeft, later) : outstanding;

      const missed = outstanding > 0 && root.day < today && !yesterday.has(root.id) && left >= 0;
      const blocks: { day: string; until?: string; node: R; minutes: number }[] = [];
      let i = 0,
        space = todayLeft,
        shortfall = 0;
      for (const node of pending) {
        let rest = remaining(node, byTopic);
        while (rest && i < days) {
          if (!space) {
            i++;
            space = Math.min(+Capacity, later);
            continue;
          }
          // Long courses can span years. Collapse identical full days into a single range.
          const minutes = Math.min(space, rest);
          const run = i && space === Math.min(+Capacity, later) ? Math.min(days - i, Math.floor(rest / space)) : 1;
          if (run > 6) {
            blocks.push({ day: addDays(today, i), until: addDays(today, i + run - 1), node, minutes });
            i += run;
            rest -= minutes * run;
          } else {
            blocks.push({ day: addDays(today, i), node, minutes });
            space -= minutes;
            rest -= minutes;
          }
        }
        shortfall += rest;
      }
      return {
        root,
        left,
        required,
        daily,
        blocks,
        missed,
        shortfall,
        complete: units.length - pending.length,
        count: units.length,
      };
    });
  const reviews = rows
    .filter((r) => ['studyCard', 'syllabus'].includes(r.kind) && r.fields.Due)
    .sort((a, b) => a.fields.Due.localeCompare(b.fields.Due));
  const due = reviews.filter((r) => r.fields.Due <= today);
  const pending = roots.flatMap(leaves).filter((r) => !r.fields.Done);
  const target =
    Number(prefs?.fields.Target) ||
    Math.min(
      1440,
      plans.reduce((n, p) => n + p.daily, 0)
    ) ||
    30;
  return {
    rows,
    logs,
    nodes,
    byId,
    children,
    leaves,
    path,
    label,
    roots,
    prefs,
    plans,
    reviews,
    due,
    pending,
    target,
    byTopic,
    today,
    studied: total(logs.filter((r) => r.day === today)),
    tests: rows.filter((r) => r.kind === 'mockTest' && r.day <= today).sort((a, b) => b.day.localeCompare(a.day)),
  };
}
export type Study = ReturnType<typeof studyData>;
export function analytics(data: Study, sessions: State['sessions'], days: number) {
  const dates = Array.from({ length: days }, (_, i) => addDays(data.today, i - days + 1));
  const rows = data.logs.filter((r) => r.day >= dates[0]);
  const daily = new Map<string, number>(),
    subjects = new Map<string, number>(),
    hours = new Map<string, number>();
  const ids = new Set(rows.map((x) => x.id));
  const interruptions = sessions.filter((x) => x.record && ids.has(x.record)).flatMap((x) => x.distractions);
  for (const r of rows) {
    const node = data.byId.get(r.parent ?? '');
    const subject = node ? data.path(node)[0].title : r.kind === 'study' ? r.title : 'Career practice';
    subjects.set(subject, (subjects.get(subject) ?? 0) + minutes(r));
    daily.set(r.day, (daily.get(r.day) ?? 0) + minutes(r));
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(r.fields.Time)) {
      const hour = r.fields.Time.slice(0, 2) + ':00';
      hours.set(hour, (hours.get(hour) ?? 0) + minutes(r));
    }
  }
  const ranked = (m: Map<string, number>) => Array.from(m).sort((a, b) => b[1] - a[1]);
  const tests = data.tests.filter((r) => r.day >= dates[0]);
  const weak = new Map<string, { correct: number; total: number }>();
  for (const r of tests) {
    const name = data.byId.get(r.parent ?? '')!;
    const key = data.label(name);
    const score = weak.get(key) ?? { correct: 0, total: 0 };
    weak.set(key, { correct: score.correct + +r.fields.Correct, total: score.total + +r.fields.Total });
  }
  return {
    rows,
    total: total(rows),
    subjects: ranked(subjects),
    hours: ranked(hours),
    interruptions,
    active: daily.size,
    trend: dates.map((d) => daily.get(d) ?? 0),
    tests,
    weak: Array.from(weak, ([name, s]) => ({ name, accuracy: percent(s.correct, s.total) })).sort(
      (a, b) => a.accuracy - b.accuracy
    ),
  };
}
