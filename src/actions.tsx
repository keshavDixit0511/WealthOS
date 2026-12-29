import {adjustLink} from './daily/quick'
import {unlink,duplicateCommitment} from './reconcile'
import {draft,stepsFor} from './productivity'
import { merchantCategories } from './money';
import { AttachmentEditor } from './attachment-editor';
import { lazy, useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  accountSchema, activityKinds, addDays, cashFlow, checkInKinds, checkInSchema, criteria, expenseCategories, formatMoney, findOverlap, goalSchema, habitHistory, habitSchema, labelDate,
  officialDay, pillarIds, pillars, recordSchema, results, scorePeriod, scoreSchema, scoreValue, statuses, planOccurrences, taskSchema, taskStatus, actionableTask, todayKey, transactionTypes, txSchema, uid,
  unitScale, amountMinor, validateRecordMoney, validateTransaction, type CheckInKind, type Goal, type Habit, type RecordItem, type Score, type Task, type Tx,
} from './domain';
import { modules, validateFields, type Field as ModuleField, type ModuleKey } from './catalog';
import { dateInput, timeInput, recordInput, choose, Form, input, useDialog, type FormField } from './forms';
import { useData, useStore } from './store';
import { displayTime, usePlanner } from './planner';
import { Badge, Button, Card, Field, Row, Segments, Txt, styles, useTheme, type IconName } from './ui';

const PaymentTools = lazy(() => import('./financial-tools').then(m => ({ default: m.PaymentTools })));
const note = (key = 'notes', label = 'Notes') => input(key, label, { multiline: true });
const num = (key: string, label?: string) => input(key, label, { numeric: true });
const selectPillar = choose('pillar', pillarIds, 'Pillar');
const yesNo = ['Yes', 'No'] as const;

function replace<T extends { id: string }>(rows: T[], row: T) {
  return rows.some(item => item.id === row.id) ? rows.map(item => item.id === row.id ? row : item) : [row, ...rows];
}

export function useActions() {
  const { show } = useDialog();
  return useMemo(()=>({
    task: (day: string, existing?: Task) => show(existing ? 'Edit task' : 'New task', <TaskEditor day={day} existing={existing} />),
    transaction: (kind?: Tx['type'], existing?: Tx, target?: string) => show(existing ? 'Edit transaction' : 'New transaction', <TransactionEditor target={target} initialType={kind} existing={existing} />),
    account: (existing?: string) => show(existing ? 'Edit account' : 'New account', <AccountEditor accountId={existing} />),
    goal: (existing?: Goal) => show(existing ? 'Edit goal' : 'New goal', <GoalEditor existing={existing} />),
    habit: (day: string, existing?: Habit) => show(existing ? 'Edit habit' : 'New habit', <HabitEditor day={day} existing={existing} />),
    habitLog: (habit: Habit, day: string) => show(habit.title, <HabitLogEditor habit={habit} day={day} />),
    score: (day: string) => show('Daily performance', <ScoreEditor day={day} />),
    checkIn: (day: string, kind: CheckInKind) => show(kind, <CheckInEditor day={day} kind={kind} />),
    record: (kind: ModuleKey, existing?: RecordItem, prefill?: Record<string, string>) => show(existing ? 'Edit ' + existing.title : modules[kind].name, <RecordEditor kind={kind} existing={existing} prefill={prefill} quick={!existing && !prefill && Object.values(activityKinds).some(k => kind === k)} />),
    expense: () => show('Log expense', <TransactionEditor initialType="Expense" quick />),
    study: () => show('Log study', <RecordEditor kind="study" quick />),
    quick: () => show('Log something', <QuickAdd />),
  }),[show]);
}

