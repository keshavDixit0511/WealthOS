import { localClock, todayKey, timeSchema, amountMinor, txSchema, uid, validateTransaction, type Currency, type State } from '../domain.ts';
import { hasMoney } from '../safety.ts';
import { entries, log, type Entry } from './plans.ts';

export function spend(s: State, day: string, amount: string, currency: Currency, account: string, category: string) {
  if (currency !== s.currency && hasMoney(s)) throw Error('Keep the currency used by your financial records.');
  const from = account || uid();
  const accounts = account
    ? s.accounts
    : [...s.accounts, { id: from, name: 'Cash', type: 'Cash' as const, opening: 0, provisional: false, notes: '' }];
  const tx = txSchema.parse({
    id: uid(),
    type: accounts.find((x) => x.id === from)?.type === 'Credit card' ? 'Card purchase' : 'Expense',
    amount: amountMinor(amount, currency),
    day,
    time: day === todayKey(s.profile.zone) ? localClock(s.profile.zone) : undefined,
    from,
    to: '',
    title: category.trim() || 'Expense',
    category: category.trim() || 'Miscellaneous',
    subcategory: '',
    essential: true,
    recurring: false,
    notes: '',
    payment: '',
    source: 'Today',
  });
  const next = { ...s, currency, accounts };
  validateTransaction(next, tx);
  return { ...next, transactions: [...s.transactions, tx] };
}

export function activity(s: State, day: string, time: string, title: string, minutes: string, note: string, link?: Entry) {
  if (time && !timeSchema.safeParse(time).success) throw Error('Choose a valid time.');
  if (minutes && (!Number.isInteger(+minutes) || +minutes < 1 || +minutes > 1440)) throw Error('Enter 1 to 1440 minutes.');
  if (link && link.day !== day) throw Error('Check the activity date.');
  if (link?.a.mode === 'Time' && !minutes) throw Error('Enter minutes to add to this action.');
  const record = {
    id: uid(),
    day,
    programme: s.active,
    title,
    kind: 'dailyActivity',
    updated: new Date().toISOString(),
    fields: { Time: time, Minutes: minutes, Notes: note, Action: link?.a.id ?? '' },
  };
  const next = { ...s, records: [record, ...s.records] };
  if (!link) return next;
  const { a } = link;
  const value = a.mode === 'Tick it off' ? 1 : Math.max(a.logs[day] ?? 0, 0) + (a.mode === 'Time' ? +minutes : 1);
  return log(next, link, value);
}

// The linked minutes belong to the original day, even when the activity is renamed.
export function adjustLink(s: State, item: State['records'][number], next?: State['records'][number]) {
  if (item.kind === 'study' && !item.plan && s.sessions.some(x => x.record === item.id)) {
    if (next && (!Number.isInteger(+next.fields.Minutes) || +next.fields.Minutes < 1)) throw Error('Enter whole minutes.');
    s = { ...s, sessions: next ? s.sessions.map(x => x.record === item.id ?
      { ...x, title: next.title, minutes: +next.fields.Minutes, day: next.day } : x) : s.sessions.filter(x => x.record !== item.id) };
  }
  if (!['dailyActivity', 'study'].includes(item.kind) || !item.fields.Action) return s;
  if (next && next.day !== item.day) throw Error('Remove the linked activity and log it on the new date.');
  const row = entries(s.daily?.plans ?? [], item.day).find((x) => x.a.id === item.fields.Action);
  if (!row || !(row.a.logs[item.day] > 0)) return s;
  if (row.a.mode === 'Time' && next && (!Number.isInteger(+next.fields.Minutes) || !+next.fields.Minutes))
    throw Error('Enter the minutes for the linked action.');
  const change = row.a.mode === 'Time' ? Number(next?.fields.Minutes ?? 0) - Number(item.fields.Minutes) : next ? 0 : -1;
  return change ? log(s, row, Math.max(0, row.a.logs[item.day] + change)) : s;
}
