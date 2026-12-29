import {
  balances,
  defaultPlanning,
  diffDays,
  expenseParts,
  txSchema,
  uid,
  validateTransaction,
  type Account,
  type State,
  type Schedule,
} from './domain.ts';
import { nextDue } from './commitments.ts';

// Advance only the occurrence that was shown to the user. Both writes are
// part of one store commit. A second tap sees a different cursor.
export function settle(
  state: State,
  expected: Schedule,
  today: string,
  action: 'post' | 'skip',
  actual = expected.amount - (expected.paid ?? 0),
  postedDay = today,
) {
  const planning = state.planning ?? defaultPlanning;
  const rule = planning.schedules.find((r) => r.id === expected.id);
  if (!rule || rule.day !== expected.day || JSON.stringify(rule) !== JSON.stringify(expected))
    throw new Error('This occurrence changed. Reopen the schedule.');
  const day = nextDue(rule);
  const schedules = planning.schedules.flatMap((r) =>
    r.id !== rule.id ? [r] : rule.end && day > rule.end ? [] : [{ ...rule, day, paid: undefined }],
  );
  if (action === 'post' && actual < rule.amount - (rule.paid ?? 0) && ['Expense', 'Subscription'].includes(rule.type)) {
    schedules.splice(
      0,
      schedules.length,
      ...planning.schedules.map((r) => (r === rule ? { ...r, paid: (rule.paid ?? 0) + actual } : r)),
    );
  }
  const next = { ...state, planning: { ...planning, schedules } };
  if (action === 'skip') return next;
  if (postedDay > today) throw new Error('Confirm a payment only after it happens.');
  const type = rule.type === 'Salary' ? 'Income' : rule.type === 'Subscription' ? 'Expense' : rule.type;
  const tx = txSchema.parse({
    id: uid(),
    type,
    amount: actual,
    day: postedDay,
    title: rule.title,
    category: rule.category,
    from: type === 'Income' ? '' : rule.account,
    to: type === 'Income' ? rule.account : rule.destination,
    essential: rule.essential,
    recurring: true,
    notes: 'Scheduled for ' + rule.day,
    payment: '',
    subcategory: '',
    source: '',
  });
  validateTransaction(next, tx);
  const transactions = [...state.transactions, tx];
  if (type === 'Debt repayment' && balances({ ...state, transactions }, today)[rule.destination] === 0) {
    next.planning.schedules = next.planning.schedules.filter((r) => r.id !== rule.id);
  }
  tx.match={kind:'Schedule',prior:rule,after:next.planning.schedules.find(r=>r.id===rule.id),amount:tx.amount}
  return { ...next, transactions };
}

export function alerts(data: Pick<State, 'budgets' | 'planning' | 'transactions'>, month: string, through: string, categories?: Record<string,number>) {
  const threshold = data.planning?.alert ?? 80;
  const totals = new Map<string, number>();
  if (categories) for (const [name, amount] of Object.entries(categories)) {
    const key = name.trim().toLowerCase();
    totals.set(key, (totals.get(key) ?? 0) + amount);
  }
  const prev = new Map<string, number>();
  const start = new Date(month + '-01T00:00:00Z');
  start.setUTCDate(0);
  const previous = start.toISOString().slice(0, 7);
  const until = through.slice(0, 7) === month ? through.slice(-2) : '31';
  for (const t of data.transactions) {
    if (t.day > through) continue;
    const target = !categories && t.day.startsWith(month)
      ? totals
      : t.day.startsWith(previous) && t.day.slice(-2) <= until
        ? prev
        : null;
    if (target) for(const part of expenseParts(t)){const key=part.category.trim().toLowerCase();target.set(key,(target.get(key)??0)+part.amount)}
  }
  const budgets = data.budgets
    .filter((b) => b.month === month)
    .map((row) => {
      const spent = totals.get(row.category.toLowerCase()) ?? 0;
      return { ...row, spent, warning: spent > 0 && spent * 100 >= row.amount * threshold };
    });
  const trends = Array.from(totals, ([category, amount]) => ({
    category,
    amount,
    delta: amount - (prev.get(category) ?? 0),
  })).sort((a, b) => b.amount - a.amount);
  return { threshold, budgets, trends, previous };
}

