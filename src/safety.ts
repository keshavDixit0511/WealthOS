import { cashWindow, personal } from './commitments.ts';
import { balances, netWorth, todayKey, parseBackup, readWorkspace, type State } from './domain.ts';

export function portableData(state: State): State {
  return {
    ...state,
    transactions: state.transactions.map(({ attachment, ...row }) => row),
    records: state.records.map((row) => ({
      ...row,
      attachment: undefined,
      fields: Object.fromEntries(Object.entries(row.fields).filter(([key]) => key !== 'Local photo')),
    })),
  };
}

export function restoreData(current: State, raw: string, localRecovery = false): State {
  const next = localRecovery ? readWorkspace(raw) : portableData(parseBackup(raw));
  return {
    ...next,
    prefs: next.prefs?.widget ? { ...next.prefs, widget: false } : next.prefs,
    reminderPermission: false,
    profile: { ...next.profile, lock: current.profile.lock },
  };
}

export function hasMoney(s: State) {
  const plan = s.financePlan;
  return (
    s.planning?.schedules.length ||
    s.planning?.statements.length ||
    s.planning?.history?.length ||
    s.planning?.cancelled?.length ||
    s.planning?.bases.length ||
    s.planning?.terms.length ||
    s.transactions.length ||
    s.accounts.some((a) => a.opening) ||
    s.budgets.length ||
    s.planning?.funds?.length ||
    s.planning?.reconciled?.length ||
    s.reserve ||
    plan.salary ||
    plan.living ||
    plan.sip ||
    plan.monthlyRepayment ||
    s.businessPlan.capital ||
    s.businessPlan.lossLimit ||
    s.goals.some((g) => g.unit === 'money' && (g.target || g.current || g.monthly)) ||
    s.records.some((r) => ['bills', 'businessMoney', 'experiments'].includes(r.kind))
  );
}

export function budgetPlan(data: Pick<State, 'budgets' | 'financePlan'>, selected: string) {
  const previous = data.budgets.reduce(
    (last, row) => (row.month < selected && row.month > last ? row.month : last),
    '',
  );
  const rows = data.budgets.filter((row) => row.month === selected);
  const spending = rows.reduce((total, row) => total + row.amount, 0);
  const sipBudget = rows
    .filter((row) => /^sips?$/i.test(row.category.trim()))
    .reduce((sum, row) => sum + row.amount, 0);
  const surplus = data.financePlan.salary - spending - Math.max(0, data.financePlan.sip - sipBudget);
  return { previous, rows, spending, surplus };
}

// Estimate from posted cash only. Unrecorded commitments cannot be inferred.
export function spendable(
  state: Pick<State, 'records' | 'reserve' | 'accounts' | 'planning' | 'transactions'>,
  today: string,
  cash: number,
  window = cashWindow(state, today),
) {
  const { bills, invalid } = window;
  const reliable =
    !invalid &&
    state.accounts.some((a) => personal(a.type)) &&
    !state.accounts.some((a) => personal(a.type) && a.provisional);
  return {
    bills,
    available: reliable
      ? Math.max(0, cash - state.reserve - bills - (state.planning?.funds?.reduce((n, x) => n + x.saved, 0) ?? 0))
      : null,
  };
}

export function backupSummary(data: State) {
  const programme = data.programmes.find((p) => p.id === data.active)!;
  return {
    programme: programme.title,
    currency: data.currency,
    net: netWorth(data, todayKey(data.profile.zone)),
    accounts: data.accounts.length,
    transactions: data.transactions.length,
    tasks: data.tasks.length,
    habits: data.habits.length,
    records: data.records.length,
    scores: data.scores.length,
    revisions: data.scoreAudit.length,
    schedules: data.planning?.schedules.length ?? 0,
    statements: (data.planning?.statements.length ?? 0) + (data.planning?.history?.length ?? 0),
    sessions: data.sessions.length,
    events: data.events.length,
    routines: data.routines.length,
    attachments:
      data.transactions.filter((t) => t.attachment).length +
      data.records.filter((r) => r.fields['Local photo']).length +
      data.records.filter((r) => r.attachment).length,
  };
}
export function verifiedBackup(data: State, limit = 20_000_000, includeFiles = false) {
  const portable = includeFiles ? data : portableData(data);
  const raw = JSON.stringify(portable);
  if (new TextEncoder().encode(raw).length > limit)
    throw new Error('Data exceeds ' + limit / 1e6 + ' MB. Your local data is unchanged.');
  const parsed = parseBackup(raw, limit);
  if (
    JSON.stringify(backupSummary(parsed)) !== JSON.stringify(backupSummary(portable)) ||
    JSON.stringify(balances(parsed)) !== JSON.stringify(balances(portable))
  ) {
    throw new Error('Backup verification failed. Check account balances and records.');
  }
  return raw;
}

export function names(s: State) {
  return new Set(
    [
      ...s.transactions.map((t) => t.attachment),
      ...s.records.flatMap((r) => [r.attachment, r.fields['Local photo']]),
    ].filter((x): x is string => !!x),
  );
}
