import { PickerField } from './pickers';
import {progressFor} from './productivity'
import {MoneyTools,Rollover} from './financial-tools'
import {matches,reconcile,paymentLink} from './reconcile'
import { CashPlan, PlanSettings } from './cash-plan';
import { Cards, Investments, Payoff } from './portfolio';
import { cashWindow } from './commitments';
import { alerts } from './money';
import { Switch, Emerald } from './dashboard';
import { budgetPlan, spendable } from './safety';
import { duplicateDetector, worthHistory } from './analytics';
import { History, Page } from './history';
import { useEffect, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useActions } from './actions';
import {
  addDays, amountMinor, balances, budgetSchema, cashFlow, formatMoney, goalSchema, labelDate, isExpense, pillars, todayKey,
  txSchema, uid, unitScale, validateTransaction, type State,
} from './domain';
import { Icon, Button, Badge, Card, Empty, Field, Progress, Row, Section, Txt, styles, useTheme } from './ui';
import { Form, Run, input, useDialog } from './forms';
import { importFile } from './files';
import { parseCsv } from './transfer';
import { useData, useStore } from './store';

type Navigation = {section:string; set:(value:string)=>void};
const ledgerQuery = {table:'transactions'} as const;
export function Ledger({section,set,heading}:Navigation & {heading:ReactNode}) {
  const {transactions,currency} = useData('transactions','currency');
  const [filter,setFilter] = useState('');
  const search = useDeferredValue(filter.trim().toLowerCase());
  const actions = useActions();
  const {show} = useDialog();
  const rows = useMemo(()=>search ? transactions.filter(item=>
    (item.title+' '+item.category+' '+item.type+' '+(item.split?.map(x=>x.category).join(' ')??'')).toLowerCase().includes(search))
    .sort((a,b)=>b.day.localeCompare(a.day)) : transactions,[transactions,search]);
  return <History rows={rows} query={ledgerQuery} filter={search} header={<>
    {heading}
    <Switch options={['Overview','Activity','Budget','Cash plan']} value={section} select={set}/>
    <View style={styles.wrap}><Button label="New transaction" onPress={() => actions.transaction()} icon="add" />
      <Button label="Import statement CSV" mode="secondary" onPress={() => show('Import statement', <StatementImport />)} /></View>
    <Field label="Search transactions" value={filter} onChangeText={setFilter} placeholder="Merchant, category or type" />
  </>} empty={<Empty title="No transactions found" body="Add an actual transaction or import a statement." />}
    render={row=><Row title={row.title} body={row.day+' · '+(row.refundOf?'Refund':row.type)+' · '+(row.split?.map(x=>x.category).join(', ')??row.category)+(row.match?' · Matched':'')}
      icon="receipt-outline" onPress={()=>actions.transaction(undefined,row)} end={<Txt variant="small">{formatMoney(row.amount,currency)}</Txt>}/>}/>;
}

