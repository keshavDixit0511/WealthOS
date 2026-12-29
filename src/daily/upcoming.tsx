import { useMemo, useState, type ReactNode } from 'react';
import { Animated, PanResponder, View } from 'react-native';
import {
  actionableTask,
  addDays,
  movePlannedTask,
  planOccurrences,
  taskStatus,
  validDay,
  type TaskOccurrence,
} from '../domain';
import { Focus } from '../focus';
import { useDialog } from '../forms';
import { displayTime } from '../planner';
import { PickerField } from '../pickers';
import { keyOf } from '../productivity';
import { zonedTime } from '../reminder-plan';
import { useStore } from '../store';
import { Button, Card, IconButton, Txt, styles, useTheme } from '../ui';
import { Toggle } from './alerts';
import { done, entries, resting, type Entry } from './plans';
import { Choice, dateText, Hint, useSubmit } from './shared';

function CatchUp({ rows, day }: { rows: TaskOccurrence[]; day: string }) {
  const [date, pick] = useState(day);
  const [keys, select] = useState<string[]>([]);
  const { submit, error } = useSubmit();
  return (
    <>
      <Hint>Choose unfinished tasks from the last seven days. Fixed tasks stay on their original date.</Hint>
      {rows.map((r) => (
        <Toggle
          key={keyOf(r)}
          title={r.task.title + ' · ' + dateText(r.date)}
          on={keys.includes(keyOf(r))}
          set={(v) => select(v ? [...keys, keyOf(r)] : keys.filter((k) => k !== keyOf(r)))}
        />
      ))}
      <View style={styles.wrap}>
        <Button label="Today" mode="secondary" onPress={() => pick(day)} />
        <Button label="Tomorrow" mode="secondary" onPress={() => pick(addDays(day, 1))} />
      </View>
      <PickerField label="Move to" kind="date" value={date} onChangeText={pick} />
      {error}
      <Button
        label={'Move selected (' + keys.length + ')'}
        disabled={!keys.length || !validDay(date) || date < day}
        onPress={() =>
          submit(() =>
            useStore
              .getState()
              .save((s) =>
                rows
                  .filter((r) => keys.includes(keyOf(r)))
                  .reduce((state, r) => movePlannedTask(state, r.task.id, r.original, r.date, date), s)
              )
          )
        }
      />
    </>
  );
}
export function Upcoming({ day, edit, now }: { now: number; day: string; edit: (entry: Entry) => void }) {
  const { c } = useTheme();
  const s = useStore((x) => x.data);
  const { show } = useDialog();

  const { list, missed } = useMemo(() => {
    const hidden = s.daily?.layout?.hidden ?? [];
    const tasks = (date: string) =>
      hidden.includes('Tasks')
        ? []
        : planOccurrences(s, date).filter((r) => actionableTask(taskStatus(s, r.task, r.original)));
    const missed = Array.from({ length: 7 }, (_, i) => addDays(day, -1 - i))
      .flatMap(tasks)
      .filter((r) => !r.task.fixed);
    const plans = hidden.includes('My plans')
      ? []
      : entries(s.daily?.plans ?? [], day)
          .filter(({ p, a }) => !resting(p, day) && !done(a, day) && a.logs[day] !== -1)
          .map((entry) => ({ time: entry.a.time || entry.a.reminder, title: entry.a.title, entry, task: undefined }));
    const list = [
      ...tasks(day).map((task) => ({ time: task.task.time, title: task.task.title, task, entry: undefined })),
      ...plans,
    ]
      .flatMap((t) => (t.time ? [{ ...t, at: zonedTime(day, t.time, s.profile.zone) }] : []))
      .sort((a, b) => a.at - b.at);
    return { list, missed };
  }, [s, day]);
  const next = list.find((t) => t.at >= now);
  const minutes = next ? (next.at - now) / 60000 : 0;
  const wait =
    minutes < 60
      ? minutes + ' min'
      : Math.floor(minutes / 60) + ' hr' + (minutes % 60 ? ' ' + (minutes % 60) + ' min' : '');
  if (!next && !missed.length) return null;
  return (
    <Card>
      {next && (
        <View style={styles.between}>
          <View style={{ flex: 1, gap: 3 }}>
            <Txt variant="small" color={c.amber}>
              {minutes ? 'Next' : 'Now'} · {displayTime(next.time!)}
              {minutes ? ' · in ' + wait : ''}
            </Txt>
            <Txt>{next.title}</Txt>
          </View>
          <Button
            mode="secondary"
            label={next.entry ? 'Log' : s.timer ? 'Open timer' : 'Start'}
            onPress={() => (next.entry ? edit(next.entry) : show('Focus', <Focus row={next.task} />))}
          />
        </View>
      )}
      {!!missed.length && (
        <Choice
          title="Catch up"
          value={missed.length + ' unfinished'}
          open={() => show('Catch up', <CatchUp day={day} rows={missed} />)}
        />
      )}
    </Card>
  );
}

export function TaskGesture({
  children,
  reorder,
  shift,
  complete,
  move,
  title,
}: {
  children: ReactNode;
  reorder: boolean;
  shift: (n: number) => void;
  complete: () => void;
  move: () => void;
  title: string;
}) {
  const [offset] = useState(() => new Animated.ValueXY());
  const reset = () => offset.setValue({ x: 0, y: 0 });
  const pan = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) =>
      reorder ? Math.abs(g.dy) > 8 : Math.abs(g.dx) > 14 && Math.abs(g.dx) > 2 * Math.abs(g.dy),
    onPanResponderMove: (_, g) =>
      offset.setValue(reorder ? { x: 0, y: g.dy } : { x: Math.max(-80, Math.min(80, g.dx)), y: 0 }),
    onPanResponderTerminate: reset,
    onPanResponderRelease: (_, g) => {
      reset();
      if (reorder) shift(Math.round(g.dy / 70));
      else if (g.dx > 65) complete();
      else if (g.dx < -65) move();
    },
  });
  return (
    <Animated.View {...pan.panHandlers} style={[styles.between, { transform: offset.getTranslateTransform() }]}>
      <View style={{ flex: 1 }}>{children}</View>
      {reorder && (
        <>
          <IconButton name="arrow-up" label={'Move ' + title + ' up'} onPress={() => shift(-1)} />
          <IconButton name="arrow-down" label={'Move ' + title + ' down'} onPress={() => shift(1)} />
        </>
      )}
    </Animated.View>
  );
}
