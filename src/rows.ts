import { balances, validateState, type State } from './domain.ts';

export const lists = {
  programmes: 'programmes',
  tasks: 'tasks',
  sessions: 'focus_sessions',
  events: 'task_events',
  routines: 'routines',
  habits: 'habits',
  habitLogs: 'habit_logs',
  scores: 'scores',
  scoreAudit: 'score_audit',
  checkIns: 'check_ins',
  accounts: 'accounts',
  transactions: 'transactions',
  budgets: 'budgets',
  goals: 'goals',
  records: 'records',
  reminders: 'reminders',
} as const;
export const keys = Object.keys(lists) as (keyof typeof lists)[];
export const tables = ['profiles', 'task_occurrences', ...Object.values(lists)] as const;
export type Table = (typeof tables)[number];
export type WriteMode = 'save' | 'recover' | 'erase' | 'restore' | number;
export type Row = { id: string; position: number; payload: string };
export type Patch = { table: Table; put: Row[]; remove: string[] };
export const stale = 'Another session saved changes. Reopen WealthOS before editing again.';

// Positions are independent of IDs. In particular, revisions may share a score ID,
// and same-day repayment validation depends on the original ledger order.
const positions = new WeakMap<object, number[]>();
function settings(state: State) {
  return Object.fromEntries(Object.entries(state).filter(([key]) => key !== 'taskLogs' && !Object.hasOwn(lists, key)));
}

export function changes(before: State | null, after: State): Patch[] {
  const result: Patch[] = [];
  const profile = settings(after);
  if (
    !before ||
    before.timer !== after.timer ||
    before.prefs !== after.prefs ||
    before.planning !== after.planning ||
    Object.keys(profile).some((key) => before[key as keyof State] !== profile[key])
  ) {
    result.push({
      table: 'profiles',
      put: [{ id: 'local', position: 0, payload: JSON.stringify(profile) }],
      remove: [],
    });
  }
  if (before?.taskLogs !== after.taskLogs) {
    const old = before?.taskLogs ?? {};
    const put = Object.entries(after.taskLogs)
      .filter(([id, status]) => old[id] !== status)
      .map(([id, status]) => ({ id, position: 0, payload: JSON.stringify(status) }));
    const remove = Object.keys(old).filter((id) => !Object.hasOwn(after.taskLogs, id));
    if (put.length || remove.length) result.push({ table: 'task_occurrences', put, remove });
  }
  for (const key of keys) {
    const rows = after[key];
    if (before?.[key] === rows) continue;
    const prior = before?.[key] ?? [];
    const ord = positions.get(prior);
    if (key === 'records' && prior.length && rows.length === prior.length + 1 &&
        prior.every((row, i) => rows[i + 1] === row)) {
      const position = (ord?.[0] ?? 0) - 1;
      positions.set(rows, [position, ...(ord ?? prior.map((_, i) => i))]);
      result.push({ table: lists[key], put: [{ id: rows[0].id, position, payload: JSON.stringify(rows[0]) }], remove: [] });
      continue;
    }
    const identity = (row: { id: string }, i: number) => (key === 'scoreAudit' ? String(i) : row.id);
    const old = new Map(prior.map((row, i) => [identity(row, i), { row, position: ord?.[i] ?? i }]));
    const ids = rows.map(identity);
    const first = ids.findIndex((id) => old.has(id));
    // Preserve positions across the common prepend, append, edit and delete operations.
    let last = first < 0 ? -1 : old.get(ids[first])!.position - first - 1;
    const next: number[] = [];
    const put: Row[] = [];
    rows.forEach((row, i) => {
      const id = ids[i];
      const prev = old.get(id);
      const position = Math.max(last + 1, prev?.position ?? last + 1);
      last = position;
      next.push(position);
      if (prev?.row !== row || prev.position !== position) put.push({ id, position, payload: JSON.stringify(row) });
      old.delete(id);
    });
    positions.set(rows, next);
    if (put.length || old.size) result.push({ table: lists[key], put, remove: [...old.keys()] });
  }
  return result;
}

export function assemble(rows: Record<Table, Row[]>) {
  if (!rows.profiles.length) {
    if (tables.some((t) => rows[t].length)) throw new Error('The workspace profile is missing.');
    return null;
  }
  const input = JSON.parse(rows.profiles[0].payload);
  input.taskLogs = Object.fromEntries(rows.task_occurrences.map((r) => [r.id, JSON.parse(r.payload)]));
  for (const key of keys) {
    const list = rows[lists[key]];
    const values = new Array(list.length);
    const audit = key === 'scoreAudit';
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const value = JSON.parse(r.payload);
      if (r.id !== (audit ? String(i) : value.id)) throw new Error('Inconsistent stored identifier.');
      values[i] = value;
    }
    input[key] = values;
  }
  return input as State;
}

export function decode(rows: Record<Table, Row[]>) {
  const input = assemble(rows);
  if (!input) return null;
  const state = validateState(input);
  for (const key of keys)
    positions.set(
      state[key],
      rows[lists[key]].map((r) => r.position),
    );
  return state;
}

export function verifyMigration(expected: State, actual: State | null) {
  if (
    !actual ||
    keys.some((k) => actual[k].length !== expected[k].length) ||
    JSON.stringify(balances(expected)) !== JSON.stringify(balances(actual)) ||
    JSON.stringify({ ...expected, taskLogs: Object.entries(expected.taskLogs).sort() }) !==
      JSON.stringify({ ...actual, taskLogs: Object.entries(actual.taskLogs).sort() })
  ) {
    throw new Error('Migration verification failed. Original data retained.');
  }
}

export type HistoryQuery = { table: 'transactions' } | { table: 'records'; programme: string; kind: string };
export const pageSize = 40;
