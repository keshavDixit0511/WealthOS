import {
  addDays,
  diffDays,
  planOccurrences,
  taskStatus,
  todayKey,
  uid,
  validDay,
  type RecordItem as R,
  type State,
} from './domain.ts';
import { type ModuleKey, validateFields } from './catalog.ts';
import { draft } from './productivity.ts';
export const phases = [
  'Core Java and OOP',
  'Collections, streams and generics',
  'DSA and problem solving',
  'SQL and database design',
  'Multithreading and JVM',
  'Spring Boot and REST',
  'Spring Security and testing',
  'Microservices and messaging',
  'Docker, AWS and deployment',
  'System design',
  'Portfolio projects',
  'Mock interviews and applications',
];
export const learningKinds = ['role', 'topic', 'chapter', 'attempt', 'assessment', 'ticket', 'question', 'round'];
export const intervals = [1, 3, 7, 14, 30, 60];
export function record(s: State, kind: ModuleKey, title: string, day: string, fields: R['fields'], parent?: string): R {
  return { kind, id: uid(), title, day, fields, parent, programme: s.active, updated: new Date().toISOString() };
}
export function addRoadmap(s: State, start: string) {
  if (!validDay(start)) throw Error('Enter a valid starting date.');
  let last = '';
  const topics = phases.map((title, i) => {
    const t = record(s, 'topic', title, start, {
      Phase: String(i + 1),
      Deadline: addDays(start, 28 * (i + 1)),
      Status: 'Planned',
      'Estimated minutes': '600',
    });
    if (last) t.links = [last];
    last = t.id;
    return t;
  });
  if (s.records.some((r) => r.programme === s.active && r.kind === 'topic' && phases.includes(r.title)))
    throw new Error('This roadmap is already in your programme.');
  return { ...s, records: [...s.records, ...topics] };
}
export const minutes = (r: R) => Number(r.fields.Minutes) || 0;
const success = (r: R) => r.fields.Result === 'Independent' && +r.fields.Confidence >= 3;
export function solvedCount(rows: R[], start: string, end: string) {
  const first = new Map<string, string>();
  for (const r of rows)
    if (r.kind === 'attempt' && r.parent && success(r) && (!first.has(r.parent) || r.day < first.get(r.parent)!))
      first.set(r.parent, r.day);
  return rows.filter((r) => {
    if (r.kind !== 'dsa') return false;
    const attempt = first.get(r.id), manual = r.fields['Solved on'];
    const day = attempt && (!manual || attempt < manual) ? attempt : manual || (r.fields.Status === 'Solved' && r.day);
    return day && day >= start && day <= end;
  }).length;
}
export function learningEntries(rows: R[]) {
  const learning = rows.filter((r) => ['study', 'dsa', 'attempt', 'round', 'assessment'].includes(r.kind) && minutes(r));
  // Match one practice log per study session, never two attempts to each other.
  const key = (r: R) => [r.programme, r.parent || r.id, r.day, minutes(r)].join('|');
  const logged = new Map<string, number>();
  for (const r of learning)
    if (r.kind === 'study' && r.parent) logged.set(key(r), (logged.get(key(r)) ?? 0) + 1);
  const entries = learning.filter((r) => {
    if (r.kind !== 'attempt' || r.fields.Time === 'Separate') return true;
    const k = key(r), n = logged.get(k) ?? 0;
    logged.set(k, n - 1);
    return n <= 0;
  });
  return entries.filter((r) => r.kind !== 'dsa' || !logged.has(key(r)));
}
export const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const percent = (n: number, total: number) => (total ? Math.min(100, Math.round((100 * n) / total)) : 0);
export const fieldDue = (r: R) =>
  r.kind === 'applications'
    ? ['Rejected', 'Closed', 'Accepted'].includes(r.fields.Status)
      ? ''
      : r.fields['Follow-up date']
    : r.kind === 'round'
      ? r.fields['Next date']
      : r.kind === 'dsa' || r.kind === 'question'
        ? r.fields['Revision date']
        : r.kind !== 'syllabus' && r.fields.Status !== 'Completed' && r.fields.Stage !== 'Done'
          ? r.fields.Deadline
          : '';
