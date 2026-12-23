import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useActions } from '../src/actions';
import { actionableTask, addDays, labelDate, linkedActivities, loggedMinutes, planOccurrences, taskStatus, todayKey, weekday } from '../src/domain';
import { readable } from '../src/forms';
import { displayTime, usePlanner } from '../src/planner';
import { useStore } from '../src/store';
import { Button, Card, Icon, Motion, Ring, Screen, Section, Txt, fonts, styles, useTheme } from '../src/ui';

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
  const upcoming = Array.from({ length: 7 }, (_, i) => addDays(today, i)).flatMap(day => day === today ? agenda : planOccurrences(data, day))
    .filter(({ task, original }) => actionableTask(taskStatus(data, task, original)) && taskStatus(data, task, original) !== 'Deferred');
  const next = upcoming.find(({ task, date }) => !!task.time && (date !== today || task.time >= now));
  const focus = next ?? upcoming.find(row => row.date === today);
  const startOfWeek = addDays(today, -((weekday(today) + 6) % 7));
  const endOfWeek = addDays(startOfWeek, 6);
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(startOfWeek, i);
    const rows = date === today ? agenda : planOccurrences(data, date);
    const scheduled = rows.filter(({ task, original }) => !['Cancelled', 'Excused', 'Deferred'].includes(taskStatus(data, task, original)));
    const done = scheduled.filter(({ task, original }) => taskStatus(data, task, original) === 'Completed').length;
    return { date, scheduled: scheduled.length, done };
  });
  const openPlan = (day: string) => router.navigate({ pathname: '/plan', params: { day } });
  const focusTime = focus && [
    focus.date !== today && labelDate(focus.date, { weekday: 'short', month: 'short', day: 'numeric' }),
    focus.task.time && displayTime(focus.task.time),
    focus.task.minutes && focus.task.minutes + ' min planned',
  ].filter(Boolean).join(' · ');
  const hasPlan = priorities.length > 0;
  const focusTitle = focus?.task.title || (hasPlan && completed === priorities.length ? 'Priorities complete' : 'Your day is open');
  const focusAction = focus || hasPlan ? 'Open day plan' : 'Add a task';
  const openFocus = () => focusAction === 'Open day plan' ? openPlan(focus?.date ?? today) : actions.task(today);

  return <Screen title="Today" subtitle={labelDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}>
    <Motion>
      <LinearGradient colors={['#12382E', '#205542']} start={{ x: 0.1, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ borderRadius: 24, padding: 18, gap: 15, overflow: 'hidden' }}>
        <View pointerEvents="none" style={{ position: 'absolute', right: -40, top: -51, width: 230, height: 230,
          borderRadius: 115, borderColor: '#D6EFDB26', borderWidth: 1 }} />
        <View pointerEvents="none" style={{ position: 'absolute', right: -60, top: -71, width: 270, height: 270,
          borderRadius: 135, borderColor: '#D6EFDB16', borderWidth: 1 }} />
        <View style={styles.between}>
          <View style={{ flex: 1, gap: 5 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name={focus ? 'time-outline' : 'calendar-outline'} color="#F6DFB1" size={16} />
              <Txt variant="small" color="#F6DFB1">{next ? 'Next up' : focus ? 'On today’s plan' : 'Today’s plan'}</Txt>
            </View>
            <Txt variant="heading" color="#FFFFFF" style={{ fontFamily: fonts.title, fontSize: 27, lineHeight: 32 }}>{focusTitle}</Txt>
            <Txt variant="small" color="#D9EBDE">
              {focus ? focusTime || 'Any time today' : hasPlan ? 'You’ve checked off today’s top priorities.' : 'Pick one thing you want to get done.'}
            </Txt>
          </View>
          {hasPlan && <Ring size={84} progress={completed / priorities.length} center={completed + '/' + priorities.length} label="priorities"
            colors={{ accent: '#D2EDCD', track: '#DCF0DE4D', text: '#FFFFFF', label: '#D9EBDE' }} />}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={focusAction} onPress={openFocus}
          style={({ pressed }) => [styles.row, { alignSelf: 'flex-start', backgroundColor: '#E6F1E1', paddingHorizontal: 13,
            paddingVertical: 4, borderRadius: 13, opacity: pressed ? 0.73 : 1 }]}>
          <Txt variant="small" color="#143C30" style={{ fontFamily: fonts.heavy }}>{focusAction}</Txt>
          <Icon name={focusAction === 'Open day plan' ? 'arrow-forward' : 'add'} color="#143C30" size={17} />
        </Pressable>
      </LinearGradient>
    </Motion>
    <Motion delay={45}>
      <Card style={{ paddingHorizontal: 12, gap: 5 }}>
        <View style={[styles.between, { paddingHorizontal: 3 }]}>
          <Txt variant="heading" style={{ fontSize: 17 }}>This week</Txt>
          <Txt variant="small" color={c.sub}>
            {startOfWeek.slice(0, 7) === endOfWeek.slice(0, 7)
              ? labelDate(startOfWeek, { month: 'long' })
              : labelDate(startOfWeek, { month: 'short' }) + ' – ' + labelDate(endOfWeek, { month: 'short' })}
          </Txt>
        </View>
        <View style={{ flexDirection: 'row', gap: 2 }}>
          {week.map(({ date, scheduled, done }) => {
            const current = date === today;
            const allDone = scheduled > 0 && done === scheduled;
            return <Pressable key={date} accessibilityRole="button"
              accessibilityLabel={labelDate(date, { weekday: 'long', month: 'long', day: 'numeric' }) + (current ? ', today' : '') +
                (scheduled ? ', ' + done + ' of ' + scheduled + ' tasks done' : ', no planned tasks')}
              onPress={() => openPlan(date)} style={({ pressed }) => ({
                flex: 1, minHeight: 70, paddingVertical: 5, alignItems: 'center', justifyContent: 'center', borderRadius: 12,
                backgroundColor: current ? c.gold : pressed ? c.muted : 'transparent', opacity: pressed ? 0.76 : 1,
              })}>
              <Txt variant="small" color={current ? c.ink : c.sub}>{labelDate(date, { weekday: 'narrow' })}</Txt>
              <Txt color={current ? c.ink : c.text} style={{ fontFamily: fonts.bold }}>{String(Number(date.slice(-2)))}</Txt>
              {allDone ? <Icon name="checkmark" size={12} color={current ? c.ink : c.good} /> :
                <View style={{ height: 12, justifyContent: 'center' }}><View style={{ width: 5, height: 5, borderRadius: 3,
                  backgroundColor: scheduled ? (current ? c.ink : c.gold) : 'transparent' }} /></View>}
            </Pressable>;
          })}
        </View>
      </Card>
    </Motion>
    {priorities.length ? <Card style={{ backgroundColor: c.muted }}>
      <View style={styles.between}><Txt variant="heading" style={{ flex: 1 }}>Today’s priorities</Txt>
        <Txt variant="small" color={c.sub}>{completed} of {priorities.length} done</Txt></View>
      {priorities.map((row, i) => {
        const { task, original } = row;
        const status = taskStatus(data, task, original);
        const done = status === 'Completed';
        const activity = loggedMinutes(linkedActivities(data, task.id, original));
        return <View key={task.id + original} style={[styles.between, { borderTopWidth: i ? 1 : 0, borderColor: c.line, minHeight: 54 }]}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={task.title} aria-checked={done} accessibilityState={{ disabled: pending }}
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
    </Card> : focus && <Button label="Add a task for today" mode="secondary" icon="add" onPress={() => actions.task(today)} />}
    {!!data.reminderPermission && <Card>
      <Section title="Daily check-in" />
      <Button label="Open nightly debrief" mode="text" onPress={() => actions.checkIn(today, 'Nightly debrief')} />
    </Card>}
  </Screen>;
}
