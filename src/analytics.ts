import { addDays, postings, type State, type Tx } from './domain.ts';

// One pass over the ledger plus one pass over the requested calendar window.
export function worthHistory(
  { accounts, transactions }: Pick<State, 'accounts' | 'transactions'>,
  end: string,
  days: number,
) {
  if (!days) return [];
  const start = addDays(end, 1 - days);
  let total = accounts.reduce((sum, row) => sum + row.opening, 0);
  const deltas = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.day > end) continue;
    const delta = postings(tx).reduce((sum, [, amount]) => sum + amount, 0);
    if (tx.day < start) total += delta;
    else deltas.set(tx.day, (deltas.get(tx.day) ?? 0) + delta);
  }
  return Array.from({ length: days }, (_, i) => {
    total += deltas.get(addDays(start, i)) ?? 0;
    return total;
  });
}

// Preserve the original reference-or-fingerprint duplicate policy without a
// full scan of the growing ledger for every statement line.
export function duplicateDetector(rows: Tx[]) {
  const references = new Set<string>();
  const all = new Set<string>();
  const withoutReference = new Set<string>();
  function add(row: Tx) {
    const key = JSON.stringify([row.day, row.type, row.amount, row.from, row.to, row.title]);
    const ref = JSON.stringify([row.source, row.from, row.to]);
    if (row.source) references.add(ref);
    else withoutReference.add(key);
    all.add(key);
  }
  rows.forEach(add);
  return (row: Tx) => {
    const key = JSON.stringify([row.day, row.type, row.amount, row.from, row.to, row.title]);
    const duplicate = row.source
      ? references.has(JSON.stringify([row.source, row.from, row.to])) || withoutReference.has(key)
      : all.has(key);
    if (!duplicate) add(row);
    return duplicate;
  };
}