function TaskEditor({ day, existing }: { day: string; existing?: Task }) {
  const save = useStore(state => state.save);
  const [advanced, setAdvanced] = useState(false);
  const data=useData('active','tasks','goals')
  const [deps,toggle]=useState(existing?.prerequisites??[])
  const goals=data.goals.filter(g=>g.programme===(existing?.programme??data.active)&&['tasks','minutes','hours'].includes(g.unit))
  const names=goals.map((g,i)=>g.title+' · '+g.unit+' '+(i+1))
  const [search,filter]=useState('')
  const choices=data.tasks.filter(t=>t.programme===(existing?.programme??data.active)&&t.id!==existing?.id&&!t.inbox&&!t.template)
  const labels=choices.map((t,i)=>t.title+' · '+(i+1))
  const shown=labels.filter(x=>x.toLowerCase().includes(search.toLowerCase())).slice(0,30)
  const current=labels[choices.findIndex(t=>t.id===existing?.blockedBy)]
  if(current&&!shown.includes(current))shown.unshift(current)
  const values: Record<string, string> = existing ? {
    tags:existing.tags?.join(', ')??'',linked:names[goals.findIndex(x=>x.id===existing.goalId)]??'None',until:existing.until??'',fixed:existing.fixed?'Fixed':'Flexible',deadline:existing.deadline??'',steps:existing.steps?.join('\n')??'',days:existing.days?.join(',')??'',interval:String(existing.interval??2),blockedBy:labels[choices.findIndex(t=>t.id===existing.blockedBy)]??'None',
    alert:existing.alert==null?'Default':existing.alert?'On':'Off',title: existing.title, pillar: existing.pillar, day: existing.day, time: existing.time,
    end: existing.end, priority: existing.priority, status: existing.status, repeat: existing.repeat,
    minutes: String(existing.minutes), actual: String(existing.actual), eligibility: existing.eligibility ? 'Yes' : 'No',
    goal: existing.goal, dependency: existing.dependency, notes: existing.notes,
  } : { day, priority: 'Medium' };
  return <Form fields={[input('title', 'Task title'), selectPillar, dateInput(), timeInput('time', 'Start time (optional)'), choose('alert',['Default','On','Off'],'Timed alert · enable notifications in More'),num('minutes', 'Planned minutes (optional)'), timeInput('end', 'End time (optional)'),
    choose('priority', ['High', 'Medium', 'Low'], 'Priority'), choose('status', statuses, 'Status'), choose('repeat', ['Once', 'Daily', 'Weekdays', 'Weekly','Monthly','Custom','Interval'], 'Repeat'),
    dateInput('until','Repeat through (optional)'),input('tags','Tags · comma separated'),choose('linked',['None',...names],'Track a goal in tasks, minutes or hours'),input('days','Weekdays · 0 Sun to 6 Sat, comma separated', { picker: 'weekdays' }),num('interval','Every N days'),dateInput('deadline','Deadline (optional)'),choose('fixed',['Flexible','Fixed'],'Scheduling'),input('steps','Subtasks · one per line',{multiline:true}),choose('blockedBy',['None',...shown],'Wait for'),
    num('actual', 'Actual minutes'), choose('eligibility', yesNo, 'Eligible for score'), input('goal', 'Associated goal'), input('dependency', 'Dependency'), note()]}
    visible={(field,v) => advanced ? (field.key==='until'?v.repeat!=='Once':field.key==='days'?v.repeat==='Custom':field.key==='interval'?v.repeat==='Interval':true) : ['title', 'pillar', 'day', 'time', 'minutes'].includes(field.key)}
    values={values}
    done={values => save(state => {
      const row = taskSchema.parse({ ...existing,...values,alert:values.alert==="On"?true:values.alert==="Off"?false:undefined,snooze:undefined,inbox:false,deadline:values.deadline||undefined,...stepsFor(existing,values.steps),until:values.repeat!=='Once'&&values.until||undefined,tags:values.tags.split(',').map(x=>x.trim()).filter(Boolean),goalId:goals[names.indexOf(values.linked)]?.id,prerequisites:deps.filter(id=>id!==choices[labels.indexOf(values.blockedBy)]?.id),blockedBy:choices[labels.indexOf(values.blockedBy)]?.id,days:values.days?values.days.split(',').map(Number):[],interval:Number(values.interval||2),fixed:values.fixed==='Fixed', id: existing?.id ?? uid(), programme: existing?.programme ?? state.active,
        moves: state.tasks.find(task => task.id === existing?.id)?.moves, actual: Number(values.actual), minutes: Number(values.minutes), eligibility: values.eligibility === 'Yes' });
      if((row.blockedBy||row.prerequisites?.length)&&row.status!==existing?.status&&['In progress','Completed','Partially completed'].includes(row.status))throw new Error('Set a planned status and complete the dependency first.')
      if(existing&&state.timer?.task===existing.id)throw new Error('End the active timer before editing this task.')
      if(existing&&(existing.day!==row.day||row.repeat!==existing.repeat)&&(existing.moves||existing.slots||state.records.some(r=>r.plan?.task===existing.id)||Object.keys(state.taskLogs).some(k=>k.startsWith(existing.id+':'))))throw new Error('Use Move to preserve logged occurrences. Duplicate to start a new series.')
      const collision = findOverlap(state, row);
      if (collision) throw new Error('Schedule overlaps with ' + collision.title + '.');
      return { ...state, tasks: replace(state.tasks, row) };
    })}
    remove={existing ? () => save(state => ({ ...state, tasks: state.tasks.filter(row => row.id !== existing.id),
      taskLogs: Object.fromEntries(Object.entries(state.taskLogs).filter(([key]) => !key.startsWith(existing.id + ':'))),
      records: state.records.map(row => row.plan?.task === existing.id ? { ...row, plan: undefined } : row),
    })) : undefined}>
    {advanced&&choices.length>1&&<><Txt>Additional prerequisites</Txt><View style={styles.wrap}>{shown.map(x=>{const id=choices[labels.indexOf(x)].id;return <Button key={id} mode={deps.includes(id)?'gold':'secondary'} label={(deps.includes(id)?'✓ ':'')+x} onPress={()=>toggle(deps.includes(id)?deps.filter(k=>k!==id):[...deps,id])}/>})}</View></>}
    {advanced&&choices.length>30&&<Field label="Filter dependencies · first 30 matches" value={search} onChangeText={filter}/>}
    <Button label={advanced ? 'Fewer options' : 'More options'} mode="text" onPress={() => setAdvanced(!advanced)} />
  </Form>;
}

