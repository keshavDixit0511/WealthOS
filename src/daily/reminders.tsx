import { useState } from 'react';
import { Platform, Switch, View } from 'react-native';
import { timeSchema, type TaskOccurrence } from '../domain';
import { useDialog } from '../forms';
import { requestReminderPermission } from '../notify';
import { PickerField } from '../pickers';
import { respond } from '../alert-actions';
import { usePlanner } from '../planner';
import { inQuietHours, zonedTime } from '../reminder-plan';
import { useStore } from '../store';
import { Button, Field, Txt, styles } from '../ui';
import { schedule, updatePlan, type Entry } from './plans';
import type { Action, Plan } from './schema';
import { Hint, Switcher, useSubmit } from './shared';

export function Reminder({ a, p }: { a: Action; p: Plan }) {
  const { close } = useDialog();
  const [on, set] = useState(!!a.reminder);
  const [time, change] = useState(a.reminder || a.time || '08:30');
  const [mode, choose] = useState<'Once' | 'Several' | 'Interval'>(
    a.intervalHours ? 'Interval' : a.extraTimes?.length ? 'Several' : 'Once'
  );
  const [extra, more] = useState(a.extraTimes ?? []);
  const [hours, every] = useState(String(a.intervalHours ?? 2));
  const [until, stop] = useState(a.untilTime ?? '18:00');
  const [denied, deny] = useState(false);
  const { submit, error } = useSubmit();
  const s = useStore((x) => x.data);
  const [start, from] = useState(s.quietStart);
  const [end, to] = useState(s.quietEnd);
  if (denied)
    return (
      <>
        <Hint>Schedule saved. Allow notifications in phone settings, then enable them in More → Reminders.</Hint>
        <Button label="Done" onPress={close} />
      </>
    );
  return (
    <>
      <Txt>
        {a.title} · {schedule(a)}
      </Txt>
      <View style={styles.between}>
        <Txt>Remind me</Txt>
        <Switch accessibilityLabel="Remind me" value={on} onValueChange={set} />
      </View>
      {on && (
        <>
          <PickerField kind="time" label="Reminder time" value={time} onChangeText={change} />
          <Switcher options={['Once', 'Several', 'Interval'] as const} value={mode} select={choose} />
          {mode === 'Several' && (
            <>
              {extra.map((v, i) => (
                <View key={i}>
                  <PickerField
                    kind="time"
                    label={'Extra time ' + (i + 1)}
                    value={v}
                    onChangeText={(t) => more(extra.map((x, j) => (i === j ? t : x)))}
                  />
                  <Button label="Remove time" mode="text" onPress={() => more(extra.filter((_, j) => i !== j))} />
                </View>
              ))}
              {extra.length < 6 && <Button mode="secondary" label="Add another time" onPress={() => more([...extra, ''])} />}
            </>
          )}
          {mode === 'Interval' && (
            <>
              <Field keyboardType="number-pad" label="Repeat every (hours)" value={hours} onChangeText={every} />
              <PickerField kind="time" label="Stop at" value={until} onChangeText={stop} />
            </>
          )}
          <Txt>Quiet hours for all reminders</Txt>
          <PickerField kind="time" label="From" value={start} onChangeText={from} />
          <PickerField kind="time" label="Until" value={end} onChangeText={to} />
          <Hint>Only while this action is still due. No alerts after you finish or skip.</Hint>
        </>
      )}
      {error}
      <Button
        label="Save reminder"
        onPress={() =>
          submit(
            async () => {
              if (on && ![time, start, end].every((t) => timeSchema.safeParse(t).success))
                throw Error('Check the reminder and quiet hours.');
              if (on && inQuietHours(time, start, end)) throw Error('Choose a reminder outside quiet hours.');
              if (
                on &&
                mode === 'Interval' &&
                (!timeSchema.safeParse(until).success || until <= time || !Number.isInteger(+hours) || +hours < 1 || +hours > 12)
              )
                throw Error('Choose 1–12 hours and a later stop time.');
              if (
                on &&
                mode === 'Several' &&
                (!extra.length ||
                  new Set([time, ...extra]).size !== extra.length + 1 ||
                  extra.some((t) => !timeSchema.safeParse(t).success || inQuietHours(t, start, end)))
              )
                throw Error('Choose different times outside quiet hours.');
              const requested = on && Platform.OS !== 'web';
              const granted = requested && (await requestReminderPermission());
              await sSave(granted);
              if (requested && !granted) deny(true);
              else close();
            },
            () => {}
          )
        }
      />
    </>
  );
  function sSave(granted: boolean) {
    const actions = p.actions.map((x) =>
      x.id === a.id
        ? {
            ...x,
            reminder: on ? time : undefined,
            extraTimes: on && mode === 'Several' ? extra : undefined,
            intervalHours: on && mode === 'Interval' ? +hours : undefined,
            untilTime: on && mode === 'Interval' ? until : undefined,
            snoozed: undefined,
          }
        : x
    );
    return useStore.getState().save((state) => ({
      ...updatePlan(state, { ...p, actions }, p),
      reminderPermission: granted || state.reminderPermission,
      quietStart: on ? start : state.quietStart,
      quietEnd: on ? end : state.quietEnd,
    }));
  }
}
export function Nudge({ row, task }: { row?: Entry; task?: TaskOccurrence }) {
  const { error, submit } = useSubmit();
  const planner = usePlanner();
  const zone = useStore((s) => s.data.profile.zone);
  const [time, set] = useState('');
  const date = row?.day ?? task!.date;
  const data = { route: '/', daily: row?.a.id, task: task?.task.id, original: task?.original, date };
  const run = (action: string, at?: number) =>
    submit(() => useStore.getState().save((s) => respond(s, data, action, new Date(), at)));
  return (
    <>
      <Txt>{row?.a.title ?? task?.task.title}</Txt>
      <Button label="Done" onPress={() => run('done')} />
      {row && row.a.mode !== 'Tick it off' && (
        <Button label={'Add 1 ' + row.a.unit} mode="secondary" onPress={() => run('increment')} />
      )}
      <Txt variant="small">Remind me later</Txt>
      <View style={styles.wrap}>
        {[5, 10, 15, 30, 60].map((m) => (
          <Button key={m} mode="secondary" label={m + ' min'} onPress={() => run('later', Date.now() + m * 60000)} />
        ))}
      </View>
      <PickerField label="Or choose a time today" kind="time" value={time} onChangeText={set} />
      {!!time && (
        <Button
          label="Snooze until then"
          disabled={!timeSchema.safeParse(time).success}
          onPress={() => run('later', zonedTime(date, time, zone))}
        />
      )}
      {task && <Button label="Move task" mode="text" onPress={() => planner.move(task)} />}
      {row && <Button label="Skip today" mode="text" onPress={() => run('skip')} />}
      {error}
    </>
  );
}
