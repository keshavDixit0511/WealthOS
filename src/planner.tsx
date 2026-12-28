import {blocked,statusChange} from './productivity'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, View } from 'react-native';
import {
  plannedMinutes,actionableTask, activityStatus, addDays, labelDate, linkedActivities, loggedMinutes, movePlannedTask, occurrenceKey, savePlannedActivity,
  taskStatus, todayKey, type TaskOccurrence,
} from './domain';
import { dateInput, timeInput, Form, input, readable, useDialog } from './forms';
import { useData, useStore } from './store';
import { Button, Card, Field, Icon, Row, Txt, styles, useTheme } from './ui';

type Feedback = { title: string; undone?: string; detail?: string; undo?: () => Promise<void> };
const PlannerFeedback = createContext<{ notice: Feedback | null; announce: (message: Feedback | null) => void } | null>(null);

export function usePlannerFeedback() {
  const feedback = useContext(PlannerFeedback);
  if (!feedback) throw new Error('Planner feedback provider is missing.');
  return feedback;
}

export function PlannerProvider({ children }: { children: ReactNode }) {
  const [notice, announce] = useState<Feedback | null>(null);
  useEffect(() => {
    if (!notice) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = true;
    const dismissAfter = (duration: number) => {
      if (active) timer = setTimeout(() => announce(null), duration);
    };
    if (Platform.OS === 'android') void AccessibilityInfo.getRecommendedTimeoutMillis(12000).then(dismissAfter, () => dismissAfter(12000));
    else dismissAfter(12000);
    return () => { active = false; clearTimeout(timer); };
  }, [notice]);
  return <PlannerFeedback.Provider value={{ notice, announce }}>{children}</PlannerFeedback.Provider>;
}

export function PlannerNotice() {
  const { notice, announce } = usePlannerFeedback();
  const [busy, setBusy] = useState(false);
  const { c } = useTheme();
  if (!notice) return null;
  return <View style={[styles.between, { width: '100%', backgroundColor: c.gold, paddingHorizontal: 12, paddingVertical: 3, borderRadius: 15 }]}>
    <Icon name="checkmark-circle-outline" color={c.ink} />
    <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
      <Txt color={c.ink}>{notice.title}</Txt>
      {!!notice.detail && <Txt variant="small" color={c.ink}>{notice.detail}</Txt>}
    </View>
    {notice.undo && <Button label="Undo" disabled={busy} onPress={() => {
      if (!notice.undo) return;
      setBusy(true);
      void notice.undo().then(() => announce({ title: notice.undone ?? 'Undone' }))
        .catch(error => announce({ title: 'Could not undo', detail: readable(error) })).finally(() => setBusy(false));
    }} />}
  </View>;
}
export function displayTime(time: string) {
  if (!time) return 'Any time';
  const [hour, minute] = time.split(':').map(Number);
  return (hour % 12 || 12) + ':' + String(minute).padStart(2, '0') + (hour < 12 ? ' AM' : ' PM');
}

const logTitles = { career: 'Log study', fitness: 'Log workout', discipline: 'Log focus', business: 'Log business activity', finance: 'Log financial review' };
export function usePlanner() {
  const { show } = useDialog();
  return {
    log: (row: TaskOccurrence) => show(logTitles[row.task.pillar], <LinkedLog row={row} />),
    move: (row: TaskOccurrence) => show('Move task', <MoveTask row={row} />),
    complete: async ({ task, original }: TaskOccurrence) => {
      const { save } = useStore.getState();
      await save(state => {
        const current = state.tasks.find(item => item.id === task.id);
        if (!current || current.programme !== state.active) throw new Error('This task is no longer available.');
        const status = taskStatus(state, current, original);
        const key = occurrenceKey(task.id, original);
        const taskLogs = { ...state.taskLogs };
        if (status !== 'Completed' && !actionableTask(status)) throw new Error('This task cannot be completed.');
        if (status === 'Completed') {
          delete taskLogs[key];
          if (taskStatus({ ...state, taskLogs }, current, original) === 'Completed') taskLogs[key] = 'In progress';
        } else taskLogs[key] = 'Completed';
        return statusChange(state,{task,original,date:task.moves?.[original]??original},taskLogs[key]??taskStatus({...state,taskLogs},current,original));
      });
    },
  };
}

