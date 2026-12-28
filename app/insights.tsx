import { useRouter } from 'expo-router';
import {Pressable, View } from 'react-native'
import {plannedMinutes} from '../src/domain'
import {learningEntries, minutes as duration, solvedCount} from '../src/learning'
import {Weekly} from '../src/weekly'
import { Switch } from '../src/dashboard';
import { LinearGradient } from 'expo-linear-gradient';
import { worthHistory } from '../src/analytics';
import { useMemo, useState } from 'react';
import { useActions } from '../src/actions';
import { modules } from '../src/catalog';
import { addDays, actionableTask, planOccurrences, activityKinds, linkedActivities, loggedMinutes, taskStatus, weekday, cashFlow, diffDays, formatMoney, labelDate, netWorth, pillarIds, pillars, scoreLabel, scorePeriod, scoreValue, todayKey, type Pillar } from '../src/domain';
import { exportFile } from '../src/files';
import { Run, useDialog } from '../src/forms';
import { useData } from '../src/store';
import { csv, escapeHtml } from '../src/transfer';
import { Badge, Button, Card, Icon, IconButton, Progress, Row, Screen, Section, Segments, Trend, Txt, styles, useTheme } from '../src/ui';

export default function Insights() {
  const [advanced, setAdvanced] = useState(false);
  const dialog=useDialog()
  const data = useData('active', 'profile', 'tasks', 'taskLogs', 'records');
  const { c } = useTheme();
  const actions = useActions();
  const day = todayKey(data.profile.zone);
  const start = addDays(day, -((weekday(day) + 6) % 7));
  const {records: entries,active} = data;
  const thisWeek = useMemo(()=>Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const records = learningEntries(entries.filter(row => row.programme === active && row.day === date));
    return { date, records, minutes: records.length ? records.reduce((sum, row) => sum + duration(row), 0) : null };
  }),[active,entries,start]);
  const max = Math.max(1, ...thisWeek.map(row => row.minutes ?? 0));
  const recent = useMemo(()=>entries.filter(row => row.programme === active && row.day <= day && Object.values(activityKinds).some(kind => kind === row.kind))
    .sort((a, b) => b.day.localeCompare(a.day) || b.updated.localeCompare(a.updated)).slice(0, 3),[entries,active,day]);
  if (advanced) return <ProgrammeReports close={() => setAdvanced(false)} />;
  return <Screen title="Insights">
    <Overview today={day}/>
    <Card><Row title="Productivity" body="Focus, time, habits and weekly review" icon="stats-chart-outline" onPress={()=>dialog.show("Productivity",<Weekly today={day}/> )}/></Card>
    <Card style={{ backgroundColor: c.muted }}>
      <Section title="Study time" />
      <Txt variant="small" color={c.sub}>This week · {thisWeek.reduce((sum, row) => sum + (row.minutes ?? 0), 0)} min logged</Txt>
      <View style={{ flexDirection: 'row', gap: 4, paddingTop: 5 }}>
        {thisWeek.map(({ date, minutes, records }) => <Pressable key={date} accessibilityRole="button" onPress={()=>dialog.show(labelDate(date),<><Txt>{minutes??0} learning minutes</Txt>{records.map(x=><Row key={x.id} title={x.title} body={(x.fields.Minutes||0)+' min · '+x.kind}/>)}</>)} accessibilityLabel={labelDate(date) + ', ' + (minutes === null ? 'no study logged' : minutes + ' minutes')}
          style={{ flex: 1, alignItems: 'center', gap: 4 }}>
          <View style={{ height: 62, width: '72%', justifyContent: 'flex-end' }}>
            <View style={{ height: Math.max(2, Math.round(62 * ((minutes ?? 0) / max))), backgroundColor: minutes ? c.gold : c.line, borderRadius: 5 }} />
          </View>
          <Txt variant="small" color={c.sub}>{labelDate(date, { weekday: 'narrow' })}</Txt>
          <Txt variant="small">{minutes === null ? '–' : minutes}</Txt>
        </Pressable>)}
      </View>
    </Card>
    <Card><Section title="Recent activity" />
      {!recent.length && <Txt variant="small" color={c.sub}>Study, workout and other time logs will appear here.</Txt>}
      {recent.map(row => {
        const plan = row.plan;
        const task = plan && data.tasks.find(task => task.id === plan.task);
        const status = plan && task ? taskStatus(data, task, plan.occurrence) : undefined;
        const minutes = Number(row.fields.Minutes) || 0;
        const total = plan ? loggedMinutes(linkedActivities(data, plan.task, plan.occurrence)) : minutes;
        const kind = Object.values(activityKinds).find(kind => kind === row.kind)!;
        return <View key={row.id} style={{ paddingBottom: 8 }}>
          <Row title={row.title} body={minutes + ' min logged · ' + labelDate(row.day)}
            icon={kind === 'study' ? 'book-outline' : kind === 'workoutSessions' ? 'barbell-outline' : 'time-outline'}
            end={status && <Badge label={status === 'Partially completed' ? 'Partial' : status} />}
            onPress={() => actions.record(kind, row)} />
          {!!plan?.target && <>
            <Txt variant="small" color={c.sub}>{total} of {plan.target} min for this task</Txt>
            <Progress value={total / plan.target} height={7} />
          </>}
          {!plan && <Txt variant="small" color={c.sub}>{modules[kind].name}</Txt>}
        </View>;
      })}
    </Card>
    <Card><Row title="Programme" icon="analytics-outline" onPress={() => setAdvanced(true)} /></Card>
  </Screen>;
}

