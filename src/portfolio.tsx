import { saveStatement } from './reconcile';
import { useState } from 'react';
import { View } from 'react-native';
import {
  amountMinor,
  defaultPlanning,
  formatMoney,
  statementSchema,
  unitScale,
  type Account,
  type Planning,
  type Statement,
} from './domain';
import { cardDue } from './commitments';
import { payoff, performance, revalue } from './money';
import { useActions } from './actions';
import { Button, Card, Progress, Row, Section, Txt, styles, useTheme } from './ui';
import { dateInput, Form, moneyInput, useDialog } from './forms';
import { AmountField } from './finance-fields';
import { num, updatePlan } from './cash-plan';
import { useData, useStore } from './store';

function edit<T extends { account: string }>(rows: T[], account: string, value?: T) {
  const rest = rows.filter((r) => r.account !== account);
  return value ? [...rest, value] : rest;
}
type Props = { today: string; values: Record<string, number> };
function StatementEditor({
  account,
  today,
  existing,
  balance,
}: {
  account: Account;
  today: string;
  existing?: Statement;
  balance: number;
}) {
  const { currency } = useData('currency');
  const amount = (n: number) => String(n / unitScale(currency));
  return (
    <Form
      fields={[
        dateInput('close', 'Statement closing date'),
        dateInput('due', 'Payment due date'),
        moneyInput('balance', 'Statement balance'),
        moneyInput('minimum', 'Minimum due'),
        moneyInput('limit', 'Credit limit'),
      ]}
      values={{
        close: existing?.close ?? today,
        due: existing?.due ?? '',
        balance: amount(existing?.balance ?? balance),
        minimum: amount(existing?.minimum ?? 0),
        limit: existing ? amount(existing.limit) : '',
      }}
      done={(v) =>
        updatePlan((p) => {
          if (v.close > today) throw new Error('Enter a statement that has already closed.');
          const row = statementSchema.parse({
            ...v,
            account: account.id,
            balance: amountMinor(v.balance, currency),
            minimum: amountMinor(v.minimum, currency),
            limit: amountMinor(v.limit, currency),
          });
          return saveStatement(p, row);
        })
      }
      remove={existing ? () => updatePlan((p) => ({ ...p, statements: edit(p.statements, account.id) })) : undefined}
    >
      <Txt>
        {account.name} · {currency}
      </Txt>
      <Txt variant="small">
        Enter the latest statement, including any prior unpaid amount. This replaces the previous statement summary. Repayments
        after the closing date reduce the remaining amount. Enter the card opening debt in Accounts first. Avoid a second bill
        for the same payment.
      </Txt>
    </Form>
  );
}