function LinkedLog({ row }: { row: TaskOccurrence }) {
  const { task, original } = row;
  const data = useData('profile', 'records');
  const today = todayKey(data.profile.zone);
  const activities = linkedActivities(data, task.id, original);
  const current = activities.find(activity => activity.day === today);
  const previousMinutes = loggedMinutes(activities.filter(activity => activity.day !== today));
  const save = useStore(state => state.save);
  const { c } = useTheme();
  const { close } = useDialog();
  const { announce } = usePlannerFeedback();
  const [minutes, setMinutes] = useState(current?.fields.Minutes ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const target = activities[0]?.plan?.target ?? plannedMinutes(task);
  const valid = /^\d{1,4}$/.test(minutes) && Number(minutes) > 0 && Number(minutes) <= 1440;
  const status = valid ? activityStatus(previousMinutes + Number(minutes), target) : undefined;
  return <>
    <Card style={{ backgroundColor: c.muted }}>
      <Row icon="link-outline" title={task.title} body={target ? target + ' min planned' : 'Linked to your plan'} />
      {!!previousMinutes && <Txt variant="small" color={c.sub}>{previousMinutes} min logged on earlier days.</Txt>}
      {current && <Txt variant="small" color={c.sub}>Editing the minutes logged today.</Txt>}
    </Card>
    <Field label="Time spent (minutes)" keyboardType="number-pad" value={minutes} maxLength={4} onChangeText={setMinutes} />
    <View style={styles.wrap}>{[15, 30, 45].map(value => <Button key={value} label={value + ' min'} mode="secondary" onPress={() => setMinutes(String(value))} />)}</View>
    {status && <Txt variant="small">Task status: {status}</Txt>}
    {!!error && <Txt color={c.bad} variant="small">{error}</Txt>}
    <Button label={pending ? 'Saving…' : 'Save progress'} disabled={!valid || pending} onPress={() => {
      setPending(true);
      setError('');
      void save(state => {
        const dep=blocked(state,row);if(dep)throw new Error('Finish '+dep+' first.')
        const next=savePlannedActivity(state,task.id,original,Number(minutes),todayKey(state.profile.zone))
        return taskStatus(next,task,original)==='Completed'?statusChange(next,row,'Completed','Logged time'):next
      })
        .then(() => { close(); announce({ title: 'Progress saved', detail: minutes + ' min linked to ' + task.title }); })
        .catch(error => setError(readable(error))).finally(() => setPending(false));
    }} />
  </>;
}

function MoveTask({ row }: { row: TaskOccurrence }) {
  const today = useStore(state => todayKey(state.data.profile.zone));
  const save = useStore(state => state.save);
  const { close } = useDialog();
  const { announce } = usePlannerFeedback();
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [custom, setCustom] = useState(false);
  const { task, original, date } = row;
  const tomorrow = addDays(today, 1);
  const move = async (destination: string,time=task.time,reason="") => {
    await save(state => movePlannedTask(state, task.id, original,date,destination,false,time,reason));
    const snapshot=useStore.getState().data.tasks
    announce({
      undone: 'Original date restored',
      title: destination === tomorrow ? 'Moved to tomorrow' : 'Task rescheduled',
      detail: labelDate(destination, { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + displayTime(time),
      undo: () => save(state => {
        if(state.tasks!==snapshot)throw new Error('The schedule changed.')
        return movePlannedTask(state,task.id,original,destination,date,true,task.time)
      }),
    });
  };
  return <>
    <Row title={task.title} body={labelDate(date) + ' · ' + displayTime(task.time)} icon="calendar-outline" />
    {date !== tomorrow && <Button label={busy ? 'Moving…' : 'Tomorrow'} disabled={busy} onPress={() => {
      setBusy(true);
      setError('');
      void move(tomorrow).then(close).catch(error => setError(readable(error))).finally(() => setBusy(false));
    }} />}
    {!!error && <Txt variant="small" color={c.bad}>{error}</Txt>}
    {!custom && <Button label="Change date or time" mode="secondary" disabled={busy} onPress={() => setCustom(true)} />}
    {custom && <Form fields={[dateInput('day', 'New date (YYYY-MM-DD)'),timeInput('time','New time (HH:mm)'),input('reason','Reason')]} values={{day:date,time:task.time}}
      footer="Move to selected date" done={values => move(values.day,values.time,values.reason)} />}
  </>;
}
