import { useState } from 'react';
import { Switch, View } from 'react-native';
import { todayKey } from '../domain';
import { useDialog } from '../forms';
import { requestReminderPermission } from '../notify';
import { PickerField } from '../pickers';
import { localClock } from '../productivity';
import { inQuietHours } from '../reminder-plan';
import { useStore } from '../store';
import { Button, Txt, styles } from '../ui';
import { changeAction, done, log, pending, schedule, updatePlan, type Entry } from './plans';
import type { Action, Plan } from './schema';
import { Hint, useSubmit } from './shared';

export function Reminder({ a, p }: { a: Action; p: Plan }) {
  const { close } = useDialog();
  const [on, set] = useState(!!a.reminder);
  const [time, change] = useState(a.reminder || a.time || '08:30');
  const [denied, deny] = useState(false);
  const { submit, error } = useSubmit();
  const s = useStore((x) => x.data);
  const [start, from] = useState(s.quietStart);
  const [end, to] = useState(s.quietEnd);
  if (denied)
    return (
      <>
        <Hint>Your plan is saved. Notifications are off. You can enable them in your phone settings.</Hint>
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
              if (on && inQuietHours(time, start, end)) throw Error('Choose a reminder outside quiet hours.');
              if (on && !(await requestReminderPermission())) {
                deny(true);
                return;
              }
              await sSave();
              close();
            },
            () => {}
          )
        }
      />
    </>
  );
  function sSave() {
    const actions = p.actions.map((x) => (x.id === a.id ? { ...x, reminder: on ? time : undefined, snoozed: undefined } : x));
    return useStore
      .getState()
      .save((state) => ({
        ...updatePlan(state, { ...p, actions }, p),
        reminderPermission: on || state.reminderPermission,
        quietStart: on ? start : state.quietStart,
        quietEnd: on ? end : state.quietEnd,
      }));
  }
}
export function Nudge({ row }: { row: Entry }) {
  const { a, day } = row;
  const { error, submit } = useSubmit();
  const save = useStore((s) => s.save);
  return (
    <>
      <Txt>{a.title}</Txt>
      <Txt variant="small">Would another time work better?</Txt>
      <Button label="Done" onPress={() => submit(() => save((s) => log(s, row, a.target ?? 1)))} />
      <Button
        label="In 15 min"
        mode="secondary"
        onPress={() =>
          submit(() =>
            save((s) => {
              const next = Date.now() + 900000;
              if (
                (a.snoozed && todayKey(s.profile.zone, new Date(a.snoozed)) === day) ||
                done(a, day) ||
                !pending(row.p, a, day) ||
                todayKey(s.profile.zone, new Date(next)) !== day ||
                inQuietHours(localClock(s.profile.zone, new Date(next)), s.quietStart, s.quietEnd)
              )
                throw Error('No more reminders available today.');
              return changeAction(s, row, (x) => ({ ...x, snoozed: next }));
            })
          )
        }
      />
      <Button label="Skip today" mode="text" onPress={() => submit(() => save((s) => log(s, row, -1)))} />
      {error}
    </>
  );
}
