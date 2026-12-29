import { duplicateCommitment } from './reconcile';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  balances,
  addDays,
  amountMinor,
  defaultPlanning,
  formatMoney,
  labelDate,
  scheduleSchema,
  todayKey,
  uid,
  unitScale,
  type Planning,
  type Schedule,
  type State,
} from './domain';
import { personal, projectCash, type CashEvent } from './commitments';
import { settle } from './money';
import { useActions } from './actions';
import { Calendar, Emerald, Switch } from './dashboard';
import { Button, Card, Row, Section, Txt, styles, useTheme } from './ui';
import { dateInput, timeInput, Form, choose, input, moneyInput, useDialog } from './forms';
import { Page } from './history';
import { useData, useStore } from './store';
import { inQuietHours } from './reminder-plan';

export const num = (key: string, label: string) => input(key, label, { numeric: true });
export const updatePlan = (edit: (p: Planning) => Planning) =>
  useStore.getState().save((s) => ({ ...s, planning: edit(s.planning ?? defaultPlanning) }));

export function PlanSettings() {
  const { planning, reminderPermission, quietStart, quietEnd } = useData(
    'planning',
    'reminderPermission',
    'quietStart',
    'quietEnd'
  );
  const plan = planning ?? defaultPlanning;
  return (
    <Form
      fields={[
        num('alert', 'Budget warning (%)'),
        choose('notify', ['No', 'Yes'], 'Remind me on payment dates'),
        timeInput('time', 'Local reminder time (HH:mm)'),
      ]}
      visible={(field, v) => field.key !== 'time' || v.notify === 'Yes'}
      values={{ alert: String(plan.alert), notify: plan.notify ? 'Yes' : 'No', time: plan.time }}
      done={(v) =>
        updatePlan((p) => {
          if (v.notify === 'Yes' && inQuietHours(v.time, quietStart, quietEnd))
            throw new Error('Choose a time outside quiet hours.');
          return { ...p, alert: Number(v.alert), notify: v.notify === 'Yes', time: v.time };
        })
      }
    >
      <Txt>
        Budget warnings appear in Finance. Mobile bill alerts group unpaid bills, card statements and scheduled outflows into
        one private reminder per day.
      </Txt>
      {!reminderPermission && <Txt>To receive reminders, enable notifications under More → Reminders on your phone.</Txt>}
    </Form>
  );
}

