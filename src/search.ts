import { studyKinds, modules, type ModuleKey } from './catalog.ts';
import type { State } from './domain.ts';

type Group = 'tasks' | 'records' | 'habits' | 'goals' | 'transactions';
type Hit = { [K in Group]: { group: K; row: State[K][number] } }[Group] & { body: string; text: string };
type Index = { next: number; docs: Hit[]; prefixes: Map<string, Hit[]>; privateMode: boolean };
const cache = new WeakMap<object, Index>();

function lookup(index: Index, query: string) {
  // Keep only prefixes people use. Narrowing a query can reuse the previous matches.
  const prefix = query.length > 4 ? query.slice(0, Math.min(query.length - 1, 24)) : query;
  const lists = index.prefixes;
  let matches = lists.get(prefix);
  if (!matches) {
    const source = lists.get(prefix.slice(0, -1)) ?? index.docs;
    matches = source.filter(hit => hit.text.includes(prefix));
    if (lists.size >= 16) lists.clear();
    lists.set(prefix, matches);
  }
  return prefix === query ? matches : matches.filter(hit => hit.text.includes(query));
}

function collect(s: State, query: string, budget: number) {
  const hide = !!s.prefs?.privacy;
  const sensitive = (pillar: string) => hide && ['finance', 'business'].includes(pillar);
  let complete = true;
  function group<T>(rows: T[], format: (row: T) => Hit | undefined) {
    const frozen = Object.isFrozen(rows);
    if (!query && !frozen) return [];
    let index = cache.get(rows);
    if (!index || index.privateMode !== hide) {
      index = { next: 0, docs: [], prefixes: new Map(), privateMode: hide };
      if (frozen) cache.set(rows, index);
    }
    while (index.next < rows.length && budget > 0) {
      const hit = format(rows[index.next++]);
      budget--;
      if (!hit) continue;
      hit.text = [hit.row.title, hit.body, hit.text].join(' ').toLowerCase();
      index.docs.push(hit);
    }
    if (index.next < rows.length) complete = false;
    return query ? lookup(index, query) : [];
  }
  const hits = [
    ...group(s.tasks, row => {
      if (!sensitive(row.pillar)) return { group: 'tasks', row, body: (row.template ? 'Template' : row.day) + ' · ' + row.pillar,
        text: [hide ? '' : row.notes, row.goal, row.tags?.join(' '), row.priority, row.steps?.join(' ')].join(' ') };
    }),
    ...group(s.records, row => {
      if (row.kind === 'studyPrefs') return;
      const module = modules[row.kind as ModuleKey];
      if (!module || sensitive(module.pillar) || (hide && ['role','applications'].includes(row.kind))) return;
      return { group: 'records', row, body: module.name + ' · ' + row.day, text: hide ? '' : Object.values(row.fields).join(' ') };
    }).filter(hit => hit.group !== 'records' || !studyKinds.includes(hit.row.kind) || hit.row.programme === s.active),
    ...group(s.habits, row => {
      if (!sensitive(row.pillar)) return { group: 'habits', row, body: 'Habit · ' + row.pillar, text: '' };
    }),
    ...group(s.goals, row => {
      if (!sensitive(row.pillar) && !(hide && row.unit === 'money'))
        return { group: 'goals', row, body: 'Goal · ' + row.pillar, text: hide ? '' : row.notes };
    }),
    ...hide ? [] : group(s.transactions, row => ({
      group: 'transactions', row, body: row.day + ' · ' + row.type,
      text: [row.notes, row.category, row.split?.map(x => x.category).join(' ')].join(' '),
    })),
  ];
  return { hits, complete };
}

export function indexSearchBatch(s: State) {
  return collect(s, '', 256).complete;
}

export function search(s: State, input: string) {
  const query = input.trim().toLowerCase();
  // A query that arrives during warm-up must still see the entire snapshot.
  return query ? collect(s, query, Infinity).hits : [];
}
