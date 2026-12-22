import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useActions } from '../src/actions';
import { actionableTask, addDays, labelDate, linkedActivities, loggedMinutes, planOccurrences, taskStatus, todayKey } from '../src/domain';
import { readable } from '../src/forms';
import { displayTime, usePlanner } from '../src/planner';
import { useStore } from '../src/store';
import { Button, Card, Empty, Icon, Motion, Screen, Section, Txt, fonts, styles, useTheme } from '../src/ui';

const priorityOrder = { High: 0, Medium: 1, Low: 2 };

export default function Home() {
  const router = useRouter();
  const actions = useActions();
  const planner = usePlanner();
  const data = useStore(state => state.data);
  const { c } = useTheme();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const today = todayKey(data.profile.zone);
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: data.profile.zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  const agenda = planOccurrences(data, today);
  const priorities = agenda.filter(({ task, original }) => !['Cancelled', 'Excused', 'Deferred'].includes(taskStatus(data, task, original)))
    .sort((a, b) => priorityOrder[a.task.priority] - priorityOrder[b.task.priority]).slice(0, 3);
  const completed = priorities.filter(({ task, original }) => taskStatus(data, task, original) === 'Completed').length;
  const next = Array.from({ length: 7 }, (_, i) => addDays(today, i)).flatMap(day => day === today ? agenda : planOccurrences(data, day))
    .find(({ task, original, date }) => !!task.time && (date !== today || task.time >= now) &&
      actionableTask(taskStatus(data, task, original)) && taskStatus(data, task, original) !== 'Deferred');

  return <Screen title="Home" subtitle={labelDate(today, { weekday: 'short', month: 'short', day: 'numeric' })}>
    {next && <Motion><Card onPress={() => router.navigate({ pathname: '/plan', params: { day: next.date } })} label={'Next up: ' + next.task.title}
      style={{ backgroundColor: c.warm, borderColor: c.warm, padding: 17 }}>
      <View style={[styles.row, { alignItems: 'flex-start' }]}><Icon name="time-outline" color={c.warmText} size={25} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="small" color={c.warmText}>Next up</Txt>
          <Txt variant="heading" color={c.warmText}>{next.task.title}</Txt>
          <Txt variant="small" color={c.warmText}>{next.date === today ? '' : labelDate(next.date) + ' · '}{displayTime(next.task.time)}</Txt>
        </View>
      </View>
    </Card></Motion>}
    {priorities.length ? <Card style={{ backgroundColor: c.muted }}>
      <View style={styles.between}><Txt variant="heading" style={{ flex: 1 }}>Today’s priorities</Txt>
        <Txt variant="small" color={c.sub}>{completed} of {priorities.length} done</Txt></View>
      {priorities.map((row, i) => {
        const { task, original } = row;
        const status = taskStatus(data, task, original);
        const done = status === 'Completed';
        const activity = loggedMinutes(linkedActivities(data, task.id, original));
        return <View key={task.id + original} style={[styles.between, { borderTopWidth: i ? 1 : 0, borderColor: c.line, minHeight: 54 }]}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={task.title} accessibilityState={{ checked: done, disabled: pending }}
            disabled={pending} style={[styles.row, { flex: 1 }]} onPress={() => {
              setPending(true); setError('');
              void planner.complete(row).catch(error => setError(readable(error))).finally(() => setPending(false));
            }}>
            <Icon name={done ? 'checkbox' : status === 'Partially completed' ? 'remove-circle-outline' : 'square-outline'}
              color={c.gold} size={22} />
            <View style={{ flex: 1 }}>
              <Txt style={{ fontFamily: fonts.bold }}>{task.title}</Txt>
              {!!activity && <Txt variant="small" color={c.sub}>{activity} min logged · {status}</Txt>}
              {!activity && !!task.minutes && <Txt variant="small" color={c.sub}>{task.minutes} min planned</Txt>}
            </View>
          </Pressable>
          {!done && <Button label={activity ? 'Edit time' : 'Log time'} mode="text" onPress={() => planner.log(row)} />}
        </View>;
      })}
      {!!error && <Txt variant="small" color={c.bad}>{error}</Txt>}
    </Card> : <Empty title="Your day is open" body="Add a priority to give today a clear starting point." icon="calendar-outline" />}
    <Button label={agenda.length ? 'See day plan' : 'Add a task'} mode="text" icon="calendar-outline"
      onPress={() => agenda.length ? router.navigate({ pathname: '/plan', params: { day: today } }) : actions.task(today)} />
    {!!data.reminderPermission && <Card>
      <Section title="Daily check-in" />
      <Button label="Open nightly debrief" mode="text" onPress={() => actions.checkIn(today, 'Nightly debrief')} />
    </Card>}
  </Screen>;
}