export function Cards({ today, values }: Props) {
  const { accounts, currency, planning, transactions } = useData('accounts', 'currency', 'planning', 'transactions');
  const { show } = useDialog();
  const actions = useActions();
  const { c } = useTheme();
  const money = (n: number) => formatMoney(n, currency);
  const cards = accounts.filter((a) => a.type === 'Credit card');
  return (
    <>
      <Section
        title="Credit cards"
        action={<Button label="New account" mode="text" onPress={() => actions.account(undefined, ['Credit card'])} />}
      />
      {!cards.length && <Txt>Add a credit card account to track statement dates and limits.</Txt>}
      {cards.map((a) => {
        const card = planning?.statements.find((r) => r.account === a.id);
        const balance = Math.max(0, -values[a.id]);
        const due = card && cardDue(card, transactions, today);
        return (
          <Card key={a.id}>
            <Row
              title={a.name}
              body={a.provisional ? 'Provisional balance' : 'Outstanding'}
              onPress={() => actions.account(a.id)}
              end={<Txt variant="heading">{money(balance)}</Txt>}
            />
            {card && due && (
              <>
                <Progress value={balance / card.limit} />
                <Txt variant="small">
                  {((balance / card.limit) * 100).toFixed(1)}% of {money(card.limit)} credit limit
                </Txt>
                <Row
                  title={'Statement · ' + card.close}
                  body={money(card.balance) + ' at close'}
                  end={<Txt>{money(due.balance)} left</Txt>}
                />
                <Row
                  title={due.balance ? (card.due < today ? 'Past due' : 'Due') + ' · ' + card.due : 'Statement paid'}
                  body={'Minimum left · ' + money(due.minimum)}
                  end={<Txt color={due.balance && card.due < today ? c.bad : c.good}>{money(due.paid)} paid</Txt>}
                />
                {due.balance > balance && (
                  <Txt color={c.bad} variant="small">
                    Reconcile the statement with your ledger before paying.
                  </Txt>
                )}
              </>
            )}
            {planning?.history
              ?.filter((r) => r.account === a.id)
              .sort((x, y) => y.close.localeCompare(x.close))
              .map((r) => (
                <Row
                  key={r.close}
                  title={'Closed · ' + r.close}
                  body={money(r.balance) + ' · due ' + r.due + ' · minimum ' + money(r.minimum)}
                />
              ))}
            <View style={styles.wrap}>
              <Button
                label={card ? 'Update statement' : 'Add statement'}
                onPress={() =>
                  show('Card statement', <StatementEditor account={a} today={today} existing={card} balance={balance} />)
                }
              />
              <Button
                label="Record repayment"
                mode="secondary"
                onPress={() => actions.transaction('Card repayment', undefined, a.id)}
              />
            </View>
          </Card>
        );
      })}
      <Txt variant="small">
        The cash plan reserves the full statement balance. A card purchase counts as spending once, at purchase time.
      </Txt>
    </>
  );
}
function Terms({ account, term, minimum }: { account: Account; term?: Planning['terms'][number]; minimum: number }) {
  const { currency } = useData('currency');
  return (
    <Form
      fields={[num('apr', 'Annual rate (%)'), moneyInput('minimum', 'Monthly minimum')]}
      values={{
        apr: term ? String(term.apr / 100) : '',
        minimum: String((term?.minimum ?? minimum) / unitScale(currency)),
      }}
      done={(v) => {
        if (!/^\d+(\.\d{1,2})?$/.test(v.apr.trim()))
          throw new Error('Enter an annual percentage with up to two decimal places.');
        return updatePlan((p) => ({
          ...p,
          terms: edit(p.terms, account.id, {
            account: account.id,
            apr: Math.round(Number(v.apr) * 100),
            minimum: amountMinor(v.minimum, currency),
          }),
        }));
      }}
      remove={term ? () => updatePlan((p) => ({ ...p, terms: edit(p.terms, account.id) })) : undefined}
    >
      <Txt>{account.name} · Enter the APR and fixed monthly minimum for this simulation. Use 0 for an interest-free loan.</Txt>
    </Form>
  );
}

export function Payoff({ values }: Props) {
  const { accounts, planning, currency, financePlan } = useData('accounts', 'planning', 'currency', 'financePlan');
  const { show } = useDialog();
  const actions = useActions();
  const money = (n: number) => formatMoney(n, currency);
  const [budget, set] = useState(String(financePlan.monthlyRepayment / unitScale(currency)));
  const [extra, change] = useState('0');
  const debts = accounts
    .filter((a) => ['Loan', 'Credit card', 'Other liability'].includes(a.type) && values[a.id] < 0)
    .map((account) => {
      const term = planning?.terms.find((t) => t.account === account.id);
      const minimum = term?.minimum ?? planning?.statements.find((c) => c.account === account.id)?.minimum ?? 0;
      return { name: account.name, balance: -values[account.id], account, term, apr: term?.apr ?? 0, minimum };
    });
  let total = 0;
  try {
    const monthly = amountMinor(budget, currency),
      more = amountMinor(extra, currency);
    if (monthly >= 0 && more >= 0) total = monthly + more;
  } catch {
    /* Show inline guidance while editing */
  }
  const ready = debts.length > 0 && debts.every((d) => d.term);
  return (
    <>
      <Section
        title="Debt payoff"
        action={
          <Button
            label="New account"
            mode="text"
            onPress={() => actions.account(undefined, ['Loan', 'Credit card', 'Other liability'])}
          />
        }
      />
      <Card>
        {!debts.length ? (
          <Txt>Enter an outstanding loan or card balance in Accounts to model a payoff.</Txt>
        ) : (
          <Txt variant="small">Tap each balance to set its rate and minimum. These estimates never post payments.</Txt>
        )}
        {debts.map((d) => (
          <Row
            key={d.account.id}
            title={d.name}
            body={d.term ? d.apr / 100 + '% APR · ' + money(d.minimum) + ' minimum' : 'Set APR and minimum'}
            end={<Txt>{money(d.balance)}</Txt>}
            onPress={() => show('Repayment terms', <Terms {...d} />)}
          />
        ))}
        <AmountField label="Total monthly payments" value={budget} onChangeText={set} />
        <AmountField label="Extra each month" value={extra} onChangeText={change} />
        {!total && <Txt>Enter a positive monthly budget and a non-negative extra payment.</Txt>}
      </Card>
      {ready &&
        total > 0 &&
        (['Avalanche', 'Snowball'] as const).map((method) => {
          const result = payoff(debts, total, method);
          return (
            <Card key={method}>
              <Row title={method} body={method === 'Avalanche' ? 'Highest interest rate first' : 'Smallest balance first'} />
              {result.order ? (
                <>
                  <Txt variant="heading">
                    {result.months} months · {money(result.interest)} interest
                  </Txt>
                  <Txt variant="small">Paid off in order · {result.order.join(' → ')}</Txt>
                </>
              ) : (
                <Txt>{result.error}</Txt>
              )}
            </Card>
          );
        })}
      <Txt variant="small">
        Assumes fixed APR charged monthly before payments, fixed minimums, no new charges or fees, and a constant total budget
        as balances clear.
      </Txt>
    </>
  );
}