function TransactionEditor({ initialType, existing, target, quick = false }: { target?: string; initialType?: Tx['type']; existing?: Tx; quick?: boolean }) {
  const data = useData('profile', 'currency', 'accounts','transactions','planning');
  const suggest=useMemo(()=>merchantCategories(data.transactions),[data.transactions]);
  const save = useStore(state => state.save);
  const aliases = data.accounts.map((row, i) => row.name + ' · ' + (i + 1));
  const byAlias = (label: string) => data.accounts[aliases.indexOf(label)]?.id ?? '';
  const alias = (id?: string) => aliases[data.accounts.findIndex(row => row.id === id)] ?? 'None';
  const [expanded, setExpanded] = useState(false);
  const [kind, setKind] = useState<Tx['type']>(existing?.type ?? initialType ?? 'Expense');
  const noFrom = kind === 'Income' || kind === 'Value gain';
  const noTo = ['Expense', 'Card purchase', 'Loan interest', 'Value loss'].includes(kind);
  const { c } = useTheme();
  return <>
    {(!quick || expanded) && <TypeSelect kind={kind} set={setKind} />}
    {quick && <Button label={expanded ? 'Fewer details' : 'More details'} mode="text" onPress={() => setExpanded(!expanded)} />}
    {existing && <><PaymentTools t={existing}/><TransactionAttachment id={existing.id} /></>}
    <Form fields={[input('title', 'Merchant or description'), num('amount', 'Amount (' + data.currency + ')'), dateInput(),
      ...(!noFrom ? [choose('from', ['None', ...aliases], 'From account')] : []),
      ...(!noTo ? [choose('to', ['None', ...aliases], 'To account')] : []),
      input('category', 'Category', { placeholder: expenseCategories.slice(0, 4).join(', '), suggest: v=>!existing && ['Expense','Card purchase'].includes(kind)?data.planning?.rules?.find(x=>x.merchant===(v.title??'').trim().toLowerCase())?.category??suggest(v.title??''):undefined }), input('subcategory', 'Subcategory'), input('payment', 'Payment method'),
      choose('essential', yesNo, 'Essential'), choose('recurring', ['No', 'Yes'], 'Recurring label only · schedule in Cash plan'), choose('override',['No','Yes'],'Allow a card payment below reserve'), note()]}
      visible={field => field.key==='override' ? kind==='Card repayment' : !quick || expanded || ['title', 'amount', 'from', 'to', 'category'].includes(field.key)}
      values={{title:existing?.title??'',notes:existing?.notes??'',payment:existing?.payment??'',subcategory:existing?.subcategory??'', from: existing ? alias(existing.from) : aliases[0] ?? 'None', to: alias(existing?.to??target),
        day: existing?.day ?? todayKey(data.profile.zone), category: existing?.category ?? 'Miscellaneous',
        amount: existing ? String(existing.amount / unitScale(data.currency)) : '', essential: existing?.essential === false ? 'No' : 'Yes', recurring: existing?.recurring ? 'Yes' : 'No' }}
      done={values => save(state => {
        const tx = txSchema.parse({ ...existing,...values, id: existing?.id ?? uid(), type: kind, amount: amountMinor(values.amount, state.currency),
          from: noFrom ? '' : byAlias(values.from), to: noTo ? '' : byAlias(values.to), essential: values.essential === 'Yes',
          recurring: values.recurring === 'Yes', source: existing?.source ?? '', attachment: state.transactions.find(item => item.id === existing?.id)?.attachment });
        if(existing?.match&&['amount','from','to','type','day'].some(k=>existing[k as keyof Tx]!==tx[k as keyof Tx]))throw new Error('Undo the match before changing the payment.')
        const gap=validateTransaction(state, tx);
        if (gap && tx.type==='Card repayment' && values.override!=='Yes') throw new Error('This card payment leaves a shortfall of '+formatMoney(gap,state.currency)+' against reserves and essential payments. Review or explicitly allow it.');
        return { ...state, transactions: existing ? replace(state.transactions, tx) : [...state.transactions, tx] };
      })}
      remove={existing ? () => save(state=>unlink(state,existing.id,true)) : undefined}>
      {kind === 'Debt repayment' && <Txt variant="small" color={c.sub}>The protected reserve and unpaid essential bills are checked before saving.</Txt>}
    </Form>
  </>;
}
function TransactionAttachment({ id }: { id: string }) {
  const name = useStore(state => state.data.transactions.find(row => row.id === id)?.attachment ?? '');
  const save = useStore(state => state.save);
  return <AttachmentEditor name={name} photoOnly={false} update={attachment => save(state => ({
    ...state, transactions: state.transactions.map(row => row.id === id ? { ...row, attachment } : row),
  }))} />;
}
function TypeSelect({ kind, set }: { kind: Tx['type']; set: (kind: Tx['type']) => void }) {
  const [open, toggle] = useState(false);
  return <Card>
    <Row title={kind} body="Transaction type" icon="swap-horizontal-outline" onPress={() => toggle(!open)} />
    {open && transactionTypes.map(type => <Button key={type} label={type} mode={kind === type ? 'gold' : 'secondary'} onPress={() => { set(type); toggle(false); }} />)}
  </Card>;
}
function AccountEditor({ accountId }: { accountId?: string }) {
  const data = useData('accounts', 'currency');
  const save = useStore(state => state.save);
  const existing = data.accounts.find(row => row.id === accountId);
  return <Form fields={[input('name', 'Account name'), choose('type', ['Bank', 'Cash', 'Credit card', 'Loan', 'Investment', 'EPF', 'Savings', 'Emergency fund', 'Business', 'Other asset', 'Other liability'], 'Account type'),
    num('opening', 'Opening balance · negative for debt'), choose('provisional', ['Yes', 'No'], 'Provisional balance'), note()]}
    values={existing ? { ...existing, opening: String(existing.opening / unitScale(data.currency)), provisional: existing.provisional ? 'Yes' : 'No' } : { opening: '0' }}
    done={values => save(state => ({ ...state, accounts: replace(state.accounts, accountSchema.parse({
      ...values, id: existing?.id ?? uid(), opening: amountMinor(values.opening, state.currency), provisional: values.provisional === 'Yes',
    })) }))}
    remove={existing ? () => save(state => {
      if (state.transactions.some(row => row.from === existing.id || row.to === existing.id)) throw new Error('This account has ledger history. Delete or move its transactions first.');
      return { ...state, accounts: state.accounts.filter(row => row.id !== existing.id) };
    }) : undefined} />;
}
function GoalEditor({ existing }: { existing?: Goal }) {
  const data = useData('profile', 'currency');
  const save = useStore(state => state.save);
  const today = todayKey(data.profile.zone);
  const convert = (value?: number) => value === undefined ? '' : String(value / (existing?.unit === 'money' ? unitScale(data.currency) : 1));
  return <Form fields={[input('title', 'Goal title'), selectPillar, input('unit', 'Unit · money, tasks, minutes, hours or custom'),
    num('target', 'Target amount'), num('current', 'Current amount'), num('monthly', 'Monthly contribution'), dateInput('date', 'Target date'), note()]}
    values={{ ...existing, target: convert(existing?.target), current: convert(existing?.current), monthly: convert(existing?.monthly), date: existing?.date ?? today }}
    done={values => save(state => {
      const parse = (value: string) => values.unit === 'money' ? amountMinor(value || '0', state.currency) : Number(value);
      const row = goalSchema.parse({ ...values, id: existing?.id ?? uid(), programme: existing?.programme ?? state.active,
        target: parse(values.target), current: parse(values.current), monthly: parse(values.monthly) });
      return { ...state, goals: replace(state.goals, row) };
    })}
    remove={existing ? () => save(state => ({ ...state, goals: state.goals.filter(row => row.id !== existing.id),tasks:state.tasks.map(t=>t.goalId===existing.id?{...t,goalId:undefined}:t) })) : undefined} />;
}
function HabitEditor({ day, existing }: { day: string; existing?: Habit }) {
  const save = useStore(state => state.save);
  return <Form fields={[input('title', 'Habit title'), selectPillar, dateInput('start', 'Start date'), input('weekdays', 'Days · 0 Sun, 1 Mon … 6 Sat', { picker: 'weekdays' })]}
    values={{ ...existing, start: existing?.start ?? day, weekdays: existing?.weekdays.join(',') ?? '0,1,2,3,4,5,6' }}
    done={values => save(state => ({ ...state, habits: replace(state.habits, habitSchema.parse({
      ...values, id: existing?.id ?? uid(), programme: existing?.programme ?? state.active, weekdays: [...new Set(values.weekdays.split(',').filter(item => item.trim()).map(Number))],
    })) }))}
    remove={existing ? () => save(state => ({ ...state, habits: state.habits.filter(row => row.id !== existing.id), habitLogs: state.habitLogs.filter(row => row.habit !== existing.id) })) : undefined} />;
}
function HabitLogEditor({ habit, day }: { habit: Habit; day: string }) {
  const id = habit.id + ':' + day;
  const data = useData('habitLogs');
  const { c } = useTheme();
  const { current: streak, history } = habitHistory(data, habit, day);
  const current = useStore(state => state.data.habitLogs.find(row => row.id === id));
  const save = useStore(state => state.save);
  return <Form fields={[choose('status', ['Complete', 'Missed', 'Rest', 'Excused'], 'Result'), note('reason', 'Reason or notes')]} values={current}
    done={values => save(state => ({ ...state, habitLogs: replace(state.habitLogs, { id, habit: habit.id, day, status: values.status as 'Complete', reason: values.reason }) }))}
    remove={current ? () => save(state => ({ ...state, habitLogs: state.habitLogs.filter(row => row.id !== id) })) : undefined}>
    <View style={styles.between}><Badge label={labelDate(day)} /><Txt variant="small" color={c.sub}>Recent streak · {streak} scheduled completions</Txt></View>
    <View style={styles.wrap}>{history.map(row => <View key={row.day} accessible accessibilityLabel={labelDate(row.day) + ' ' + row.status}
      style={{ backgroundColor: row.status === 'Complete' ? c.good + '70' : row.status === 'Missed' ? c.bad + '58' : row.status === 'Unreported' ? c.muted : c.bg, borderRadius: 5, width: 18, height: 18, borderWidth: 1, borderColor: c.line }} />)}</View>
  </Form>;
}
function ScoreEditor({ day }: { day: string }) {
  const data = useData('programmes', 'active', 'profile', 'scores', 'weights', 'rule');
  const save = useStore(state => state.save);
  const { c } = useTheme();
  const [pillar, setPillar] = useState('Career');
  const programme = data.programmes.find(row => row.id === data.active)!;
  if (!officialDay(programme, day)) return <Txt color={c.sub}>Official scores are available from {programme.start} through {programme.end}. You can log preparation activities and check-ins.</Txt>;
  if (day > todayKey(data.profile.zone)) return <Txt color={c.sub}>Log this score on or after {labelDate(day)}.</Txt>;
  const existing = data.scores.find(row => row.day === day && row.programme === data.active);
  const base: Score['components'] = existing?.components ?? criteria.map(item => ({ ...item, points: data.weights[item.id], status: 'Unreported', fraction: 0.5 }));
  const fields = base.flatMap(item => [choose(item.id, results, item.label + ' · ' + item.points + ' pts'), num(item.id + '-fraction', 'Partial completion % · ' + item.label)]);
  const selected = pillarIds.find(id => pillars[id].short === pillar)!;
  return <Form fields={[...fields, note('note', 'Correction or review notes')]}
    visible={(field, values) => field.key === 'note' ||
      (field.key.startsWith(selected) && (!field.key.endsWith('-fraction') || values[field.key.replace('-fraction', '')] === 'Partial'))}
    values={{ ...Object.fromEntries(base.flatMap(item => [[item.id, item.status], [item.id + '-fraction', String(item.fraction * 100)]])), note: existing?.note ?? '' }}
    done={values => save(state => {
      const previous = state.scores.find(row => row.day === day && row.programme === data.active);
      const row = scoreSchema.parse({ id: existing?.id ?? uid(), programme: data.active, day, note: values.note, rule: existing?.rule ?? data.rule,
        savedAt: new Date().toISOString(), components: base.map(item => ({ ...item, status: values[item.id], fraction: Number(values[item.id + '-fraction']) / 100 })) });
      return { ...state, scores: replace(state.scores, row), scoreAudit: previous ? [...state.scoreAudit, previous] : state.scoreAudit };
    })}>
    <Badge label={labelDate(day)} />
    <Txt variant="small" color={c.sub}>Choose a pillar to report results. Rest and excused criteria are excluded from the score calculation.</Txt>
    <Segments options={pillarIds.map(id => pillars[id].short)} value={pillar} select={setPillar} />
  </Form>;
}
function CheckInEditor({ day, kind }: { day: string; kind: CheckInKind }) {
  const data = useData('active', 'checkIns', 'scores', 'programmes', 'tasks', 'taskLogs', 'records', 'currency', 'transactions','prefs');
  const actions = useActions();
  const { c } = useTheme();
  const id = data.active + ':' + day + ':' + kind;
  const current = data.checkIns.find(row => row.id === id);
  const save = useStore(state => state.save);
  const week = scorePeriod(data, addDays(day, -6), day);
  const month = scorePeriod(data, day.slice(0, 7) + '-01', day);
  const programme = data.programmes.find(row => row.id === data.active)!;
  const annual = scorePeriod(data, programme.start, day);
  const yesterday = data.scores.find(row => row.day === addDays(day, -1) && row.programme === data.active);
  const tasks = planOccurrences(data, day);
  const flow = cashFlow(data, day.slice(0, 7) + '-01', day);
  const completed = tasks.filter(({ task, original }) => taskStatus(data, task, original) === 'Completed');
  const avg = kind === 'Weekly review' ? week : kind === 'Monthly review' ? month : kind === 'Quarterly review' ?
    scorePeriod(data, day.slice(0, 4) + '-' + String(Math.floor((Number(day.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, '0') + '-01', day) : annual;
  const labels = {
    'Morning briefing': ['Today’s top priorities and commitments', 'Obstacles and budget availability', 'Schedule and next action'],
    'Afternoon checkpoint': ['Completed work', 'Delays or distractions', 'What remains and schedule adjustments'],
    'Nightly debrief': ['Completed work across the five pillars', 'Challenges and lessons', 'Sleep plan and tomorrow’s priorities'],
  }[kind as 'Morning briefing' | 'Afternoon checkpoint' | 'Nightly debrief'] ?? ['Results and achievements', 'Missed commitments and causes', 'Next period’s plan'];
  return <Form fields={[note('wins', labels[0]), note('obstacles', labels[1]), note('next', labels[2])]} values={current}
    done={values => save(state => {
      if (![values.wins, values.obstacles, values.next].some(item => item.trim())) throw new Error('Write at least one check-in note.');
      return { ...state, checkIns: replace(state.checkIns, checkInSchema.parse({ ...values, id, programme: state.active, day, kind, savedAt: new Date().toISOString() })) };
    })}
    remove={current ? () => save(state => ({ ...state, checkIns: state.checkIns.filter(row => row.id !== id) })) : undefined}>
    <Badge label={labelDate(day)} />
    {kind === 'Morning briefing' ? <Card>
      <Txt variant="small" color={c.sub}>Yesterday’s score · {yesterday ? (scoreValue(yesterday).percentage ?? 'Unreported') : 'Unreported'}</Txt>
      <Txt variant="small" color={c.sub}>Month-to-date expenses · {data.prefs?.privacy?'••••':formatMoney(flow.expenses, data.currency)}</Txt>
      {tasks.slice(0, 5).map(({ task, original }) => <Row key={task.id + original} title={task.title} body={[task.time, pillars[task.pillar].short].filter(Boolean).join(' · ')} />)}
      {!tasks.length && <Txt variant="small" color={c.sub}>No tasks are scheduled for this day.</Txt>}
    </Card> : kind === 'Afternoon checkpoint' || kind === 'Nightly debrief' ? <Card>
      <Txt variant="small" color={c.sub}>{completed.length} of {tasks.length} scheduled tasks marked completed.</Txt>
      {kind === 'Nightly debrief' && officialDay(programme, day) && <Button label="Record daily performance" mode="secondary" onPress={() => actions.score(day)} />}
    </Card> : <Card>
      <Txt variant="small">Average performance · {avg.average === null ? 'Unreported' : avg.average + '%'}</Txt>
      <Txt variant="small" color={c.sub}>{avg.count} of {avg.days} eligible days reported</Txt>
      <Txt variant="small" color={c.sub}>Month-to-date income {data.prefs?.privacy?'••••':formatMoney(flow.income, data.currency)} · expenses {data.prefs?.privacy?'••••':formatMoney(flow.expenses, data.currency)}</Txt>
    </Card>}
  </Form>;
}
function RecordEditor({ kind, existing, prefill, quick = false }: { kind: ModuleKey; existing?: RecordItem; prefill?: Record<string, string>; quick?: boolean }) {
  const data = useData('profile','currency','active','records');
  const invoices = kind === 'businessMoney' ? data.records.filter(r => r.programme === data.active && r.kind === kind && r.fields.Type === 'Invoice' && r.id !== existing?.id) : [];
  const choices = invoices.map((r,i) => (i+1)+' · '+r.title+' · '+r.day);
  const save = useStore(state => state.save);
  const [expanded, setExpanded] = useState(false);
  const fields = (modules[kind].fields as ModuleField[]).map((item, i): FormField => {
    const key = 'f' + i;
    if (typeof item === 'string') return recordInput(key, item, /notes|evidence|details|lessons|impact|entry|content|milestones/i.test(item));
    return item.options ? choose(key, ['Unspecified', ...item.options], item.name) : num(key, item.name);
  });
  return <Form fields={[input('title', 'Title'), dateInput(), ...fields.map(f=>kind==='bills'&&f.key==='f0'?{...f,label:'Bill amount ('+data.currency+')'}:f),...(kind==='bills'?[num('paid','Already paid ('+data.currency+')')]:[]), ...(choices.length ? [choose('invoice',['None',...choices],'Invoice payment')] : [])]}
    visible={(field,v) => field.key === 'invoice' ? v.f0 === 'Revenue' : !quick || expanded || field.key === 'title' || field.label === 'Minutes'}
    values={{ invoice: choices[invoices.findIndex(r => r.id === existing?.parent)], title: existing?.title ?? prefill?.title ?? '', day: existing?.day ?? todayKey(data.profile.zone),
      ...Object.fromEntries(fields.map(field => [field.key, existing?.fields[field.label!] ?? prefill?.[field.label!] ?? (field.options ? 'Unspecified' : '')])),
    ...(kind==='bills' ? {paid:String(Number(existing?.fields['Paid (minor units)']||0)/unitScale(data.currency)),f0:existing?String(Number(existing.fields['Amount (minor units)'])/unitScale(data.currency)):'',f1:existing?.fields.State||'Unpaid',f2:existing?.fields.Essential||'Yes'}:{}) }}
    done={values => save(state => {
      const raw = Object.fromEntries(fields.map(field => [field.label!, values[field.key] === 'Unspecified' ? '' : values[field.key]]));
      if(kind==='bills'){
      const amount=amountMinor(values.f0,state.currency)
      raw['Amount (minor units)']=String(amount)
      raw['Paid (minor units)']=String(amountMinor(values.paid||'0',state.currency))
      if(+raw['Paid (minor units)']===amount)raw.State='Paid'
      if(raw.State!=='Paid'&&duplicateCommitment(state,values.title,values.day,amount,existing?.id??''))throw new Error('This payment is already scheduled.')
      }
      validateFields(kind, raw);
      validateRecordMoney(kind, raw, state.currency);
      if (kind === 'businessMoney' && ['Revenue','Invoice'].includes(raw.Type) && !(+raw.Amount > 0)) throw Error('Enter a positive amount.');
      if (quick && (!Number.isInteger(Number(raw.Minutes)) || Number(raw.Minutes) < 1)) throw new Error('Enter 1 to 1,440 whole minutes.');
      const record = recordSchema.parse({ ...existing,id: existing?.id ?? uid(), programme: existing?.programme ?? state.active, kind,
        title: values.title, day: values.day, plan: state.records.find(row => row.id === existing?.id)?.plan, fields: { ...raw, ...(kind==='dailyActivity' && existing?.fields.Action ? {Action:existing.fields.Action}:{}), ...(kind === 'measurements' ? { 'Local photo': state.records.find(row => row.id === existing?.id)?.fields['Local photo'] ?? '' } : {}) }, updated: new Date().toISOString() });
      if (kind === 'businessMoney') record.parent = raw.Type === 'Revenue' ? invoices[choices.indexOf(values.invoice)]?.id : undefined;
      return { ...(existing ? adjustLink(state,existing,record) : state), records: replace(state.records, record) };
    })}
    remove={existing ? () => save(state => ({ ...adjustLink(state,existing), records: state.records.filter(row => row.id !== existing.id) })) : undefined}>
    {quick && <Button label={expanded ? 'Fewer details' : 'More details'} mode="text" onPress={() => setExpanded(!expanded)} />}
    {kind === 'measurements' && existing && <MeasurementAttachment id={existing.id} />}
  </Form>;
}
function MeasurementAttachment({ id }: { id: string }) {
  const name = useStore(state => state.data.records.find(row => row.id === id)?.fields['Local photo'] ?? '');
  const save = useStore(state => state.save);
  return <AttachmentEditor name={name} photoOnly update={attachment => save(state => ({
    ...state, records: state.records.map(row => row.id === id ? { ...row, fields: { ...row.fields, 'Local photo': attachment } } : row),
  }))} />;
}
function QuickAdd() {
  const data = useData('profile', 'active', 'tasks', 'taskLogs', 'records', 'programmes', 'habits');
  const actions = useActions();
  const { show } = useDialog();
  const day = todayKey(data.profile.zone);
  const planner = usePlanner();
  const [all, setAll] = useState(false);
  const tasks = planOccurrences(data, day).filter(({ task, original }) => actionableTask(taskStatus(data, task, original)));
  const rows: { title: string; icon: IconName; callback: () => void }[] = [
    { title: 'Expense', icon: 'arrow-up-outline', callback: actions.expense },
    { title: 'Study session', icon: 'book-outline', callback: actions.study },
    { title: 'Workout', icon: 'barbell-outline', callback: () => show('Log workout', <RecordEditor kind="workoutSessions" quick />) },
    { title: 'Income', icon: 'arrow-down-outline', callback: () => show('Log income', <TransactionEditor initialType="Income" quick />) },
    { title: 'Task', icon: 'calendar-outline', callback: () => actions.task(day) },
    { title: 'Meal', icon: 'nutrition-outline', callback: () => actions.record('meals') },
    { title: 'Business activity', icon: 'rocket-outline', callback: () => actions.record('experiments') },
    { title: 'Habit completion', icon: 'checkbox-outline', callback: () => show('Log habit', <View style={styles.stack}>
      {data.habits.filter(item => item.programme === data.active).map(item => <Row key={item.id} title={item.title}
        color={pillars[item.pillar].color} onPress={() => actions.habitLog(item, day)} />)}
      {!data.habits.some(item => item.programme === data.active) && <Button label="Create habit" onPress={() => actions.habit(day)} />}</View>) },
    { title: 'Journal entry', icon: 'create-outline', callback: () => actions.record('journal') },
  ];
  return <>
    <Card>{(all ? rows : rows.slice(0, 3)).map(row => <Row key={row.title} title={row.title} icon={row.icon} onPress={row.callback} />)}</Card>
    <Button label="Capture to inbox" mode="secondary" onPress={()=>show('Inbox',<Form fields={[input('title','Task title')]} done={v=>useStore.getState().save(s=>({...s,tasks:[...s.tasks,{...draft(s,day,v.title),inbox:true}]}))}/> )}/>
    {!all && <Button label="All log types" mode="text" onPress={() => setAll(true)} />}
    {!!tasks.length && <Button label="Log a planned task" mode="secondary" onPress={() => show('Log a planned task', <Card>
      {tasks.map(row => <Row key={row.task.id + row.original} title={row.task.title} body={displayTime(row.task.time)}
        icon="link-outline" onPress={() => planner.log(row)} />)}
    </Card>)} />}
  </>;
}
export { checkInKinds };
