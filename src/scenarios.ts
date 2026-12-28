import { addDays, cashFlow, diffDays, uid, type State, type Tx } from './domain.ts';
export function amortize(balance: number, apr: number, payment: number) {
  const rows = [];
  for (let month = 1; balance > 0 && month <= 600; month++) {
    const interest = Math.round((balance * apr) / 120000);
    const principal = Math.min(payment - interest, balance);
    if (principal <= 0) break;
    balance -= principal;
    rows.push({ month, principal, interest, balance });
  }
  return { rows, months: balance > 0 ? null : rows.length, interest: rows.reduce((n, x) => n + x.interest, 0) };
}
export function simulate(
  gross: number,
  deductions: number,
  living: number,
  payment: number,
  debt: number,
  apr: number,
  emergency: number,
  investment: number,
  goal: number,
) {
  const takeHome = gross - deductions,
    surplus = takeHome - living - investment;
  const loan = amortize(debt, apr, payment);
  let free = 0,
    savings = 0,
    emergencyMonth = emergency ? null : 0,
    goalMonth = goal ? null : 0;
  for (let i = 1; i <= 600; i++) {
    const row = loan.rows[i - 1];
    savings += surplus - (row ? row.interest + row.principal : loan.months === null ? payment : 0);
    if (i === 1) free = savings;
    if (savings >= emergency && emergencyMonth === null) emergencyMonth = i;
    if (savings >= emergency + goal && goalMonth === null) goalMonth = i;
  }
  return {
    takeHome,
    free,
    annualInvestment: 12 * investment,
    months: free < 0 ? null : loan.months,
    emergencyMonth: free < 0 ? null : emergencyMonth,
    goalMonth: free < 0 ? null : goalMonth,
  };
}
export function carryBudget(s: State, month: string) {
  const end = addDays(month + '-01', -1),
    from = end.slice(0, 7);
  if (s.budgets.some((b) => b.month === month)) throw new Error('Choose a month without a budget.');
  const rows = s.budgets.filter((b) => b.month === from);
  if (!rows.length) throw new Error('No previous month to roll over.');
  const { categories } = cashFlow(s, from + '-01', end);
  return {
    ...s,
    budgets: [
      ...s.budgets,
      ...rows.map((b) => {
        const spent = Object.entries(categories).reduce(
          (n, [k, v]) => (k.toLowerCase() === b.category.toLowerCase() ? n + v : n),
          0,
        );
        const base = b.amount - (b.carried ?? 0);
        const carried = /^sips?$/i.test(b.category) ? 0 : Math.max(0, b.amount - Math.max(0, spent));
        return { ...b, id: uid(), month, carried, amount: base + carried };
      }),
    ],
  };
}
export function patterns(rows: Tx[]) {
  const map = new Map<string, Tx[]>();
  for (const t of rows)
    if (['Expense', 'Card purchase'].includes(t.type)) {
      const key = t.title.trim().toLowerCase() + '|' + t.amount;
      const xs = map.get(key) ?? [];
      xs.push(t);
      map.set(key, xs);
    }
  return [...map.values()]
    .filter((xs) => xs.length >= 3)
    .map((xs) => xs.sort((a, b) => b.day.localeCompare(a.day)))
    .filter(([a, b, c]) => {
      const x = diffDays(b.day, a.day),
        y = diffDays(c.day, b.day);
      return Math.abs(x - y) <= 4 && [7, 14, 30, 365].some((n) => Math.abs(n - x) <= 3);
    })
    .map(([a, b]) => ({ ...a, every: diffDays(b.day, a.day) }));
}