function ScheduleEditor({ existing }: { existing?: Schedule }) {
  const { accounts, currency, profile } = useData('accounts', 'currency', 'profile');
  const cash = accounts.filter((a) => personal(a.type));
  const loans = accounts.filter((a) => ['Loan', 'Other liability'].includes(a.type));
  const investments = accounts.filter((a) => ['Investment', 'EPF'].includes(a.type));
  const label = (a: State['accounts'][number]) => a.name + ' · ' + (accounts.indexOf(a) + 1);
  const actions = useActions();
  if (!cash.length)
    return (
      <>
        <Txt>Add a bank, savings or cash account before scheduling payments.</Txt>
        <Button label="Add account" onPress={() => actions.account(undefined, ['Bank', 'Savings', 'Cash'])} />
      </>
    );
  return (
    <Form
      fields={[
        input('title', 'Schedule name'),
        choose(
          'type',
          ['Salary', 'Income', 'Expense', 'Subscription', 'Debt repayment', 'Investment contribution'],
          'Cash flow'
        ),
        moneyInput('amount', 'Amount (' + currency + ')'),
        { ...choose('account', cash.map(label), 'Cash account'), compact: cash.length > 3 },
        choose('loan', loans.length ? loans.map(label) : ['Add a loan in Accounts first'], 'Loan account'),
        choose(
          'investment',
          investments.length ? investments.map(label) : ['Add an investment in Accounts first'],
          'Investment account'
        ),
        input('category', 'Category (optional)', { extra: true }),
        choose('repeat', ['Monthly', 'Weekly', 'Fortnightly', 'Yearly'], 'Frequency'),
        dateInput('day', 'Next due date'),
        { ...dateInput('end', 'Last date (optional)'), extra: true },
        { ...choose('essential', ['Yes', 'No'], 'Protect before extra debt payments'), extra: true },
      ]}
      visible={(field, v) =>
        field.key === 'loan'
          ? v.type === 'Debt repayment'
          : field.key === 'investment'
            ? v.type === 'Investment contribution'
            : field.key !== 'essential' || !['Salary', 'Income'].includes(v.type ?? '')
      }
      values={{
        title: existing?.title ?? '',
        category: existing?.category ?? '',
        type: existing?.type ?? 'Expense',
        repeat: existing?.repeat ?? 'Monthly',
        essential: existing?.essential === false ? 'No' : 'Yes',
        day: existing?.day ?? todayKey(profile.zone),
        end: existing?.end ?? '',
        amount: existing ? String(existing.amount / unitScale(currency)) : '',
        account: cash.map(label)[cash.findIndex((a) => a.id === existing?.account)],
        loan: loans.map(label)[loans.findIndex((a) => a.id === existing?.destination)],
        investment: investments.map(label)[investments.findIndex((a) => a.id === existing?.destination)],
      }}
      done={(v) =>
        updatePlan((p) => {
          if (v.type === 'Salary' && v.day > addDays(todayKey(profile.zone), 366))
            throw new Error('Start salary within the next year.');
          const destination =
            v.type === 'Debt repayment'
              ? loans.find((a) => label(a) === v.loan)?.id
              : v.type === 'Investment contribution'
                ? investments.find((a) => label(a) === v.investment)?.id
                : '';
          if (destination === undefined) throw Error('Add the required account in Accounts first.');
          const rule = scheduleSchema.parse({
            ...v,
            id: existing?.id ?? uid(),
            category: v.category.trim() || v.type,
            amount: amountMinor(v.amount, currency),
            account: cash.find((a) => label(a) === v.account)?.id,
            destination,
            essential: v.essential === 'Yes',
            paid: existing?.day === v.day ? existing.paid : undefined,
            anchor: existing?.day === v.day ? existing.anchor : Number(v.day.slice(-2)),
          });
          const state = useStore.getState().data;
          if (
            duplicateCommitment({ ...state, planning: p }, rule.title, rule.day, rule.amount, rule.id, rule) ||
            state.records.some(
              (b) =>
                b.kind === 'bills' &&
                b.fields.State !== 'Paid' &&
                duplicateCommitment(
                  { ...state, records: [], planning: { ...p, schedules: [rule] } },
                  b.title,
                  b.day,
                  +b.fields['Amount (minor units)'],
                  b.id
                )
            )
          )
            throw new Error('This payment is already scheduled.');
          return { ...p, schedules: [...p.schedules.filter((r) => r.id !== rule.id), rule] };
        })
      }
      remove={
        existing ? () => updatePlan((p) => ({ ...p, schedules: p.schedules.filter((r) => r.id !== existing.id) })) : undefined
      }
    >
      <Txt variant="small">
        Salary sets the next payday. Add each commitment once, either here or in bills. Confirm actual payments when they
        happen. For an EMI, schedule principal here and record interest separately.
      </Txt>
    </Form>
  );
}

