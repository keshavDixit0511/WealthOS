import { UpdateNotice } from '../app-updates';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useActions } from '../actions';
import {
  addDays,
  diffDays,
  formatMoney,
  isExpense,
  labelDate,
  planOccurrences,
  taskStatus,
  uid,
  weekday,
  type State,
} from '../domain';
import { readable, useDialog } from '../forms';
import { PickerField } from '../pickers';
import { displayTime, usePlanner, usePlannerFeedback } from '../planner';
import { useStore } from '../store';
import { Button, Card, Field, Icon, IconButton, Progress, Row, Screen, Section, Txt, fonts, styles, useTheme } from '../ui';
import { Add } from './add';
import { Builder, Manage } from './builder';
import { defaultLayout, More, Starters, useTools } from './more';
import { done, due, entries, log, move, paused, resting, target, updatePlan, type Entry } from './plans';
import { Reminder, Nudge } from './reminders';
import { keyOf, settings } from '../productivity';
import { TaskGesture, Upcoming } from './upcoming';
import { Hills, Hint, useSubmit, useToday } from './shared';
import { starters, review } from './starters';

function ActionMenu({ row }: { row: Entry }) {
  const { p, a, day } = row;
  const enabled = useStore((x) => x.data.reminderPermission);
  const { show } = useDialog();
  const today = useToday();
  const [value, set] = useState(String(Math.max(a.logs[day] ?? 0, 0)));
  const [date, choose] = useState('');
  const { submit, error } = useSubmit();
  const { announce } = usePlannerFeedback();
  const save = useStore((s) => s.save);
  const apply = (n: number) => submit(() => save((s) => log(s, row, n)));
  return (
    <>
      <Txt>
        {p.title} · {labelDate(day)}
      </Txt>
      {a.mode !== 'Tick it off' ? (
        <>
          <Field label={'Total (' + a.unit + ')'} selectTextOnFocus keyboardType="number-pad" value={value} onChangeText={set} />
          <Button label="Save total" disabled={!/^\d+$/.test(value)} onPress={() => apply(+value)} />
        </>
      ) : (
        <Button label={done(a, day) ? 'Undo check' : 'Done'} onPress={() => apply(done(a, day) ? 0 : 1)} />
      )}
      {a.logs[day] != null && <Button label="Clear entry" mode="secondary" onPress={() => apply(0)} />}
      {day === today && !paused(p) && (
        <>
          {!a.logs[day] && (
            <>
              <Button label="Skip today" mode="secondary" onPress={() => apply(-1)} />
              {(a.days.length !== 7 || a.weekly) &&
                (date ? (
                  <>
                    <PickerField kind="date" label="Move only this action to" value={date} onChangeText={choose} />
                    <Button
                      label="Confirm move"
                      onPress={() =>
                        submit(async () => {
                          await save((s) => move(s, row, date));
                          const saved = useStore.getState().data.daily?.plans.find((x) => x.id === p.id);
                          announce({ title: 'Moved to ' + labelDate(date), undo: () => save((s) => updatePlan(s, p, saved)) });
                        })
                      }
                    />
                  </>
                ) : (
                  <Button label="Move today only" mode="text" onPress={() => choose(addDays(day, 1))} />
                ))}
            </>
          )}
          {enabled && a.reminder && !done(a, day) && a.logs[day] !== -1 && (
            <Button label="Snooze" mode="secondary" onPress={() => show('Plan reminder', <Nudge row={row} />)} />
          )}
          <Button
            label="Reminder"
            mode="text"
            icon="notifications-outline"
            onPress={() => show('Reminder', <Reminder p={p} a={a} />)}
          />
        </>
      )}
      {error}
      <Button label="Manage whole plan" mode="text" onPress={() => show(p.title, <Manage plan={p} />)} />
    </>
  );
}

