import { parseBackup, readWorkspace, type State } from './domain.ts';

export function portableData(state: State): State {
  return { ...state, transactions: state.transactions.map(({ attachment, ...row }) => row),
    records: state.records.map(row => ({ ...row, fields: Object.fromEntries(Object.entries(row.fields).filter(([key]) => key !== 'Local photo')) })) };
}

export function restoreData(current: State, raw: string, localRecovery = false): State {
  const next = localRecovery ? readWorkspace(raw) : portableData(parseBackup(raw));
  return { ...next, reminderPermission: false, profile: { ...next.profile, lock: current.profile.lock } };
}

export function hasMoney(s: State) {
  const plan = s.financePlan;
  return s.transactions.length || s.accounts.some(a => a.opening) || s.budgets.length || s.reserve ||
    plan.salary || plan.living || plan.sip || plan.monthlyRepayment || s.businessPlan.capital || s.businessPlan.lossLimit ||
    s.goals.some(g => g.unit === 'money' && (g.target || g.current || g.monthly)) ||
    s.records.some(r => ['bills', 'businessMoney', 'experiments'].includes(r.kind));
}

export function budgetPlan(data: Pick<State,'budgets'|'financePlan'>, selected: string) {
  const previous = data.budgets.reduce((last, row) => row.month < selected && row.month > last ? row.month : last, '');
  const rows = data.budgets.filter(row => row.month === selected);
  const spending = rows.reduce((total, row) => total + row.amount, 0);
  const sipBudget = rows.filter(row => /^sips?$/i.test(row.category.trim())).reduce((sum, row) => sum + row.amount, 0);
  const surplus = data.financePlan.salary - spending - Math.max(0, data.financePlan.sip - sipBudget);
  return { previous, rows, spending, surplus };
}

// Estimate from posted cash only. Unrecorded commitments cannot be inferred.
export function spendable(state: Pick<State,'records'|'reserve'|'accounts'>, today: string, cash: number) {
  const unpaid = state.records.filter(row => row.kind === 'bills' && row.fields.State !== 'Paid' &&
    row.day.slice(0,7) <= today.slice(0,7));
  const bills = unpaid.reduce((sum,row) => sum + Number(row.fields['Amount (minor units)']),0);
  const reliable = unpaid.every(row => /^\d+$/.test(row.fields['Amount (minor units)'])) &&
    state.accounts.some(a=>['Bank','Cash','Savings'].includes(a.type)) &&
    !state.accounts.some(a=>['Bank','Cash','Savings','Emergency fund'].includes(a.type) && a.provisional);
  return { bills, available: reliable ? Math.max(0,cash-state.reserve-bills) : null };
}
