import { lazy, useMemo, useState } from 'react';
import { View } from 'react-native';
import { AttachmentEditor } from './attachment-editor';
import {
  accountOptions,
  accountSchema,
  accountTypes,
  amountMinor,
  currencies,
  expenseCategories,
  formatMoney,
  liabilityTypes,
  localClock,
  todayKey,
  transactionTypes,
  txSchema,
  uid,
  unitScale,
  validDay,
  validateTransaction,
  type Account,
  type Tx,
} from './domain';
import { AmountField, CategoryField, Selection } from './finance-fields';
import { merchantCategories } from './money';
import { unlink } from './reconcile';
import { hasMoney } from './safety';
import { PickerField } from './pickers';
import { useStore } from './store';
import { Button, Field, Segments, Sheet, Txt, useTheme } from './ui';
import { Switcher, useSubmit } from './daily/shared';
import { useDialog } from './forms';
import { usePlannerFeedback } from './planner';

const PaymentTools = lazy(() => import('./financial-tools').then((m) => ({ default: m.PaymentTools })));
const common = ['Expense', 'Income', 'Transfer'] as const;
const accountsFor = (s: Account[], types: string[], exclude = '') =>
  s.filter((a) => types.includes(a.type) && a.id !== exclude);
const fallback = 'New cash account';

export function AccountEditor({
  accountId,
  types = accountTypes,
  initialCurrency,
  created,
}: {
  accountId?: string;
  types?: readonly string[];
  initialCurrency?: (typeof currencies)[number];
  created?: (id: string) => void;
}) {
  const s = useStore((x) => x.data);
  const existing = s.accounts.find((a) => a.id === accountId);
  const [name, rename] = useState(existing?.name ?? '');
  const [type, pick] = useState<string>(existing?.type ?? types[0]);
  const debt = liabilityTypes.includes(type);
  const [opening, amount] = useState(
    existing ? String((debt ? -existing.opening : existing.opening) / unitScale(s.currency)) : ''
  );
  const [provisional, estimate] = useState(existing?.provisional ?? false);
  const [notes, note] = useState(existing?.notes ?? '');
  const [confirm, ask] = useState(false);
  const { submit, error } = useSubmit();
  const { close } = useDialog();
  const [id] = useState(() => existing?.id ?? uid());
  const [currency, change] = useState(initialCurrency ?? s.currency);
  return (
    <View style={{ gap: 12 }}>
      {types.length > 1 && <Selection label="Account type" icon="wallet-outline" options={types} value={type} select={pick} />}
      <Field label="Account name" maxLength={120} value={name} onChangeText={rename} placeholder={'My ' + type.toLowerCase()} />
      {!initialCurrency && !hasMoney(s) && (
        <Selection label="Currency" value={currency} options={currencies} select={(v) => change(v as typeof currency)} />
      )}
      <AmountField
        label={debt ? 'Amount owed' : 'Opening balance'}
        signed={!debt}
        currency={currency}
        value={opening}
        onChangeText={amount}
      />
      <Txt variant="small">
        {debt ? 'Enter what you owe as a positive amount.' : 'Use the balance before your first recorded transaction.'} Leave
        blank for zero.
      </Txt>
      <Switcher
        options={['Confirmed', 'Estimate'] as const}
        value={provisional ? 'Estimate' : 'Confirmed'}
        select={(v) => estimate(v === 'Estimate')}
      />
      {provisional && <Txt variant="small">Estimated balances can hide your safe-to-spend amount until confirmed.</Txt>}
      <Field label="Notes (optional)" value={notes} onChangeText={note} />
      {error}
      <Button
        label={existing ? 'Save changes' : 'Save account'}
        onPress={() =>
          submit(
            () =>
              useStore.getState().save((state) => {
                const n = amountMinor(opening || '0', currency);
                if (!name.trim()) throw Error('Give the account a name.');
                if (debt && n < 0) throw Error('Enter the amount owed without a minus sign.');
                if (currency !== state.currency && hasMoney(state)) throw Error('Keep the currency used by your records.');
                const row = accountSchema.parse({ id, name, type, opening: debt ? -n : n, provisional, notes });
                return {
                  ...state,
                  currency,
                  accounts: existing ? state.accounts.map((x) => (x.id === id ? row : x)) : [row, ...state.accounts],
                };
              }),
            () => (created ? created(id) : close())
          )
        }
      />
      {existing && (
        <Button
          mode="danger"
          label={confirm ? 'Confirm deletion' : 'Delete record'}
          onPress={() =>
            confirm
              ? submit(() =>
                  useStore.getState().save((state) => {
                    if (state.transactions.some((t) => t.from === id || t.to === id))
                      throw Error('Move transactions to another account before deleting this one.');
                    return { ...state, accounts: state.accounts.filter((x) => x.id !== id) };
                  })
                )
              : ask(true)
          }
        />
      )}
    </View>
  );
}

