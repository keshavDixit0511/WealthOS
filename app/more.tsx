import { Page } from '../src/history'
import { restoreItem } from '../src/recovery'
import {localClock,settings} from '../src/productivity'
import {diagnostics, requestReminderPermission, snooze } from '../src/notify'
import { clearAttachments } from '../src/attachments';
import { listRecovery, readRecovery, localHistory, dailySnapshot } from '../src/persistence';
import { hasMoney, verifiedBackup, backupSummary, restoreData } from '../src/safety';
import { lazy, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { Platform } from 'react-native';
import { useActions } from '../src/actions';
import { criteria, currencies, formatMoney, pillarIds, pillars, profileSchema, programmeSchema, reminderRoutes, reminderSchema, todayKey, uid, type State } from '../src/domain';
import { exportFile, importFile } from '../src/files';
import { dateInput, timeInput, choose, Form, input, Run, useDialog } from '../src/forms';
import { unlockDevice } from '../src/lock';
import { freshWorkspace } from '../src/seed';
import { inQuietHours } from '../src/reminder-plan';
import { useData, useStore } from '../src/store';
import { Badge, Button, Card, Row, Screen, Section, Txt, useTheme } from '../src/ui';

const SecureBackup = lazy(() => import('../src/secure-backup'));
export default function More() {
  const { show } = useDialog();
  const router = useRouter();
  return <Screen title="More">
    <Section title="Tools" />
    <Card>{pillarIds.map(pillar => <Row key={pillar} title={pillars[pillar].short} icon={pillars[pillar].icon}
      onPress={() => router.navigate({ pathname: '/track', params: { pillar } })} />)}</Card>
    <Card>
      <Row title="Backups & deleted items" icon="archive-outline" onPress={() => show('Backup and restore', <Backup />)} />
      <Row title="Settings" icon="settings-outline" onPress={() => show('Settings', <Settings />)} /></Card>
  </Screen>;
}
export function Settings() {
  const data = useData('profile', 'active', 'programmes', 'scoreAudit', 'reminderPermission');
  const save = useStore(state => state.save);
  const { show } = useDialog();
  const actions = useActions();
  const { c } = useTheme();
  const day = todayKey(data.profile.zone);
  return <>
    <Card>
      <Row title={data.profile.name} body={data.profile.location + ' · ' + data.profile.zone} icon="person-outline" onPress={() => show('Profile and preferences', <ProfileEditor />)} />
      <Row title="Programmes" body={data.programmes.find(row => row.id === data.active)?.title} icon="layers-outline" onPress={() => show('Programmes', <ProgrammePicker />)} />
      <Row title="Scoring rules" body={data.scoreAudit.length + ' previous score revisions retained'} icon="options-outline" onPress={() => show('Scoring weights', <WeightsEditor />)} />
    </Card>
    <Section title="Executive accountability" />
    <Card>
      <Row title="Executive Coach" body="Free on-device review prompts" icon="sparkles-outline" onPress={() => show('WEALTH OS Executive Coach', <Coach />)} />
      {(['Weekly review', 'Monthly review', 'Quarterly review', 'Annual review'] as const).map(kind => <Row key={kind} title={kind} icon="clipboard-outline" onPress={() => actions.checkIn(day, kind)} />)}
      <Row title="Notifications and quiet hours" body={data.reminderPermission ? 'Local reminders enabled' : 'Local reminders disabled'}
        icon="notifications-outline" onPress={() => show('Notifications', <NotificationsList />)} />
    </Card>
    <Section title="Privacy & data" />
    <Card>
      <Row title="Programme baseline" body="Review assumptions and personal records" icon="document-text-outline" onPress={() => show('Programme baseline', <Baseline />)} />
      <Row title="App lock" body={data.profile.lock ? 'Device authentication enabled' : 'Off'} icon="lock-closed-outline" onPress={() => show('App lock',
        <><Txt variant="small" color={c.sub}>Use the biometric or device authentication enrolled on your phone. Your device controls the authentication options.</Txt>
          <Run label={data.profile.lock ? 'Disable app lock' : 'Enable app lock'} run={async () => {
            if (!await unlockDevice()) throw new Error('Authentication was cancelled.');
            await save(state => ({ ...state, profile: { ...state.profile, lock: !state.profile.lock } }));
          }} /></>)} />
      <Row title="Backup and restore" body="Encrypted archive, JSON and local recovery" icon="archive-outline" onPress={() => show('Backup and restore', <Backup />)} />
      <Row title="Delete local data" icon="trash-outline" color={c.bad} onPress={() => show('Delete local data', <DeleteData />)} />
    </Card>
  </>;
}
export function ProfileEditor({ onboarding = false }: { onboarding?: boolean }) {
  const data = useData('profile', 'currency');
  const save = useStore(state => state.save);
  return <Form fields={[input('name', 'Name'), input('age', 'Age at commencement', { numeric: true }), input('location', 'Location'), input('country', 'Country'),
    input('zone', 'IANA time zone'), choose('theme', ['Dark', 'Light', 'System'], 'Theme'), choose('currency', currencies, 'Currency')]}
    values={{ name: data.profile.name, age: String(data.profile.age), location: data.profile.location, country: data.profile.country, zone: data.profile.zone, theme: data.profile.theme, currency: data.currency }} footer={onboarding ? 'Open dashboard' : 'Save profile'}
    done={values => save(state => {
      const currency = values.currency as State['currency'];
      if (currency !== state.currency && hasMoney(state)) throw new Error('Changing currency would relabel existing amounts. Start a blank workspace to change currency.');
      return { ...state, currency, profile: profileSchema.parse({ ...state.profile, ...values, age: Number(values.age), onboarded: true }) };
    })} />;
}
function ProgrammePicker() {
  const data = useData('programmes', 'active');
  const save = useStore(state => state.save);
  const { show, close } = useDialog();
  return <>
    <Card>{data.programmes.map(item => <Row key={item.id} title={item.title} body={item.start + ' to ' + item.end} icon="calendar-outline"
      onPress={() => show('Edit programme', <ProgrammeEditor existing={item} />)}
      end={item.id === data.active ? <Badge label="ACTIVE" /> : undefined}
      endAction={item.id !== data.active ? <Button label="Activate" mode="secondary" onPress={() => {
        void save(state => ({ ...state, active: item.id })).then(close).catch(error => show('Programme error', <Txt>{String(error)}</Txt>));
      }} /> : undefined} />)}</Card>
    <Button label="New programme" icon="add" onPress={() => show('New programme', <ProgrammeEditor />)} />
  </>;
}
function ProgrammeEditor({ existing }: { existing?: State['programmes'][number] }) {
  const save = useStore(state => state.save);
  return <Form fields={[input('title', 'Programme title'), dateInput('start', 'Start date (YYYY-MM-DD)'), dateInput('end', 'End date (YYYY-MM-DD)'),
    input('target', 'Performance target (%)', { numeric: true })]}
    values={{ ...existing, target: String(existing?.target ?? 90) }}
    done={values => save(state => {
      const row = programmeSchema.parse({ ...values, id: existing?.id ?? uid(), target: Number(values.target) });
      if (existing && state.scores.some(score => score.programme === row.id && (score.day < row.start || score.day > row.end))) throw new Error('This date change would exclude recorded scores. Create a new programme to retain the existing history.');
      return { ...state, programmes: [...state.programmes.filter(item => item.id !== row.id), row] };
    })} />;
}
function WeightsEditor() {
  const data = useData('weights');
  const save = useStore(state => state.save);
  const { c } = useTheme();
  return <Form fields={criteria.map(item => input(item.id, pillars[item.pillar].short + ' · ' + item.label, { numeric: true }))}
    values={Object.fromEntries(criteria.map(row => [row.id, String(data.weights[row.id])]))}
    done={values => save(state => ({ ...state, rule: uid(), weights: Object.fromEntries(criteria.map(row => [row.id, Number(values[row.id])])) }))}>
    <Txt variant="small" color={c.sub}>Weights must add up to 100. Recorded scores keep the weights used when they were first saved.</Txt>
  </Form>;
}
export function NotificationsList() {
  const data = useData('profile', 'reminderPermission', 'quietStart', 'quietEnd', 'reminders','prefs');
  const [report,setReport]=useState('')
  const p=settings(data)
  const save = useStore(state => state.save);
  const { show } = useDialog();
  const { c } = useTheme();
  return <>
    {Platform.OS === 'web' ? <Txt color={c.sub}>Local reminders run on Android and iOS. You can edit reminder schedules here.</Txt> :
      <Run label={data.reminderPermission ? 'Turn off notifications' : 'Grant notification permission'} run={async () => {
        const enabled = data.reminderPermission ? false : await requestReminderPermission();
        if (!enabled && !data.reminderPermission) throw new Error('Notification permission was declined.');
        await save(state => ({ ...state, reminderPermission: enabled }));
      }} />}
    <Button label="Task & focus alerts" mode="secondary" onPress={()=>show('Alert preferences',<Form fields={[choose('task',['Off','On'],'Tasks, career reviews and weekly backup reminders'),input('lead','Advance notice (min)',{numeric:true}),choose('focus',['Off','On'],'Focus and break completion'),input('snooze','Snooze minutes',{numeric:true})]}
    values={{task:p.alerts?'On':'Off',focus:p.focusAlerts?'On':'Off',lead:String(p.lead),snooze:String(p.snooze)}} done={v=>save(s=>({...s,prefs:{...settings(s),alerts:v.task==='On',focusAlerts:v.focus==='On',lead:+v.lead,snooze:+v.snooze}}))}>
    <Txt>Enable notification permission on your phone. Quiet hours apply to all alerts.</Txt></Form>)}/>
    <Run label="Check notification status" run={async()=>setReport(await diagnostics())}/>
    {!!report&&<Txt>{report}</Txt>}
    {Platform.OS === 'android' && data.reminderPermission && <Run label="Send test notification" success="Scheduled for 10 seconds from now. Tap the notification to open Home." run={async()=>{
      const at = localClock(data.profile.zone,new Date(Date.now()+10000));
      if(inQuietHours(at,data.quietStart,data.quietEnd)) throw Error('Try again outside quiet hours.');
      await snooze('device-test','WealthOS notification test','/',10/60);
    }}/>}
    <Button label="Quiet hours"  mode="secondary" onPress={() => show('Quiet hours', <Form fields={[timeInput('start', 'Start (HH:mm)'), timeInput('end', 'End (HH:mm)')]}
      values={{ start: data.quietStart, end: data.quietEnd }} done={values => save(state => ({ ...state, quietStart: values.start, quietEnd: values.end }))} />)} />
    <Card>{data.reminders.map(row => <Row key={row.id} title={row.title} body={row.time + ' · ' + row.repeat + ' · ' + (row.enabled ? 'On' : 'Off')}
      icon="notifications-outline" onPress={() => show('Edit reminder', <ReminderEditor existing={row} />)} />)}</Card>
    <Button label="New reminder" icon="add" onPress={() => show('New reminder', <ReminderEditor />)} />
  </>;
}
function ReminderEditor({ existing }: { existing?: State['reminders'][number] }) {
  const data = useData('profile', 'reminderPermission', 'quietStart', 'quietEnd','prefs');
  const minutes=settings(data).snooze
  const save = useStore(state => state.save);
  return <Form fields={[input('title', 'Reminder title'), timeInput('time', 'Time (HH:mm)'), choose('repeat', ['Daily', 'Weekly', 'Month end', 'Quarter end', 'Once'], 'Repeat'),
    input('weekday', 'Weekly day (0 Sun through 6 Sat)', { numeric: true, picker: 'weekday' }), dateInput('day', 'One-off date (YYYY-MM-DD)'),
    choose('route', reminderRoutes, 'Open screen'), choose('enabled', ['Yes', 'No'], 'Enabled')]}
    values={{ ...existing, day: existing?.day ?? todayKey(data.profile.zone), time: existing?.time ?? '09:00', weekday: String(existing?.weekday ?? 0), enabled: existing?.enabled === false ? 'No' : 'Yes' }}
    done={values => save(state => {
      const row = reminderSchema.parse({ ...values, id: existing?.id ?? uid(), weekday: Number(values.weekday), enabled: values.enabled === 'Yes' });
      return { ...state, reminders: [...state.reminders.filter(item => item.id !== row.id), row] };
    })}
    remove={existing ? () => save(state => ({ ...state, reminders: state.reminders.filter(row => row.id !== existing.id) })) : undefined}>
    {existing && data.reminderPermission && Platform.OS !== 'web' &&
      <Run label={'Remind me in '+minutes+' minutes'} run={async () => { const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: data.profile.zone })
        .format(new Date(Date.now() + minutes*60000));
      if (inQuietHours(time, data.quietStart, data.quietEnd)) throw new Error('The snooze would fall during quiet hours.');
      await snooze(existing.id, existing.title, existing.route,minutes); }} />}
  </Form>;
}
export function Backup() {
  const {show}=useDialog();
  const [local, setLocal] = useState<Awaited<ReturnType<typeof localHistory>>>();
  const privacy = useStore(x => x.data.prefs?.privacy);
  const [copies, setCopies] = useState<Awaited<ReturnType<typeof listRecovery>>>([]);
  const [error, setError] = useState('');
  const { c } = useTheme();
  useEffect(() => { void Promise.all([listRecovery().then(setCopies), localHistory().then(setLocal)]).catch(() => setError('Unable to list recovery copies.')); }, []);
  function preview(raw:string,copy?:number | 'restore'){
    const current=useStore.getState().data;
    const incoming=restoreData(current,raw,copy!==undefined);
    const a=backupSummary(current),b=backupSummary(incoming);
    const counts=['accounts','transactions','tasks','habits','records','scores','revisions','schedules','statements','sessions','routines','events','attachments'] as const;
    show('Restore preview',<Form key={uid()} fields={[input('confirm','Type RESTORE to replace local data')]} footer="Restore backup" done={async values=>{
      if(values.confirm!=='RESTORE')throw new Error('Type RESTORE to continue.');
      await useStore.getState().save(state=>{
        if(state!==current)throw new Error('Your workspace changed. Review the backup again.');
        return incoming;
      },copy??'restore');
    }}>
      <Txt variant="heading" color={c.good}>Validation passed</Txt>
      <Txt>{copy===undefined?'Selected JSON file':'Local recovery'} · Current → Replacement</Txt>
      <Card>
        <Txt>{a.programme} → {b.programme}</Txt>
        {!current.prefs?.privacy&&<Txt>Net worth today · {formatMoney(a.net,a.currency)} → {formatMoney(b.net,b.currency)}</Txt>}
        {counts.map(k=><Row key={k} title={k[0].toUpperCase()+k.slice(1)} end={<Txt>{a[k]} → {b[k]}</Txt>}/>)}
      </Card>
      <Txt color={c.bad}>This replaces your workspace and clears deleted items. Your current data will become a recovery copy. The device lock stays unchanged and reminders turn off.</Txt>
      <Txt variant="small">{copy===undefined?'JSON excludes photos and receipts.':'Attachment counts show local links. Files must still exist on this device.'}</Txt>
    </Form>);
  }
  return <>
    <SecureBackup/>
    <Txt variant="small" color={c.sub}>JSON is readable and excludes photos and receipts. Keep it private. Backups are validated before export and restore.</Txt>
    <Run label="Export local backup" run={async()=>exportFile('wealth-os-backup.json',verifiedBackup(useStore.getState().data),'application/json').then(async () => (await import('../src/secure-backup')).backupDay())}/>
    <Run label="Choose backup file" run={async()=>{const raw=await importFile();if(raw!==null)preview(raw);}}/>
    {!!error&&<Txt color={c.bad}>{error}</Txt>}
    {!!local && <Card>
      <Txt variant="heading">Local recovery</Txt>
      <Txt variant="small">Before the first edit each day, WealthOS keeps a snapshot on this device. The last seven editing days and up to 100 deleted items are kept separately from exports.</Txt>
      <Button mode="secondary" label={'Deleted items · '+local.deleted.length} onPress={()=>show('Deleted items', <>
        <Txt>{local.deleted.length ? 'Restore one item without replacing other changes. Restore linked parents first. Recheck payment matches after recovery.' : 'No deleted items.'}</Txt>
        {privacy ? <Txt>Turn off amount privacy to identify and restore individual items.</Txt> : <Page rows={local.deleted} render={item=><Run key={item.group+':'+item.row.id}
          label={'Restore '+item.row.title+' · '+item.day}
          run={async()=>{
            await useStore.getState().save(s=>restoreItem(s,item),'recover');
            show('Item restored',<Txt>{item.row.title} · {item.group}</Txt>);
          }}/>}/>}
      </>)}/>
      {local.days.map(day=><Run key={day} label={'Preview snapshot · '+day} run={async()=>{
        const raw=await dailySnapshot(day);
        if(!raw) throw Error('Snapshot unavailable.');
        preview(raw,'restore');
      }}/>)}
    </Card>}
    {copies.map(item=><Run key={item.id} label={'Recover · '+item.saved} run={async()=>preview(await readRecovery(item.id),item.id)}/>)}
  </>;
}
function DeleteData() {
  const save = useStore(state => state.save);
  return <Form fields={[input('confirm', 'Type DELETE to erase local data and recovery copies')]} footer="Erase local data" done={async values => {
    if (values.confirm !== 'DELETE') throw new Error('Type DELETE to continue.');
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    await save(() => freshWorkspace(todayKey(zone), zone), 'erase');
    clearAttachments();
  }} />;
}
function Baseline() {
  const data = useData('records', 'active');
  const actions = useActions();
  const rows = data.records.filter(item => item.kind === 'baseline' && item.programme === data.active);
  return <><Card>{rows.map(row => <Row key={row.id} title={row.title} body={row.fields.Details} onPress={() => actions.record('baseline', row)} />)}</Card>
    <Button label="Add baseline record" icon="add" onPress={() => actions.record('baseline')} /></>;
}
function Coach() {
  const state = useData('profile','active','scores','tasks');
  const actions = useActions();
  const day = todayKey(state.profile.zone);
  const { c } = useTheme();
  const missed = state.scores.filter(row => row.programme === state.active).flatMap(row => row.components).filter(item => item.status === 'Missed').length;
  const priorities = state.tasks.filter(row => row.programme === state.active && row.day === day && row.status === 'Planned');
  return <>
    <Badge label="MANUAL MODE" />
    <Txt variant="small" color={c.sub}>{priorities.length} planned tasks today. {missed} scored criteria have been reported missed in this programme.</Txt>
    <Card>
      <Row title="Prepare the day" body="Pick up to three priorities and attach a realistic time to each." icon="sunny-outline" onPress={() => actions.checkIn(day, 'Morning briefing')} />
      <Row title="Review and adjust" body="Look at delays, energy and upcoming commitments before rescheduling." icon="time-outline" onPress={() => actions.checkIn(day, 'Afternoon checkpoint')} />
      <Row title="Close the day" body="Record actual outcomes and write tomorrow’s next actions." icon="moon-outline" onPress={() => actions.checkIn(day, 'Nightly debrief')} />
      <Row title="Build a seven-day recovery plan" body="Use if performance drops consistently. Reduce load when illness, injury or burnout is involved." icon="calendar-outline" onPress={() => actions.checkIn(day, 'Weekly review')} />
    </Card>
  </>;
}