function ActionLine({ row, history }: { row: Entry; history: boolean }) {
  const { a, day } = row;
  const { show } = useDialog();
  const { c } = useTheme();
  const { announce } = usePlannerFeedback();
  const save = useStore((s) => s.save);
  const current = a.logs[day] ?? 0;
  const checked = done(a, day);
  const tick = a.mode === 'Tick it off';
  const time = a.mode === 'Time';
  const quantity = target(a);
  const increment = time ? Math.min(5, Math.max(1, (quantity ?? 0) - current)) : 1;
  const unit =
    increment === 1
      ? (({ glasses: 'glass', pages: 'page', times: 'time', laps: 'lap', songs: 'song' } as Record<string, string>)[a.unit] ??
        a.unit)
      : a.unit;
  const edit = () => show(a.title, <ActionMenu row={row} />);
  const step = async (n: number) => {
    let prior = current;
    try {
      await save((s) => {
        const action = s.daily?.plans.find((p) => p.id === row.p.id)?.actions.find((x) => x.id === a.id);
        prior = action?.logs[day] ?? 0;
        return log(s, row, n > 0 && !tick ? Math.max(prior, 0) + n : n);
      });
      announce({
        title: n === -1 ? 'Skipped today' : tick ? 'Done today' : 'Progress saved',
        undo: () => save((s) => log(s, row, prior)),
      });
    } catch (e) {
      announce({ title: readable(e) });
    }
  };
  const status =
    current === -1
      ? 'Skipped'
      : tick
        ? checked
          ? 'Done'
          : a.time
            ? displayTime(a.time)
            : ''
        : current + (quantity ? ' of ' + quantity : '') + ' ' + a.unit;
  const next =
    !history && current === -1
      ? Array.from({ length: 14 }, (_, i) => addDays(day, i + 1)).find((d) => due(row.p, a, d))
      : undefined;
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.between}>
        {tick ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={a.title}
            accessibilityState={{ checked }}
            onPress={() => (history || current ? edit() : step(1))}
            style={{ minHeight: 48, width: 39, justifyContent: 'center', alignItems: 'center' }}
            hitSlop={4}
          >
            <Icon
              size={29}
              name={checked ? 'checkmark-circle' : current === -1 ? 'play-skip-forward-outline' : 'ellipse-outline'}
              color={c.gold}
            />
          </Pressable>
        ) : (
          <Icon name={time ? 'book-outline' : 'water-outline'} color={c.gold} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Edit ' + a.title}
          style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}
          onPress={edit}
        >
          <Txt style={{ fontFamily: fonts.heavy }}>{a.title}</Txt>
          {!!a.time && !tick && <Txt variant="small">{displayTime(a.time)}</Txt>}
          {!!status && (
            <Txt variant="small" color={checked ? c.gold : c.sub}>
              {status}
              {!history && tick && current !== 0 ? ' today' : ''}
            </Txt>
          )}
        </Pressable>
        {!history && !tick && current !== -1 && (!checked || !quantity) ? (
          <Button
            label={'+ ' + increment + ' ' + (unit.length > 12 ? '' : unit)}
            mode="secondary"
            onPress={() => step(increment)}
          />
        ) : !history && tick && !current && row.p.actions.length === 1 ? (
          <Button label="Skip" mode="text" onPress={() => step(-1)} />
        ) : (
          <IconButton name="ellipsis-horizontal" label={'Options for ' + a.title} onPress={edit} />
        )}
      </View>
      {next && (
        <Hint>
          Next on {labelDate(next, { weekday: 'long', day: 'numeric', month: 'short' })}. The rest of your plan stays the same.
        </Hint>
      )}
      {!tick &&
        !!quantity &&
        current >= 0 &&
        (quantity <= 12 && !time ? (
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {Array.from({ length: quantity }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 7, borderRadius: 5, backgroundColor: i < current ? c.gold : c.line }} />
            ))}
          </View>
        ) : (
          <Progress value={current / quantity} height={7} />
        ))}
    </View>
  );
}