export function TransactionEditor({
  initialType,
  existing: t,
  target,
}: {
  initialType?: Tx['type'];
  existing?: Tx;
  target?: string;
}) {
  const s = useStore((x) => x.data);
  const { c } = useTheme();
  const { error, submit, fail } = useSubmit();
  const { announce } = usePlannerFeedback();
  const { close } = useDialog();
  const [kind, type] = useState(t?.type ?? initialType ?? 'Expense');
  const [amount, setAmount] = useState(t ? String(t.amount / unitScale(s.currency)) : '');
  const [title, describe] = useState(t?.title ?? '');
  const [day, date] = useState(t?.day ?? todayKey(s.profile.zone));
  const [category, categorize] = useState(t?.category);
  const [details, expand] = useState(false);
  const [from, pay] = useState(t?.from ?? '');
  const [to, receive] = useState(t?.to ?? target ?? '');
  const [creating, create] = useState<'from' | 'to'>();
  const [payment, method] = useState(t?.payment ?? '');
  const [subcategory, sub] = useState(t?.subcategory ?? '');
  const [notes, note] = useState(t?.notes ?? '');
  const [essential, protect] = useState(t?.essential ?? true);
  const [recurring, repeat] = useState(t?.recurring ?? false);
  const [override, allow] = useState(false);
  const [remove, confirm] = useState(false);
  const [other, more] = useState(false);
  const [preferred, change] = useState(s.currency);
  const fixedCurrency = useMemo(() => !!hasMoney(s), [s]);
  const currency = fixedCurrency ? s.currency : preferred;
  const options = accountOptions(kind, !!t?.refundOf);
  const expense = kind === 'Expense' || kind === 'Card purchase';
  const suggestion = useMemo(
    () => (expense && !t ? merchantCategories(s.transactions) : undefined),
    [s.transactions, expense, t]
  );
  const suggested =
    expense && !t
      ? (s.planning?.rules?.find((r) => r.merchant === title.trim().toLowerCase())?.category ?? suggestion?.(title))
      : undefined;
  const categories = useMemo(
    () => [
      ...new Set(
        kind === 'Income'
          ? ['Salary', 'Freelance', 'Interest', 'Gift', 'Bonus', 'Other income']
          : expense
            ? [
                ...s.budgets.filter((b) => b.month === day.slice(0, 7)).map((b) => b.category),
                'Food',
                'Travel',
                'Shopping',
                ...expenseCategories,
              ]
            : [kind]
      ),
    ],
    [s.budgets, day, kind, expense]
  );
  const selected = category ?? suggested ?? '';
  const sources = accountsFor(s.accounts, options.from);
  const source = sources.find((a) => a.id === from) ?? sources[0];
  const targets = accountsFor(s.accounts, options.to, source?.id);
  const destination = targets.find((a) => a.id === to) ?? targets[0];
  const cash = !s.accounts.length && (kind === 'Expense' || kind === 'Income');
  function selectKind(k: Tx['type']) {
    if (kind !== k) {
      type(k);
      categorize(undefined);
      allow(false);
      fail('');
    }
    more(false);
  }
  function account(side: 'from' | 'to') {
    const out = side === 'from',
      rows = out ? sources : targets,
      current = out ? source : destination;
    if (!options[side].length) return null;
    const label = out ? 'From account' : 'To account';
    if (!out && options.from.length && !source) return null;
    if (!rows.length && !cash)
      return (
        <Button
          mode="secondary"
          icon="add"
          label={
            'Add ' +
            (options[side].length <= 2 ? options[side].join(' or ').toLowerCase() : out ? 'source' : 'destination') +
            ' account'
          }
          onPress={() => create(side)}
        />
      );
    const labels = rows.map(
      (a) => a.name + (rows.filter((x) => x.name === a.name).length > 1 ? ' · ' + (s.accounts.indexOf(a) + 1) : '')
    );
    return (
      <Selection
        label={label}
        icon="wallet-outline"
        value={current ? labels[rows.indexOf(current)] : fallback}
        options={cash ? [fallback] : labels}
        add={() => create(side)}
        select={(v) => (out ? pay : receive)(rows[labels.indexOf(v)]?.id ?? '')}
      />
    );
  }
  const save = useStore.getState().save;
  const store = () =>
    submit(
      () =>
        save((state) => {
          if (!validDay(day)) throw Error('Choose a valid date.');
          if (currency !== state.currency && hasMoney(state)) throw Error('Keep the currency used by your records.');
          const value = amountMinor(amount, currency);
          if (value <= 0) throw Error('Enter an amount greater than zero.');
          if (!cash && ((options.from.length && !source) || (options.to.length && !destination)))
            throw Error('Add the required account first.');
          const id = cash ? uid() : '';
          const accounts = cash
            ? [
                ...state.accounts,
                accountSchema.parse({ id, name: 'Cash', type: 'Cash', opening: 0, provisional: false, notes: '' }),
              ]
            : state.accounts;
          const tx = txSchema.parse({
            ...t,
            time: t ? (t.day === day ? t.time : undefined) : day === todayKey(state.profile.zone) ? localClock(state.profile.zone) : undefined,
            id: t?.id ?? uid(),
            title: title.trim() || selected || kind,
            amount: value,
            day,
            type: kind,
            category: selected || (expense ? 'Miscellaneous' : kind),
            from: options.from.length ? (source?.id ?? id) : '',
            to: options.to.length ? (destination?.id ?? id) : '',
            notes,
            payment,
            subcategory,
            essential,
            recurring,
            source: t?.source ?? '',
            attachment: t && state.transactions.find((x) => x.id === t.id)?.attachment,
          });
          if (t?.match && ['amount', 'from', 'to', 'type', 'day'].some((k) => t[k as keyof Tx] !== tx[k as keyof Tx]))
            throw Error('Undo the match before changing the payment.');
          const gap = validateTransaction({ ...state, accounts }, tx);
          if (gap && kind === 'Card repayment' && !override)
            throw Error(
              'This leaves a shortfall of ' + formatMoney(gap, currency) + '. Review the reserve override under More details.'
            );
          return {
            ...state,
            currency,
            accounts,
            transactions: t ? state.transactions.map((x) => (x.id === t.id ? tx : x)) : [...state.transactions, tx],
          };
        }),
      () => {
        close();
        announce({ title: t ? 'Transaction updated' : kind + ' saved' });
      }
    );
  return (
    <View style={{ gap: 8 }}>
      <Switcher
        options={['Expense', 'Income', 'Transfer', 'More'] as const}
        value={common.find((k) => k === kind) ?? 'More'}
        select={(v) => (v === 'More' ? more(true) : selectKind(v))}
      />
      {other && (
        <Sheet title="Transaction type" close={() => more(false)}>
          {transactionTypes.slice(3).map((k) => (
            <Button key={k} label={k} mode={kind === k ? 'gold' : 'secondary'} onPress={() => selectKind(k)} />
          ))}
        </Sheet>
      )}
      {!common.some((k) => k === kind) && (
        <Button label={kind} mode="secondary" icon="swap-horizontal-outline" onPress={() => more(true)} />
      )}
      <AmountField
        label={'Amount (' + currency + ')'}
        value={amount}
        currency={currency}
        large
        onChangeText={setAmount}
        changeCurrency={fixedCurrency ? undefined : change}
      />
      <Field
        label="Merchant or description"
        maxLength={120}
        placeholder={kind === 'Income' ? 'e.g. Salary (optional)' : expense ? 'e.g. Lunch (optional)' : 'Optional'}
        value={title}
        onChangeText={describe}
      />
      <View style={{ gap: 2 }}>
        {(expense || kind === 'Income') && <CategoryField value={selected} select={categorize} options={categories} />}
        {account('from')}
        {account('to')}
        {cash && (
          <Txt variant="small" color={c.sub}>
            Saving creates a Cash account starting at zero.
          </Txt>
        )}
      </View>
      {creating && (
        <Sheet title="New account" close={() => create(undefined)}>
          <AccountEditor
            initialCurrency={currency}
            types={options[creating]}
            created={(id) => {
              pay(creating === 'from' ? id : (source?.id ?? ''));
              receive(creating === 'to' ? id : (destination?.id ?? ''));
              create(undefined);
            }}
          />
        </Sheet>
      )}
      <PickerField kind="date" label="Date" value={day} onChangeText={date} />
      <Button
        mode="text"
        icon={details ? 'chevron-up' : 'chevron-down'}
        label={details ? 'Fewer details' : 'More details'}
        onPress={() => expand(!details)}
      />
      {details && (
        <>
          {!expense && kind !== 'Income' && <CategoryField value={selected} select={categorize} options={categories} />}
          <Field label="Subcategory" value={subcategory} onChangeText={sub} />
          <Selection
            label="Payment method"
            value={payment}
            options={['Cash', 'UPI', 'Card', 'Bank transfer', 'Other']}
            custom
            select={method}
          />
          <Txt variant="small">Essential payment</Txt>
          <Switcher options={['Yes', 'No'] as const} value={essential ? 'Yes' : 'No'} select={(v) => protect(v === 'Yes')} />
          <Txt variant="small">Recurring label only · schedule in Cash plan</Txt>
          <Switcher options={['Yes', 'No'] as const} value={recurring ? 'Yes' : 'No'} select={(v) => repeat(v === 'Yes')} />
          {kind === 'Card repayment' && (
            <>
              <Txt variant="small">Allow payment below reserve</Txt>
              <Segments options={['No', 'Yes']} value={override ? 'Yes' : 'No'} select={(v) => allow(v === 'Yes')} />
            </>
          )}
          <Field label="Notes" multiline value={notes} onChangeText={note} />
        </>
      )}
      {error}
      <Button
        label={t ? 'Save changes' : 'Save ' + kind.toLowerCase()}
        icon="checkmark"
        disabled={!amount.trim()}
        onPress={store}
      />
      {t && (
        <>
          <PaymentTools t={t} />
          <AttachmentEditor
            name={s.transactions.find((x) => x.id === t.id)?.attachment ?? ''}
            photoOnly={false}
            update={(attachment) =>
              save((state) => ({
                ...state,
                transactions: state.transactions.map((x) => (x.id === t.id ? { ...x, attachment } : x)),
              }))
            }
          />
          <Button
            label={remove ? 'Confirm deletion' : 'Delete record'}
            mode="danger"
            onPress={() => (remove ? submit(() => save((state) => unlink(state, t.id, true))) : confirm(true))}
          />
        </>
      )}
    </View>
  );
}