function Occurrence({ rule, today }: { rule: Schedule; today: string }) {
  const { currency, accounts, transactions } = useData('currency', 'accounts', 'transactions');
  const outstanding =
    rule.type === 'Debt repayment' ? Math.max(0, -balances({ accounts, transactions }, today)[rule.destination]) : rule.amount;
  const { show } = useDialog();
  const save = useStore((s) => s.save);
  return (
    <>
      <Row
        title={rule.title}
        body={rule.repeat + ' · ' + rule.day + ' · ' + accounts.find((a) => a.id === rule.account)?.name}
      />
      <Button
        label="Edit schedule"
        mode="secondary"
        onPress={() => show('Edit schedule', <ScheduleEditor existing={rule} />)}
      />
      {rule.type === 'Subscription' && (
        <Button
          label="Track cancellation"
          mode="danger"
          onPress={() =>
            show(
              'Cancel subscription',
              <Form
                fields={[]}
                footer="Confirm cancellation"
                done={() =>
                  updatePlan((p) => ({
                    ...p,
                    schedules: p.schedules.filter((r) => r.id !== rule.id),
                    cancelled: [...(p.cancelled ?? []), { ...rule, cancelledOn: today }],
                  }))
                }
              >
                <Txt>Remove future renewals from this forecast. Cancel with the provider separately.</Txt>
              </Form>
            )
          }
        />
      )}
      <Form
        fields={[
          choose('action', ['Record', 'Skip'], 'This occurrence'),
          moneyInput('amount', 'Actual amount'),
          dateInput('day', 'Posted on'),
        ]}
        visible={(f, v) => f.key === 'action' || v.action !== 'Skip'}
        values={{
          day: today,
          amount: String(Math.min(rule.amount - (rule.paid ?? 0), outstanding) / unitScale(currency)),
        }}
        footer="Confirm occurrence"
        done={(v) =>
          save((s) =>
            settle(
              s,
              rule,
              today,
              v.action === 'Skip' ? 'skip' : 'post',
              v.action === 'Skip' ? rule.amount : amountMinor(v.amount, currency),
              v.day
            )
          )
        }
      >
        <Txt variant="small">
          A partial expense or subscription keeps the remainder due. Skip advances the schedule without posting a transaction.
        </Txt>
      </Form>
    </>
  );
}