export function DailyList({ day, history = false, controls }: { day: string; history?: boolean; controls?: React.ReactNode }) {
  const s = useStore((x) => x.data);
  const { show } = useDialog();
  const { c } = useTheme();
  const actions = useActions();
  const planner = usePlanner();
  const { announce } = usePlannerFeedback();
  const save = useStore((x) => x.save);
  const layout = history ? defaultLayout : (s.daily?.layout ?? defaultLayout);
  const groups = new Map<string, Entry[]>();
  for (const row of entries(s.daily?.plans ?? [], day)) {
    if (!history && resting(row.p, day)) continue;
    const list = groups.get(row.p.id) ?? [];
    list.push(row);
    groups.set(row.p.id, list);
  }
  const tasks = planOccurrences(s, day).filter((r) => taskStatus(s, r.task, r.original) !== 'Cancelled');
  const [reorder, sort] = useState(false);
  const order = s.prefs?.taskOrder;
  if (!history && order?.day === day) {
    const rank = new Map(order.keys.map((k, i) => [k, i]));
    tasks.sort((a, b) => (rank.get(keyOf(a)) ?? Infinity) - (rank.get(keyOf(b)) ?? Infinity));
  }
  function shift(i: number, n: number) {
    if (!n) return;
    const keys = tasks.map(keyOf);
    const [key] = keys.splice(i, 1);
    keys.splice(Math.max(0, i + n), 0, key);
    void save((x) => ({ ...x, prefs: { ...settings(x), taskOrder: { day, keys } } })).catch((e) =>
      announce({ title: readable(e) })
    );
  }
  const activities = s.records.filter((r) => r.kind === 'dailyActivity' && r.day === day && r.programme === s.active);
  const purchases = s.transactions.filter((t) => t.day === day && isExpense(t.type));
  const habits = s.habits.filter(
    (h) => h.programme === s.active && h.start <= day && (!h.paused || h.paused > day) && h.weekdays.includes(weekday(day))
  );
  const sections = {
    'My plans':
      groups.size || habits.length ? (
        <View key="plans" style={styles.stack}>
          {[...groups.values()].map((rows) => {
            const { p, a } = rows[0];
            const single = p.title === a.title && p.actions.length === 1;
            return (
              <View key={p.id} style={{ gap: 8 }}>
                <Section
                  title={single ? 'Habits' : p.title}
                  action={
                    p.end ? (
                      <Txt variant="small" color={c.sub}>
                        Day {diffDays(p.start, day) + 1} of {diffDays(p.start, p.end) + 1}
                      </Txt>
                    ) : undefined
                  }
                />
                <Card>
                  {rows.map((row) => (
                    <ActionLine key={row.a.id} row={row} history={history} />
                  ))}
                </Card>
              </View>
            );
          })}
          {!!habits.length && (
            <>
              <Section title="Habits" />
              <Card>
                {habits.map((h) => {
                  const existing = s.habitLogs.find((x) => x.habit === h.id && x.day === day);
                  const change = (state: State) => ({
                    ...state,
                    habitLogs: existing
                      ? state.habitLogs.filter((x) => x.id !== existing.id)
                      : [...state.habitLogs, { id: uid(), habit: h.id, day, status: 'Complete' as const, reason: '' }],
                  });
                  return (
                    <Row
                      key={h.id}
                      title={h.title}
                      body={existing?.status}
                      icon={existing?.status === 'Complete' ? 'checkmark-circle' : 'ellipse-outline'}
                      onPress={() =>
                        existing
                          ? actions.habitLog(h, day)
                          : void save(change)
                              .then(() =>
                                announce({
                                  title: 'Habit saved',
                                  undo: () =>
                                    save((state) => ({
                                      ...state,
                                      habitLogs: state.habitLogs.filter((x) => x.habit !== h.id || x.day !== day),
                                    })),
                                })
                              )
                              .catch((e) => announce({ title: readable(e) }))
                      }
                      endAction={
                        <IconButton name="ellipsis-horizontal" label={'Edit ' + h.title} onPress={() => actions.habit(day, h)} />
                      }
                    />
                  );
                })}
              </Card>
            </>
          )}
        </View>
      ) : null,
    Tasks: tasks.length ? (
      <View key="tasks" style={{ gap: 8 }}>
        <View style={styles.between}>
          <Section title="Tasks" />
          {!history && tasks.length > 1 && (
            <Button mode="text" label={reorder ? 'Finish sorting' : 'Reorder'} onPress={() => sort(!reorder)} />
          )}
        </View>
        {reorder && <Hint>Drag tasks or use the arrows. Times stay the same.</Hint>}
        <Card>
          {tasks.map((row, i) => {
            const status = taskStatus(s, row.task, row.original);
            const toggle = () => planner.complete(row);
            const complete = () =>
              void toggle()
                .then(() => announce({ title: status === 'Completed' ? 'Reopened' : 'Task done', undo: toggle }))
                .catch((e) => announce({ title: readable(e) }));
            const item = (
              <Row
                key={keyOf(row)}
                title={row.task.title}
                body={status === 'Completed' ? 'Done' : displayTime(row.task.time)}
                icon={status === 'Completed' ? 'checkmark-circle' : 'ellipse-outline'}
                onPress={reorder ? undefined : complete}
                endAction={
                  !reorder && (
                    <IconButton
                      name="ellipsis-horizontal"
                      label={'Options for ' + row.task.title}
                      onPress={() =>
                        show(
                          row.task.title,
                          <>
                            <Button
                              label="Edit task"
                              onPress={() =>
                                actions.task(
                                  row.original,
                                  s.tasks.find((t) => t.id === row.task.id)
                                )
                              }
                            />
                            {s.reminderPermission &&
                              row.task.time &&
                              (row.task.alert ?? s.prefs?.alerts) &&
                              !history &&
                              status !== 'Completed' && (
                                <Button
                                  label="Snooze"
                                  mode="secondary"
                                  onPress={() => show('Task reminder', <Nudge task={row} />)}
                                />
                              )}
                            <Button label="Move task" mode="secondary" onPress={() => planner.move(row)} />
                            <Button label="Log activity" mode="text" onPress={() => planner.log(row)} />
                          </>
                        )
                      }
                    />
                  )
                }
              />
            );
            return history ? (
              item
            ) : (
              <TaskGesture
                key={keyOf(row)}
                title={row.task.title}
                reorder={reorder}
                shift={(n) => shift(i, n)}
                complete={complete}
                move={() => planner.move(row)}
              >
                {item}
              </TaskGesture>
            );
          })}
        </Card>
      </View>
    ) : null,
    Activities:
      activities.length || purchases.length ? (
        <View key="activities" style={styles.stack}>
          {!!activities.length && (
            <>
              <Section title="Activities" />
              <Card>
                {activities.map((a) => (
                  <Row
                    key={a.id}
                    title={a.title}
                    body={[a.fields.Time, a.fields.Minutes && a.fields.Minutes + ' min', a.fields.Notes]
                      .filter(Boolean)
                      .join(' · ')}
                    onPress={() => actions.record('dailyActivity', a)}
                  />
                ))}
              </Card>
            </>
          )}
          {!!purchases.length && (
            <>
              <Section title="Spending" />
              <Card>
                {purchases.map((t) => (
                  <Row
                    key={t.id}
                    title={t.title}
                    body={s.prefs?.privacy ? '••••' : formatMoney(t.amount, s.currency)}
                    onPress={s.prefs?.privacy ? undefined : () => actions.transaction(t.type, t)}
                  />
                ))}
              </Card>
            </>
          )}
        </View>
      ) : null,
  };
  const visible = layout.order.filter((x) => !layout.hidden.includes(x) && sections[x]);
  if (visible.length) {
    const long =
      tasks.length +
        activities.length +
        purchases.length +
        habits.length +
        [...groups.values()].reduce((n, r) => n + r.length, 0) >
      5;
    return (
      <>
        {long && controls}
        {visible.map((x) => sections[x])}
        {!long && controls}
      </>
    );
  }
  if (history) return <Hint>No entries for this day.</Hint>;
  return (
    <>
      <Hills />
      <Txt variant="heading" style={{ textAlign: 'center' }}>
        What’s on your mind?
      </Txt>
      <Txt color={c.sub} style={{ textAlign: 'center' }}>
        Add a task, a habit or something you’ve already done.
      </Txt>
      {controls}
    </>
  );
}

