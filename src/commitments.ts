import type { State, Statement, Schedule, Tx } from './domain.ts';
import { addDays, diffDays } from './dates.ts';

export type CashData = Pick<State, 'transactions' | 'accounts' | 'records' | 'planning'>;
export const personal = (type: string) => ['Bank', 'Cash', 'Savings'].includes(type);
export type CashEvent = {
  day: string;
  title: string;
  amount: number;
  essential: boolean;
  kind: 'Schedule' | 'Statement' | 'Bill' | 'Ledger';
  id: string;
};
export function nextDue(rule: Schedule) {
  if (rule.repeat === 'Weekly' || rule.repeat === 'Fortnightly')
    return addDays(rule.day, rule.repeat === 'Weekly' ? 7 : 14);
  const start = rule.day.slice(0, 7) + '-01';
  const month =
    rule.repeat === 'Monthly'
      ? addDays(start, 32).slice(0, 7)
      : String(Number(start.slice(0, 4)) + 1) + start.slice(4, 7);
  const last = addDays(addDays(month + '-01', 32).slice(0, 7) + '-01', -1);
  return month + '-' + String(Math.min(rule.anchor, Number(last.slice(-2)))).padStart(2, '0');
}

export function cardDue(statement: Statement, transactions: Tx[], through: string) {
  const paid = transactions.reduce(
    (sum, t) =>
      sum +
      (t.type === 'Card repayment' && t.to === statement.account && t.day > statement.close && t.day <= through
        ? t.amount
        : 0),
    0,
  );
  return { balance: Math.max(0, statement.balance - paid), minimum: Math.max(0, statement.minimum - paid), paid };
}

export function cashEvents(data: CashData, today: string, end: string) {
  const events: CashEvent[] = [];
  let invalid = false;
  const accounts = new Map(data.accounts.map((a) => [a.id, a]));
  for (const r of data.records) {
    if (r.kind !== 'bills' || r.fields.State === 'Paid' || r.day > end) continue;
    const raw = r.fields['Amount (minor units)'];
    const paid = Number(r.fields['Paid (minor units)'] || 0);
    const amount = Number(raw) - paid;
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(amount) || amount < 0 || paid < 0) {
      invalid = true;
      continue;
    }
    events.push({
      kind: 'Bill',
      day: r.day,
      title: r.title,
      id: r.id,
      amount: -amount,
      essential: r.fields.Essential !== 'No',
    });
  }
  const loans = new Map(
    data.accounts.filter((a) => a.type === 'Loan' || a.type === 'Other liability').map((a) => [a.id, -a.opening]),
  );
  for (const t of data.transactions) {
    if (t.day > end) continue;
    if (t.type === 'Debt repayment') loans.set(t.to, (loans.get(t.to) ?? 0) - t.amount);
    if (t.type === 'Loan interest' && loans.has(t.from) && t.day <= today)
      loans.set(t.from, loans.get(t.from)! + t.amount);
  }
  const targets = new Map<string, string>();
  for (const rule of data.planning?.schedules ?? []) {
    if (rule.type === 'Debt repayment') targets.set(rule.id, rule.destination);
    let day = rule.day;
    const income = rule.type === 'Salary' || rule.type === 'Income';
    // Bound work even for a malformed or abandoned decades-old schedule.
    if (diffDays(day, today) > 3660) {
      invalid = true;
      continue;
    }
    while (day <= end && (!rule.end || day <= rule.end)) {
      events.push({
        kind: 'Schedule',
        day,
        title: rule.title,
        id: rule.id,
        amount: (income ? 1 : -1) * (rule.amount - (day === rule.day ? (rule.paid ?? 0) : 0)),
        essential: rule.essential,
      });
      day = nextDue({ ...rule, day });
    }
  }
  const covered = new Map<string, number>();
  for (const card of data.planning?.statements ?? []) {
    if (card.due > end) continue;
    const due = cardDue(card, data.transactions, card.due > today ? card.due : today);
    // Keep the due-date warning for late payments, but only count the
    // same funds once when the future ledger payment is reached.
    if (due.balance) covered.set(card.account, due.balance);
    if (due.balance)
      events.push({
        kind: 'Statement',
        title: accounts.get(card.account)!.name,
        day: card.due,
        id: card.account,
        amount: -due.balance,
        essential: true,
      });
  }
  const liquid = (id: string) => personal(accounts.get(id)?.type ?? '');
  for (const t of data.transactions) {
    if (t.day <= today || t.day > end) continue;
    const delta = Number(liquid(t.to)) - Number(liquid(t.from));
    if (delta)
      events.push({ kind: 'Ledger', day: t.day, id: t.id, title: t.title, amount: delta * t.amount, essential: true });
  }
  events.sort((a, b) => a.day.localeCompare(b.day) || a.amount - b.amount);
  const repayments = new Map(
    data.transactions.filter((t) => t.type === 'Card repayment' && t.day > today).map((t) => [t.id, t.to]),
  );
  const dues = new Map(data.planning?.statements.map((c) => [c.account, c.due]));
  for (const e of events) {
    const card = e.kind === 'Ledger' && repayments.get(e.id);
    if (!card || e.day <= (dues.get(card) ?? '')) continue;
    const left = covered.get(card) ?? 0;
    const overlap = Math.min(left, -e.amount);
    e.amount += overlap;
    covered.set(card, left - overlap);
  }
  // Never forecast principal twice or continue deducting after payoff.
  for (const event of events) {
    const target = event.kind === 'Schedule' && targets.get(event.id);
    if (!target) continue;
    const debt = Math.max(0, loans.get(target) ?? 0);
    event.amount = -Math.min(debt, -event.amount);
    loans.set(target, debt + event.amount);
  }
  return { invalid, events: events.filter((e) => e.amount !== 0) };
}