export function Investments({ today }: Props) {
  const data = useData('accounts', 'planning', 'currency', 'transactions');
  const funds = data.accounts.filter((a) => ['Investment', 'EPF'].includes(a.type));
  const actions = useActions();
  const { show } = useDialog();
  const { c } = useTheme();
  const money = (n: number) => formatMoney(n, data.currency);
  const units = (n: number) => String(n / unitScale(data.currency));
  return (
    <>
      <Section
        title="Investments"
        action={<Button mode="text" label="New account" onPress={() => actions.account(undefined, ['Investment', 'EPF'])} />}
      />
      {!funds.length && <Txt>Create an Investment or EPF account to record valuations.</Txt>}
      {funds.map((a) => {
        const p = performance(data, a, today);
        const base = (data.planning ?? defaultPlanning).bases.find((r) => r.account === a.id);
        return (
          <Card key={a.id}>
            <Row
              title={a.name}
              body={a.provisional ? 'Provisional valuation' : 'Market value'}
              end={<Txt variant="heading">{money(p.value)}</Txt>}
              onPress={() => actions.account(a.id)}
            />
            <Row title="Cost incl. contributions" end={<Txt>{money(p.invested)}</Txt>} />
            <Row
              title="Gain / loss"
              body={!p.known ? 'Opening value used as estimated cost' : undefined}
              end={<Txt color={p.gain < 0 ? c.bad : c.good}>{money(p.gain)}</Txt>}
            />
            <Row title="Annual return (XIRR)" end={<Txt>{p.rate === null ? '—' : (p.rate * 100).toFixed(2) + '%'}</Txt>} />
            <View style={styles.wrap}>
              <Button
                label="Update value"
                onPress={() =>
                  show(
                    'Market valuation',
                    <Form
                      fields={[moneyInput('value', 'Market value today')]}
                      values={{ value: units(p.value) }}
                      done={(v) =>
                        useStore.getState().save((s) => revalue(s, a.id, amountMinor(v.value, data.currency), today))
                      }
                    >
                      <Txt>{a.name} · Save the difference as a gain or loss in the ledger.</Txt>
                    </Form>
                  )
                }
              />
              <Button
                label="Opening cost"
                mode="secondary"
                onPress={() =>
                  show(
                    'Opening investment',
                    <Form
                      fields={[dateInput('day', 'Original purchase date'), moneyInput('cost', 'Cost of opening holding')]}
                      values={{ day: base?.day ?? '', cost: units(base?.cost ?? a.opening) }}
                      done={(v) =>
                        updatePlan((plan) => {
                          if (v.day > today) throw new Error('Use a purchase date up to today.');
                          return {
                            ...plan,
                            bases: edit(plan.bases, a.id, {
                              account: a.id,
                              day: v.day,
                              cost: amountMinor(v.cost, data.currency),
                            }),
                          };
                        })
                      }
                      remove={base ? () => updatePlan((plan) => ({ ...plan, bases: edit(plan.bases, a.id) })) : undefined}
                    >
                      <Txt>
                        Exclude purchases already logged as contributions. This sets the return baseline and leaves the balance
                        unchanged.
                      </Txt>
                    </Form>
                  )
                }
              />
              <Button
                mode="text"
                label="Log contribution"
                onPress={() => actions.transaction('Investment contribution', undefined, a.id)}
              />
            </View>
          </Card>
        );
      })}
      <Txt variant="small">
        Enter valuations manually. XIRR uses dated costs, contributions and the latest recorded value as of today. A positive
        value and a prior dated cost are required.
      </Txt>
    </>
  );
}
