import { Business } from '../src/business';
import { Fitness } from '../src/fitness';
import { PillarHome } from '../src/daily/pillar'
import {Career,LearningDetail} from '../src/career'
import { studyKinds } from '../src/catalog'
import {learningKinds} from '../src/learning'
import {PrivacyButton} from '../src/organize'
import {FocusCard} from '../src/focus'
import { useLocalSearchParams, useRouter } from 'expo-router';
import { History } from '../src/history';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useActions } from '../src/actions';
import { moduleKeys, modules, offerFactors, offerWeights, opportunityFactors, validateFields, weighted, type ModuleKey } from '../src/catalog';
import { Finance, GoalCard, Ledger } from '../src/finance';
import { addDays, amountMinor, businessLedger, formatMoney, pillarIds, pillars, todayKey, uid, unitScale, type Pillar, type RecordItem } from '../src/domain';
import { importFile } from '../src/files';
import { parseCsv } from '../src/transfer';
import { Form, input, useDialog, Run } from '../src/forms';
import { useData, useStore } from '../src/store';
import { Badge, Button, Card, Empty, Field, Icon, Progress, Row, Screen, Section, Segments, Trend, Txt, styles, useTheme, type IconName } from '../src/ui';

export default function Track() {
  const params = useLocalSearchParams<{ pillar?: Pillar }>();
  const destination = params.pillar && pillarIds.includes(params.pillar) ? params.pillar : 'finance';
  return <TrackWorkspace key={destination} destination={destination} />;
}
function TrackWorkspace({ destination }: { destination: Pillar }) {
  const pillar = destination;
  const [details,toggle]=useState(false);
  const [section,set] = useState('Overview');
  const [month,setMonth]=useState(()=>todayKey(useStore.getState().data.profile.zone).slice(0,7));
  const router = useRouter();
  const [module, setModule] = useState<ModuleKey | ''>('');
  const data = useData('goals', 'active', 'records','prefs');
  const actions = useActions();
  const { c } = useTheme();
  const config = pillars[pillar];
  const choices = moduleKeys.filter(key => modules[key].pillar === pillar&&!learningKinds.includes(key)&&!studyKinds.includes(key));
  const { show, close } = useDialog();
  const counts = useMemo(()=>{
    const index = new Map<string,number>();
    for (const row of data.records) if (row.programme===data.active) index.set(row.kind,(index.get(row.kind)??0)+1);
    return index;
  },[data.records,data.active]);
  const picker = <Pressable accessibilityRole="button" accessibilityLabel="Choose pillar" hitSlop={12} onPress={()=>show('Your five transformation pillars', <>
    {pillar==='business'&&<Row icon="briefcase-outline" title={section==='Tools'?'My businesses':'Business tools'} onPress={()=>{set(section==='Tools'?'Overview':'Tools');setModule('');close()}}/>}
    {pillarIds.map(key=><Row key={key} title={pillars[key].short} icon={pillars[key].icon} onPress={()=>{router.setParams({pillar:key});setModule('');if(pillar==='business')set('Overview');close();}}/>)}
  </>)}><Icon name="grid-outline" size={23}/></Pressable>;
  const headerActions=pillar==='finance'?<View style={styles.between}><PrivacyButton compact/>{picker}</View>:picker;
  const heading = <View style={styles.between}><Txt variant="title">{config.short}</Txt>{headerActions}</View>;
  if((pillar==='finance'||pillar==='business')&&data.prefs?.privacy)return <Screen title={config.short} action={picker}><Card><Txt>Financial amounts are hidden.</Txt><PrivacyButton/></Card></Screen>
  if (pillar === 'fitness') return <Fitness picker={picker}/>;
  if (pillar==='business'&&section!=='Tools') return <Business key={data.active} picker={picker}/>;
  if (module) return <RecordList key={module} module={module} close={()=>setModule('')} heading={heading}/>;
  if (pillar==='finance' && section==='Activity') return <Ledger section={section} set={set} heading={heading}/>;
  return <Screen key={section} title={config.short} action={headerActions}>
    {pillar==='finance' && <Finance section={section} set={set} month={month} setMonth={setMonth}/>}
      {pillar !== 'finance' && <>
        {pillar==='business'&&<Button label="Back to businesses" mode="secondary" icon="chevron-back" onPress={()=>set('Overview')}/>}
        <PillarHome pillar={pillar} open={setModule}/>
        {pillar==='career'&&<Button label={details?'Hide career tools':'Career goals & learning'} mode="secondary" icon="school-outline" onPress={()=>toggle(!details)}/>}
        {pillar==='career'&&details&&<Career importCourses={()=>show("Import courses",<CourseImport/>)}/>}
        {pillar === 'discipline' && <FocusCard />}
        {pillar === 'business' && <BusinessSummary />}
        <Section title="Goals" action={<Button label="New goal" mode="text" onPress={() => actions.goal()} />} />
        {data.goals.filter(goal => goal.programme === data.active && goal.pillar === pillar).map(goal => <GoalCard key={goal.id} goal={goal} />)}
      </>}
      {(pillar!=='finance'||section==='Overview') && <><Section title={pillar==='finance'?'Records':'Your records'} />
      <View style={styles.grid}>{choices.map(key => {
        const item = modules[key];
        const count = counts.get(key) ?? 0;
        return <Card key={key} onPress={() => setModule(key)} label={item.name} style={{ flexBasis: '43%', flexGrow: 1 }}>
          <Icon name={item.icon as IconName} color={c.gold} /><Txt>{item.name}</Txt><Txt variant="small" color={c.sub}>{count} records</Txt>
        </Card>;
      })}</View></>}
  </Screen>;
}
function RecordList({ module, close, heading }: { module: ModuleKey; close: () => void; heading: ReactNode }) {
  const [search, set] = useState('');
  const [status, setStatus] = useState('All');
  const options = module === 'dsa' ? ['All', 'Planned', 'Attempted', 'Solved', 'Revision due'] : ['All'];
  const data = useData('profile', 'active', 'records', 'businessPlan','prefs','currency');
  const due = useMemo(() => module === 'businessMoney' ? businessLedger(data.records, data.currency).due : undefined, [module,data.records,data.currency]);
  const actions = useActions();
  const { show } = useDialog();
  const today = todayKey(data.profile.zone);
  const { c } = useTheme();
  const pillarDetail=(row:RecordItem)=>modules[module].pillar==='career'&&!row.plan?show(row.title,<LearningDetail id={row.id}/>):actions.record(module,row)
  const term = useDeferredValue(search.trim().toLowerCase());
  const query = useMemo(()=>({table:'records' as const,programme:data.active,kind:module}),[data.active,module]);
  const rows = useMemo(()=>data.records.filter(row => row.programme === data.active && row.kind === module &&
    (status === 'All' || (status === 'Revision due' ? !!row.fields['Revision date'] && row.fields['Revision date'] <= today : row.fields.Status === status))
    && (!term || (row.title+' '+Object.values(row.fields).join(' ')).toLowerCase().includes(term)))
    .sort((a,b)=>b.day.localeCompare(a.day)),[data.records,data.active,module,status,today,term]);
  const metric = { measurements: 'Weight (kg)', workouts: 'Weight (kg)', meals: 'Protein (g)', study: 'Minutes', sleep: 'Hours', screen: 'Recreational minutes', focus: 'Minutes' }[module as 'sleep'];
  return <History query={query} rows={rows} filter={status==='All'?term:status+':'+term} header={<>
    {heading}
    <View style={styles.wrap}><Button label="Trackers"  mode="secondary" icon="arrow-back" onPress={close} />
      <Button label="Add record" icon="add" onPress={() => actions.record(module)} />
      {module === 'courses' && <Button label="Import courses CSV" mode="secondary" onPress={() => show('Import courses', <CourseImport />)} />}
    </View>
    <Section title={modules[module].name} />
    {!!metric && <Card><Txt variant="small" color={c.sub}>{metric} · last 30 records</Txt>
      <Trend label={metric + ' history'} values={rows.slice(0, 30).reverse().map(row => row.fields[metric]).filter(Boolean).map(Number).filter(Number.isFinite)} /></Card>}
    {module === 'skills' && <Txt variant="label" color={c.gold}>BASELINE / CURRENT / TARGET</Txt>}
    <Field label="Search records" value={search} onChangeText={set} placeholder="Search title and details" />
    {options.length > 1 && <Segments options={options} value={status} select={setStatus} />}
  </>} empty={<Empty title="No matching records" body="Add an entry to start tracking progress." />} render={row=>{
      if (module==='skills') return <Row title={row.title} onPress={()=>pillarDetail(row)}
        end={<Txt>{row.fields.Baseline || '—'} / {row.fields.Current || '—'} / {row.fields.Target || '—'}</Txt>}/>;
      const remaining = due?.get(row.id);
      if (remaining !== undefined && !data.prefs?.privacy && Number(row.fields.Amount)>0) {
        const total=amountMinor(row.fields.Amount.trim(),data.currency);
        const money=(amount:number)=>formatMoney(amount,data.currency);
        return <Row title={row.title} icon="receipt-outline" body={remaining?money(remaining)+' due':'Paid'} onPress={()=>show('Invoice details',<>
          <Section title={row.title}/>
          <Card><Txt variant="label" color={c.sub}>STILL OWED</Txt><Txt variant="metric">{money(remaining)}</Txt>
            <Progress value={(total-remaining)/total}/>
            <Txt>{money(total-remaining)} paid of {money(total)}</Txt>
          </Card>
          {data.records.filter(r=>r.kind==='businessMoney'&&r.parent===row.id).map(r=><Row key={r.id} title={r.title} body={r.day+' · '+(r.fields.Verification||'Unverified')} end={<Txt>{money(amountMinor(r.fields.Amount,data.currency))}</Txt>} onPress={()=>pillarDetail(r)}/>)}
          {remaining>0&&<Button label="Record payment" icon="add" onPress={()=>actions.record('businessMoney',undefined,{Type:'Revenue',invoiceId:row.id,Customer:row.fields.Customer,title:row.title})}/>}
          <Button label="Edit invoice" mode="secondary" onPress={()=>pillarDetail(row)}/>
        </>)}/>;
      }
      if (remaining !== undefined) return <Row title={row.title} body={!Number(row.fields.Amount) ? 'Invoice · Amount missing' : remaining ? 'Invoice · '+(data.prefs?.privacy ? '••••' : formatMoney(remaining,data.currency))+' due' : 'Invoice · Paid'} onPress={() => pillarDetail(row)} />;
      const primary = row.fields.Status || row.fields.Stage || row.fields.Topic || row.fields['Muscle group'] || row.fields.State || row.day;
      const score = module === 'opportunities' ? weighted(opportunityFactors.map(factor => row.fields[factor]), data.businessPlan.weights) :
        module === 'applications' ? weighted(offerFactors.map(factor => row.fields[factor]), data.prefs?.offerWeights??offerWeights) : null;
      return <Row key={row.id} title={row.title} body={primary} onPress={() => pillarDetail(row)}
        end={score === null ? undefined : <Badge label={score + ' / 100'} />} />;
    }}/>;
}
function CourseImport() {
  const { c } = useTheme();
  const [result, set] = useState('');
  return <><Txt color={c.sub} variant="small">Choose a CSV with a title column. Optional columns match the course form labels, including platform, URL, category and progress (%).</Txt>
    <Run label="Choose course CSV" run={async () => {
      const text = await importFile();
      if (text === null) return;
      const incoming = parseCsv(text);
      let number = 0;
      await useStore.getState().save(state => {
        const records = [...state.records];
        for (const item of incoming) {
          if (!item.title?.trim()) throw new Error('Each course needs a title.');
          if (records.some(row => row.kind === 'courses' && row.programme === state.active &&
            (item.url && row.fields.URL ? item.url === row.fields.URL : item.title.toLowerCase() === row.title.toLowerCase()))) continue;
          const fields = Object.fromEntries(modules.courses.fields.map(field => {
            const label = typeof field === 'string' ? field : field.name;
            return [label, item[label.toLowerCase()] || ''];
          }));
          validateFields('courses', fields);
          records.push({ id: uid(), kind: 'courses', programme: state.active, day: todayKey(state.profile.zone), title: item.title,
            fields, updated: new Date().toISOString() } satisfies RecordItem);
          number++;
        }
        return { ...state, records };
      });
      set(number + ' imported · ' + (incoming.length - number) + ' duplicates skipped');
    }} />{!!result && <Txt color={c.good}>{result}</Txt>}</>;
}
function BusinessSummary() {
  const data = useData('profile', 'active', 'records', 'businessPlan', 'currency','prefs');
  const today = todayKey(data.profile.zone);
  const { show } = useDialog();
  const plan = data.businessPlan;
  const money = (value: number) => data.prefs?.privacy?"••••":formatMoney(value, data.currency);
  const minor = (value: string) => amountMinor(value?.trim() || '0', data.currency);
  const rows = data.records.filter(row => row.programme === data.active);
  const {revenue, expenses, outstanding, unverified} = businessLedger(rows, data.currency);
  const experiments = rows.filter(row => row.kind === 'experiments');
  const spent = experiments.reduce((sum, row) => sum + minor(row.fields.Cost), 0);
  const recovered = experiments.reduce((sum, row) => sum + minor(row.fields['Realised revenue']), 0);
  const start = addDays(today, -6);
  const weekly = rows.filter(row => ['experiments','businessSessions'].includes(row.kind) && row.day >= start && row.day <= today).reduce((sum, row) => sum + (Number(row.fields.Minutes) || 0), 0);
  const { c } = useTheme();
  return <Card>
    <Section title="Business performance" action={<Button label="Edit limits" mode="text" onPress={() => show('Business assumptions', <BusinessSettings />)} />} />
    <Row title="Verified revenue" end={<Txt>{money(revenue)}</Txt>} /><Row title="Recorded expenses" end={<Txt>{money(expenses)}</Txt>} />
    <Row title="Net profit" end={<Txt>{money(revenue - expenses)}</Txt>} /><Row title="Open invoices" end={<Txt>{money(outstanding)}</Txt>} />
    <Row title="Work · last 7 days" body={weekly+' / '+plan.weeklyMinutes+' min'} />
    {((plan.capital > 0 && spent > plan.capital) || (plan.lossLimit > 0 && (spent - recovered) >= plan.lossLimit * 0.8) ||
      weekly > plan.weeklyMinutes || unverified) &&
      <Txt variant="small" color={c.bad}>{[plan.capital > 0 && spent > plan.capital && 'Experiment spend exceeds your available startup capital.',
        plan.lossLimit > 0 && (spent - recovered) >= plan.lossLimit * 0.8 && 'Experiment losses approach or exceed your limit.',
        weekly > plan.weeklyMinutes && 'Business activity exceeds your seven-day time limit.',
        unverified && 'Unverified revenue is excluded from realised results.'].filter(Boolean).join(' ')}</Txt>}
  </Card>;
}
function BusinessSettings() {
  const data = useData('currency', 'businessPlan');
  const save = useStore(state => state.save);
  const major = unitScale(data.currency);
  return <Form fields={[input('capital', 'Available startup capital', { numeric: true }), input('loss', 'Acceptable experiment loss', { numeric: true }),
    input('minutes', 'Weekly business minutes', { numeric: true }),
    ...opportunityFactors.map((factor, i) => input('factor' + i, factor + ' weight (%)', { numeric: true }))]}
    values={{ capital: String(data.businessPlan.capital / major), loss: String(data.businessPlan.lossLimit / major),
      minutes: String(data.businessPlan.weeklyMinutes),
      ...Object.fromEntries(data.businessPlan.weights.map((weight, i) => ['factor' + i, String(weight)])) }}
    done={values => save(state => ({ ...state, businessPlan: {
      capital: amountMinor(values.capital, state.currency), lossLimit: amountMinor(values.loss, state.currency),
      weeklyMinutes: Number(values.minutes), weights: opportunityFactors.map((_, i) => Number(values['factor' + i])),
    } }))} />;
}
