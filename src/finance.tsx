import { Panel } from './daily/visuals';
import { Dates, PickerField } from './pickers';
import { progressFor } from './productivity';
import { MoneyTools, Rollover } from './financial-tools';
import { matches, reconcile, paymentLink } from './reconcile';
import { CashPlan, PlanSettings } from './cash-plan';
import { Cards, Investments, Payoff } from './portfolio';
import { cashWindow } from './commitments';
import { alerts } from './money';

import { MoneyHero, Shortcuts, TransactionRow, FlowSummary } from './finance-overview';
import { Switcher as Switch } from './daily/shared';
import { budgetPlan, spendable } from './safety';
import { duplicateDetector, worthHistory } from './analytics';
import { History, Page } from './history';
import { useEffect, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useActions } from './actions';
import {
  addDays,
  amountMinor,
  balances,
  budgetSchema,
  cashFlow,
  formatMoney,
  goalSchema,
  labelDate,
  expenseCategories, expenseParts,
  pillars,
  todayKey,
  txSchema,
  uid,
  unitScale,
  validateTransaction,
  type State,
} from './domain';
import { Icon, Button, Badge, Card, Empty, Field, Progress, Ring, Row, Section, Txt, styles, useTheme } from './ui';
import { Form, Run, moneyInput, input, useDialog } from './forms';
import { importFile } from './files';
import { parseCsv } from './transfer';
import { useData, useStore } from './store';

type Navigation = { section: string; set: (value: string) => void };
const ledgerQuery = { table: 'transactions' } as const;
export function Ledger({ section, set, heading }: Navigation & { heading: ReactNode }) {
  const { transactions, currency } = useData('transactions', 'currency');
  const [filter, setFilter] = useState('');
  const search = useDeferredValue(filter.trim().toLowerCase());
  const actions = useActions();
  const { show } = useDialog();
  const rows = useMemo(
    () =>
      search
        ? transactions
            .filter((item) =>
              (item.title + ' ' + item.category + ' ' + item.type + ' ' + (item.split?.map((x) => x.category).join(' ') ?? ''))
                .toLowerCase()
                .includes(search)
            )
            .sort((a, b) => b.day.localeCompare(a.day))
        : transactions,
    [transactions, search]
  );
  return (
    <History
      rows={rows}
      query={ledgerQuery}
      filter={search}
      header={
        <>
          {heading}
          <Switch options={['Overview', 'Activity', 'Budget', 'Cash plan']} value={section} select={set} />
          <View style={styles.wrap}>
            <Button label="New transaction" onPress={() => actions.transaction()} icon="add" />
            <Button
              label="Import statement CSV"
              mode="secondary"
              onPress={() => show('Import statement', <StatementImport />)}
            />
          </View>
          <Field label="Search transactions" value={filter} onChangeText={setFilter} placeholder="Merchant, category or type" />
        </>
      }
      empty={<Empty title="No transactions found" body="Add an actual transaction or import a statement." />}
      render={(row) => <TransactionRow tx={row} currency={currency} full open={() => actions.transaction(undefined, row)} />}
    />
  );
}

