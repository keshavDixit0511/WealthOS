import { todayKey, type State } from './domain.ts';
import type { Patch, WriteMode } from './rows.ts';

const recoverable = ['records', 'transactions', 'tasks', 'habits', 'goals'] as const;
type Group = (typeof recoverable)[number];
export type Deleted = {
  group: Group;
  row: State[Group][number];
  position: number;
  day: string;
  currency: State['currency'];
  taskLogs?: State['taskLogs'];
  habitLogs?: State['habitLogs'];
  plans?: Record<string, State['records'][number]['plan']>;
};
export type HistoryStore = {
  get: (key: string) => Promise<string | undefined>;
  set: (key: string, value?: string) => Promise<void>;
};
export async function history(store: HistoryStore) {
  const days: string[] = JSON.parse(await store.get('days') ?? '[]');
  const deleted: Deleted[] = JSON.parse(await store.get('deleted') ?? '[]');
  return { days, deleted };
}

// Called inside the same transaction as the edit. Snapshots never contain other snapshots.
export async function protect(store: HistoryStore, before: State | null, patches: Patch[], mode: WriteMode) {
  if (!before && mode !== 'erase') return;
  const days: string[] = JSON.parse(await store.get('days') ?? '[]');
  if (mode === 'erase') {
    for (const key of [...days, 'days', 'deleted']) await store.set(key);
    return;
  }
  if (mode !== 'save' && mode !== 'recover') return store.set('deleted');
  const s = before!;
  const day = todayKey(s.profile.zone);
  if (!days.includes(day)) {
    await store.set(day, JSON.stringify(s));
    days.unshift(day);
    if (days.length > 7) await store.set(days.pop()!);
    await store.set('days', JSON.stringify(days));
  }
  const removed: Deleted[] = [];
  for (const group of recoverable) {
    const ids = patches.find(p => p.table === group)?.remove;
    if (!ids?.length) continue;
    const missing = new Set(ids);
    s[group].forEach((row, position) => {
      if (!missing.has(row.id)) return;
      const item: Deleted = { group, row, position, day, currency: s.currency };
      if (group === 'tasks') {
        item.taskLogs = Object.fromEntries(Object.entries(s.taskLogs).filter(([key]) => key.startsWith(row.id + ':')));
        item.plans = Object.fromEntries(s.records.filter(r => r.plan?.task === row.id).map(r => [r.id, r.plan]));
      }
      if (group === 'habits') item.habitLogs = s.habitLogs.filter(l => l.habit === row.id);
      removed.push(item);
    });
  }
  if (!removed.length && mode !== 'recover') return;
  const deleted: Deleted[] = JSON.parse(await store.get('deleted') ?? '[]');
  const remaining = deleted.filter(x => !patches.some(p => p.table === x.group && p.put.some(r => r.id === x.row.id)));
  await store.set('deleted', JSON.stringify([...removed, ...remaining].slice(0, 100)));
}

export function restoreItem(s: State, item: Deleted): State {
  const { group, row, position } = item;
  if (!recoverable.includes(group) || s[group].some(r => r.id === row.id)) throw Error('This item is already present or unsupported.');
  if (item.currency !== s.currency && ['transactions', 'records', 'goals'].includes(group)) throw Error('Workspace currency has changed.');
  const rows = [...s[group]];
  // Deleting a payment unwinds its bill or schedule. Never reapply a stale match.
  rows.splice(position, 0, group === 'transactions' ? { ...row, match: undefined } : row);
  const next = { ...s, [group]: rows };
  if (group === 'tasks') {
    next.taskLogs = { ...item.taskLogs, ...s.taskLogs };
    next.records = s.records.map(r => !r.plan && item.plans?.[r.id] ? { ...r, plan: item.plans[r.id] } : r);
  }
  if (group === 'habits') next.habitLogs = [...s.habitLogs, ...item.habitLogs ?? []];
  return next;
}
