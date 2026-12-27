import { Page } from '../src/history';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Calendar, Switch, symbols } from '../src/dashboard';
import { Pressable, View } from 'react-native';
import { useActions, checkInKinds } from '../src/actions';
import { addDays, diffDays, labelDate, officialDay, pillars, scorePeriod, statuses, actionableTask, linkedActivities, loggedMinutes, occurrenceKey, planOccurrences, taskSchema, taskStatus, timeSchema, todayKey, uid, validDay, weekday, type Task, type TaskOccurrence } from '../src/domain';
import { choose, Form, useDialog } from '../src/forms';
import { useData, useStore } from '../src/store';
import { GoalCard } from '../src/finance';
import { usePlanner } from '../src/planner';
import { Badge, Button, Card, Empty, Field, Icon, IconButton, Row, Screen, Section, Segments, Txt, styles, useTheme } from '../src/ui';

export default function Plan() {
  const { day: requestedDay } = useLocalSearchParams<{ day?: string }>();
  return <DailyPlan key={requestedDay ?? ''} requestedDay={requestedDay} />;
}

function DailyPlan({ requestedDay }: { requestedDay?: string }) {
  const data = useData('active', 'profile', 'programmes', 'tasks', 'records', 'taskLogs');
  const save = useStore(state => state.save);
  const today = todayKey(data.profile.zone);
  const [day, setDay] = useState(requestedDay && validDay(requestedDay) ? requestedDay : today);
  const [period, setPeriod] = useState('Day');
  const [advanced, setAdvanced] = useState(false);
  const actions = useActions();
  const planner = usePlanner();
  const { show } = useDialog();
  const { c, dark } = useTheme();
  const isWeek = period === 'Week';
  const weekStart = addDays(day, -((weekday(day) + 6) % 7));
  const dates = isWeek ? Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)) : [day];
  const agenda = dates.map(date => ({ date, rows: planOccurrences(data, date) }));
  const openTask = (row: TaskOccurrence) => {
    const { task, original, date } = row;
    show(task.title, <Form fields={[choose('status', statuses, 'Task status')]}
      values={{ status: taskStatus(data, task, original) }} done={fields => save(state => {
        if (!state.tasks.some(item => item.id === task.id && item.programme === state.active)) throw new Error('This task is no longer available.');
        return { ...state, taskLogs: { ...state.taskLogs, [occurrenceKey(task.id, original)]: fields.status as Task['status'] } };
      })}>
      {!!task.notes && <Txt>{task.notes}</Txt>}
      <View style={styles.wrap}>
        {!['Cancelled', 'Excused'].includes(taskStatus(data, task, original)) && <Button label="Log time" onPress={() => planner.log(row)} />}
        {actionableTask(taskStatus(data,task,original)) && <Button label="Move task" mode="secondary" onPress={()=>planner.move(row)}/>}
        <Button label="Edit task details"  mode="secondary" onPress={() => actions.task(date, task)} />
      </View>
    </Form>);
  };
  if (advanced) return <AdvancedPlan initialDay={day} close={() => setAdvanced(false)} />;
  const monthStart = day.slice(0,7)+'-01';
  const shift = (delta:number) => setDay(period==='Month' ? addDays(monthStart,delta>0?32:-1).slice(0,7)+'-01' : addDays(day,delta*7));
  return <Screen title="My plan">
    <View style={[styles.between,{backgroundColor:c.muted,borderRadius:11}]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Previous period" onPress={()=>shift(-1)} style={{padding:12}}><Icon name="chevron-back"/></Pressable>
      <Pressable accessibilityRole="button" onPress={()=>setPeriod(period==='Month'?'Day':'Month')}><Txt>{labelDate(day,{month:'long',year:'numeric'})} <Icon name="chevron-down" size={16}/></Txt></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Next period" onPress={()=>shift(1)} style={{padding:12}}><Icon name="chevron-forward"/></Pressable>
    </View>
    <Switch options={['Day','Week','Month']} value={period} select={setPeriod}/>
    <Calendar day={day} month={period==='Month'} select={date=>{setDay(date);setPeriod('Day');}}/>
    {!isWeek&&<Txt variant="heading" style={{fontSize:26,lineHeight:34}}>{labelDate(day,{weekday:'long',day:'numeric',month:'short'})}</Txt>}
    {agenda.some(group=>group.rows.length)?agenda.filter(group=>group.rows.length).map(group=><View key={group.date}>
      {isWeek&&<Txt variant="heading">{labelDate(group.date,{weekday:'long',day:'numeric',month:'short'})}</Txt>}
      <Page rows={group.rows} render={row=>{
        const { task, original }=row;
        const status=taskStatus(data,task,original);
        const activity=loggedMinutes(linkedActivities(data,task.id,original));
        const index=status==='Completed'?0:task.pillar==='finance'?3:task.pillar==='discipline'?4:task.pillar==='fitness'?2:1;
        const color=['#54A24C','#98B651','#DFAC36','#5BA6CD','#A787CF'][index];
        const backgroundColor=(dark?['#223426','#303522','#382F1C','#20313A','#30293A']:['#E7EED7','#EEEEDB','#FCF0CF','#DFEDF2','#EFE6F6'])[index];
        return <View key={task.id+original} style={{flexDirection:'row',alignItems:'center',gap:10}}>
          <Txt style={{width:54,textAlign:'right'}}>{task.time||'Any'}</Txt>
          <View style={{alignSelf:'stretch',justifyContent:'center',alignItems:'center',width:16}}>
            <View style={{position:'absolute',width:2,top:0,bottom:0,backgroundColor:c.line}}/>
            <View style={{width:15,height:15,borderRadius:8,backgroundColor:color}}/>
          </View>
          <View style={{flex:1,backgroundColor,borderRadius:13,marginVertical:11,minHeight:70,justifyContent:'center',paddingHorizontal:10}}>
            <Row title={task.title} icon={/lunch|dinner|breakfast/i.test(task.title)?'restaurant-outline':symbols[task.pillar]} body={activity?activity+' min logged · '+status:status==='Completed'?'Completed ✓':[task.minutes?task.minutes+' min':'',status==='Planned'?'':status].filter(Boolean).join(' · ')}
              onPress={()=>openTask(row)} end={<View/>}/>
          </View>
        </View>;
      }}/>
    </View>):<Empty title="No tasks scheduled" body="Add a task to start planning." icon="calendar-outline"/>}
    {day!==today&&<Button label="Today" mode="secondary" onPress={()=>{setDay(today);setPeriod('Day');}}/>}
    <Button label="Add task" mode="text" icon="add" onPress={() => actions.task(day)} />
    <Card><Row title="Goals & routines" icon="flag-outline" onPress={() => setAdvanced(true)} /></Card>
  </Screen>;
}