export function Today() {
  const day = useToday();
  const s = useStore((x) => x.data);
  const { show } = useDialog();
  const tools = useTools();
  const router = useRouter();
  const { announce } = usePlannerFeedback();
  const { c } = useTheme();
  const pin = s.daily?.layout?.pin ?? 'None';
  const add = (expense = false) =>
    show('Add', <Add initial={expense ? 'Expense' : 'Task'} notify={(title) => announce({ title })} />);
  const needsReview = !s.daily?.reviewed && starters(s).length > 0;
  return (
    <Screen title="Today" action={<More />}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose a day"
        onPress={() => router.navigate({ pathname: '/history', params: { day, visit: uid() } })}
      >
        <Txt color={c.sub}>{labelDate(day, { weekday: 'long', day: 'numeric', month: 'long' })} ⌄</Txt>
      </Pressable>
      <UpdateNotice />
      {needsReview && (
        <Card style={{ backgroundColor: c.tint }}>
          <Section title="Keep what works for you" />
          <Txt>You can pause the starter items that came with WealthOS.</Txt>
          <View style={styles.wrap}>
            <Button label="Review items" onPress={() => show('Manage starter items', <Starters />)} />
            <Button
              label="Later"
              mode="text"
              onPress={() =>
                void useStore
                  .getState()
                  .save((state) => review(state, [], day))
                  .catch((e) => announce({ title: readable(e) }))
              }
            />
          </View>
        </Card>
      )}
      <Upcoming day={day} />
      <DailyList
        day={day}
        controls={
          <View style={styles.between}>
            <View style={{ flex: 1 }}>
              <Button label="Add" icon="add" onPress={() => add()} />
            </View>
            {pin !== 'None' && (
              <Button
                label={pin}
                mode="secondary"
                icon={pin === 'Expense' ? 'wallet-outline' : 'open-outline'}
                onPress={pin === 'Expense' ? () => add(true) : tools[pin]}
              />
            )}
          </View>
        }
      />
      {!s.daily?.plans.length && (
        <>
          <Txt variant="small" color={c.sub} style={{ textAlign: 'center' }}>
            Want a routine to follow?
          </Txt>
          <Button label="Make a plan" icon="arrow-forward" mode="text" onPress={() => show('Make a plan', <Builder />)} />
        </>
      )}
    </Screen>
  );
}