export function Finance({section,set}:Navigation) {
  const data = useData('profile', 'accounts', 'transactions', 'records', 'currency', 'reserve', 'financePlan', 'budgets', 'goals', 'active', 'planning');
  const [month, setMonth] = useState(todayKey(data.profile.zone).slice(0, 7));
  const actions = useActions();
  const { show } = useDialog();
  const { c } = useTheme();
  const zone = data.profile.zone;
  const [instant,tick]=useState(()=>new Date());
  useEffect(()=>{
    const timer=setInterval(()=>tick(new Date()),60000);
    return ()=>clearInterval(timer);
  },[]);
  const today = todayKey(zone,instant);
  const selected = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : today.slice(0, 7);
  const start = selected + '-01';
  const end = addDays(addDays(start, 32).slice(0, 7) + '-01', -1);
  const money = (value: number) => formatMoney(value, data.currency);
  const {accounts,transactions} = data;
  const balancesNow = useMemo(()=>balances({accounts,transactions},today),[accounts,transactions,today]);
  const flow = useMemo(()=>cashFlow({transactions},start,today<end?today:end),[transactions,start,end,today]);
  const plan = data.financePlan;
  const { rows: periodBudget, spending: budgetTotal, previous, surplus } = budgetPlan(data, selected);
  const debt = data.accounts.filter(row => ['Loan','Other liability','Credit card'].includes(row.type)).reduce((sum, row) => sum - Math.min(balancesNow[row.id], 0), 0);
  const emergency = data.accounts.filter(row => row.type === 'Emergency fund').reduce((sum, row) => sum + balancesNow[row.id], 0);
  const cash = data.accounts.filter(row => ['Bank', 'Cash', 'Savings', 'Emergency fund'].includes(row.type)).reduce((sum, row) => sum + balancesNow[row.id], 0);

  const goals = data.goals.filter(row => row.programme === data.active && row.pillar === 'finance');
  const history = useMemo(()=>worthHistory({accounts,transactions},today,30),[accounts,transactions,today]);
  const current = history[29];
  const change = history[0]>0 ? (current/history[0]-1)*100 : null;
  const {available,bills,until,payday} = useMemo(()=>{
    const window=cashWindow(data,today);
    return {...spendable(data,today,cash-emergency,window),until:window.end,payday:window.payday};
  },[data,today,cash,emergency]);
  const insight=useMemo(()=>alerts(data,selected,today),[data,selected,today]);
  const warnings=insight.budgets.filter(b=>b.warning);
  const tools=['Cards','Payoff','Investments'];
  const recent = useMemo(()=>{
    const top: State['transactions'] = [];
    for (const tx of transactions) {
      if (tx.day>today || (top.length===3 && top[2].day>=tx.day)) continue;
      top.push(tx);
      top.sort((a,b)=>b.day.localeCompare(a.day));
      if (top.length>3) top.pop();
    }
    return top;
  },[transactions,today]);
  return <>
    <Switch options={['Overview','Activity','Budget','Cash plan']} value={section} select={set}/>
    {section==='Cash plan'&&<CashPlan today={today} cash={cash-emergency} set={set}/>}
    {section==='Cards'&&<Cards today={today} values={balancesNow}/>}
    {section==='Payoff'&&<Payoff today={today} values={balancesNow}/>}
    {section==='Investments'&&<Investments today={today} values={balancesNow}/>}
    {section === 'Overview' && <>
      <Emerald values={history}>
        <Txt variant="heading" color="#FFF9ED">Net worth</Txt>
        <Txt variant="metric" color="#FFF9ED" style={{fontSize:39,lineHeight:52}}>{money(current)}</Txt>
        <Txt variant="small" color="#CBF7B2" style={{alignSelf:'flex-start',backgroundColor:'#FFFFFF1C',borderRadius:10,paddingHorizontal:9,paddingVertical:3}}>
          {change===null?'30 days':(change>=0?'+':'')+change.toFixed(1)+'% · 30 days'}{data.accounts.some(a=>a.provisional)?' · Provisional':''}
        </Txt>
      </Emerald>
      <Card style={{backgroundColor:c.tint}} label="Safe to spend" onPress={()=>show('Safe to spend',<>
        <Txt>Personal bank, cash and savings · {money(cash-emergency)}</Txt>
        <Txt>Protected reserve · {money(data.reserve)}</Txt>
<Txt>Sinking funds · {money(data.planning?.funds?.reduce((n,x)=>n+x.saved,0)??0)}</Txt>
        <Txt>Unpaid bills, statements and planned outflows through {until} · {money(bills)}</Txt>
        <Txt>Emergency funds and expected income are excluded. {payday?'The window includes payday.':'Schedule a salary in Cash plan to use a pay cycle. Until then the window ends this month.'} Only recorded obligations are covered. Mark paid bills promptly.</Txt>
        {available===null&&<Txt>Verify account openings and unpaid bill amounts to see this estimate.</Txt>}
      </>)}><View style={styles.between}><Txt>Safe to spend  ⓘ</Txt><Txt variant="heading">{available===null?'—':money(available)}</Txt></View>
        <Txt variant="small" color={c.sub}>{payday?'Through payday':'Through month end'} · {labelDate(until)} · {money(bills)} committed</Txt>
      </Card>
      <Button label="Money tools & monthly report" mode="secondary" onPress={()=>show('Money tools',<MoneyTools month={selected}/>)}/>
<View style={styles.between}>{tools.map((t,i)=><Card key={t} label={t} style={{flex:1,padding:10,alignItems:'center',gap:5}} onPress={()=>set(t)}>
        <Icon name={(['card-outline','trending-down-outline','trending-up-outline'] as const)[i]} color={c.gold}/>
        <Txt variant="small">{t}</Txt>
      </Card>)}</View>
      <Card label="Open monthly budget" onPress={()=>set('Budget')}>
        <View style={[styles.between,{flexWrap:'wrap'}]}><Txt variant="heading">{labelDate(start,{month:'long'})} budget</Txt>
          <Txt variant="small">{budgetTotal?money(flow.expenses)+' of '+money(budgetTotal):'Set budget'}</Txt></View>
        <View style={styles.between}><View style={{flex:1}}><Progress height={14} value={budgetTotal?flow.expenses/budgetTotal:0} color={flow.expenses>budgetTotal?c.bad:c.good}/></View>
          <Txt variant="small">{budgetTotal?Math.round(flow.expenses/budgetTotal*100)+'%':'—'}</Txt></View>
      </Card>
      {!!warnings.length&&<Card label="View budget warnings" onPress={()=>set('Budget')}>
        <Txt color={c.bad}>{warnings.length} {warnings.length===1?'category has':'categories have'} reached the {insight.threshold}% warning level</Txt>
        <Txt variant="small">{warnings.map(b=>b.category).join(' · ')}</Txt>
      </Card>}
      <Card style={{gap:3}}><Section title="Recent activity"/>
        {!recent.length&&<Button label="Add entry" onPress={()=>actions.transaction()} icon="add"/>}
        {recent.map(tx=>{
          const income=tx.type==='Income'||tx.type==='Value gain';
          const expense=isExpense(tx.type)||tx.type==='Value loss';
          return <Row key={tx.id} title={tx.title} body={labelDate(tx.day)+' · '+tx.category}
            icon={income?'briefcase-outline':tx.category==='Travel'?'train-outline':expense?'cart-outline':'swap-horizontal-outline'}
            onPress={()=>actions.transaction(undefined,tx)} end={<Txt color={income?c.good:c.text}>{income?'+':expense?'−':''}{money(tx.amount)}</Txt>}/>;
        })}
      </Card>
      <View style={styles.wrap}>{['Accounts','Goals'].map(item=><Button key={item} label={item} mode="secondary" onPress={()=>set(item)}/>)}</View>
      <Txt variant="small" color={c.sub}>History assumes all opening balances applied throughout the chart. Verify provisional balances in Accounts.</Txt>
      <Card>
        <Section title="Monthly cash flow" />
        <PickerField kind="month" label="Month (YYYY-MM)" value={month} onChangeText={setMonth} />
        <Row title="Income" end={<Txt color={c.good}>{money(flow.income)}</Txt>} />
        <Row title="Expenses" end={<Txt>{money(flow.expenses)}</Txt>} />
        <Row title="Savings rate" end={<Txt>{flow.savingsRate === null ? '—' : flow.savingsRate.toFixed(1) + '%'}</Txt>} />
        <Row title="Investment contributions" end={<Txt>{money(flow.investments)}</Txt>} />
        <Row title="Debt principal paid" end={<Txt>{money(flow.debtPaid)}</Txt>} />
        {Object.entries(flow.categories).sort((a, b) => b[1] - a[1]).map(([category, amount]) => <View key={category} style={{ gap: 4 }}>
          <View style={styles.between}><Txt variant="small">{category}</Txt><Txt variant="small">{money(amount)}</Txt></View><Progress value={flow.expenses>0?Math.max(0,Math.min(1,amount / flow.expenses)):0} />
        </View>)}
      </Card>
      <Card>
        <Section title="Financial execution" action={<Button label="Edit targets" mode="text" onPress={() => show('Financial assumptions', <FinanceSettings />)} />} />
        <Row title="Personal debt" body="Compare payoff options including interest" onPress={()=>set('Payoff')} end={<Txt>{money(debt)}</Txt>} />
        <Row title="Protected reserve" end={<Txt>{money(data.reserve)}</Txt>} />
        <Row title="Emergency fund" body={money(plan.living * plan.reserveMonths) + ' target'} end={<Txt>{money(emergency)}</Txt>} />
        <Progress value={plan.living ? emergency / (plan.living * plan.reserveMonths) : 0} />
        <Row title="Cash runway" body="Liquid personal cash ÷ estimated living costs" end={<Txt>{plan.living ? (cash / plan.living).toFixed(1) + ' mo' : '—'}</Txt>} />
        <Row title="Planned monthly surplus" body={periodBudget.length ? 'Salary less budget and planned SIP. Categories named SIP or SIPs count toward the plan.' : 'No budget for this month. Add categories before allocating surplus.'} end={<Txt>{periodBudget.length ? money(surplus) : '—'}</Txt>} />
        {!!periodBudget.length && ['Long-term investments', 'Business capital', 'Additional savings', 'House fund'].map((title, i) =>
          <Row key={title} title={title} body={plan.allocation[i] + '% after debt and emergency fund'} end={<Txt>{money(Math.round(Math.max(0, surplus) * plan.allocation[i] / 100))}</Txt>} />)}
      </Card>
      <Section title="Upcoming bills" action={<Button label="Add bill" mode="text" onPress={() => actions.record('bills')} />} />
      <Card><Page rows={data.records.filter(row => row.kind === 'bills' && row.fields.State !== 'Paid').sort((a, b) => a.day.localeCompare(b.day))} render={row =>
        <Row key={row.id} title={row.title} body={row.day + ' · ' + (row.fields.Verification || 'Unverified')} icon="receipt-outline"
          end={<Txt variant="small">{money(Number(row.fields['Amount (minor units)']||0)-Number(row.fields['Paid (minor units)']||0))}</Txt>} onPress={() => actions.record('bills', row)} />}/></Card>
    </>}
    {section === 'Accounts' && <>
      <Section title="Financial accounts" action={<Button label="New account" icon="add" onPress={() => actions.account()} />} />
      <Card>{data.accounts.map(row => <Row key={row.id} title={row.name} body={row.type + (row.provisional ? ' · Provisional' : '')}
        icon="wallet-outline" end={<Txt variant="small">{money(balancesNow[row.id])}</Txt>} onPress={() => actions.account(row.id)} />)}</Card>
    </>}
    {section === 'Budget' && <>
      <PickerField kind="month" label="Budget month (YYYY-MM)" value={month} onChangeText={setMonth} />
      <Section title="Budget vs actual" action={<Button label="Add category" icon="add" onPress={() => show('Budget category', <BudgetEditor month={selected} />)} />} />
      <Card><Row title="Monthly budget" end={<Txt>{money(budgetTotal)}</Txt>} /><Row title="Logged spending" end={<Txt>{money(flow.expenses)}</Txt>} /></Card>
      <Card><Row title="Alerts and reminders" body={'Warn at '+insight.threshold+'% of each budget'} icon="notifications-outline" onPress={()=>show('Alerts and reminders',<PlanSettings/>)}/>
      {!!insight.trends.length&&<><Section title="Top spending"/>
      {insight.trends.slice(0,3).map(t=><Row key={t.category} title={t.category} body={(t.delta>0?'+':'')+money(t.delta)+' vs '+insight.previous+' through the same day'} end={<Txt>{money(t.amount)}</Txt>}/>)}</>}</Card>
      {insight.budgets.map(row => <Card key={row.id} onPress={() => show('Budget category', <BudgetEditor month={selected} existing={row} />)}>
        <View style={styles.between}><Txt>{row.category}</Txt><Txt variant="small" color={c.sub}>{money(row.spent)} / {money(row.amount)}</Txt></View>
        <Progress value={row.amount ? row.spent / row.amount : row.spent?1:0} />
        {row.warning&&<Txt variant="small" color={c.bad}>{row.spent>row.amount?money(row.spent-row.amount)+' over budget':money(row.amount-row.spent)+' remaining · warning at '+insight.threshold+'%'}</Txt>}
      </Card>)}
      {!periodBudget.length&&!!previous&&<Rollover month={selected}/>}{!periodBudget.length && !!previous && <Button mode="secondary" label={'Copy budget from ' + previous} onPress={() => show('Copy budget from ' + previous, <Run label="Copy editable categories" run={() => useStore.getState().save(state => {
        if (state.budgets.some(row => row.month === selected)) throw new Error('A budget already exists for this month.');
        return { ...state, budgets: [...state.budgets, ...state.budgets.filter(row => row.month === previous).map(row => ({ ...row, amount:row.amount-(row.carried??0),carried:0,id: uid(), month: selected }))] };
      })} />)} />}
    </>}
    {section === 'Goals' && <><Section title="Financial goals" action={<Button label="Add goal" icon="add" onPress={() => actions.goal()} />} />
      {goals.map(goal => <GoalCard key={goal.id} goal={goal} />)}
    </>}
  </>;
}
export function GoalCard({ goal }: { goal: State['goals'][number] }) {
  const data = useData('currency','prefs','tasks','records','taskLogs');
  const current=progressFor(data,goal);
  const actions = useActions();
  const { c } = useTheme();
  const format = (amount: number) => goal.unit === 'money' ? data.prefs?.privacy?'••••':formatMoney(amount, data.currency) : amount + (goal.unit ? ' ' + goal.unit : '');
  const gap = Math.max(0, goal.target - current);
  const months = goal.monthly > 0 ? Math.ceil(gap / goal.monthly) : null;
  return <Card onPress={() => actions.goal(goal)}>
    <View style={styles.between}><Txt variant="heading" style={{ flex: 1 }}>{goal.title}</Txt><Badge label={pillars[goal.pillar].short} /></View>
    <Progress value={current / goal.target} />
    <View style={styles.between}><Txt variant="small">{format(current)} / {format(goal.target)}</Txt><Txt variant="small" color={c.sub}>{goal.date}</Txt></View>
    <Txt variant="small" color={c.sub}>{format(gap)} remaining{months !== null ? ' · ' + months + ' months at planned contributions' : ''}</Txt>
  </Card>;
}
function BudgetEditor({ month, existing }: { month: string; existing?: State['budgets'][number] }) {
  const data = useData('currency');
  const save = useStore(state => state.save);
  return <Form fields={[input('category', 'Category'), input('amount', 'Monthly limit', { numeric: true })]}
    values={{ category: existing?.category ?? '', amount: existing ? String(existing.amount / unitScale(data.currency)) : '' }}
    done={values => save(state => {
      const row = budgetSchema.parse({ id: existing?.id ?? uid(), month, category: values.category, amount: amountMinor(values.amount, state.currency) });
      if (state.budgets.some(other => other.month === month && other.category.toLowerCase() === row.category.toLowerCase() && other.id !== row.id)) throw new Error('This budget category already exists for the month.');
      return { ...state, budgets: [...state.budgets.filter(other => other.id !== row.id), row] };
    })}
    remove={existing ? () => save(state => ({ ...state, budgets: state.budgets.filter(row => row.id !== existing.id) })) : undefined} />;
}
function FinanceSettings() {
  const data = useData('currency', 'financePlan', 'reserve');
  const save = useStore(state => state.save);
  const keys = ['salary', 'living', 'sip', 'monthlyRepayment'] as const;
  const labels = ['Take-home salary', 'Estimated living expenses', 'Existing SIPs', 'Planned monthly debt repayment'];
  const values = { ...Object.fromEntries(keys.map(key => [key, String(data.financePlan[key] / unitScale(data.currency))])),
    reserve: String(data.reserve / unitScale(data.currency)), months: String(data.financePlan.reserveMonths), allocation: data.financePlan.allocation.join(',') };
  return <Form fields={[...keys.map((key, i) => input(key, labels[i], { numeric: true })), input('reserve', 'Minimum protected cash reserve', { numeric: true }),
    input('months', 'Emergency fund months', { numeric: true }), input('allocation', 'Investment, business, savings, house (%)')]} values={values}
    done={values => save(state => {
      const reserveMonths = Number(values.months);
      const living = amountMinor(values.living, state.currency);
      const goals = state.goals.map(row => row.id === 'goal-emergency' ? goalSchema.parse({ ...row, target: reserveMonths * living }) : row);
      return { ...state, reserve: amountMinor(values.reserve, state.currency), goals, financePlan: { salary: amountMinor(values.salary, state.currency), living,
        sip: amountMinor(values.sip, state.currency), monthlyRepayment: amountMinor(values.monthlyRepayment, state.currency),
        reserveMonths, allocation: values.allocation.split(',').map(Number) } };
    })} />;
}
function StatementImport({ selected = '' }: { selected?: string }) {
  const { show } = useDialog();
  const data = useData('currency');
  const [text, setText] = useState(selected);
  const [review,setReview]=useState<{base:State,rows:State['transactions']}>();
  const [choices,pick]=useState<Record<string,string>>({})
  let preview=review?.base
  const options=review?.rows.map(t=>{
    const items=matches(preview!,t)
    const selected=items.find(x=>x.key===choices[t.id])
    if(selected){const before=preview!;preview=reconcile(before,t,selected.key);t=paymentLink(before,preview,t,selected.key)}
    return {t,items,selected}
  })
  const [status, setStatus] = useState('');
  const { c } = useTheme();
  return <>
    <Txt variant="small" color={c.sub}>Headers: date, title, type, amount, from, to, category, reference. Use exact account names and transaction types, positive amounts, and YYYY-MM-DD dates. Reference is optional. Historical repayments are imported even when below reserve. Review warnings after import.</Txt>
    <Run label="Choose CSV file" run={async () => { const raw = await importFile(); if (raw !== null) show('Import statement', <StatementImport key={uid()} selected={raw} />); }} />
    <Field label="Statement CSV" multiline value={text} onChangeText={x=>{setText(x);setReview(undefined);setStatus('')}} />
    {review&&<Card><Section title="Review payments"/><Txt>Choose one commitment per payment. Unmatched rows import as ledger entries only.</Txt>
    {options?.map(({t,items,selected})=>items.length?<View key={t.id} style={styles.stack}><Txt>{t.day} · {t.title} · {formatMoney(t.amount,data.currency)}</Txt>{items.map(m=><Button key={m.key} mode={selected===m?'gold':'secondary'} label={(selected===m?'✓ ':'')+m.key.split(' ')[0]+' · '+m.title+' · '+m.day+' · '+formatMoney(m.due-t.amount,data.currency)+' left'} onPress={()=>pick({...choices,[t.id]:selected===m?'':m.key})}/>)}</View>:null)}
    </Card>}
    {review&&<Txt variant="small">{options?.filter(x=>x.selected).length} matched of {review.rows.length} new transactions</Txt>}
    <Run success="" label={review?'Confirm import':'Import transactions'} run={async () => {
      const rows = parseCsv(text).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      if (!rows.length) throw new Error('No CSV rows found.');
      let imported = 0;
      const warnings: string[] = [];
      const base=useStore.getState().data
      if(review&&review.base!==base){setReview(undefined);throw new Error('Data changed. Review again.')}
      const candidates:State['transactions']=[]
      const build=(state:State)=>{
        const transactions = [...state.transactions];
        const duplicate = duplicateDetector(transactions);
        for (const item of rows) {
          const lookup = (value: string) => {
            if (!value) return '';
            const matches = state.accounts.filter(row => row.name === value);
            if (matches.length !== 1) throw new Error('Resolve the account name "' + value + '".');
            return matches[0].id;
          };
          const tx = txSchema.parse({ id: uid(), day: item.date, title: item.title, type: item.type, amount: amountMinor(item.amount, data.currency),
            from: lookup(item.from), to: lookup(item.to), category: item.category || state.planning?.rules?.find(x=>x.merchant===item.title.trim().toLowerCase())?.category || 'Miscellaneous', subcategory: '', payment: '', notes: '',
            recurring: false, essential: true, source: item.reference || '' });
          if (duplicate(tx)) continue;
          candidates.push(tx)
          const shortfall = validateTransaction({ ...state, transactions }, tx, false);
          if (shortfall) warnings.push(tx.day + ' · ' + tx.title + ' left cash ' + formatMoney(shortfall, state.currency) + ' below reserve and essential bills.');
          transactions.push(tx);
          imported++;
        }
        return { ...state, transactions };
      }
      build(base)
      if(!review&&candidates.some(t=>matches(base,t).length)){
        setReview({base,rows:candidates});pick({});setStatus('Review matches, then confirm the import.');return
      }
      await useStore.getState().save(s=>{
        if(s!==base)throw new Error('Reopen this import. Data changed.')
        const updated=preview??base
        return {...updated,transactions:[...s.transactions,...(options?.map(({t,selected})=>selected?{...t,notes:t.notes}:t)??candidates)]}
      })
      setReview(undefined)
      setStatus(imported + ' imported · ' + (rows.length - imported) + ' duplicates skipped' + (warnings.length ? '\n' + warnings.join('\n') : ''));
    }} />
    {!!status && <Txt color={c.good}>{status}</Txt>}
  </>;
}