export function CashPlan({ today, cash, set }: { today: string; cash: number; set: (s: string) => void }) {
  const data = useData('accounts', 'currency', 'planning', 'records', 'reserve', 'transactions');
  const { c } = useTheme();
  const { show } = useDialog();
  const actions = useActions();
  const [horizon, select] = useState('30 days');
  const [dateFilter, filter] = useState('');
  const forecast = useMemo(() => projectCash(data, today, cash, data.reserve), [data, today, cash]);
  const length = parseInt(horizon, 10);
  const days = forecast.days.slice(0, length + 1);
  const end = days[length];
  const money = (v: number) => formatMoney(v, data.currency);
  const events = forecast.events.filter((e) => (dateFilter ? e.day === dateFilter : e.day <= end.day));
  const rules = data.planning?.schedules ?? [];
  const subscriptions = new Set(rules.filter((r) => r.type === 'Subscription').map((r) => r.id));
  const renewals = forecast.events.filter((e) => e.kind === 'Schedule' && subscriptions.has(e.id) && e.day <= end.day);
  const focus = dateFilter && dateFilter >= today ? dateFilter : today;
  const open = (rule: Schedule) => show('Scheduled payment', <Occurrence rule={rule} today={today} />);
  function view(e: CashEvent) {
    if (e.kind === 'Bill')
      actions.record(
        'bills',
        data.records.find((r) => r.id === e.id)
      );
    if (e.kind === 'Ledger')
      actions.transaction(
        undefined,
        data.transactions.find((t) => t.id === e.id)
      );
    if (e.kind === 'Statement') set('Cards');
    if (e.kind === 'Schedule') {
      const rule = rules.find((r) => r.id === e.id)!;
      if (e.day === rule.day) open(rule);
      else
        show(
          'Future occurrence',
          <>
            <Row title={e.title} body={e.day} end={<Txt>{money(e.amount)}</Txt>} />
            <Txt>Review the earlier occurrence first.</Txt>
            <Button label={'Review ' + rule.day} onPress={() => open(rule)} />
          </>
        );
    }
  }
  const last = forecast.days[90].day;
  return (
    <>
      <Switch
        options={['30 days', '60 days', '90 days']}
        value={horizon}
        select={(v) => {
          select(v);
          filter('');
        }}
      />
      {forecast.invalid ? (
        <Card>
          <Txt color={c.bad}>Check bill amounts or reset schedules over ten years old to see a reliable forecast.</Txt>
        </Card>
      ) : (
        <Emerald values={days.map((d) => d.balance)}>
          <Txt color="#CBF7B2">Projected cash · {labelDate(end.day)}</Txt>
          <Txt color="#FFF9ED" variant="metric">
            {money(end.balance)}
          </Txt>
          <Txt color="#FFF9ED" variant="small">
            {forecast.breach && forecast.breach.day <= end.day
              ? 'Below reserve on ' + forecast.breach.day
              : 'Above or at reserve throughout'}
          </Txt>
        </Emerald>
      )}
      <Txt variant="small" color={c.sub}>
        {data.accounts.some((a) => personal(a.type) && a.provisional) ? 'Provisional balances. ' : ''}Estimated daily closing
        cash excludes emergency savings. Overdue outflows count today. Past unconfirmed income is excluded. Only listed
        commitments and ledger entries are included.
      </Txt>
      <View style={styles.wrap}>
        <Button label="New schedule" icon="add" onPress={() => show('New schedule', <ScheduleEditor />)} />
        <Button label="Add bill" mode="secondary" onPress={() => actions.record('bills')} />
      </View>
      <Card>
        <Section title="Recurring payments" />
        {data.planning?.cancelled?.map((r) => (
          <Row key={r.id} title={r.title} body={'Cancelled · ' + r.cancelledOn} />
        ))}
        {renewals.slice(0, 5).map((e) => (
          <Row
            key={e.id + e.day}
            title={'Renews · ' + e.title}
            body={e.day + ' · ' + money(-e.amount)}
            onPress={() => open(rules.find((r) => r.id === e.id)!)}
          />
        ))}
        {!!subscriptions.size && (
          <Row
            title="Subscriptions"
            body={renewals.length + ' renewals due through ' + labelDate(end.day)}
            end={<Txt>{money(renewals.reduce((sum, r) => sum - r.amount, 0))}</Txt>}
          />
        )}
        {!rules.length && (
          <Txt variant="small">
            Schedule a salary, rent, loan payment or SIP. Tap a schedule to record or skip the next occurrence.
          </Txt>
        )}
        <Page
          rows={[...rules].sort((a, b) => a.day.localeCompare(b.day))}
          render={(r) => (
            <Row
              key={r.id}
              title={r.title}
              body={r.type + ' · ' + r.repeat + ' · ' + r.day}
              end={<Txt color={r.day < today ? c.bad : c.text}>{money(r.amount - (r.paid ?? 0))}</Txt>}
              onPress={() => open(r)}
            />
          )}
        />
        <Row
          title="Alerts and reminders"
          icon="notifications-outline"
          onPress={() => show('Alerts and reminders', <PlanSettings />)}
        />
      </Card>
      <Card>
        <View style={styles.between}>
          <Button
            label="Earlier"
            mode="text"
            disabled={focus.slice(0, 7) <= today.slice(0, 7)}
            onPress={() =>
              filter(
                addDays(focus.slice(0, 7) + '-01', -1).slice(0, 7) === today.slice(0, 7)
                  ? today
                  : addDays(focus.slice(0, 7) + '-01', -1).slice(0, 7) + '-01'
              )
            }
          />
          <Txt>{labelDate(focus, { month: 'short', year: 'numeric' })}</Txt>
          <Button
            label="Later"
            mode="text"
            disabled={focus.slice(0, 7) >= last.slice(0, 7)}
            onPress={() => filter(addDays(focus.slice(0, 7) + '-01', 32).slice(0, 7) + '-01')}
          />
        </View>
        <Calendar
          month
          day={focus}
          select={filter}
          marked={new Set(forecast.events.map((e) => e.day))}
          min={today}
          max={last}
        />
        <Section
          title={dateFilter ? labelDate(dateFilter) : 'Due & upcoming'}
          action={dateFilter ? <Button label="See all" mode="text" onPress={() => filter('')} /> : undefined}
        />
        {dateFilter && !forecast.invalid && (
          <Txt variant="small">Projected close · {money(forecast.days.find((d) => d.day === dateFilter)?.balance ?? 0)}</Txt>
        )}
        {!events.length && <Txt variant="small">No scheduled cash movements.</Txt>}
        <Page
          rows={events}
          render={(e) => (
            <Row
              key={JSON.stringify([e.kind, e.id, e.day])}
              title={e.title}
              body={(e.day < today ? 'Overdue · ' : '') + e.day + ' · ' + e.kind}
              onPress={() => view(e)}
              end={<Txt color={e.amount > 0 ? c.good : c.text}>{money(e.amount)}</Txt>}
            />
          )}
        />
      </Card>
    </>
  );
}