const indexes = new WeakMap<R[], Map<string, R[]>>();
export function children(s: State, id: string): R[] {
  if (!Object.isFrozen(s.records)) return s.records.filter((x) => x.parent === id);
  let map = indexes.get(s.records);
  if (!map) {
    map = new Map();
    for (const r of s.records)
      if (r.parent) {
        const a = map.get(r.parent) ?? [];
        a.push(r);
        map.set(r.parent, a);
      }
    indexes.set(s.records, map);
  }
  return map.get(id) ?? [];
}
export function blockers(s: State, r: R) {
  if (r.kind !== 'topic' || !r.links?.length) return [];
  return s.records.filter((x) => r.links?.includes(x.id) && x.kind === 'topic' && x.fields.Status !== 'Completed');
}
export function saveLearning(s: State, item: R): State {
  const r = { ...item, fields: { ...item.fields } };
  const f = r.fields;
  for (const k of ['Deadline', 'Next date', 'Revision date', 'Follow-up date'])
    if (f[k] && !validDay(f[k])) throw new Error(k + ' needs YYYY-MM-DD.');
  validateFields(r.kind as ModuleKey, f);
  if (r.kind === 'dsa') {
    const old = s.records.find((x) => x.id === r.id);
    if (f.Status === 'Solved' && old?.fields.Status !== 'Solved') f['Solved on'] = old ? todayKey(s.profile.zone) : r.day;
    if (f.Status !== 'Solved') delete f['Solved on'];
  }
  if (r.kind === 'topic') {
    const pending = [...(r.links ?? [])],
      seen = new Set<string>();
    while (pending.length) {
      const id = pending.pop()!;
      if (id === r.id) throw new Error('Circular roadmap prerequisite.');
      if (!seen.has(id)) {
        seen.add(id);
        pending.push(...(s.records.find((x) => x.id === id && x.kind === 'topic')?.links ?? []));
      }
    }
    if (f.Status === 'Completed' && blockers(s, r).length) throw new Error('Finish prerequisites first.');
  }
  if (r.kind === 'role' && !['Skill', 'Practice', 'Project', 'Interview'].some((k) => +f[k + ' weight'] > 0))
    throw new Error('Give at least one readiness measure a positive weight.');
  const parent = s.records.find((p) => p.id === r.parent);
  let records = s.records.filter((x) => x.id !== r.id);
  if (r.kind === 'attempt' && parent) {
    const n = Number(f.Confidence);
    if (!Number.isInteger(n) || n < 1 || n > 5 || !Number.isInteger(minutes(r)) || !minutes(r) || !f.Result)
      throw new Error('Record minutes, result and confidence from 1 to 5.');
    const prev = children(s, parent.id).filter((x) => x.kind === 'attempt');
    if (prev.some((x) => x.day > r.day)) throw new Error('Log attempts in chronological order.');
    const passed = success(r);
    const level = passed ? Math.min(6, Math.max(0, Math.floor(Number(parent.fields.Level) || 0)) + 1) : 0;
    const due = addDays(r.day, level ? intervals[level - 1] : 1);
    f.Review = prev.length ? 'Yes' : 'No';
    f['Next review'] = due;
    records = records.map((x) =>
      x.id !== r.parent
        ? x
        : {
            ...x,
            fields: {
              ...x.fields,
              Level: String(level),
              'Revision date': due,
              Confidence: f.Confidence,
              Attempts: String((+x.fields.Attempts || 0) + 1),
              Status: passed ? 'Solved' : 'Attempted',
            },
          },
    );
  }
  if (r.kind === 'assessment' && parent) {
    if (!f.Rating?.trim() || !f.Evidence?.trim()) throw new Error('Enter a rating and evidence.');
    records = records.map((x) =>
      x.id === parent.id ? { ...x, fields: { ...x.fields, Current: f.Rating, Evidence: f.Evidence } } : x,
    );
  }
  return { ...s, records: [...records, r] };
}
export function planLearning(s: State, r: R, day: string, n: number) {
  if (blockers(s, r).length) throw new Error('Complete the prerequisite first.');
  if (!validDay(day) || !Number.isInteger(n) || n < 1 || n > 1440)
    throw new Error('Choose a date and a positive number of minutes.');
  if (
    s.tasks.some(
      (x) => x.sourceRecord === r.id && !['Completed', 'Cancelled', 'Excused'].includes(taskStatus(s, x, x.day)),
    )
  )
    throw new Error('Already scheduled. Use Plan to move the task.');
  const due = fieldDue(r);
  return {
    ...s,
    tasks: [
      ...s.tasks,
      {
        ...draft(s, day, r.title),
        sourceRecord: r.id,
        pillar: 'career' as const,
        deadline: due && validDay(due) ? due : undefined,
        minutes: n,
        priority: 'High' as const,
      },
    ],
  };
}
export function estimate(r: R) {
  const f = r.fields;
  return r.kind === 'chapter'
    ? Math.ceil((+f['Video minutes'] || 0) / Math.max(0.25, +f['Playback speed'] || 1))
    : Number(f['Estimated minutes']) || 0;
}
const topicMaps = new WeakMap<R[], Map<string, R[]>>();
function topicLinks(s: State, r: R) {
  let map = topicMaps.get(s.records);
  if (!map) {
    map = new Map();
    const rows = new Map(s.records.map((x) => [x.id, x]));
    const include = (topic: R, link: R) => {
      if (
        topic.kind !== 'topic' ||
        topic.programme !== link.programme ||
        !['courses', 'projects', 'study', 'assessment'].includes(link.kind)
      )
        return;
      const links = map!.get(topic.id) ?? [];
      links.push(link);
      map!.set(topic.id, links);
    };
    for (const x of s.records)
      for (const id of x.links ?? []) {
        const y = rows.get(id);
        if (y) {
          include(x, y);
          include(y, x);
        }
      }
    if (Object.isFrozen(s.records)) topicMaps.set(s.records, map);
  }
  return map.get(r.id) ?? [];
}
export function learningProgress(s: State, r: R) {
  const kids = children(s, r.id);
  const linked = r.kind === 'topic' ? topicLinks(s, r) : [];
  const units = kids.filter((x) => x.kind === 'chapter' || x.kind === 'ticket');
  const entries = new Map(kids.map((x) => [x.id, x]));
  for (const x of [...units, ...linked]) {
    entries.set(x.id, x);
    for (const c of children(s, x.id)) {
      entries.set(c.id, c);
      if (c.kind === 'chapter' || c.kind === 'ticket') for (const l of children(s, c.id)) entries.set(l.id, l);
    }
  }
  const actual = learningEntries([...entries.values()]).reduce((n, x) => n + minutes(x), 0);
  const done = units.filter(
    (x) =>
      x.fields.Status === 'Completed' ||
      x.fields.Stage === 'Done' ||
      (estimate(x) > 0 && children(s, x.id).reduce((a, y) => a + minutes(y), 0) >= estimate(x)),
  );
  const remaining = units.filter((x) => !done.includes(x));
  const total =
    units.reduce((a, x) => a + estimate(x), 0) || Number(r.fields['Duration (hours)'] || 0) * 60 || estimate(r);
  const baseline = Number(r.fields['Progress (%)'] || 0);
  const left = units.length
    ? remaining.reduce(
        (a, x) => a + Math.max(0, estimate(x) - children(s, x.id).reduce((n, y) => n + minutes(y), 0)),
        0,
      )
    : Math.max(0, total - Math.max(Math.round((total * baseline) / 100), actual));
  const progress =
    r.fields.Status === 'Completed' || r.fields.Stage === 'Done'
      ? 100
      : units.length
        ? Math.max(percent(done.length, units.length), total ? percent(total - left, total) : 0)
        : Math.max(baseline, percent(actual, total));
  return { units, actual, total, left: progress === 100 ? 0 : left, progress, next: remaining[0], done };
}
export function learningSummary(rows: R[], day: string) {
  const week = Number(rows.find(r => r.kind === 'role')?.fields['Weekly minutes']) || 600;
  const learning = learningEntries(rows.filter((x) => x.day <= day));
  const start = addDays(day, -6);
  const recent = learning.filter((x) => x.day >= start).reduce((a, b) => a + minutes(b), 0);
  const due = rows
    .filter((r) => validDay(fieldDue(r)) && fieldDue(r) <= day)
    .sort((x, y) => fieldDue(x).localeCompare(fieldDue(y)));
  return { week, learning, recent, due };
}
export function careerStats(s: State, day = todayKey(s.profile.zone)) {
  const rows = s.records.filter((r) => r.programme === s.active);
  const of = (kind: string) => rows.filter((x) => x.kind === kind);
  const role = of('role')[0],
    f = role?.fields ?? {};
  const attempts = of('attempt'),
    questions = of('question'),
    dsa = of('dsa'),
    skills = of('skills'),
    projects = of('projects'),
    courses = of('courses'),
    jobs = of('applications');
  const solved = solvedCount(rows, '', day);
  const target = Number(f['DSA target']) || 150;
  const { week, learning, recent, due } = learningSummary(rows, day);
  const factors = [
    {
      name: 'Skill',
      score: avg(skills.map((x) => (x.fields.Evidence ? percent(+x.fields.Current || 0, +x.fields.Target || 5) : 0))),
    },
    { name: 'Practice', score: percent(solved, target) },
    { name: 'Project', score: avg(projects.map((x) => learningProgress(s, x).progress)) },
    {
      name: 'Interview',
      score: avg(questions.map((x) => (x.fields.Status === 'Solved' ? Number(x.fields.Confidence) * 20 : 0))),
    },
  ].map((x, i) => ({ ...x, weight: Number(f[x.name + ' weight'] ?? [35, 30, 20, 15][i]) }));
  const readiness = Math.round(
    factors.reduce((a, x) => a + x.weight * x.score, 0) / (factors.reduce((a, x) => a + x.weight, 0) || 1),
  );
  const today = planOccurrences(s, day).filter(
    (r) =>
      r.task.pillar === 'career' && !['Completed', 'Cancelled', 'Excused'].includes(taskStatus(s, r.task, r.original)),
  );
  return {
    rows,
    of,
    role,
    attempts,
    questions,
    dsa,
    skills,
    projects,
    courses,
    jobs,
    solved,
    target,
    week,
    learning,
    recent,
    due,
    factors,
    readiness,
    today,
  };
}
export function practiceStats(s: State, day: string) {
  const { attempts, dsa, learning } = careerStats(s, day);
  const problems = new Set(dsa.map((x) => x.id));
  const logs = attempts.filter((r) => problems.has(r.parent!));
  const first = logs.filter((x) => x.fields.Review === 'No'),
    repeat = logs.filter((x) => x.fields.Review === 'Yes');
  const dates = new Map<string, number>();
  for (const a of [...logs, ...learning.filter((r) => r.kind === 'dsa')]) dates.set(a.day, (dates.get(a.day) ?? 0) + 1);
  let best = 0,
    current = 0,
    last = '';
  for (const d of [...dates.keys()].filter((d) => d <= day).sort()) {
    current = last && diffDays(last, d) === 1 ? current + 1 : 1;
    last = d;
    best = Math.max(best, current);
  }
  return {
    dates,
    best,
    current: last && diffDays(last, day) <= 1 ? current : 0,
    average: Math.round(avg(logs.map(minutes))),
    first: first.length ? percent(first.filter(success).length, first.length) : null,
    retention: repeat.length ? percent(repeat.filter(success).length, repeat.length) : null,
    patterns: [...new Set(dsa.map((d) => d.fields.Pattern || d.fields.Topic || 'Other'))]
      .map((name) => {
        const group = dsa.filter((x) => (x.fields.Pattern || x.fields.Topic || 'Other') === name);
        return {
          name,
          total: group.length,
          mastered: group.filter((x) => x.fields.Status === 'Solved' && +x.fields.Confidence >= 4).length,
        };
      })
      .sort((a, b) => a.mastered / a.total - b.mastered / b.total),
  };
}
