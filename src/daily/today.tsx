import { Landscape, FirstDay } from './visuals';
import { Focus } from '../focus';
import { Page } from '../history';
import { commitments, progressOf } from './agenda';
import { UpdateNotice } from '../app-updates';
import { useState, useEffect, useMemo } from 'react';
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
  plannedMinutes,
  actionableTask,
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
  Badge,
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
import { done, due, entries, log, move, paused, resting, target, updatePlan, week, type Entry } from './plans';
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

export function ActionLine({ row, history }: { row: Entry; history: boolean }) {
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
  const { show, close } = useDialog();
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
  const [recent, highlight] = useState('');
  useEffect(() => {
    if (!recent) return;
    const timeout = setTimeout(() => highlight(''), 5000);
    return () => clearTimeout(timeout);
  }, [recent]);
  const { compact } = useTheme();
  const large = s.daily?.layout?.large;
  function taskLine(row: (typeof tasks)[number], i: number) {
    const { task } = row,
      id = keyOf(row),
      status = taskStatus(s, task, row.original),
      isDone = status === 'Completed';
    const late = !history && actionableTask(status) && task.time && task.time < localClock(s.profile.zone);
    const edit = () =>
      actions.task(
        row.original,
        s.tasks.find((t) => t.id === task.id)
      );
    const toggle = () => planner.complete(row);
    const complete = () =>
      void toggle()
        .then(() => {
          highlight(isDone ? '' : id);
          announce({ title: isDone ? 'Reopened' : 'Task done', undo: toggle });
        })
        .catch((e) => announce({ title: readable(e) }));
    const options = () =>
      show(
        task.title,
        <>
          <Txt variant="small" color={c.sub}>
            {[
              task.time ? displayTime(task.time) : 'Any time',
              minutes ? minutes + ' min' : '',
              task.repeat === 'Once' ? '' : task.repeat,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Txt>
          <Card style={{ paddingVertical: 3, gap: 2 }}>
            {!isDone && (
              <Row
                title={s.timer ? 'Open timer' : 'Start focus'}
                icon="play-outline"
                onPress={() => show('Focus', <Focus row={row} />)}
              />
            )}
            <Row title="Edit task" icon="create-outline" color={c.info} onPress={edit} />
            <Row title="Move task" icon="calendar-outline" color={c.purple} onPress={() => planner.move(row)} />
            {s.reminderPermission && task.time && (task.alert ?? s.prefs?.alerts) && !history && !isDone && (
              <Row
                title="Snooze"
                icon="notifications-outline"
                color={c.amber}
                onPress={() => show('Task reminder', <Nudge task={row} />)}
              />
            )}
            <Row title="Log activity" icon="time-outline" onPress={() => planner.log(row)} />
          </Card>
          <Button
            label={isDone ? 'Reopen task' : 'Mark as done'}
            icon={isDone ? 'refresh-outline' : 'checkmark'}
            onPress={() => {
              close();
              complete();
            }}
          />
        </>
      );
    const minutes = plannedMinutes(task);
    const subtitle = isDone
      ? 'Done'
      : !actionableTask(status)
        ? status
        : (late ? 'Overdue · ' : '') + displayTime(task.time) + (minutes ? ' · ' + minutes + ' min' : '');
    const item = (
      <View key={id} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Pressable
          disabled={reorder}
          accessibilityRole="button"
          accessibilityLabel={task.title}
          accessibilityHint={
            subtitle + (isDone ? '. Tap to reopen.' : '. Tap to complete. Hold to edit. Swipe left to move.')
          }
          onPress={complete}
          onLongPress={edit}
          style={({ pressed }) => ({
            flex: 1,
            flexDirection: 'row',
            gap: 11,
            alignItems: 'center',
            minHeight: compact ? 48 : 56,
            opacity: pressed ? 0.6 : 1,
            paddingVertical: 5,
          })}
        >
          {isDone ? (
            <Motion>
              <Icon name="checkmark-circle" size={24} color={c.gold} />
            </Motion>
          ) : (
            <View
              style={{ height: 21, width: 21, borderWidth: 1.6, borderColor: late ? c.bad : c.sub, borderRadius: 12 }}
            />
          )}
          <View
            style={{
              flex: 1,
              flexDirection: compact && !large ? 'row' : 'column',
              gap: compact ? 5 : 1,
              alignItems: compact && !large ? 'center' : 'flex-start',
              flexWrap: 'wrap',
            }}
          >
            <Txt
              color={isDone ? c.sub : c.text}
              style={{
                fontFamily: fonts.bold,
                textDecorationLine: isDone ? 'line-through' : 'none',
                flexShrink: 1,
                fontSize: large ? 17 : compact ? 13 : 15,
              }}
            >
              {task.title}
            </Txt>
            <Txt variant="small" color={late ? c.bad : c.sub}>
              {subtitle}
            </Txt>
          </View>
        </Pressable>
        {!reorder && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'Options for ' + task.title}
            onPress={options}
            style={{ minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            {task.priority === 'High' && !isDone ? (
              <Badge label="High" color={c.bad} />
            ) : (
              <Icon
                size={18}
                name={
                  isDone
                    ? 'ellipsis-horizontal'
                    : task.time && (task.alert ?? s.prefs?.alerts)
                      ? 'notifications-outline'
                      : task.repeat !== 'Once'
                        ? 'repeat-outline'
                        : 'ellipsis-horizontal'
                }
                color={task.repeat !== 'Once' ? c.purple : c.gold}
              />
            )}
          </Pressable>
        )}
      </View>
    );
    return history ? (
      item
    ) : (
      <TaskGesture
        key={id}
        title={task.title}
        reorder={reorder}
        shift={(n) => shift(i, n)}
        complete={complete}
        move={() => planner.move(row)}
      >
        {item}
      </TaskGesture>
    );
  }
  const timed = !history && !reorder && order?.day !== day;
  const buckets = timed ? ['Morning', 'Afternoon', 'Evening', 'Any time'] : ['Tasks'];
  const hiddenDone = new Set(completed.filter((row) => keyOf(row) !== recent));
  const groupsOfTasks = buckets
    .map((title, j) => ({
      title,
      rows: tasks.filter((row) => {
        if (history || reorder) return true;
        if (hiddenDone.has(row)) return false;
        const t = row.task.time;
        return !timed || j === (!t ? 3 : t < '12:00' ? 0 : t < '17:00' ? 1 : 2);
      }),
    }))
    .filter((g) => g.rows.length);
  const folded = [...hiddenDone];
  const taskCard = (rows: typeof tasks) => <Card style={{ paddingVertical: 3, gap: 0 }}>{rows.map(taskLine)}</Card>;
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
      <View key="tasks" style={styles.stack}>
        {groupsOfTasks.map(({ title, rows }, i) => {
          const left = rows.filter((row) => actionableTask(taskStatus(s, row.task, row.original))).length;
          return (
            <View key={title} style={{ gap: 6 }}>
              <Section
                title={title}
                action={
                  !history ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                      {i === 0 && tasks.length > 1 && (
                        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => sort(!reorder)}>
                          <Txt variant="small" color={c.sub}>
                            {reorder ? 'Finish sorting' : 'Reorder'}
                          </Txt>
                        </Pressable>
                      )}
                      {!reorder && (
                        <Txt variant="small" color={c.gold} style={{ fontFamily: fonts.heavy }}>
                          {left ? left + ' left' : 'All done'}
                        </Txt>
                      )}
                    </View>
                  ) : undefined
                }
              />
              {reorder && <Hint>Drag tasks or use the arrows. Times stay the same.</Hint>}
              {taskCard(rows)}
            </View>
          );
        })}
        {!history && !reorder && !!folded.length && (
          <>
            <Choice
              title={showDone ? 'Hide completed' : 'Completed'}
              icon="checkmark-circle-outline"
              value={String(folded.length)}
              open={() => expand(!showDone)}
            />
            {showDone && taskCard(folded)}
          </>
        )}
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

function Summary({ day, fresh }: { day: string; fresh: boolean }) {
  const s = useStore((x) => x.data);
  const { show } = useDialog();
  const { c } = useTheme();
  const { announce } = usePlannerFeedback();
  const { planned, count, ratio } = progressOf(commitments(s, day, true));
  const add = () => show('Add', <Add notify={(title) => announce({ title })} />);
  if (fresh)
    return (
      <View style={{ alignItems: 'center', paddingTop: 18, gap: 12 }}>
        <FirstDay />
        <Txt variant="metric" style={{ textAlign: 'center' }}>
          What’s on your list?
        </Txt>
        <Txt style={{ textAlign: 'center' }} color={c.sub}>
          Start with one task
        </Txt>
        <View style={{ alignSelf: 'stretch', marginTop: 7 }}>
          <Button label="Add your first task" icon="add" onPress={add} />
        </View>
        <Button label="Make a plan" mode="text" onPress={() => show('Make a plan', <Builder />)} />
        <Card style={{ alignSelf: 'stretch', paddingVertical: 6 }}>
          <Choice
            title="Choose what to track"
            icon="options-outline"
            open={() => show('Your shortcuts', <Personalise quick />)}
          />
        </Card>
      </View>
    );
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={planned.length ? 'Daily progress' : 'Add a task'}
      accessibilityHint={count + ' of ' + planned.length + ' complete'}
      onPress={planned.length ? open : add}
    >
      <Landscape
        label={planned.length ? 'DAILY PROGRESS' : 'YOUR DAY IS OPEN'}
        title={planned.length ? count + ' of ' + planned.length + ' complete' : 'Add a task'}
        progress={planned.length ? ratio : undefined}
      />
    </Pressable>
  );
}
export function Today() {
  const s = useStore((x) => x.data),
    day = useToday(),
    now = useMinute();
  const { show } = useDialog(),
    { announce } = usePlannerFeedback(),
    router = useRouter();
  const { c, compact } = useTheme();
  const marked = useMemo(
    () => week(day).map((date) => ({ date, has: commitments(s, date, true).length > 0 })),
    [day, s]
  );
  const needsReview = !s.daily?.reviewed && starters(s).length > 0;
  const fresh =
    !s.daily?.layout?.pins &&
    (!s.daily?.layout || s.daily.layout.pin === 'None') &&
    !s.tasks.length &&
    !s.daily?.plans.length &&
    !s.habits.length &&
    !s.records.length &&
    !s.transactions.length;
  const name = s.profile.name === 'My programme' ? '' : s.profile.name.trim().split(' ')[0];
  const hour = +localClock(s.profile.zone, new Date(now)).slice(0, 2);
  const greeting = (hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening') + (name ? ', ' + name : '');
  const openDay = (date: string) => router.navigate({ pathname: '/history', params: { day: date, visit: uid() } });
  return (
    <Screen title="">
      <View style={styles.between}>
        <Pressable
          style={{ flex: 1 }}
          accessibilityRole="button"
          accessibilityLabel="Choose a day"
          onPress={() => openDay(day)}
        >
          <Txt variant="small" color={c.sub}>
            {labelDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}
          </Txt>
          <Txt variant="title" style={{ fontSize: 25, lineHeight: 32 }}>
            {fresh || !name ? 'Today' : greeting}
          </Txt>
        </Pressable>
        <IconButton
          label="Calendar"
          name="calendar-outline"
          onPress={() => router.navigate({ pathname: '/history', params: { calendar: '1', visit: uid() } })}
        />
        <Bell />
      </View>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {marked.map(({ date: d, has }) => {
          const active = d === day,
            ink = active ? c.ink : c.text;
          return (
            <Pressable
              key={d}
              accessibilityRole="button"
              accessibilityLabel={labelDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}
              aria-selected={active}
              onPress={() => openDay(d)}
              style={{
                flex: 1,
                minHeight: compact ? 53 : 62,
                borderRadius: 15,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? c.gold : 'transparent',
                gap: 2,
              }}
            >
              <Txt
                variant="small"
                style={{ fontSize: 11, lineHeight: 15, fontFamily: fonts.bold }}
                color={active ? ink : c.sub}
              >
                {'SMTWTFS'[weekday(d)]}
              </Txt>
              <Txt color={ink} style={{ fontFamily: fonts.heavy, fontSize: 16 }}>
                {Number(d.slice(-2))}
              </Txt>
              <View
                style={{
                  height: 5,
                  width: 5,
                  borderRadius: 5,
                  backgroundColor: has ? (active ? ink : c.gold) : 'transparent',
                }}
              />
            </Pressable>
          );
        })}
      </View>
      <Summary day={day} fresh={fresh} />
      {!fresh && <Shortcuts />}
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
      <DailyList day={day} />
      <Upcoming now={now} day={day} edit={(row) => show(row.a.title, <ActionMenu row={row} />)} />
      {!fresh && !s.daily?.plans.length && (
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