function ProgrammeReports({ close }: { close: () => void }) {
  const data = useData('active', 'profile', 'programmes', 'scores', 'currency', 'transactions', 'records', 'accounts','prefs');
  const today = todayKey(data.profile.zone);
  const programme = data.programmes.find(row => row.id === data.active)!;
  const [range, setRange] = useState('30 days');
  const [pillar, setPillar] = useState<Pillar | ''>('');
  const { c } = useTheme();
  const { show } = useDialog();
  const start = range === '7 days' ? addDays(today, -6) : range === '30 days' ? addDays(today, -29) : range === '90 days' ? addDays(today, -89) : programme.start;
  const period = scorePeriod(data, start, today, pillar || undefined);
  const scores = data.scores.filter(row => row.programme === data.active && row.day >= start && row.day <= today).sort((a, b) => a.day.localeCompare(b.day));
  const values = scores.map(row => scoreValue(row, pillar || undefined).percentage).filter((row): row is number => row !== null);
  const money = (amount: number) => data.prefs?.privacy?'••••':formatMoney(amount, data.currency);
  const flow = cashFlow(data, start, today);
  const days = Math.min(35, Math.max(0, diffDays(start, today) + 1));
  const history = Array.from({ length: days }, (_, i) => {
    const day = addDays(today, i + 1 - days);
    const saved = scores.find(item => item.day === day);
    return { day, value: saved ? scoreValue(saved, pillar || undefined).percentage : null };
  });
  const missed = scores.flatMap(row => row.components.filter(item => (!pillar || item.pillar === pillar) && item.status === 'Missed').map(item => item.label));
  const frequency = missed.reduce<Record<string, number>>((result, item) => ({ ...result, [item]: (result[item] ?? 0) + 1 }), {});
  const active = data.records.filter(row => row.programme === data.active);
  const rangeRows = active.filter(row => row.day >= start && row.day <= today);
  const records = (kind: string) => rangeRows.filter(row => row.kind === kind);
  const sum = (kind: string, field: string) => records(kind).reduce((current, row) => current + (Number(row.fields[field]) || 0), 0);
  const snapshots = worthHistory(data,today,days);
  const summary = [
    ['Career learning', learningEntries(rangeRows).reduce((n,r)=>n+duration(r),0) + ' min'],
    ['DSA solved', solvedCount(active, start, today) + ' problems'],
    ['Workout sessions', records('workoutSessions').length + ' sessions'],
    ['Workout set logs', records('workouts').length + ' entries'],
    ['Protein logged', sum('meals', 'Protein (g)') + ' g'],
    ['Leads added', records('leads').length + ' leads'],
    ['Business activity time', (sum('experiments', 'Minutes') + sum('businessSessions', 'Minutes')) + ' min'],
    ['Recreational screen time', sum('screen', 'Recreational minutes') + ' min'],
    ['Deep work', sum('focus', 'Minutes') + ' min'],
  ];
  return <Screen title="Programme" subtitle="Performance and reporting" action={<IconButton label="Back to progress" name="arrow-back" onPress={close} />}>
    <Button label="Export" icon="download-outline" mode="secondary" onPress={() =>
    show('Export report', <>
      <Run label="Performance CSV" run={() => exportFile('wealth-os-performance.csv', csv([['Date', 'Score (%)', 'Reported criteria', 'Applicable criteria'],
        ...scores.map(row => { const result = scoreValue(row, pillar || undefined); return [row.day, result.percentage, result.reported, result.applicable]; })]), 'text/csv')} />
      <Run label="Finance CSV" run={() => exportFile('wealth-os-finance.csv', csv([['Date', 'Description', 'Type', 'Minor units', 'Currency', 'Category'],
        ...data.transactions.filter(row => row.day >= start && row.day <= today).map(row => [row.day, row.title, row.type, row.amount, data.currency, row.category])]), 'text/csv')} />
      <Run label="Readable HTML report" run={() => exportFile('wealth-os-review.html', '<!doctype html><html lang="en"><meta charset="utf-8"><title>WEALTH OS report</title><h1>WEALTH OS</h1><p>' +
        escapeHtml(programme.title + ' · ' + start + ' to ' + today) + '</p><h2>Performance</h2><p>' + (period.average ?? 'Unreported') + ' · ' + period.count + '/' + period.days + ' reported days</p><h2>Activity</h2><dl>' +
        summary.map(([label, value]) => '<dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value) + '</dd>').join('') + '</dl><h2>Finance</h2><p>Income ' +
        escapeHtml(money(flow.income)) + ' · Expenses ' + escapeHtml(money(flow.expenses)) + '</p></html>', 'text/html')} />
    </>)} />
    <Segments options={['7 days', '30 days', '90 days', 'Programme']} value={range} select={setRange} />
    <Segments options={['All pillars', ...pillarIds.map(id => pillars[id].short)]} value={pillar ? pillars[pillar].short : 'All pillars'}
      select={value => setPillar(pillarIds.find(id => pillars[id].short === value) ?? '')} />
    <Card>
      <Txt variant="label" color={c.gold}>AVERAGE PERFORMANCE</Txt>
      <View style={styles.between}><Txt variant="display">{period.average === null ? '—' : period.average + '%'}</Txt>
        <Badge label={period.average === null ? 'UNREPORTED' : scoreLabel(period.average)} /></View>
      <Txt variant="small" color={c.sub}>{period.count} of {period.days} eligible days reported</Txt>
      <Progress value={period.days ? period.count / period.days : 0} />
      <Trend values={values} label="Reported score history" />
    </Card>
    <Card>
      <Section title="Pillar performance" />
      {pillarIds.map(id => {
        const result = scorePeriod(data, start, today, id);
        return <View key={id} style={{ gap: 5 }}>
          <View style={styles.between}><Txt variant="small">{pillars[id].name}</Txt><Txt variant="small" color={c.sub}>{result.average === null ? '—' : result.average + '%'}</Txt></View>
          <Progress value={(result.average ?? 0) / 100} color={pillars[id].color} />
        </View>;
      })}
    </Card>
    <Card>
      <Section title="Score calendar" />
      <View style={styles.grid}>{history.map(({ day, value }) => <View key={day} accessible accessibilityLabel={labelDate(day) + ', ' + (value === null ? 'unreported' : value + ' percent')}
        style={{ minWidth: 31, flexGrow: 1, flexBasis: '11%', borderRadius: 7, paddingVertical: 8, backgroundColor: value === null ? c.muted : value >= 90 ? c.good + '48' : c.gold + '40', alignItems: 'center' }}>
        <Txt variant="small" color={value === null ? c.sub : c.text}>{day.slice(-2)}</Txt>
      </View>)}</View>
      <Txt variant="small" color={c.sub}>Up to 35 recent days. Muted squares indicate unreported days.</Txt>
    </Card>
    <Card>
      <Section title="Financial position" />
      <Row title="Income" end={<Txt color={c.good}>{money(flow.income)}</Txt>} />
      <Row title="Expenses" end={<Txt>{money(flow.expenses)}</Txt>} />
      <Row title="Net worth, including liabilities" end={<Txt>{money(netWorth(data, today))}</Txt>} />
      <Txt variant="small" color={c.sub}>History assumes all opening balances applied throughout the chart.</Txt>
      <Trend values={data.transactions.length ? snapshots : []} label="Net worth trend" />
      <Txt variant="small" color={c.sub}>Opening estimates affect the series until you verify your accounts.</Txt>
    </Card>
    <Card><Section title="Activity totals" />
      {summary.map(([label, value]) => <Row key={label} title={label} end={<Txt variant="small">{value}</Txt>} />)}
    </Card>
    <Card><Section title="Missed commitments" />
      {missed.length ? Object.entries(frequency).sort((a, b) => b[1] - a[1]).map(([label, count]) =>
        <Row key={label} title={label} end={<Txt variant="small">{count} missed</Txt>} />) :
        <Txt variant="small" color={c.sub}>No missed criteria reported in this period.</Txt>}
      {missed.length > 0 && <Txt variant="small" color={c.sub}>Review what caused the misses and reschedule realistically around sleep, essential spending, and work.</Txt>}
    </Card>
  </Screen>;
}

function Overview({today}:{today:string}) {
  const data=useData('active', 'programmes', 'scores', 'tasks', 'records', 'taskLogs');
  const {c,dark}=useTheme();
  const router=useRouter(), dialog=useDialog();
  const [range,setRange]=useState('7 days');
  const year=range==='Year';
  const start=year?today.slice(0,4)+'-01-01':addDays(today,range==='7 days'?-6:-29);
  const period=scorePeriod(data,start,today);
  const prior=scorePeriod(data,addDays(start,-diffDays(start,today)-1),addDays(start,-1));
  const delta=prior.average===null||period.average===null?null:Math.round((period.average-prior.average)*10)/10;
  const bars=Array.from({length:year?12:range==='7 days'?7:6},(_,i)=>{
    const day=year?today.slice(0,5)+String(i+1).padStart(2,'0')+'-01':addDays(start,i*(range==='7 days'?1:5));
    const end=year?addDays(addDays(day,32).slice(0,7)+'-01',-1):addDays(day,range==='7 days'?0:4);
    return {day,end:end>today?today:end,value:scorePeriod(data,day,end>today?today:end).average,
      label:labelDate(day,year?{month:'narrow'}:range==='7 days'?{weekday:'short'}:{day:'numeric'})};
  });
  const breakdown=pillarIds.map(id=>({id,average:scorePeriod(data,start,today,id).average}));
  const low=breakdown.filter(p=>p.average!==null).sort((a,b)=>a.average!-b.average!)[0];
  const studyLeft = planOccurrences(data, today).reduce((remaining, {task, original}) => {
    if (task.pillar !== 'career' || !actionableTask(taskStatus(data, task, original))) return remaining;
    const logs = linkedActivities(data, task.id, original);
    return remaining + Math.max(0, (logs[0]?.plan?.target ?? plannedMinutes(task)) - loggedMinutes(logs));
  }, 0);
  const actions=useActions();
  function inspect(day:string,end:string) {
    if(day===end) return actions.score(day);
    const scores=data.scores.filter(r=>r.programme===data.active && r.day>=day && r.day<=end).sort((a,b)=>b.day.localeCompare(a.day));
    dialog.show(labelDate(day)+' – '+labelDate(end),<>
      <Txt>{scores.length} days scored</Txt>
      {scores.map(r=><Row key={r.id} title={labelDate(r.day)} body={(scoreValue(r).percentage??'—')+'%'} onPress={()=>actions.score(r.day)}/>)}
      <Button label="View plan" onPress={()=>{dialog.close();router.navigate({pathname:'/plan',params:{day}})}}/>
    </>);
  }
  return <>
    <Switch options={['7 days','30 days','Year']} value={range} select={setRange}/>
    <Card><Section title="Performance"/>
      <View style={[styles.wrap,{alignItems:'center'}]}>
        <Txt variant="metric" style={{fontSize:40,lineHeight:48}}>{period.average===null?'—':period.average+'%'}</Txt>
        {delta!==null&&<Badge label={(delta>0?'+':'')+delta+' pp'}/>}
        {!period.count&&<Txt variant="small" color={c.sub}>No scores reported</Txt>}
      </View>
      <View style={{height:158,marginBottom:25,marginTop:6}}>
        {[100,80,60,40,20,0].map((tick,i)=><View key={tick} style={{position:'absolute',top:i*31-10,left:0,right:0,flexDirection:'row',alignItems:'center'}}>
          <Txt variant="small" style={{width:44,fontSize:11}}>{tick}%</Txt><View style={{flex:1,height:1,backgroundColor:c.line}}/>
        </View>)}
        <View style={{flexDirection:'row',marginLeft:44}}>
          {bars.map(({day,end,label,value},i)=><Pressable key={day} accessibilityRole="button" disabled={day>today} onPress={()=>inspect(day,end)} accessibilityLabel={day+' '+(value===null?'Unreported':value+'%')} style={{flex:1,alignItems:'center',gap:5}}>
            <View style={{height:155,width:'73%',justifyContent:'flex-end'}}>
              <LinearGradient colors={value===null?[c.line,c.line]:i===bars.length-1?['#F7CA64','#CA912D']:dark?['#BDE599','#617E50']:['#41854C','#064123']}
                style={{height:value===null?2:Math.max(4,value*1.55),borderTopLeftRadius:4,borderTopRightRadius:4}}/>
            </View><Txt variant="small" style={{fontSize:11}}>{label}</Txt>
          </Pressable>)}
        </View>
      </View>
    </Card>
    <Card><Section title="Five pillars"/>
      {breakdown.map(({id,average})=><Pressable key={id} accessibilityRole="button" accessibilityLabel={'Open '+pillars[id].short}
        onPress={()=>router.navigate({pathname:'/track',params:{pillar:id}})} style={[styles.between,{minHeight:48}]}>
        <View style={{backgroundColor:c.tint,borderRadius:8,padding:6}}><Icon name={pillars[id].icon} color={c.gold} size={19}/></View>
        <Txt style={{width:84,fontSize:15}}>{pillars[id].short}</Txt>
        <View style={{flex:1}}><Progress value={(average??0)/100} height={11} color={c.good}/></View>
        <Txt variant="small" style={{width:50,textAlign:'right'}}>{average===null?'—':average+'%'}</Txt>
        <Icon name="chevron-forward" size={16} color={c.sub}/>
      </Pressable>)}
    </Card>
    <Card onPress={()=>actions.score(today)} label="Review daily score" style={{backgroundColor:c.tint}}>
      <View style={[styles.row,{paddingRight:45}]}><Icon name="sparkles" color="#DAAA39"/><Txt style={{flex:1}}>{studyLeft?studyLeft+' min left in today’s study plan.':low?'Review '+pillars[low.id].short+' · '+period.count+' days scored in this period.':'Log your first daily score to see your trends.'}</Txt></View>
    </Card>
  </>;
}