const ranges = ['Day', 'Week', 'Month', 'Quarter', 'Year', 'Roadmap'];
function AdvancedPlan({ initialDay, close }: { initialDay: string; close: () => void }) {
  const data = useData('active', 'profile', 'programmes', 'tasks', 'records', 'taskLogs', 'scores', 'habits', 'habitLogs', 'goals');
  const save = useStore(state => state.save);
  const today = todayKey(data.profile.zone);
  const [date, setDate] = useState(initialDay);
  const [range, setRange] = useState('Day');
  const [search, setSearch] = useState('');
  const actions = useActions();
  const { show } = useDialog();
  const { c } = useTheme();
  const programme = data.programmes.find(row => row.id === data.active)!;
  const day = validDay(date) ? date : today;
  const month = day.slice(0, 7);
  const first = month + '-01';
  const nextMonth = addDays(first, 32).slice(0, 7) + '-01';
  const week = addDays(day, -((weekday(day) + 6) % 7));
  const quarterMonth = String(Math.floor((Number(day.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, '0');
  const quarter = day.slice(0, 4) + '-' + quarterMonth + '-01';
  const quarterEnd = addDays(addDays(quarter, 95).slice(0, 7) + '-01', -1);
  const start = range === 'Week' ? week : range === 'Month' ? first : range === 'Quarter' ? quarter : range === 'Year' ? programme.start : day;
  const end = range === 'Week' ? addDays(week, 6) : range === 'Month' ? addDays(nextMonth, -1) : range === 'Quarter' ? quarterEnd : range === 'Year' ? programme.end : day;
  const days = Array.from({ length: ['Day', 'Week', 'Month'].includes(range) ? Math.max(0, diffDays(start, end) + 1) : 0 }, (_, i) => addDays(start, i));
  const actual = days.flatMap(date => planOccurrences(data, date).filter(({ task }) => task.title.toLowerCase().includes(search.toLowerCase())));
  const perDay = new Map<string,number>();
  for (const item of actual) perDay.set(item.date,(perDay.get(item.date)??0)+1);
  const logs = new Map(data.habitLogs.filter(row=>row.day===day).map(row=>[row.habit,row]));
  const habits = data.habits.filter(item => item.programme === data.active && item.start <= day && item.weekdays.includes(weekday(day)));
  const roadmap = data.records.filter(row => row.programme === data.active && ['roadmap', 'schedule'].includes(row.kind) &&
    (range === 'Roadmap' || row.day >= start && row.day <= end)).filter(row => row.title.toLowerCase().includes(search.toLowerCase())).sort((a, b) => a.day.localeCompare(b.day));
  const changeOccurrence = ({ task, original, date }: TaskOccurrence) => show(task.title, <Form fields={[choose('status', statuses, 'Occurrence status')]}
    values={{ status: taskStatus(data, task, original) }}
    done={fields => save(state => ({ ...state, taskLogs: { ...state.taskLogs, [occurrenceKey(task.id, original)]: fields.status as Task['status'] } }))}>
    <Txt variant="small" color={c.sub}>{labelDate(date)} · {task.notes || pillars[task.pillar].name}</Txt>
    <Button label="Edit task details" mode="secondary" onPress={() => actions.task(date, task)} />
  </Form>);
  const period = scorePeriod(data, start, end);
  return <Screen title="Goals & routines" compactTitle action={<IconButton name="arrow-back" label="Back to plan" onPress={close} />}>
    <Section title="Goals" action={<Button label="New goal" mode="text" onPress={() => actions.goal()} />} />
    {data.goals.filter(goal => goal.programme === data.active).map(goal => <GoalCard key={goal.id} goal={goal} />)}
    <Segments options={ranges} value={range} select={setRange} />
    <Card>
      <View style={styles.between}>
        {!["Year", "Roadmap"].includes(range) && <IconButton name="chevron-back" label="Previous period" onPress={() => setDate(addDays(start, -1))} />}
        <View style={{ flex: 1, alignItems: 'center' }}><Txt variant="heading">{range === 'Day' ? labelDate(day, { weekday: 'short', month: 'short', day: 'numeric' }) : range === 'Roadmap' ? 'Programme roadmap' : labelDate(start) + ' – ' + labelDate(end)}</Txt>
          <Txt variant="small" color={c.sub}>{range === 'Day' ? (officialDay(programme, day) ? 'Programme day' : 'Outside official programme') : period.count + '/' + period.days + ' report days'}</Txt></View>
        {!["Year", "Roadmap"].includes(range) && <IconButton name="chevron-forward" label="Next period" onPress={() => setDate(addDays(end, 1))} />}
      </View>
      {!["Year", "Roadmap"].includes(range) && <Field label="Jump to date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />}
      <View style={styles.wrap}>
        {!['Year', 'Roadmap'].includes(range) && date !== today && <Button label="Today" mode="text" onPress={() => setDate(today)} />}
        {range === 'Day' && <Button label="Apply routine" mode="secondary" icon="list-outline" onPress={() => show('Apply routine template',
          <Form fields={[choose('range', ['Selected day', 'Next seven days'], 'Apply to')]} footer="Add routine tasks" done={values => save(state => {
            const templates = state.records.filter(row => row.programme === state.active && row.kind === 'schedule');
            if (!templates.length) throw new Error('Create an editable routine in More → Discipline → Routine templates first.');
            const dates = Array.from({ length: values.range === 'Selected day' ? 1 : 7 }, (_, i) => addDays(day, i));
            const tasks = [...state.tasks];
            for (const date of dates) for (const row of templates) {
              if (row.fields.Repeat === 'Weekdays' && [0, 6].includes(weekday(date))) continue;
              if (planOccurrences({ ...state, tasks }, date).some(({ task }) =>
                (task.title === row.title || (!!row.fields.Time && task.time === row.fields.Time)))) continue;
              tasks.push(taskSchema.parse({ id: uid(), programme: state.active, title: row.title, notes: row.fields.Notes || '',
                pillar: 'discipline', day: date, time: timeSchema.safeParse(row.fields.Time).success ? row.fields.Time : '', end: '',
                repeat: 'Once', status: 'Planned', priority: 'Medium', minutes: 0, actual: 0, eligibility: false, goal: '', dependency: '' }));
            }
            if (tasks.length === state.tasks.length) throw new Error('No additional tasks apply to these dates.');
            return { ...state, tasks };
          })}>
            <Txt variant="small" color={c.sub}>Copies editable template items without duplicating planned entries at the same time.</Txt>
          </Form>)} />}
      </View>
    </Card>
    {range === 'Month' && <View style={styles.grid}>{days.map(item => {
      const count = perDay.get(item) ?? 0;
      return <Card key={item} onPress={() => { setDate(item); setRange('Day'); }} label={labelDate(item)} style={{ flexBasis: '12%', flexGrow: 1, padding: 5, alignItems: 'center', borderColor: item === day ? c.gold : c.line }}>
        <Txt variant="small">{item.slice(-2)}</Txt><Txt variant="label" color={count ? c.gold : c.sub}>{count || '·'}</Txt>
      </Card>;
    })}</View>}
    <Field label="Search plan" value={search} onChangeText={setSearch} placeholder="Search tasks and milestones" />
    {['Day', 'Week', 'Month'].includes(range) && <>
      <Section title="Scheduled tasks" action={<Button label="New task" mode="text" icon="add" onPress={() => actions.task(day)} />} />
      {actual.length ? <Card><Page key={start+range+search} rows={actual} render={row => { const { task, date, original } = row; return <Row key={task.id + original} title={task.title} body={[range !== 'Day' ? labelDate(date) : '', task.time, pillars[task.pillar].short, taskStatus(data, task, original)].filter(Boolean).join(' · ')}
          icon="calendar-outline" onPress={() => changeOccurrence(row)} />; }}/></Card> :
        <Empty title="No scheduled tasks" body="Add a task, start time and repeat pattern to build your schedule." icon="calendar-outline" />}
    </>}
    {range === 'Day' && <>
      <Section title="Daily habits" action={<Button label="New habit" mode="text" icon="add" onPress={() => actions.habit(day)} />} />
      {habits.length > 0 ? <Card><Page key={day} rows={habits} render={habit => {
        const log = logs.get(habit.id);
        return <Row key={habit.id} title={habit.title} body={log?.reason || log?.status || pillars[habit.pillar].short}
          icon={log?.status === 'Complete' ? 'checkmark-circle' : 'ellipse-outline'}
          color={log?.status === 'Complete' ? c.good : c.gold} onPress={() => actions.habitLog(habit, day)}
          endAction={<Button label="Edit" mode="text" onPress={() => actions.habit(day, habit)} />} />;
      }}/></Card> : <Empty title="No habits scheduled" body="Create a habit and choose its active weekdays." />}
      <Section title="Accountability" />
      <Card><Row title="Daily performance" body="Log results, partial progress and rest" icon="analytics-outline" onPress={() => actions.score(day)} />
        {checkInKinds.map(kind => <Row key={kind} title={kind} icon="clipboard-outline" onPress={() => actions.checkIn(day, kind)} />)}</Card>
    </>}
    {range === 'Year' && <Card>
      <Section title="Programme months" />
      {[...new Set(Array.from({ length: diffDays(programme.start, programme.end) + 1 }, (_, i) => addDays(programme.start, i).slice(0, 7)))].map(month => {
        const first = month + '-01';
        const last = addDays(addDays(first, 32).slice(0, 7) + '-01', -1);
        const report = scorePeriod(data, first, last);
        return <Row key={month} title={labelDate(first, { month: 'long', year: 'numeric' })} body={report.count + ' days reported'}
          icon="calendar-outline" onPress={() => { setDate(first); setRange('Month'); }} />;
      })}
    </Card>}
    {['Quarter', 'Year', 'Roadmap'].includes(range) && <>
      <Section title="Programme milestones" action={<Button label="Add milestone" mode="text" onPress={() => actions.record('roadmap')} />} />
      {roadmap.length ? <Card><Page key={start+range+search} rows={roadmap} render={row => <Row key={row.id} title={row.title} body={row.fields.Milestones || row.fields.Time || row.fields.Period}
        icon="map-outline" onPress={() => actions.record(row.kind === 'schedule' ? 'schedule' : 'roadmap', row)} />}/></Card> :
        <Empty title="No milestones in this period" body="Use the roadmap tab to see all seeded programme milestones." />}
    </>}
    <Badge label={data.profile.zone} />
  </Screen>;
}