// Do not assume any unconfirmed income has arrived, including overdue salary.
export function cashWindow(data: CashData, today: string) {
  let payday = '';
  for (const r of data.planning?.schedules ?? []) {
    if (r.type !== 'Salary' || diffDays(r.day, today) > 3660) continue;
    let day = r.day;
    while (day <= today) day = nextDue({ ...r, day });
    if ((!r.end || day <= r.end) && (!payday || day < payday)) payday = day;
  }
  // A remote start date cannot drive an unbounded expansion of every schedule.
  const beyond = payday && diffDays(today, payday) > 366;
  const end = (!beyond && payday) || addDays(addDays(today.slice(0, 7) + '-01', 32).slice(0, 7) + '-01', -1);
  const { events, invalid } = cashEvents(data, today, end);
  let bills = 0,
    essential = 0;
  for (const e of events)
    if (e.amount < 0) {
      bills -= e.amount;
      if (e.essential) essential -= e.amount;
    }
  return {
    end,
    payday: beyond ? '' : payday,
    bills,
    essential,
    invalid: invalid || !!beyond || !Number.isSafeInteger(bills),
  };
}

export function projectCash(data: CashData, today: string, cash: number, reserve: number) {
  const { events, invalid } = cashEvents(data, today, addDays(today, 90));
  const changes = new Map<string, number>();
  for (const e of events) {
    if (e.amount > 0 && e.day < today) continue;
    const day = e.day < today ? today : e.day;
    changes.set(day, (changes.get(day) ?? 0) + e.amount);
  }
  const protectedCash=reserve+(data.planning?.funds?.reduce((n,x)=>n+x.saved,0)??0)
  let balance = cash;
  const days = Array.from({ length: 91 }, (_, i) => {
    const day = addDays(today, i);
    balance += changes.get(day) ?? 0;
    return { day, balance };
  });
  return {
    events,
    days,
    invalid: invalid || days.some((d) => !Number.isSafeInteger(d.balance)),
    breach: days.find((d) => d.balance < protectedCash),
  };
}