export function Finance({ section, set, month, setMonth }: Navigation & { month: string; setMonth: (v: string) => void }) {
  const data = useData(
    'profile',
    'accounts',
    'transactions',
    'records',
    'currency',
    'reserve',
    'financePlan',
    'budgets',
    'goals',
    'active',
    'planning'
  );

  const actions = useActions();
  const { show, close } = useDialog();
  const { c } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const zone = data.profile.zone;
  const [instant, tick] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const today = todayKey(zone, instant);
  const selected = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : today.slice(0, 7);
  const start = selected + '-01';
  const end = addDays(addDays(start, 32).slice(0, 7) + '-01', -1);
  const money = (value: number) => formatMoney(value, data.currency);
  const { accounts, transactions } = data;
  const balancesNow = useMemo(() => balances({ accounts, transactions }, today), [accounts, transactions, today]);
  const flow = useMemo(() => cashFlow({ transactions }, start, today < end ? today : end), [transactions, start, end, today]);
  const plan = data.financePlan;
  const {
    rows: periodBudget,
    spending: budgetTotal,
    previous,
    surplus,
  } = useMemo(() => budgetPlan(data, selected), [data, selected]);
  const debt = data.accounts
    .filter((row) => ['Loan', 'Other liability', 'Credit card'].includes(row.type))
    .reduce((sum, row) => sum - Math.min(balancesNow[row.id], 0), 0);
  const emergency = data.accounts
    .filter((row) => row.type === 'Emergency fund')
    .reduce((sum, row) => sum + balancesNow[row.id], 0);
  const cash = data.accounts
    .filter((row) => ['Bank', 'Cash', 'Savings', 'Emergency fund'].includes(row.type))
    .reduce((sum, row) => sum + balancesNow[row.id], 0);

  const goals = data.goals.filter((row) => row.programme === data.active && row.pillar === 'finance');
  const overview = section === 'Overview';
  const history = useMemo(
    () => (overview ? worthHistory({ accounts, transactions }, today, 30) : []),
    [accounts, transactions, today, overview]
  );
  const current = history[29];

  const { available, bills, until, payday } = useMemo(() => {
    if (!overview) return { available: null, bills: 0, until: today, payday: false };
    const window = cashWindow(data, today);
    return { ...spendable(data, today, cash - emergency, window), until: window.end, payday: window.payday };
  }, [data, today, cash, emergency, overview]);
  const needsAlerts = overview || section === 'Budget';
  const insight = useMemo(
    () => (needsAlerts ? alerts(data, selected, today, flow.categories) : undefined),
    [data, selected, today, needsAlerts, flow.categories]
  );
  const warnings = insight?.budgets.filter((b) => b.warning) ?? [];
  const billsDue = useMemo(
    () =>
      overview
        ? data.records
            .filter((row) => row.kind === 'bills' && row.fields.State !== 'Paid')
            .sort((a, b) => a.day.localeCompare(b.day))
        : [],
    [overview, data.records]
  );
  const tools = ['Accounts', 'Goals', 'Cards', 'Payoff', 'Investments', 'Targets'] as const;
  const recent = useMemo(() => {
    const top: State['transactions'] = [];
    if (!overview) return top;
    for (const tx of transactions) {
      if (tx.day > today || (top.length === 3 && top[2].day > tx.day)) continue;
      top.unshift(tx);
      top.sort((a, b) => b.day.localeCompare(a.day));
      if (top.length > 3) top.pop();
    }
    return top;
  }, [transactions, today, overview]);
  return (
    <>
      <Switch options={['Overview', 'Activity', 'Budget', 'Cash plan']} value={section} select={set} />
      {month !== selected && ['Overview', 'Breakdown', 'Budget'].includes(section) && (
        <Txt color={c.bad}>Choose a valid month. Showing the current month.</Txt>
      )}
      {section === 'Cash plan' && <CashPlan today={today} cash={cash - emergency} set={set} />}
      {section === 'Cards' && <Cards today={today} values={balancesNow} />}
      {section === 'Payoff' && <Payoff today={today} values={balancesNow} />}
      {section === 'Investments' && <Investments today={today} values={balancesNow} />}
      {section === 'Overview' && (
        <>
          <MoneyHero
            income={money(flow.income)}
            spent={money(flow.expenses)}
            value={money(current)}
            history={history}
            available={available === null ? 'Check balances' : money(available)}
            commitments={money(bills)}
            accounts={accounts.length}
            provisional={accounts.some((a) => a.provisional)}
            month={labelDate(start,{month:'short'})}
            period={'until ' + labelDate(until)}
            open={() => set('Cash plan')}
            details={() =>
              show(
                'Safe to spend',
                <>
                  <Txt>Personal bank, cash and savings · {money(cash - emergency)}</Txt>
                  <Txt>Protected reserve · {money(data.reserve)}</Txt>
                  <Txt>Sinking funds · {money(data.planning?.funds?.reduce((n, x) => n + x.saved, 0) ?? 0)}</Txt>
                  <Txt>
                    Unpaid bills, statements and planned outflows through {until} · {money(bills)}
                  </Txt>
                  <Txt>
                    Emergency funds and expected income are excluded.{' '}
                    {payday
                      ? 'The window includes payday.'
                      : 'Schedule a salary in Cash plan to use a pay cycle. Until then the window ends this month.'}{' '}
                    Only recorded obligations are covered. Mark paid bills promptly.
                  </Txt>
                  {available === null && <Txt>Verify account openings and unpaid bill amounts to see this estimate.</Txt>}
                  <Button
                    label="Review accounts"
                    onPress={() => {
                      close();
                      set('Accounts');
                    }}
                  />
                </>
              )
            }
          />
          <Shortcuts accounts={()=>set('Accounts')} />
          <Card>
            <View style={styles.between}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Choose month · Month (YYYY-MM)"
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 4 }}
                onPress={() =>
                  show(
                    'Choose month',
                    <Dates
                      monthOnly
                      value={selected}
                      pick={(v) => {
                        setMonth(v);
                        close();
                      }}
                    />
                  )
                }
              >
                <Txt variant="heading" style={{ flexShrink: 1 }}>
                  {labelDate(start, { month: width / fontScale < 385 ? 'short' : 'long', year: 'numeric' })}
                </Txt>
                <Icon name="chevron-down" size={15} color={c.gold} />
              </Pressable>
              <Button label="Breakdown" icon="pie-chart-outline" mode="text" onPress={() => set('Breakdown')} />
            </View>

            <View style={{ height: 1, backgroundColor: c.line, marginTop: 4 }} />
            <Row
              title={periodBudget.length ? 'Budget left' : 'Set a budget'}
              body={
                periodBudget.length
                  ? money(flow.expenses) + ' spent of ' + money(budgetTotal)
                  : 'Choose monthly limits by category'
              }
              onPress={() => set('Budget')}
              end={
                periodBudget.length ? (
                  <Txt color={flow.expenses > budgetTotal ? c.bad : c.good}>{money(budgetTotal - flow.expenses)}</Txt>
                ) : undefined
              }
            />
            {!!periodBudget.length && (
              <Pressable accessibilityLabel="Budget details" accessibilityRole="button" onPress={()=>set('Budget')} hitSlop={10}><Progress
                value={budgetTotal ? flow.expenses / budgetTotal : flow.expenses ? 1 : 0}
                color={flow.expenses > budgetTotal ? c.bad : c.good}
              /></Pressable>
            )}
            {!!warnings.length && <Button label="View budget warnings" mode="danger" onPress={() => set('Budget')} />}
          </Card>
          <Card style={{ gap: 2 }}>
            <Section title="Recent activity" action={<Button label="See all" mode="text" onPress={() => set('Activity')} />} />
            {!recent.length && (
              <Row
                title="New transaction"
                body="Log your first payment or income."
                icon="add"
                onPress={() => actions.transaction()}
              />
            )}
            {recent.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} currency={data.currency} open={() => actions.transaction(undefined, tx)} />
            ))}
          </Card>
          <Section title="Your money" action={<Button mode="text" label="Add bill" icon="add" onPress={()=>actions.record('bills')}/>}/>
          <View style={styles.grid}>
            {tools.map((tool, i) => (
              <Card key={tool} label={tool} onPress={() => set(tool)} style={{ flexBasis: '45%', flexGrow: 1 }}>
                <Icon
                  name={
                    (
                      [
                        'wallet-outline',
                        'flag-outline',
                        'card-outline',
                        'trending-down-outline',
                        'trending-up-outline',
                        'options-outline',
                      ] as const
                    )[i]
                  }
                  color={c.gold}
                />
                <Txt>{tool}</Txt>
              </Card>
            ))}
          </View>
          <Button
            label="Money tools & monthly report"
            icon="stats-chart-outline"
            mode="secondary"
            onPress={() => show('Money tools', <MoneyTools month={selected} />)}
          />

          {!!billsDue.length && (
            <Card>
              <Section title="Upcoming bills" />
              <Page
                rows={billsDue}
                render={(row) => (
                  <Row
                    key={row.id}
                    title={row.title}
                    body={labelDate(row.day) + (row.day < today ? ' · Overdue' : '')}
                    icon="receipt-outline"
                    end={
                      <Txt variant="small">
                        {money(Number(row.fields['Amount (minor units)'] || 0) - Number(row.fields['Paid (minor units)'] || 0))}
                      </Txt>
                    }
                    onPress={() => actions.record('bills', row)}
                  />
                )}
              />
            </Card>
          )}
        </>
      )}
      {section === 'Breakdown' && (
        <>
          <Section title="Monthly cash flow" />
          <PickerField kind="month" label="Month (YYYY-MM)" value={month} onChangeText={setMonth} />
          <Card>
            <FlowSummary currency={data.currency} income={flow.income} expenses={flow.expenses} />
            <Row title="Savings rate" end={<Txt>{flow.savingsRate === null ? '—' : flow.savingsRate.toFixed(1) + '%'}</Txt>} />
            <Row title="Invested" end={<Txt>{money(flow.investments)}</Txt>} />
            <Row title="Debt principal paid" end={<Txt>{money(flow.debtPaid)}</Txt>} />
          </Card>
          <Section title="Spending by category" />
          {!Object.keys(flow.categories).length && <Txt>No spending recorded this month.</Txt>}
          {Object.entries(flow.categories)
            .sort((a, b) => b[1] - a[1])
            .map(([category, amount]) => (
              <Pressable key={category} accessibilityRole="button" accessibilityLabel={category+' transactions'} style={{ gap: 6,minHeight:48 }} onPress={()=>{
                const rows=transactions.filter(t=>t.day>=start&&t.day<=end&&t.day<=today&&expenseParts(t).some(p=>p.category===category))
                show(category,<><Txt variant="metric">{money(amount)}</Txt><Page rows={rows} render={t=><Row key={t.id} title={t.title||category} body={t.day} end={<Txt>{money(expenseParts(t).reduce((n,p)=>p.category===category?n+p.amount:n,0))}</Txt>}/>}/></>)
              }}>
                <View style={styles.between}>
                  <Txt style={{ flex: 1 }}>{category}</Txt>
                  <Txt>{money(amount)}</Txt>
                </View>
                <Progress value={flow.expenses > 0 ? amount / flow.expenses : 0} />
              </Pressable>
            ))}
          <Button
            mode="secondary"
            label="Money tools & monthly report"
            onPress={() => show('Money tools', <MoneyTools month={selected} />)}
          />
        </>
      )}
      {section === 'Targets' && (
        <>
          <Card>
            <Section
              title="Monthly targets"
              action={
                <Button label="Edit targets" mode="text" onPress={() => show('Financial assumptions', <FinanceSettings />)} />
              }
            />
            <Row
              title="Personal debt"
              body="Compare payoff options including interest"
              onPress={() => set('Payoff')}
              end={<Txt>{money(debt)}</Txt>}
            />
            <Row title="Protected reserve" end={<Txt>{money(data.reserve)}</Txt>} />
            <Row
              title="Emergency fund"
              body={money(plan.living * plan.reserveMonths) + ' target'}
              end={<Txt>{money(emergency)}</Txt>}
            />
            <Progress value={plan.living ? emergency / (plan.living * plan.reserveMonths) : 0} />
            <Row
              title="Cash runway"
              body="Liquid personal cash ÷ estimated living costs"
              end={<Txt>{plan.living ? (cash / plan.living).toFixed(1) + ' mo' : '—'}</Txt>}
            />
            <Row
              title="Planned monthly surplus"
              body={
                periodBudget.length
                  ? 'Salary less budget and planned SIP. Categories named SIP or SIPs count toward the plan.'
                  : 'No budget for this month. Add categories before allocating surplus.'
              }
              end={<Txt>{periodBudget.length ? money(surplus) : '—'}</Txt>}
            />
            {!!periodBudget.length &&
              ['Long-term investments', 'Business capital', 'Additional savings', 'House fund'].map((title, i) => (
                <Row
                  key={title}
                  title={title}
                  body={plan.allocation[i] + '% after debt and emergency fund'}
                  end={<Txt>{money(Math.round((Math.max(0, surplus) * plan.allocation[i]) / 100))}</Txt>}
                />
              ))}
          </Card>
        </>
      )}
      {section === 'Accounts' && (
        <>
          <Panel>
            <Txt variant="label" color="#CBE7DC">CASH, BANK &amp; SAVINGS</Txt>
            <Txt variant="title" color="white">{money(cash-emergency)}</Txt>
            <Txt variant="small" color="white">{data.currency} · Excludes emergency funds</Txt>
          </Panel>
          <Section
            title="Financial accounts"
            action={<Button label="New account" icon="add" onPress={() => actions.account()} />}
          />
          {!accounts.length && <Txt>Add cash, bank accounts or debts to see your balances.</Txt>}
          {!!accounts.length && (
            <Card>
              {data.accounts.map((row) => (
                <Row
                  key={row.id}
                  title={row.name}
                  body={row.type + (row.provisional ? ' · Provisional' : '')}
                  icon="wallet-outline"
                  end={<Txt variant="small">{money(balancesNow[row.id])}</Txt>}
                  onPress={() => actions.account(row.id)}
                />
              ))}
            </Card>
          )}
        </>
      )}
      {section === 'Budget' && insight && (
        <>
          <PickerField kind="month" label="Budget month (YYYY-MM)" value={month} onChangeText={setMonth} />
          <Section
            title="Budget vs actual"
            action={
              <Button
                label="Add category"
                icon="add"
                onPress={() => show('Budget category', <BudgetEditor month={selected} />)}
              />
            }
          />
          <Card>
            {!!budgetTotal&&<View style={styles.between}>
              <Ring progress={flow.expenses/budgetTotal} size={94} center={Math.round(100*flow.expenses/budgetTotal)+'%'} label="USED"/>
              <View style={{flex:1}}><Txt variant="heading">{money(Math.abs(budgetTotal-flow.expenses))}</Txt><Txt color={flow.expenses>budgetTotal?c.bad:c.sub}>{flow.expenses>budgetTotal?'Over budget':'Budget left'}</Txt></View>
            </View>}
            <Row title="Monthly budget" end={<Txt>{money(budgetTotal)}</Txt>} />
            <Row title="Logged spending" end={<Txt>{money(flow.expenses)}</Txt>} />
          </Card>
          <Card>
            <Row
              title="Alerts and reminders"
              body={'Warn at ' + insight.threshold + '% of each budget'}
              icon="notifications-outline"
              onPress={() => show('Alerts and reminders', <PlanSettings />)}
            />
            {!!insight.trends.length && (
              <>
                <Section title="Top spending" />
                {insight.trends.slice(0, 3).map((t) => (
                  <Row
                    key={t.category}
                    title={t.category}
                    body={(t.delta > 0 ? '+' : '') + money(t.delta) + ' vs ' + insight.previous + ' through the same day'}
                    end={<Txt>{money(t.amount)}</Txt>}
                  />
                ))}
              </>
            )}
          </Card>
          {insight.budgets.map((row) => (
            <Card key={row.id} onPress={() => show('Budget category', <BudgetEditor month={selected} existing={row} />)}>
              <View style={styles.between}>
                <Txt>{row.category}</Txt>
                <Txt variant="small" color={c.sub}>
                  {money(row.spent)} / {money(row.amount)}
                </Txt>
              </View>
              <Progress value={row.amount ? row.spent / row.amount : row.spent ? 1 : 0} />
              {row.warning && (
                <Txt variant="small" color={c.bad}>
                  {row.spent > row.amount
                    ? money(row.spent - row.amount) + ' over budget'
                    : money(row.amount - row.spent) + ' remaining · warning at ' + insight.threshold + '%'}
                </Txt>
              )}
            </Card>
          ))}
          {!periodBudget.length && !!previous && <Rollover month={selected} />}
          {!periodBudget.length && !!previous && (
            <Button
              mode="secondary"
              label={'Copy budget from ' + previous}
              onPress={() =>
                show(
                  'Copy budget from ' + previous,
                  <Run
                    label="Copy editable categories"
                    run={() =>
                      useStore.getState().save((state) => {
                        if (state.budgets.some((row) => row.month === selected))
                          throw new Error('A budget already exists for this month.');
                        return {
                          ...state,
                          budgets: [
                            ...state.budgets,
                            ...state.budgets
                              .filter((row) => row.month === previous)
                              .map((row) => ({
                                ...row,
                                amount: row.amount - (row.carried ?? 0),
                                carried: 0,
                                id: uid(),
                                month: selected,
                              })),
                          ],
                        };
                      })
                    }
                  />
                )
              }
            />
          )}
        </>
      )}
      {section === 'Goals' && (
        <>
          <Section
            title="Financial goals"
            action={<Button label="Add goal" icon="add" onPress={() => actions.goal(undefined, true)} />}
          />
          {!goals.length && <Txt>Set a savings target and a monthly contribution.</Txt>}
          {goals.map((goal) => (
            <GoalCard key={goal.id} goal={goal} />
          ))}
        </>
      )}
    </>
  );
}
export function GoalCard({ goal }: { goal: State['goals'][number] }) {
  const data = useData('currency', 'prefs', 'tasks', 'records', 'taskLogs');
  const current = progressFor(data, goal);
  const actions = useActions();
  const { c } = useTheme();
  const format = (amount: number) =>
    goal.unit === 'money'
      ? data.prefs?.privacy
        ? '••••'
        : formatMoney(amount, data.currency)
      : amount + (goal.unit ? ' ' + goal.unit : '');
  const gap = Math.max(0, goal.target - current);
  const months = goal.monthly > 0 ? Math.ceil(gap / goal.monthly) : null;
  return (
    <Card onPress={() => actions.goal(goal)}>
      <View style={styles.between}>
        <Txt variant="heading" style={{ flex: 1 }}>
          {goal.title}
        </Txt>
        <Badge label={pillars[goal.pillar].short} />
      </View>
      <Progress value={current / goal.target} />
      <View style={styles.between}>
        <Txt variant="small">
          {format(current)} / {format(goal.target)}
        </Txt>
        <Txt variant="small" color={c.sub}>
          {goal.date}
        </Txt>
      </View>
      <Txt variant="small" color={c.sub}>
        {format(gap)} remaining{months !== null ? ' · ' + months + ' months at planned contributions' : ''}
      </Txt>
    </Card>
  );
}
function BudgetEditor({ month, existing }: { month: string; existing?: State['budgets'][number] }) {
  const data = useData('currency', 'transactions');
  const options = [
    ...new Set([
      'Food',
      'Travel',
      'Shopping',
      ...expenseCategories,
      ...data.transactions
        .filter((t) => ['Expense', 'Card purchase'].includes(t.type))
        .flatMap((t) => t.split?.map((p) => p.category) ?? [t.category]),
    ]),
  ];
  const save = useStore((state) => state.save);
  return (
    <Form
      fields={[input('category', 'Category', { categories: options }), moneyInput('amount', 'Monthly limit')]}
      values={{
        category: existing?.category ?? '',
        amount: existing ? String(existing.amount / unitScale(data.currency)) : '',
      }}
      done={(values) =>
        save((state) => {
          if (!values.category.trim()) throw Error('Choose a category or type your own.');
          const row = budgetSchema.parse({
            id: existing?.id ?? uid(),
            month,
            category: values.category,
            amount: amountMinor(values.amount, state.currency),
          });
          if (
            state.budgets.some(
              (other) =>
                other.month === month && other.category.toLowerCase() === row.category.toLowerCase() && other.id !== row.id
            )
          )
            throw new Error('This budget category already exists for the month.');
          return { ...state, budgets: [...state.budgets.filter((other) => other.id !== row.id), row] };
        })
      }
      remove={
        existing
          ? () => save((state) => ({ ...state, budgets: state.budgets.filter((row) => row.id !== existing.id) }))
          : undefined
      }
    />
  );
}
function FinanceSettings() {
  const data = useData('currency', 'financePlan', 'reserve');
  const save = useStore((state) => state.save);
  const keys = ['salary', 'living', 'sip', 'monthlyRepayment'] as const;
  const shares = (v: Partial<Record<string, string>>) => [0, 1, 2, 3].map((i) => Number(v['share' + i]));
  const labels = ['Take-home salary', 'Estimated living expenses', 'Existing SIPs', 'Planned monthly debt repayment'];
  const values = {
    ...Object.fromEntries(keys.map((key) => [key, String(data.financePlan[key] / unitScale(data.currency))])),
    reserve: String(data.reserve / unitScale(data.currency)),
    months: String(data.financePlan.reserveMonths),
    ...Object.fromEntries(data.financePlan.allocation.map((n, i) => ['share' + i, String(n)])),
  };
  return (
    <Form
      fields={[
        ...keys.map((key, i) => moneyInput(key, labels[i])),
        moneyInput('reserve', 'Cash to keep aside'),
        input('months', 'Emergency fund months', { numeric: true }),
        ...['Investments', 'Business', 'Savings', 'House'].map((label, i) =>
          input('share' + i, label + ' (%)', { numeric: true })
        ),
      ]}
      values={values}
      summary={(v) => {
        const total = shares(v).reduce((a, b) => a + b, 0);
        return (
          <Txt>
            {!Number.isFinite(total)
              ? 'Check your percentages'
              : total === 100
                ? '100% allocated'
                : +Math.abs(total - 100).toFixed(4) + (total < 100 ? '% left to allocate' : '% over the limit')}
          </Txt>
        );
      }}
      done={(values) =>
        save((state) => {
          const allocation = shares(values);
          if (allocation.some((n) => !Number.isFinite(n) || n < 0 || n > 100))
            throw Error('Use percentages between 0 and 100.');
          const total = allocation.reduce((a, b) => a + b, 0);
          if (total !== 100) throw Error('Your shares add up to ' + total + '%. Adjust them to total 100%.');
          const reserveMonths = Number(values.months);
          if (!Number.isInteger(reserveMonths) || reserveMonths < 1 || reserveMonths > 36)
            throw Error('Choose 1 to 36 months of emergency savings.');
          const living = amountMinor(values.living, state.currency);
          const goals = state.goals.map((row) =>
            row.id === 'goal-emergency' ? goalSchema.parse({ ...row, target: reserveMonths * living }) : row
          );
          return {
            ...state,
            reserve: amountMinor(values.reserve, state.currency),
            goals,
            financePlan: {
              salary: amountMinor(values.salary, state.currency),
              living,
              sip: amountMinor(values.sip, state.currency),
              monthlyRepayment: amountMinor(values.monthlyRepayment, state.currency),
              reserveMonths,
              allocation,
            },
          };
        })
      }
    />
  );
}
function StatementImport({ selected = '' }: { selected?: string }) {
  const { show } = useDialog();
  const data = useData('currency');
  const [text, setText] = useState(selected);
  const [review, setReview] = useState<{ base: State; rows: State['transactions'] }>();
  const [choices, pick] = useState<Record<string, string>>({});
  let preview = review?.base;
  const options = review?.rows.map((t) => {
    const items = matches(preview!, t);
    const selected = items.find((x) => x.key === choices[t.id]);
    if (selected) {
      const before = preview!;
      preview = reconcile(before, t, selected.key);
      t = paymentLink(before, preview, t, selected.key);
    }
    return { t, items, selected };
  });
  const [status, setStatus] = useState('');
  const { c } = useTheme();
  return (
    <>
      <Txt variant="small" color={c.sub}>
        Headers: date, title, type, amount, from, to, category, reference. Use exact account names and transaction types,
        positive amounts, and YYYY-MM-DD dates. Reference is optional. Historical repayments are imported even when below
        reserve. Review warnings after import.
      </Txt>
      <Run
        label="Choose CSV file"
        run={async () => {
          const raw = await importFile();
          if (raw !== null) show('Import statement', <StatementImport key={uid()} selected={raw} />);
        }}
      />
      <Field
        label="Statement CSV"
        multiline
        value={text}
        onChangeText={(x) => {
          setText(x);
          setReview(undefined);
          setStatus('');
        }}
      />
      {review && (
        <Card>
          <Section title="Review payments" />
          <Txt>Choose one commitment per payment. Unmatched rows import as ledger entries only.</Txt>
          {options?.map(({ t, items, selected }) =>
            items.length ? (
              <View key={t.id} style={styles.stack}>
                <Txt>
                  {t.day} · {t.title} · {formatMoney(t.amount, data.currency)}
                </Txt>
                {items.map((m) => (
                  <Button
                    key={m.key}
                    mode={selected === m ? 'gold' : 'secondary'}
                    label={
                      (selected === m ? '✓ ' : '') +
                      m.key.split(' ')[0] +
                      ' · ' +
                      m.title +
                      ' · ' +
                      m.day +
                      ' · ' +
                      formatMoney(m.due - t.amount, data.currency) +
                      ' left'
                    }
                    onPress={() => pick({ ...choices, [t.id]: selected === m ? '' : m.key })}
                  />
                ))}
              </View>
            ) : null
          )}
        </Card>
      )}
      {review && (
        <Txt variant="small">
          {options?.filter((x) => x.selected).length} matched of {review.rows.length} new transactions
        </Txt>
      )}
      <Run
        success=""
        label={review ? 'Confirm import' : 'Import transactions'}
        run={async () => {
          const rows = parseCsv(text).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
          if (!rows.length) throw new Error('No CSV rows found.');
          let imported = 0;
          const warnings: string[] = [];
          const base = useStore.getState().data;
          if (review && review.base !== base) {
            setReview(undefined);
            throw new Error('Data changed. Review again.');
          }
          const candidates: State['transactions'] = [];
          const build = (state: State) => {
            const transactions = [...state.transactions];
            const duplicate = duplicateDetector(transactions);
            for (const item of rows) {
              const lookup = (value: string) => {
                if (!value) return '';
                const matches = state.accounts.filter((row) => row.name === value);
                if (matches.length !== 1) throw new Error('Resolve the account name "' + value + '".');
                return matches[0].id;
              };
              const tx = txSchema.parse({
                id: uid(),
                day: item.date,
                title: item.title,
                type: item.type,
                amount: amountMinor(item.amount, data.currency),
                from: lookup(item.from),
                to: lookup(item.to),
                category:
                  item.category ||
                  state.planning?.rules?.find((x) => x.merchant === item.title.trim().toLowerCase())?.category ||
                  'Miscellaneous',
                subcategory: '',
                payment: '',
                notes: '',
                recurring: false,
                essential: true,
                source: item.reference || '',
              });
              if (duplicate(tx)) continue;
              candidates.push(tx);
              const shortfall = validateTransaction({ ...state, transactions }, tx, false);
              if (shortfall)
                warnings.push(
                  tx.day +
                    ' · ' +
                    tx.title +
                    ' left cash ' +
                    formatMoney(shortfall, state.currency) +
                    ' below reserve and essential bills.'
                );
              transactions.push(tx);
              imported++;
            }
            return { ...state, transactions };
          };
          build(base);
          if (!review && candidates.some((t) => matches(base, t).length)) {
            setReview({ base, rows: candidates });
            pick({});
            setStatus('Review matches, then confirm the import.');
            return;
          }
          await useStore.getState().save((s) => {
            if (s !== base) throw new Error('Reopen this import. Data changed.');
            const updated = preview ?? base;
            return {
              ...updated,
              transactions: [
                ...s.transactions,
                ...(options?.map(({ t, selected }) => (selected ? { ...t, notes: t.notes } : t)) ?? candidates),
              ],
            };
          });
          setReview(undefined);
          setStatus(
            imported +
              ' imported · ' +
              (rows.length - imported) +
              ' duplicates skipped' +
              (warnings.length ? '\n' + warnings.join('\n') : '')
          );
        }}
      />
      {!!status && <Txt color={c.good}>{status}</Txt>}
    </>
  );
}
