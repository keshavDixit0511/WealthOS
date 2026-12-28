import { useState } from 'react';
import {
  addDays,
  balances,
  cashFlow,
  defaultPlanning,
  formatMoney,
  amountMinor,
  todayKey,
  unitScale,
  uid,
  validDay,
  type State,
  type Planning,
  type Tx,
} from './domain';
import { choose, Run, Form, input, useDialog } from './forms';
import { Button, Card, Field, Row, Section, Txt } from './ui';
import { matches, relink, unlink } from './reconcile';
import { amortize, carryBudget, patterns, simulate } from './scenarios';
import { useStore } from './store';
const save = (fn: (s: State) => State) => useStore.getState().save(fn);
const plan = (fn: (p: Planning) => Planning) => save((s) => ({ ...s, planning: fn(s.planning ?? defaultPlanning) }));
const numeric = (key: string, label: string) => input(key, label, { numeric: true });
const duration = (n: number | null) =>
  n === null ? 'No payoff within 50 years' : n === 0 ? 'Complete' : n + ' months';
export function PaymentTools({ t }: { t: Tx }) {
  const s = useStore((x) => x.data),
    { show, close } = useDialog();
  const money = (n: number) => formatMoney(n, s.currency),
    str = (n: number) => String(n / unitScale(s.currency)),
    parse = (v: string) => amountMinor(v, s.currency);
  const refunds = s.transactions.filter((x) => x.refundOf === t.id);
  const left = t.amount - refunds.reduce((n, x) => n + x.amount, 0);
  const amounts = new Map<string, number>();
  for (const x of t.split ?? [t]) amounts.set(x.category, (amounts.get(x.category) ?? 0) + x.amount);
  for (const x of refunds) amounts.set(x.category, (amounts.get(x.category) ?? 0) - x.amount);
  const remaining = [...amounts].filter(([, n]) => n > 0);
  if (t.refundOf) return <Txt>Refund for {s.transactions.find((x) => x.id === t.refundOf)?.title}</Txt>;
  return (
    <Card>
      {t.match ? (
        <Button
          mode="secondary"
          label={'Undo ' + t.match.kind.toLowerCase() + ' match'}
          onPress={() =>
            show(
              'Undo match',
              <Run
                label="Keep transaction and reopen payment"
                run={async () => {
                  await save((x) => unlink(x, t.id));
                  close();
                }}
              />,
            )
          }
        />
      ) : (
        matches(s, t).map((x) => (
          <Button
            key={x.key}
            mode="secondary"
            label={'Match ' + x.title + ' · ' + x.day + ' · ' + money(x.due)}
            onPress={() =>
              show(
                'Confirm payment',
                <Run
                  label={'Apply ' + money(t.amount) + ' to ' + x.title}
                  run={async () => {
                    await save((y) => relink(y, t.id, x.key));
                    close();
                  }}
                />,
              )
            }
          />
        ))
      )}
      {['Expense', 'Card purchase'].includes(t.type) && (
        <>
          <Button
            mode="secondary"
            label={t.split ? 'Edit split' : 'Split expense'}
            onPress={() =>
              show(
                'Split expense',
                <Form
                  fields={[input('lines', 'Category, amount · one per line', { multiline: true })]}
                  values={{ lines: t.split?.map((x) => x.category + ', ' + str(x.amount)).join('\n') ?? '' }}
                  done={(v) =>
                    save((x) => ({
                      ...x,
                      transactions: x.transactions.map((y) =>
                        y.id !== t.id
                          ? y
                          : {
                              ...y,
                              split: v.lines.trim()
                                ? v.lines
                                    .trim()
                                    .split('\n')
                                    .map((line) => {
                                      const [category, amount, ...rest] = line.split(',');
                                      if (!amount || rest.length) throw Error('Use category, amount.');
                                      return { category: category.trim(), amount: parse(amount.trim()) };
                                    })
                                : undefined,
                            },
                      ),
                    }))
                  }
                >
                  <Txt>Total must equal {money(t.amount)}. Clear all lines to remove the split.</Txt>
                </Form>,
              )
            }
          />
          {t.split?.map((x, i) => (
            <Txt key={i}>
              {x.category} · {money(x.amount)}
            </Txt>
          ))}
          {refunds.map((x) => (
            <Txt key={x.id}>
              Refund · {x.day} · {money(x.amount)}
            </Txt>
          ))}
          {left > 0 && (
            <Button
              mode="secondary"
              label="Record refund"
              onPress={() =>
                show(
                  'Record refund',
                  <Form
                    fields={[
                      numeric('amount', 'Refund amount'),
                      input('day', 'Refund date', { placeholder: 'YYYY-MM-DD' }),
                      choose(
                        'category',
                        remaining.map(([k]) => k),
                        'Reverse spending in category',
                      ),
                    ]}
                    values={{ amount: str(remaining[0][1]), day: todayKey(s.profile.zone), category: remaining[0][0] }}
                    done={(v) =>
                      save((x) => ({
                        ...x,
                        transactions: [
                          {
                            ...t,
                            title: ('Refund · ' + t.title).slice(0, 100),
                            id: uid(),
                            day: v.day,
                            type: 'Income',
                            from: '',
                            to: t.from,
                            notes: '',
                            amount: parse(v.amount),
                            category: v.category,
                            source: '',
                            split: undefined,
                            attachment: undefined,
                            recurring: false,
                            match: undefined,
                            refundOf: t.id,
                          },
                          ...x.transactions,
                        ],
                      }))
                    }
                  />,
                )
              }
            />
          )}
          <Run
            label="Remember merchant category"
            run={() =>
              plan((p) => ({
                ...p,
                rules: [
                  { merchant: t.title.toLowerCase(), category: t.category },
                  ...(p.rules?.filter((r) => r.merchant !== t.title.toLowerCase()) ?? []),
                ],
              }))
            }
          />
        </>
      )}
    </Card>
  );
}
export function Salary() {
  const s = useStore((x) => x.data),
    p = s.financePlan;
  const totals = balances(s, todayKey(s.profile.zone));
  const sum = (types: string[]) =>
    s.accounts.filter((a) => types.includes(a.type)).reduce((n, x) => n + totals[x.id], 0);
  const scale = unitScale(s.currency);
  const fields: [string, number][] = [
    ['Gross monthly pay', p.salary],
    ['Tax and deductions', 0],
    ['Living costs', p.living],
    ['Monthly repayment', p.monthlyRepayment],
    ['Outstanding debt', Math.max(0, -sum(['Credit card', 'Loan', 'Other liability']))],
    ['Blended APR (%)', 0],
    ['Emergency gap', Math.max(0, p.reserveMonths * p.living - sum(['Emergency fund']))],
    ['Monthly investment', p.sip],
    [
      'Additional savings goal',
      s.goals
        .filter((g) => g.programme === s.active && g.unit === 'money' && g.id !== 'goal-emergency')
        .reduce((n, x) => n + Math.max(0, x.target - x.current), 0),
    ],
  ];
  const [v, set] = useState(() => fields.map(([, n]) => String(n / scale)));
  const money = (n: number) => formatMoney(n, s.currency);
  let result;
  try {
    const a = v.map((x, i) => (i === 5 ? Math.round(Number(x) * 100) : amountMinor(x, s.currency)));
    if (a.every((n) => Number.isSafeInteger(n) && n >= 0) && a[5] <= 10000)
      result = simulate(...(a as Parameters<typeof simulate>));
  } catch {}
  return (
    <>
      <Txt>
        What if? Monthly amounts in {s.currency}. Starting pay uses your planned take-home with zero deductions. Edit
        freely without changing accounts.
      </Txt>
      {fields.map(([label], i) => (
        <Field key={label} label={label} value={v[i]} onChangeText={(x) => set(v.map((y, j) => (j === i ? x : y)))} />
      ))}
      {result ? (
        <Card>
          <Section title="Projected monthly cash" />
          <Txt>Take-home · {money(result.takeHome)}</Txt>
          <Txt>Free savings · {money(result.free)}</Txt>
          <Txt>Annual contributions · {money(result.annualInvestment)}</Txt>
          {result.free < 0 ? (
            <Txt>Reduce the monthly shortfall before projecting dates.</Txt>
          ) : (
            <>
              <Txt>Debt free · {duration(result.months)}</Txt>
              <Txt>Emergency fund · {duration(result.emergencyMonth)}</Txt>
              <Txt>Additional goal · {duration(result.goalMonth)}</Txt>
            </>
          )}
          <Txt variant="small">
            Flat costs, monthly interest, no investment returns. Released repayments go to savings. Emergency savings
            come first.
          </Txt>
        </Card>
      ) : (
        <Txt>Enter nonnegative amounts and APR up to 100%.</Txt>
      )}
    </>
  );
}
export function MoneyTools({ month }: { month: string }) {
  const s = useStore((x) => x.data),
    { show } = useDialog();
  const p = s.planning ?? defaultPlanning,
    today = todayKey(s.profile.zone),
    start = month + '-01',
    end = addDays(addDays(start, 32).slice(0, 7) + '-01', -1);
  const through = end > today ? today : end,
    flow = cashFlow(s, start, through),
    b = balances(s, through);
  const money = (n: number) => formatMoney(n, s.currency),
    str = (n: number) => String(n / unitScale(s.currency)),
    parse = (v: string) => amountMinor(v, s.currency);
  const debts = s.accounts.filter((x) => ['Loan', 'Other liability', 'Credit card'].includes(x.type));
  function fund(row?: NonNullable<Planning['funds']>[number]) {
    show(
      'Sinking fund',
      <Form
        fields={[
          input('title', 'Purpose'),
          numeric('target', 'Target'),
          numeric('saved', 'Already set aside'),
          input('day', 'Due date', { placeholder: 'YYYY-MM-DD' }),
        ]}
        values={{
          title: row?.title ?? '',
          target: str(row?.target ?? 0),
          saved: str(row?.saved ?? 0),
          day: row?.day ?? today,
        }}
        done={(v) =>
          plan((p) => ({
            ...p,
            funds: [
              ...(p.funds ?? []).filter((x) => x.id !== row?.id),
              { id: row?.id ?? uid(), title: v.title, day: v.day, target: parse(v.target), saved: parse(v.saved) },
            ],
          }))
        }
        remove={row ? () => plan((p) => ({ ...p, funds: p.funds?.filter((x) => x.id !== row.id) })) : undefined}
      >
        <Txt>Set aside cash once. This reduces safe spending without creating a transaction.</Txt>
      </Form>,
    );
  }
  const subs = p.schedules
    .filter((x) => x.type === 'Subscription')
    .map((x) => ({ ...x, annual: x.amount * { Monthly: 12, Weekly: 52, Fortnightly: 26, Yearly: 1 }[x.repeat] }));
  return (
    <>
      <Button label="Salary simulator" onPress={() => show('Salary simulator', <Salary />)} />
      <Card>
        <Section title={'Monthly report · ' + month} />
        <Txt>
          Income {money(flow.income)} · Spending {money(flow.expenses)}
        </Txt>
        <Txt>
          Invested {money(flow.investments)} · Principal paid {money(flow.debtPaid)}
        </Txt>
        <Txt>
          Liabilities {money(debts.reduce((n, x) => n - Math.min(0, b[x.id]), 0))} · Savings{' '}
          {money(flow.income - flow.expenses)}{' '}
          {flow.savingsRate === null ? '' : '(' + flow.savingsRate.toFixed(1) + '%)'}
        </Txt>
        <Txt variant="small">
          Through {through}. Savings include contributions and debt principal. Provisional openings affect balances.
        </Txt>
        {Object.entries(flow.categories).map(([k, v]) => (
          <Row
            key={k}
            title={k}
            body={money(v)}
            onPress={() =>
              show(
                k,
                <>
                  {s.transactions
                    .filter(
                      (t) =>
                        t.day >= start &&
                        t.day <= through &&
                        (t.refundOf || ['Expense', 'Card purchase', 'Loan interest'].includes(t.type)) &&
                        (t.split ? t.split.some((x) => x.category === k) : t.category === k),
                    )
                    .map((x) => (
                      <Txt key={x.id}>
                        {x.day} · {x.title} ·{' '}
                        {money(
                          x.split?.filter((r) => r.category === k).reduce((n, r) => n + r.amount, 0) ??
                            (x.refundOf ? -x.amount : x.amount),
                        )}
                      </Txt>
                    ))}
                </>,
              )
            }
          />
        ))}
      </Card>
      <Section title="Reconcile statements" />
      {s.accounts.map((x) => {
        const last = p.reconciled?.filter((r) => r.account === x.id).sort((a, b) => b.day.localeCompare(a.day))[0];
        return (
          <Row
            key={x.id}
            title={x.name}
            body={
              last
                ? last.day + ' · Difference ' + money(last.balance - balances(s, last.day)[x.id])
                : 'Compare closing balance'
            }
            onPress={() =>
              show(
                x.name,
                <Form
                  fields={[
                    input('day', 'Statement close', { placeholder: 'YYYY-MM-DD' }),
                    numeric('balance', 'Closing balance · negative for debt'),
                  ]}
                  values={{ day: today }}
                  done={(v) => {
                    if (!validDay(v.day) || v.day > today) throw Error('Choose today or earlier.');
                    return plan((p) => ({
                      ...p,
                      reconciled: [
                        ...(p.reconciled ?? []).filter((y) => y.day !== v.day || y.account !== x.id),
                        { day: v.day, balance: parse(v.balance), account: x.id },
                      ],
                    }));
                  }}
                >
                  <Txt>Enter the bank figure to save a comparison. Reopen Money tools to see the difference.</Txt>
                  {p.reconciled
                    ?.filter((y) => y.account === x.id)
                    .map((y) => (
                      <Txt key={y.day}>
                        {y.day} · Ledger {money(balances(s, y.day)[x.id])} · Bank {money(y.balance)}
                      </Txt>
                    ))}
                </Form>,
              )
            }
          />
        );
      })}
      <Section title="Sinking funds" />
      {p.funds?.map((x) => (
        <Row
          key={x.id}
          title={x.title}
          body={money(x.saved) + ' / ' + money(x.target) + ' · ' + x.day}
          onPress={() => fund(x)}
        />
      ))}
      <Button label="New sinking fund" mode="secondary" onPress={() => fund()} />
      <Section title="Subscriptions" />
      <Txt>Annual run rate · {money(subs.reduce((n, x) => n + x.annual, 0))}</Txt>
      {subs.map((x) => (
        <Txt key={x.id}>
          {x.title} · {money(Math.round(x.annual / 12))}/mo · {money(x.annual)}/yr
        </Txt>
      ))}
      <Txt>Possible repeats · 3 equal payments at similar intervals. Confirm in Cash plan.</Txt>
      {patterns(s.transactions).map((x) => (
        <Txt key={x.id}>
          {x.title} · {money(x.amount)} every ~{x.every} days
        </Txt>
      ))}
      <Section title="EMI breakdown" />
      {debts.map((x) => {
        const term = p.terms.find((r) => r.account === x.id),
          emi =
            p.schedules.find((r) => r.destination === x.id && r.type === 'Debt repayment' && r.repeat === 'Monthly')
              ?.amount ?? term?.minimum;
        if (!term || !emi) return <Txt key={x.id}>{x.name} · Set APR and minimum in Payoff</Txt>;
        const a = amortize(Math.max(0, -b[x.id]), term.apr, emi);
        return (
          <Row
            key={x.id}
            title={x.name}
            body={duration(a.months) + ' · ' + money(emi) + '/mo · ' + term.apr / 100 + '% APR'}
            onPress={() =>
              show(
                'Fixed payment estimate',
                <>
                  <Txt>Interest over shown period · {money(a.interest)}</Txt>
                  {a.rows.map((y) => (
                    <Txt key={y.month}>
                      {y.month} · Principal {money(y.principal)} · Interest {money(y.interest)} · Left{' '}
                      {money(y.balance)}
                    </Txt>
                  ))}
                </>,
              )
            }
          />
        );
      })}
      <Section title="Saved merchant rules" />
      <Txt>Remember a category from an existing expense to reuse it offline.</Txt>
      {p.rules?.map((x) => (
        <Run
          key={x.merchant}
          label={'Forget ' + x.merchant + ' → ' + x.category}
          run={() => plan((p) => ({ ...p, rules: p.rules?.filter((y) => y.merchant !== x.merchant) }))}
        />
      ))}
    </>
  );
}
export function Rollover({ month }: { month: string }) {
  return <Run label="Copy last month with unused balances" run={() => save((s) => carryBudget(s, month))} />;
}