type Debt = { name: string; balance: number; apr: number; minimum: number };
export function payoff(debts: Debt[], budget: number, method: 'Avalanche' | 'Snowball') {
  const rows = debts.filter((d) => d.balance > 0).map((d) => ({ ...d }));
  const order: string[] = [];
  let interest = 0;
  for (let month = 1; month <= 600 && rows.length; month++) {
    rows.sort((a, b) =>
      method === 'Avalanche' ? b.apr - a.apr || a.balance - b.balance : a.balance - b.balance || b.apr - a.apr,
    );
    let remaining = budget;
    for (const r of rows) {
      // APR is in basis points. Round each month's interest to one minor unit.
      const charge = Math.round((r.balance * r.apr) / 120000);
      if (!Number.isSafeInteger(interest + charge) || !Number.isSafeInteger(r.balance + charge))
        return { error: 'Balance exceeds the simulation range.' };
      interest += charge;
      r.balance += charge;
      const payment = Math.min(r.balance, r.minimum);
      remaining -= payment;
      r.balance -= payment;
    }
    if (remaining < 0) return { error: 'Monthly budget is below the combined minimums.' };
    for (const r of rows) {
      const extra = Math.min(remaining, r.balance);
      remaining -= extra;
      r.balance -= extra;
      if (!r.balance) order.push(r.name);
    }
    for (let i = rows.length - 1; i >= 0; i--) if (!rows[i].balance) rows.splice(i, 1);
    if (!rows.length) return { months: month, interest, order };
  }
  return { error: 'No payoff within 50 years. Increase the monthly amount or check the rates.' };
}

// Only contributions and a single terminal valuation are supported. Discounted
// cost at the valuation date is monotone, so bisection has a unique solution.
export function annualReturn(flows: { day: string; amount: number }[], today: string, value: number) {
  const terms = flows.filter((f) => f.amount > 0).map((f) => ({ years: diffDays(f.day, today) / 365, cost: f.amount }));
  if (value <= 0 || terms.some((t) => t.years < 0) || !terms.some((t) => t.years > 0)) return null;
  const difference = (rate: number) => terms.reduce((sum, t) => sum + t.cost * Math.pow(1 + rate, t.years), 0) - value;
  let low = -0.999999999,
    high = 1;
  while (high < 1e6 && difference(high) < 0) high *= 2;
  if (difference(low) > 0 || difference(high) < 0) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (low + high) / 2;
    if (difference(mid) > 0) high = mid;
    else low = mid;
  }
  return (low + high) / 2;
}

export function performance(
  data: Pick<State, 'planning' | 'transactions' | 'accounts'>,
  account: Account,
  today: string,
) {
  const base = data.planning?.bases.find((b) => b.account === account.id);
  const flows = data.transactions.filter(
    (t) => t.type === 'Investment contribution' && t.to === account.id && t.day <= today,
  );
  const value = balances(data, today)[account.id];
  const invested = flows.reduce((sum, t) => sum + t.amount, base?.cost ?? account.opening);
  const known = !!base || account.opening === 0;
  const dated = base ? [{ day: base.day, amount: base.cost }, ...flows] : flows;
  return { value, invested, gain: value - invested, known, rate: known ? annualReturn(dated, today, value) : null };
}
export function revalue(state: State, id: string, value: number, today: string) {
  const account = state.accounts.find((a) => a.id === id);
  if (!account || value < 0 || !Number.isSafeInteger(value)) throw new Error('Enter a valid market value.');
  const delta = value - balances(state, today)[id];
  if (!delta) throw new Error('This is already the recorded value.');
  const tx = txSchema.parse({
    id: uid(),
    day: today,
    type: delta > 0 ? 'Value gain' : 'Value loss',
    amount: Math.abs(delta),
    from: delta < 0 ? id : '',
    to: delta > 0 ? id : '',
    title: 'Market valuation',
    category: 'Investments',
    subcategory: '',
    notes: '',
    payment: '',
    essential: false,
    recurring: false,
    source: '',
  });
  validateTransaction(state, tx);
  return { ...state, transactions: [...state.transactions, tx] };
}

// Use only exact normalized merchant names from local purchases. Never
// change the entered category unless the user accepts the suggestion.
const merchantIndex = new WeakMap<State['transactions'], (title: string) => string | undefined>();
export function merchantCategories(rows: State['transactions']) {
  const cached = merchantIndex.get(rows);
  if (cached) return cached;
  const result = new Map<string, { day: string; category: string }>();
  for (const t of rows) {
    if (!['Card purchase', 'Expense'].includes(t.type)) continue;
    const key = t.title.trim().toLowerCase();
    const previous = result.get(key);
    if (!previous || t.day >= previous.day) result.set(key, { day: t.day, category: t.category });
  }
  const lookup = (title: string) => result.get(title.trim().toLowerCase())?.category;
  if (Object.isFrozen(rows)) merchantIndex.set(rows, lookup);
  return lookup;
}
