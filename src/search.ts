import { studyKinds, modules, type ModuleKey } from './catalog.ts';
import type { State } from './domain.ts';

type Group = 'tasks' | 'records' | 'habits' | 'goals' | 'transactions';
type Hit = { [K in Group]: { group: K; row: State[K][number] } }[Group] & { body: string; text: string };
type Index = { docs: Hit[]; pairs: Map<string, number[]>; privateMode: boolean };
const cache = new WeakMap<object, Index>();

// Keep postings per immutable collection so a task edit never reindexes the ledger.
function lookup(rows: State[Group], privateMode: boolean, query: string, build: (add: (hit: Hit) => void) => void) {
  let index = cache.get(rows);
  if (!index || index.privateMode !== privateMode) {
    const docs: Hit[] = [], pairs = new Map<string, number[]>();
    build(hit => {
      hit.text = [hit.row.title, hit.body, hit.text].join(' ').toLowerCase();
      const id = docs.push(hit) - 1;
      for (let i = 1; i < hit.text.length; i++) {
        const pair = hit.text.slice(i - 1, i + 1), list = pairs.get(pair);
        if (!list) pairs.set(pair, [id]);
        else if (list[list.length - 1] !== id) list.push(id);
      }
    });
    index = { docs, pairs, privateMode };
    if (Object.isFrozen(rows)) cache.set(rows, index);
  }
  const { docs, pairs } = index;
  let candidates: number[] | undefined;
  for (let i = 1; i < query.length; i++) {
    const ids = pairs.get(query.slice(i - 1, i + 1));
    if (!ids) return [];
    if (!candidates || ids.length < candidates.length) candidates = ids;
  }
  return (candidates ? candidates.map(i => docs[i]) : docs).filter(hit => hit.text.includes(query));
}

export function search(s: State, input: string) {
  const q = input.trim().toLowerCase(), hide = !!s.prefs?.privacy;
  if (!q) return [];
  const sensitive = (pillar: string) => hide && ['finance', 'business'].includes(pillar);
  return [
    ...lookup(s.tasks, hide, q, add => {
      for (const row of s.tasks) if (!sensitive(row.pillar))
        add({ group: 'tasks', row, body: (row.template ? 'Template' : row.day) + ' · ' + row.pillar,
          text: [hide ? '' : row.notes, row.goal, row.tags?.join(' '), row.priority, row.steps?.join(' ')].join(' ') });
    }),
    ...lookup(s.records, hide, q, add => {
      for (const row of s.records) {
        if (row.kind === 'studyPrefs') continue;
        const module = modules[row.kind as ModuleKey];
        if (!module || sensitive(module.pillar) || (hide && ['role','applications'].includes(row.kind))) continue;
        add({ group: 'records', row, body: module.name + ' · ' + row.day, text: hide ? '' : Object.values(row.fields).join(' ') });
      }
    }).filter(hit => hit.group !== 'records' || !studyKinds.includes(hit.row.kind) || hit.row.programme === s.active),
    ...lookup(s.habits, hide, q, add => {
      for (const row of s.habits) if (!sensitive(row.pillar)) add({ group: 'habits', row, body: 'Habit · ' + row.pillar, text: '' });
    }),
    ...lookup(s.goals, hide, q, add => {
      for (const row of s.goals) if (!sensitive(row.pillar) && !(hide && row.unit === 'money'))
        add({ group: 'goals', row, body: 'Goal · ' + row.pillar, text: hide ? '' : row.notes });
    }),
    ...hide ? [] : lookup(s.transactions, hide, q, add => {
      for (const row of s.transactions) add({ group: 'transactions', row, body: row.day + ' · ' + row.type,
        text: [row.notes, row.category, row.split?.map(x => x.category).join(' ')].join(' ') });
    }),
  ];
}
