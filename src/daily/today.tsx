import { LinearGradient } from 'expo-linear-gradient';
import { Page } from '../history';
import { commitments, progressOf } from './agenda';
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
import {
  Button,
  Card,
  Field,
  Icon,
  IconButton,
  Ring,
  Motion,
  Progress,
  Row,
  Screen,
  Section,
  Txt,
  fonts,
  styles,
  useTheme,
} from '../ui';
import { Add } from './add';
import { Builder, Manage } from './builder';
import { defaultLayout, Bell, Personalise, Shortcuts, Starters } from './more';
import { done, due, entries, log, move, paused, resting, target, updatePlan, type Entry } from './plans';
import { Reminder, Nudge } from './reminders';
import { keyOf, localClock, settings } from '../productivity';
import { TaskGesture, Upcoming } from './upcoming';
import { Choice, Hint, useSubmit, useToday, useMinute } from './shared';
import { starters, review } from './starters';

export function ActionMenu({ row }: { row: Entry }) {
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
          <Field
            label={'Total (' + a.unit + ')'}
            selectTextOnFocus
            keyboardType="number-pad"
            value={value}
            onChangeText={set}
          />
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
                          announce({
                            title: 'Moved to ' + labelDate(date),
                            undo: () => save((s) => updatePlan(s, p, saved)),
                          });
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
      ? (({ glasses: 'glass', pages: 'page', times: 'time', laps: 'lap', songs: 'song' } as Record<string, string>)[
          a.unit
        ] ?? a.unit)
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
            style={{ minHeight: 48, width: 48, justifyContent: 'center', alignItems: 'center' }}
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
          Next on {labelDate(next, { weekday: 'long', day: 'numeric', month: 'short' })}. The rest of your plan stays
          the same.
        </Hint>
      )}
      {!tick &&
        !!quantity &&
        current >= 0 &&
        (quantity <= 12 && !time ? (
          <View style={{ flexDirection: 'row', gap: 5 }}>
            {Array.from({ length: quantity }, (_, i) => (
              <View
                key={i}
                style={{ flex: 1, height: 7, borderRadius: 5, backgroundColor: i < current ? c.gold : c.line }}
              />
            ))}
          </View>
        ) : (
          <Progress value={current / quantity} height={7} />
        ))}
    </View>
  );
}

