import {
  amountMinor,
  businessSchema,
  recordSchema,
  uid,
  type BusinessProfile,
  type Currency,
  type RecordItem,
  type State,
} from '../domain.ts';

export type Kind = 'Revenue' | 'Expense';
const matches: [RegExp, BusinessProfile['icon'], BusinessProfile['tone']][] = [
  [/bak(e|ing)|cake|pastry|dessert/i, 'cake', 'amber'],
  [/photo|camera|video|frame|film/i, 'camera', 'info'],
  [/design|paint|art\b|craft/i, 'brush', 'purple'],
  [/tutor|school|learn|teach|book/i, 'book', 'info'],
  [/kitchen|food|meal|cafe|restaurant/i, 'food', 'amber'],
  [/software|web|code|digital/i, 'code', 'teal'],
  [/florist|flower|plant|garden/i, 'flower', 'gold'],
  [/consult|legal|accounting/i, 'briefcase', 'purple'],
];
export function identity(title: string, about: string, others: BusinessProfile[] = []) {
  const match = matches.find(([re]) => re.test(title)) ?? matches.find(([re]) => re.test(about));
  const icon = match?.[1] ?? 'store';
  const used = new Set(others.filter((p) => p.icon === icon).map((p) => p.tone));
  const tones: BusinessProfile['tone'][] = [match?.[2] ?? 'gold', 'info', 'amber', 'purple', 'teal', 'gold'];
  return { icon, tone: tones.find((t) => !used.has(t)) ?? tones[others.length % tones.length] };
}

export function profiles(list: BusinessProfile[], rows: RecordItem[], active: string) {
  const group = list.filter((b) => b.programme === active);
  // Unassigned ledger entries stay together until explicitly named.
  if (rows.some((r) => r.programme === active && r.kind === 'businessMoney' && !r.business))
    group.push({
      id: '',
      programme: active,
      title: 'Earlier records',
      about: 'Name this business to keep tracking these entries.',
      earning: false,
      icon: 'store',
      tone: 'teal',
    });
  return group;
}
export function profileFor(
  list: BusinessProfile[],
  programme: string,
  title: string,
  about: string,
  earning: boolean,
  old?: BusinessProfile
) {
  if (!title.trim()) throw Error('Enter your business name.');
  return businessSchema.parse({
    ...(old?.id
      ? old
      : identity(
          title,
          about,
          list.filter((p) => p.programme === programme)
        )),
    id: old?.id || uid(),
    programme,
    title,
    about,
    earning,
  });
}
export function saveProfile(s: State, profile: BusinessProfile, old?: BusinessProfile): State {
  const list = s.businesses ?? [];
  if (
    s.active !== profile.programme ||
    (old && old.programme !== s.active) ||
    (old?.id && JSON.stringify(list.find((p) => p.id === old.id)) !== JSON.stringify(old))
  )
    throw Error('Reopen this business to edit it.');
  const businesses = old?.id ? list.map((p) => (p.id === old.id ? profile : p)) : [...list, profile];
  const records =
    old?.id === ''
      ? s.records.map((r) =>
          r.programme === s.active && r.kind === 'businessMoney' && !r.business ? { ...r, business: profile.id } : r
        )
      : s.records;
  return { ...s, businesses, records };
}

export function shift(month: string, delta: number) {
  const date = new Date(month + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + delta);
  if (date.getUTCFullYear() < 0 || date.getUTCFullYear() > 9999) return month;
  return date.toISOString().slice(0, 7);
}
export function totals(income = 0, expenses = 0) {
  return { income, expenses, profit: income - expenses };
}
export type Totals = ReturnType<typeof totals>;
export function books(people: BusinessProfile[], records: RecordItem[], month: string, currency: Currency) {
  const months = Array.from({ length: 6 }, (_, i) => shift(month, i - 5));
  const byId = new Map<string, Book>(
    people.map((profile) => [
      profile.id,
      {
        profile,
        values: totals(),
        bars: months.map(() => 0),
        rows: [],
        hasActivity: false,
        hasIncome: false,
      },
    ])
  );
  const all = totals();
  for (const row of records) {
    if (row.kind !== 'businessMoney') continue;
    const book = byId.get(row.business ?? '');
    if (!book || row.programme !== book.profile.programme) continue;
    const income = row.fields.Type === 'Revenue' && row.fields.Verification === 'Verified';
    if (!income && row.fields.Type !== 'Expense') continue;
    const amount = amountMinor(row.fields.Amount || '0', currency);
    const index = months.lastIndexOf(row.day.slice(0, 7));
    book.hasActivity = true;
    if (income && amount > 0) {
      book.hasIncome = true;
      if (index >= 0) book.bars[index] += amount;
    }
    if (index !== 5) continue;
    book.rows.push(row);
    for (const values of [book.values, all]) {
      values[income ? 'income' : 'expenses'] += amount;
      values.profit = values.income - values.expenses;
    }
  }
  for (const b of byId.values())
    b.rows.sort((a, b) => b.day.localeCompare(a.day) || b.updated.localeCompare(a.updated));
  return { months, byId, all };
}
export type Book = {
  profile: BusinessProfile;
  values: Totals;
  bars: number[];
  rows: RecordItem[];
  hasActivity: boolean;
  hasIncome: boolean;
};

export function makeEntry(
  b: BusinessProfile,
  kind: Kind,
  raw: string,
  day: string,
  note: string,
  currency: Currency,
  existing?: RecordItem
) {
  const amount = amountMinor(raw, currency);
  if (amount <= 0) throw Error('Enter an amount above zero.');
  const fields = {
    ...existing?.fields,
    Amount: raw,
    Type: kind,
    Verification: existing?.fields.Verification || 'Verified',
    Notes: note.trim(),
  };
  const title =
    existing &&
    existing.title !== existing.fields.Notes?.slice(0, 120) &&
    !['Income', 'Expense'].includes(existing.title)
      ? existing.title
      : fields.Notes.slice(0, 120) || (kind === 'Revenue' ? 'Income' : 'Expense');
  return recordSchema.parse({
    ...existing,
    business: b.id || undefined,
    id: existing?.id ?? uid(),
    programme: b.programme,
    kind: 'businessMoney',
    title,
    fields,
    day,
    updated: new Date().toISOString(),
  });
}
export function changeEntry(s: State, before?: RecordItem, after?: RecordItem): State {
  const id = before?.id ?? after?.id;
  const row = s.records.find((r) => r.id === id);
  if (
    JSON.stringify(row) !== JSON.stringify(before) ||
    (before ?? after)?.programme !== s.active ||
    (after && (after.programme !== s.active || after.id !== id || after.kind !== 'businessMoney')) ||
    (before && (before.kind !== 'businessMoney' || (after && before.business !== after.business)))
  )
    throw Error('This entry changed. Reopen it and try again.');
  return {
    ...s,
    records:
      !before && after
        ? [after, ...s.records]
        : after
          ? s.records.map((r) => (r.id === id ? after : r))
          : s.records.filter((r) => r.id !== id),
  };
}
