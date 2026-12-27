import {
  diffDays,
  defaultPlanning,
  type Tx,
  type State,
  type Schedule,
  type Statement,
  type Planning,
} from './domain.ts';
import { nextDue } from './commitments.ts';
import { settle } from './money.ts';
const normalize = (x: string) => x.trim().toLowerCase().replace(/\s+/g, ' ');
export function duplicateCommitment(s: State, title: string, day: string, amount: number, id: string, rule?: Schedule) {
  const same = (name: string, n: number) => normalize(title) === normalize(name) && n === amount;
  const income = rule && ['Salary', 'Income'].includes(rule.type);
  if (
    !income &&
    s.records.some(
      (b) =>
        b.id !== id &&
        b.kind === 'bills' &&
        b.fields.State !== 'Paid' &&
        b.day === day &&
        same(b.title, +b.fields['Amount (minor units)']),
    )
  )
    return true;
  return s.planning?.schedules.some((r) => {
    if (
      r.id === id ||
      !!income !== ['Salary', 'Income'].includes(r.type) ||
      !same(r.title, r.amount) ||
      (rule && rule.account !== r.account)
    )
      return false;
    let d = r.day;
    for (let i = 0; i < 600 && d <= day && (!r.end || d <= r.end); i++, d = nextDue({ ...r, day: d }))
      if (d === day) return true;
    return false;
  });
}
export function matches(s: State, t: Tx) {
  const result: { key: string; title: string; day: string; due: number }[] = [];
  const near = (title: string, day: string, due: number) =>
    Math.abs(diffDays(day, t.day)) <= 7 &&
    t.amount <= due &&
    (t.amount === due || normalize(t.title).includes(normalize(title)));
  for (const rule of s.planning?.schedules ?? []) {
    const type = rule.type === 'Subscription' ? 'Expense' : rule.type === 'Salary' ? 'Income' : rule.type;
    const due = rule.amount - (rule.paid ?? 0);
    if (
      type === t.type &&
      (type === 'Income' ? rule.account === t.to : rule.account === t.from && rule.destination === t.to) &&
      near(rule.title, rule.day, due)
    )
      result.push({ key: 'Schedule ' + rule.id + ' ' + rule.day, title: rule.title, day: rule.day, due });
  }
  if (t.type === 'Expense' || t.type === 'Card purchase')
    for (const b of s.records) {
      if (b.kind !== 'bills' || b.fields.State === 'Paid') continue;
      const due = +b.fields['Amount (minor units)'] - Number(b.fields['Paid (minor units)'] || 0);
      if (near(b.title, b.day, due))
        result.push({ key: 'Bill ' + b.id + ' ' + b.day, title: b.title, day: b.day, due });
    }
  return result;
}
export function reconcile(s: State, t: Tx, key: string): State {
  const match = matches(s, t).find((m) => m.key === key);
  if (!match) throw new Error('Review this payment again. The remaining amount changed.');
  const p = s.planning ?? defaultPlanning;
  const rule = p.schedules.find((r) => 'Schedule ' + r.id + ' ' + r.day === key);
  if (rule) {
    if (match.due === t.amount) return settle(s, rule, t.day, 'skip');
    return {
      ...s,
      planning: {
        ...p,
        schedules: p.schedules.map((r) => (r === rule ? { ...r, paid: (r.paid ?? 0) + t.amount } : r)),
      },
    };
  }
  return {
    ...s,
    records: s.records.map((b) =>
      'Bill ' + b.id + ' ' + b.day !== key
        ? b
        : {
            ...b,
            updated: new Date().toISOString(),
            fields: {
              ...b.fields,
              'Paid (minor units)': String(+b.fields['Amount (minor units)'] - match.due + t.amount),
              State: match.due === t.amount ? 'Paid' : 'Unpaid',
            },
          },
    ),
  };
}
export function saveStatement(p: Planning, row: Statement): Planning {
  const current = p.statements.find((x) => x.account === row.account);
  const old = current && current.close > row.close ? row : current;
  const latest = current && current.close > row.close ? current : row;
  const history = (p.history ?? []).filter((x) => x.account !== row.account || x.close !== row.close);
  if (old && old.close !== latest.close) history.push(old);
  return { ...p, history, statements: [...p.statements.filter((c) => c.account !== row.account), latest] };
}
