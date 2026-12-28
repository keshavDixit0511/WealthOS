import type { State } from '../domain.ts';
import { starterForYear } from '../seed.ts';

export function starters(s: State) {
  const year = /^transformation-(\d{4})$/.exec(s.active)?.[1];
  if (!year || +year < 1000) return [];
  const base = starterForYear(Number(year));
  const items = [...base.tasks, ...base.habits];
  return [...s.tasks, ...s.habits].filter((row) => {
    const source = items.find((x) => x.id === row.id);
    if (!source) return false;
    const fields = { ...row, paused: undefined };
    return Object.entries({ ...source, ...fields }).every(
      ([key]) => JSON.stringify(Reflect.get(source, key)) === JSON.stringify(Reflect.get(fields, key))
    );
  });
}
export function review(s: State, ids: string[], day: string, resume = false): State {
  const allowed = starters(s).filter((row) => !!row.paused === resume && ids.includes(row.id));
  if (ids.length !== allowed.length) throw Error('Some items changed. Open the list again.');
  const change = <T extends { id: string }>(row: T) =>
    ids.includes(row.id) ? { ...row, paused: resume ? undefined : day } : row;
  return { ...s, tasks: s.tasks.map(change), habits: s.habits.map(change), daily: { plans: [], ...s.daily, reviewed: true } };
}
