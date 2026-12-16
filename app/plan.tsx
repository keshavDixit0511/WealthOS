import { useState } from 'react';
import { View } from 'react-native';
import { useActions, checkInKinds } from '../src/actions';
import { addDays, diffDays, labelDate, officialDay, pillars, scorePeriod, statuses, taskOccurs, taskSchema, taskStatus, timeSchema, todayKey, uid, validDay, weekday, type Task } from '../src/domain';
import { choose, Form, useDialog } from '../src/forms';
import { useStore } from '../src/store';
import { Badge, Button, Card, Empty, Field, IconButton, Row, Screen, Section, Segments, Txt, styles, useTheme } from '../src/ui';

const ranges = ['Day', 'Week', 'Month', 'Quarter', 'Year', 'Roadmap'];
export default function Plan() {
  const data = useStore(state => state.data);
  const save = useStore(state => state.save);
  const today = todayKey(data.profile.zone);
  const [date, setDate] = useState(today);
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
  const list = data.tasks.filter(item => item.programme === data.active &&
    (!search || item.title.toLowerCase().includes(search.toLowerCase())));
  const days = Array.from({ length: ['Day', 'Week', 'Month'].includes(range) ? Math.max(0, diffDays(start, end) + 1) : 0 }, (_, i) => addDays(start, i));
  const actual = days.flatMap(date => list.filter(task => (task.repeat === 'Once' || date <= programme.end) && taskOccurs(task, date)).map(task => ({ task, date })));
  const habits = data.habits.filter(item => item.programme === data.active && item.start <= day && item.weekdays.includes(weekday(day)));
  const roadmap = data.records.filter(row => row.programme === data.active && ['roadmap', 'schedule'].includes(row.kind) &&
    (range === 'Roadmap' || row.day >= start && row.day <= end)).filter(row => row.title.toLowerCase().includes(search.toLowerCase())).sort((a, b) => a.day.localeCompare(b.day));
  const changeOccurrence = (task: Task, day: string) => show(task.title, <Form fields={[choose('status', statuses, 'Occurrence status')]}
    values={{ status: taskStatus(data, task, day) }}
    done={fields => save(state => ({ ...state, taskLogs: { ...state.taskLogs, [task.id + ':' + day]: fields.status as Task['status'] } }))}>
    <Txt variant="small" color={c.sub}>{labelDate(day)} · {task.notes || pillars[task.pillar].name}</Txt>
    <Button label="Edit task details" mode="secondary" onPress={() => actions.task(day, task)} />
  </Form>);
  const period = scorePeriod(data, start, end);
  return <Screen title="Plan" subtitle={programme.title} action={<IconButton name="add" label="Add task" onPress={() => actions.task(day)} />}>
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
            if (!templates.length) throw new Error('Create an editable routine in Track → Discipline → Routine templates first.');
            const dates = Array.from({ length: values.range === 'Selected day' ? 1 : 7 }, (_, i) => addDays(day, i));
            const tasks = [...state.tasks];
            for (const date of dates) for (const row of templates) {
              if (row.fields.Repeat === 'Weekdays' && [0, 6].includes(weekday(date))) continue;
              if (tasks.some(task => task.programme === state.active && taskOccurs(task, date) &&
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
      const count = actual.filter(row => row.date === item).length;
      return <Card key={item} onPress={() => { setDate(item); setRange('Day'); }} label={labelDate(item)} style={{ flexBasis: '12%', flexGrow: 1, padding: 5, alignItems: 'center', borderColor: item === day ? c.gold : c.line }}>
        <Txt variant="small">{item.slice(-2)}</Txt><Txt variant="label" color={count ? c.gold : c.sub}>{count || '·'}</Txt>
      </Card>;
    })}</View>}
    <Field label="Search plan" value={search} onChangeText={setSearch} placeholder="Search tasks and milestones" />
    {['Day', 'Week', 'Month'].includes(range) && <>
      <Section title="Scheduled tasks" action={<Button label="New task" mode="text" icon="add" onPress={() => actions.task(day)} />} />
      {actual.length ? <Card>{actual.sort((a, b) => (a.date + a.task.time).localeCompare(b.date + b.task.time)).map(({ task, date }) =>
        <Row key={task.id + date} title={task.title} body={[range !== 'Day' ? labelDate(date) : '', task.time, pillars[task.pillar].short, taskStatus(data, task, date)].filter(Boolean).join(' · ')}
          icon="calendar-outline" onPress={() => changeOccurrence(task, date)} />)}</Card> :
        <Empty title="No scheduled tasks" body="Add a task, start time and repeat pattern to build your schedule." icon="calendar-outline" />}
    </>}
    {range === 'Day' && <>
      <Section title="Daily habits" action={<Button label="New habit" mode="text" icon="add" onPress={() => actions.habit(day)} />} />
      {habits.length > 0 ? <Card>{habits.map(habit => {
        const log = data.habitLogs.find(row => row.habit === habit.id && row.day === day);
        return <Row key={habit.id} title={habit.title} body={log?.reason || log?.status || pillars[habit.pillar].short}
          icon={log?.status === 'Complete' ? 'checkmark-circle' : 'ellipse-outline'}
          color={log?.status === 'Complete' ? c.good : c.gold} onPress={() => actions.habitLog(habit, day)}
          endAction={<Button label="Edit" mode="text" onPress={() => actions.habit(day, habit)} />} />;
      })}</Card> : <Empty title="No habits scheduled" body="Create a habit and choose its active weekdays." />}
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
      {roadmap.length ? <Card>{roadmap.map(row => <Row key={row.id} title={row.title} body={row.fields.Milestones || row.fields.Time || row.fields.Period}
        icon="map-outline" onPress={() => actions.record(row.kind === 'schedule' ? 'schedule' : 'roadmap', row)} />)}</Card> :
        <Empty title="No milestones in this period" body="Use the roadmap tab to see all seeded programme milestones." />}
    </>}
    <Badge label={data.profile.zone} />
  </Screen>;
}