export function DailyList({ day, history = false }: { day: string; history?: boolean }) {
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
    if (!history && resting(row.p, day) && row.a.logs[day] == null) continue;
    const key = row.p.title === row.a.title && row.p.actions.length === 1 && !row.p.end ? '' : row.p.id;
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  const tasks = planOccurrences(s, day).filter((r) => taskStatus(s, r.task, r.original) !== 'Cancelled');
  const [showDone, expand] = useState(false);
  const completed = tasks.filter((r) => taskStatus(s, r.task, r.original) === 'Completed');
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
    (h) =>
      h.programme === s.active && h.start <= day && (!h.paused || h.paused > day) && h.weekdays.includes(weekday(day))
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
                        <IconButton
                          name="ellipsis-horizontal"
                          label={'Edit ' + h.title}
                          onPress={() => actions.habit(day, h)}
                        />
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
          {tasks
            .filter((r) => history || showDone || reorder || !completed.includes(r))
            .map((row, i) => {
              const status = taskStatus(s, row.task, row.original);
              const edit = () =>
                actions.task(
                  row.original,
                  s.tasks.find((t) => t.id === row.task.id)
                );
              const late =
                !history &&
                status !== 'Completed' &&
                status !== 'Excused' &&
                row.task.time &&
                row.task.time < localClock(s.profile.zone);
              const toggle = () => planner.complete(row);
              const complete = () =>
                void toggle()
                  .then(() => announce({ title: status === 'Completed' ? 'Reopened' : 'Task done', undo: toggle }))
                  .catch((e) => announce({ title: readable(e) }));
              const item = (
                <Row
                  key={keyOf(row)}
                  title={row.task.title}
                  body={status === 'Completed' ? 'Done' : (late ? 'Overdue · ' : '') + displayTime(row.task.time)}
                  color={status === 'Completed' ? c.good : late ? c.bad : row.task.time ? c.amber : c.info}
                  hint={
                    status === 'Completed'
                      ? 'Tap to reopen. Hold to edit.'
                      : 'Tap to complete. Hold to edit. Swipe left to move.'
                  }
                  onLongPress={reorder ? undefined : edit}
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
                              <Button label="Edit task" onPress={edit} />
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
          {!history && !reorder && !!completed.length && (
            <Choice
              title={showDone ? 'Hide completed' : 'Completed'}
              icon="checkmark-circle-outline"
              value={String(completed.length)}
              open={() => expand(!showDone)}
            />
          )}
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
                    title={s.prefs?.privacy ? 'Private transaction' : t.title}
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
  if (visible.length) return <>{visible.map((x) => sections[x])}</>;
  if (history) return <Hint>No entries for this day.</Hint>;
  if (layout.hidden.length) return <Hint>No entries in your visible sections. You can change them in More.</Hint>;
  return null;
}

function Summary({ day }: { day: string }) {
  const s = useStore((x) => x.data);
  const { show } = useDialog();
  const { c, dark } = useTheme();
  const { announce } = usePlannerFeedback();
  const { planned, count, ratio } = progressOf(commitments(s, day, true));

  const fresh =
    !s.tasks.length && !s.daily?.plans.length && !s.habits.length && !s.records.length && !s.transactions.length;

  const name = s.profile.name === 'My programme' ? '' : s.profile.name.split(' ')[0];
  const hour = +localClock(s.profile.zone).slice(0, 2);
  const greeting =
    (hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening') + (name ? ', ' + name : '');
  function open() {
    show(
      'Daily progress',
      <>
        <Txt>
          {count} of {planned.length} complete
        </Txt>
        <Progress value={ratio} height={8} />
        <Page
          rows={planned}
          render={(i) => (
            <Row
              key={i.id}
              icon={i.complete ? 'checkmark-circle' : 'ellipse-outline'}
              title={i.title}
              body={i.complete ? 'Done' : i.time ? displayTime(i.time) : i.group}
            />
          )}
        />
      </>
    );
  }
  const palette = dark ? (['#204D40', '#16372F'] as const) : (['#126553', '#064639'] as const);
  return (
    <Motion>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={planned.length ? 'Daily progress' : 'Add a task'}
        onPress={planned.length ? open : () => show('Add', <Add notify={(title) => announce({ title })} />)}
      >
        <LinearGradient
          colors={palette}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ padding: 18, borderRadius: 23, overflow: 'hidden' }}
        >
          <View
            style={{
              position: 'absolute',
              borderWidth: 1,
              borderColor: '#FFFFFF20',
              borderRadius: 150,
              width: 226,
              height: 226,
              right: -50,
              top: -65,
            }}
          />
          <View style={styles.between}>
            <View style={{ flex: 1, gap: 5 }}>
              <Txt variant="small" color="#D3EEE4">
                {greeting}
              </Txt>
              <Txt variant="heading" color="#FFFFFF">
                {planned.length
                  ? count === planned.length
                    ? 'All done for today'
                    : count + ' of ' + planned.length + ' complete'
                  : fresh
                    ? 'Start with one task'
                    : 'Your day is open'}
              </Txt>
              <Txt variant="small" color="#D3EEE4">
                {planned.length
                  ? count === planned.length
                    ? 'View your progress ›'
                    : planned.length - count + ' left today  ›'
                  : 'Tap to add a task  ›'}
              </Txt>
            </View>
            {planned.length ? (
              <Ring
                progress={ratio}
                size={88}
                center={Math.round(ratio * 100) + '%'}
                label=""
                colors={{ text: '#FFFFFF', accent: '#C4F29F', track: '#FFFFFF35', label: '#FFFFFF' }}
              />
            ) : (
              <View
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 34,
                  backgroundColor: '#FADE9B',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="sunny-outline" color="#573F16" size={36} />
              </View>
            )}
          </View>
        </LinearGradient>
      </Pressable>
      {fresh && !s.daily?.layout && (
        <Card style={{ marginTop: 12 }}>
          <Choice
            title="Choose what to track"
            icon="options-outline"
            open={() => show('Your shortcuts', <Personalise quick />)}
          />
          <Txt variant="small" color={c.sub}>
            Pick your favourite tools now or start with the shortcuts below.
          </Txt>
        </Card>
      )}
    </Motion>
  );
}
export function Today() {
  const { announce } = usePlannerFeedback();
  const day = useToday();
  const now = useMinute();
  const s = useStore((x) => x.data);
  const { show } = useDialog();

  const router = useRouter();
  const { c } = useTheme();
  const needsReview = !s.daily?.reviewed && starters(s).length > 0;
  return (
    <Screen
      title="Today"
      action={
        <View style={styles.between}>
          <IconButton
            label="Calendar"
            name="calendar-outline"
            onPress={() => router.navigate({ pathname: '/history', params: { calendar: '1', visit: uid() } })}
          />
          <Bell />
        </View>
      }
    >
      <Pressable
        accessibilityRole="button"
        style={{ minHeight: 44, justifyContent: 'center', marginVertical: -10 }}
        accessibilityLabel="Choose a day"
        onPress={() => router.navigate({ pathname: '/history', params: { day, visit: uid() } })}
      >
        <Txt color={c.sub}>{labelDate(day, { weekday: 'long', day: 'numeric', month: 'long' })} ⌄</Txt>
      </Pressable>
      <Summary day={day} />
      <Shortcuts />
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
      <Upcoming now={now} day={day} edit={(row) => show(row.a.title, <ActionMenu row={row} />)} />
      <DailyList day={day} />
      {!s.daily?.plans.length && (
        <>
          <Txt variant="small" color={c.sub} style={{ textAlign: 'center' }}>
            Want a routine to follow?
          </Txt>
          <Button
            label="Make a plan"
            icon="arrow-forward"
            mode="text"
            onPress={() => show('Make a plan', <Builder />)}
          />
        </>
      )}
    </Screen>
  );
}
