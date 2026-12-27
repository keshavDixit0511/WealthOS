import { useMemo, useRef, useState } from 'react';
import { Platform, View, type ViewProps } from 'react-native';
import { useStore } from './store';
import { useActions } from './actions';
import { Page } from './history';
import { Focus } from './focus';
import { Button, Card, Field, Row, Section, Segments, Progress, Txt, useTheme, styles } from './ui';
import { choose, Form, input, useDialog } from './forms';
import { usePlannerFeedback, usePlanner } from './planner';
import {
  actionableTask,
  addDays,
  clockTime,
  formatMoney,
  labelDate,
  minuteIndex,
  netWorth,
  planOccurrences,
  taskStatus,
  todayKey,
  uid,
  weekday,
  validDay,
  type TaskOccurrence as Item,
} from './domain';
import {
  recoveryMoves,
  applyMoves,
  backlog,
  blocked,
  capacity,
  keyOf,
  settings,
  split,
  statusChange,
  draft,
  suggest,
  type Suggestion,
} from './productivity';
import { Routines } from './routines';
const number = (key: string, label: string) => input(key, label, { numeric: true });
export function Preferences() {
  const { data, save } = useStore();
  const p = settings(data);
  const cards = ['Calendar', 'Priorities', 'Focus', 'Timeline', 'Overdue', 'Habits', 'Finance', 'Check-in'];
  return (
    <Form
      fields={[
        input('start', 'Available from (HH:mm)'),
        input('end', 'Until (HH:mm)'),
        number('capacity', 'Daily capacity in minutes'),
        number('buffer', 'Break or travel between tasks (min)'),
        number('target', 'Daily focus target (min)'),
        choose('privacy', ['Hide', 'Show'], 'Finance amounts'),
        ...cards.map((x) => choose(x, ['Show', 'Hide'], x + ' on Home')),
      ]}
      values={{
        start: p.start,
        end: p.end,
        capacity: String(p.capacity),
        buffer: String(p.buffer),
        target: String(p.target),
        privacy: p.privacy ? 'Hide' : 'Show',
        ...Object.fromEntries(cards.map((x) => [x, p.hidden.includes(x) ? 'Hide' : 'Show'])),
      }}
      done={(v) =>
        save((s) => ({
          ...s,
          prefs: {
            ...settings(s),
            start: v.start,
            end: v.end,
            capacity: +v.capacity,
            buffer: +v.buffer,
            target: +v.target,
            privacy: v.privacy === 'Hide',
            hidden: cards.filter((x) => v[x] === 'Hide'),
          },
        }))
      }
    />
  );
}
export function PrivacyButton() {
  const { data, save } = useStore();
  const p = settings(data);
  return (
    <Button
      label={p.privacy ? 'Show amounts' : 'Hide amounts'}
      mode="text"
      icon={p.privacy ? 'eye-outline' : 'eye-off-outline'}
      onPress={() => void save((s) => ({ ...s, prefs: { ...settings(s), privacy: !p.privacy } }))}
    />
  );
}
export function HomeExtras({ today, open }: { today: string; open: (day: string) => void }) {
  const s = useStore((x) => x.data),
    p = settings(s),
    { show } = useDialog(),
    actions = useActions();
  const [expanded, set] = useState(false);
  const visible = (x: string) => !p.hidden.includes(x);
  const plan = capacity(s, today);
  const overdue = useMemo(() => backlog(s, today), [s, today]);
  const habits = s.habits.filter(
    (h) => h.programme === s.active && h.start <= today && h.weekdays.includes(weekday(today)),
  );
  return (
    <>
      {visible('Timeline') && (
        <Card>
          <Row
            title="Today’s timeline"
            icon="time-outline"
            body={plan.used + ' / ' + plan.limit + ' min · ' + plan.free.length + ' openings'}
            onPress={() => set(!expanded)}
          />
          {expanded &&
            plan.rows.map((r) => (
              <Row
                key={keyOf(r)}
                title={r.task.title}
                body={(r.task.time || 'Any time') + ' · ' + taskStatus(s, r.task, r.original)}
                onPress={() => open(today)}
              />
            ))}
        </Card>
      )}
      {visible('Overdue') && overdue.length > 0 && (
        <Card>
          <Row
            title={overdue.length + ' overdue'}
            body="Review a seven-day recovery plan"
            icon="refresh-outline"
            onPress={() => show('Recovery', <Batch day={today} recovery />)}
          />
        </Card>
      )}
      {visible('Habits') && habits.length > 0 && (
        <Card>
          <Section title="Daily habits" />
          {habits.map((h) => (
            <Row
              key={h.id}
              title={h.title}
              icon={
                s.habitLogs.some((l) => l.day === today && l.habit === h.id && l.status === 'Complete')
                  ? 'checkmark-circle'
                  : 'ellipse-outline'
              }
              onPress={() => actions.habitLog(h, today)}
            />
          ))}
        </Card>
      )}
      {visible('Finance') && (
        <Card>
          <Row
            title="Net worth"
            icon="wallet-outline"
            body={p.privacy ? '••••' : formatMoney(netWorth(s, today), s.currency)}
          />
          <PrivacyButton />
        </Card>
      )}
      <Button
        label="Customize Home & capacity"
        mode="text"
        onPress={() => show('Daily preferences', <Preferences />)}
      />
    </>
  );
}
export function Tools({ day }: { day: string }) {
  const s = useStore((x) => x.data),
    { show } = useDialog(),
    { c } = useTheme();
  const [detail, toggle] = useState(false);
  const plan = capacity(s, day);
  const over = plan.used > plan.limit;
  const today = todayKey(s.profile.zone);
  return (
    <Card style={{ gap: 7 }}>
      <Row
        title={over ? 'Over capacity' : 'Daily capacity'}
        body={
          plan.used +
          ' / ' +
          plan.limit +
          ' min · ' +
          (over ? plan.used - plan.limit + ' over' : plan.limit - plan.used + ' left')
        }
        icon="speedometer-outline"
        color={over ? c.bad : c.gold}
        onPress={() => show('Daily preferences', <Preferences />)}
      />
      <Txt variant="small" color={c.sub}>
        {settings(s).start}–{settings(s).end} · {settings(s).buffer} min between tasks
      </Txt>
      <Progress value={plan.used / plan.limit} color={over ? c.bad : c.gold} />
      {!!plan.conflicts.length && (
        <Txt color={c.bad} variant="small">
          Check timing or buffers · {plan.conflicts.join(', ')}
        </Txt>
      )}
      <View style={styles.wrap}>
        <Button label={detail ? 'Hide hours' : 'Hourly'} mode="secondary" onPress={() => toggle(!detail)} />
        <Button label="Organize" mode="secondary" onPress={() => show('Organize day', <Batch day={day} />)} />
        <Button label="Recovery" mode="secondary" onPress={() => show('Recovery', <Batch day={today} recovery />)} />
      </View>
      <View style={styles.wrap}>
        <Button label="Inbox & search" mode="text" onPress={() => show('All programmes', <Search />)} />
        <Button label="Routines" mode="text" onPress={() => show('Routines', <Routines day={day} />)} />
      </View>
      {detail && (
        <>
          <Txt variant="small">
            Open · {plan.free.map((f) => clockTime(f.start) + '–' + clockTime(f.end)).join('  ') || 'None'}
          </Txt>
          <Txt variant="small">
            Drag the handle vertically to change time in 15-minute steps. Tap a task to set an exact time.
          </Txt>
          <Hours rows={plan.rows} />
        </>
      )}
    </Card>
  );
}
function Hours({ rows }: { rows: Item[] }) {
  const s = useStore((x) => x.data),
    p = settings(s),
    { c } = useTheme();
  const first = Math.floor(minuteIndex(p.start) / 60),
    last = Math.ceil(minuteIndex(p.end) / 60);
  return (
    <>
      {Array.from({ length: last - first }, (_, i) => first + i).map((hour) => {
        const assigned = rows.filter((r) => r.task.time && +r.task.time.slice(0, 2) === hour);
        return (
          <View
            key={hour}
            style={{
              minHeight: 60,
              borderTopWidth: 1,
              borderColor: c.line,
              flexDirection: 'row',
              paddingTop: 5,
              gap: 10,
            }}
          >
            <Txt variant="small" color={c.sub}>
              {clockTime(hour * 60)}
            </Txt>
            <View style={{ flex: 1 }}>
              {assigned.map((r) => (
                <Drag key={keyOf(r)} row={r} />
              ))}
            </View>
          </View>
        );
      })}
    </>
  );
}
function Drag({ row }: { row: Item }) {
  const { show } = useDialog(),
    planner = usePlanner(),
    { c } = useTheme();
  const [delta, set] = useState(0);
  const change = (dy: number) => Math.round(dy / 15) * 15;
  const time = (n: number) => clockTime(Math.min(1439, Math.max(0, minuteIndex(row.task.time) + n)));
  // Keep the grab point across re-renders and measure in screen coordinates.
  const start = useRef<number | null>(null);
  const drag = (y: number) => {
    if (start.current !== null) set(change(y - start.current));
  };
  const drop = (y?: number) => {
    const n = y == null || start.current === null ? 0 : change(y - start.current);
    start.current = null;
    set(0);
    if (n) show('Review move', <MoveReview moves={[{ row, date: row.date, time: time(n) }]} reason="Timeline" />);
  };
  const handlers: ViewProps =
    Platform.OS === 'web'
      ? {
          onPointerDown: (e) => {
            e.preventDefault();
            const element = e.currentTarget as unknown as Element;
            element.setPointerCapture(e.nativeEvent.pointerId);
            start.current = e.nativeEvent.clientY;
          },
          onPointerMove: (e) => drag(e.nativeEvent.clientY),
          onPointerUp: (e) => drop(e.nativeEvent.clientY),
          onPointerCancel: () => drop(),
        }
      : {
          onStartShouldSetResponder: () => true,
          onResponderTerminationRequest: () => false,
          onResponderGrant: (e) => {
            start.current = e.nativeEvent.pageY;
          },
          onResponderMove: (e) => drag(e.nativeEvent.pageY),
          onResponderRelease: (e) => drop(e.nativeEvent.pageY),
          onResponderTerminate: () => drop(),
        };
  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: c.tint,
        borderRadius: 10,
        alignItems: 'center',
        paddingLeft: 6,
        transform: [{ translateY: delta }],
        zIndex: delta ? 20 : 1,
      }}
    >
      <View style={{ flex: 1 }}>
        <Row title={row.task.title} body={time(delta)} onPress={() => planner.move(row)} end={<View />} />
      </View>
      {row.task.fixed ? (
        <Txt>Fixed</Txt>
      ) : (
        <View {...handlers} style={{ padding: 13, touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object}>
          <Txt>↕</Txt>
        </View>
      )}
    </View>
  );
}
function Search() {
  const s = useStore((x) => x.data),
    actions = useActions();
  const [query, set] = useState('');
  const rows = s.tasks.filter((t) =>
    query ? (t.title + ' ' + t.notes + ' ' + t.goal).toLowerCase().includes(query.toLowerCase()) : t.inbox,
  );
  return (
    <>
      <Field label="Search across programmes" value={query} onChangeText={set} />
      <Txt>
        {query ? 'Results' : 'Inbox'} · {rows.length}
      </Txt>
      <Page
        key={query}
        rows={rows}
        render={(t) => (
          <Row
            key={t.id}
            title={t.title}
            body={
              s.programmes.find((p) => p.id === t.programme)?.title + ' · ' + (t.inbox ? 'Save to schedule' : t.day)
            }
            onPress={() => actions.task(t.day, t)}
          />
        )}
      />
      <Form
        fields={[input('title', 'Inbox task')]}
        footer="Quick capture"
        done={(v) =>
          useStore.getState().save((s) => ({
            ...s,
            tasks: [...s.tasks, { ...draft(s, todayKey(s.profile.zone), v.title), inbox: true }],
          }))
        }
      />
    </>
  );
}
function MoveReview({ moves, reason }: { moves: Suggestion[]; reason: string }) {
  const { announce } = usePlannerFeedback(),
    save = useStore((s) => s.save);
  if (!moves.length)
    return <Txt>No openings for this selection. Change capacity, split a task or choose another day.</Txt>;
  return (
    <Form
      fields={[]}
      footer={'Approve ' + moves.length + ' move' + (moves.length > 1 ? 's' : '')}
      done={async () => {
        await save((s) => applyMoves(s, moves, reason));
        const snapshot = useStore.getState().data.tasks;
        announce({
          title: 'Schedule updated',
          undo: () =>
            save((s) => {
              if (s.tasks !== snapshot) throw new Error('Schedule changed.');
              return applyMoves(s, [...moves].reverse(), reason, true);
            }),
        });
      }}
    >
      <Page
        rows={moves}
        render={(m) => (
          <Row
            key={keyOf(m.row)}
            title={m.row.task.title}
            body={
              labelDate(m.row.date) +
              ' ' +
              m.row.task.time +
              ' → ' +
              labelDate(m.date) +
              ' ' +
              m.time +
              (m.row.task.deadline && m.date > m.row.task.deadline ? ' · past deadline' : '')
            }
          />
        )}
      />
    </Form>
  );
}
function Batch({ day, recovery = false }: { day: string; recovery?: boolean }) {
  const { data: s, save } = useStore(),
    { c } = useTheme();
  const rows = useMemo(
    () =>
      recovery
        ? backlog(s, day)
        : planOccurrences(s, day).filter((r) => actionableTask(taskStatus(s, r.task, r.original))),
    [s, day, recovery],
  );
  const [keys, set] = useState(
    () =>
      new Set(
        rows
          .filter((r) => !r.task.fixed && (!recovery || r.task.priority !== 'Low'))
          .slice(0, 50)
          .map(keyOf),
      ),
  );
  const [reason, change] = useState(''),
    [mode, select] = useState('Suggest'),
    [date, pick] = useState(addDays(day, 1));
  const reasons = new Map(
    s.events.filter((e) => e.action === 'Missed').map((e) => [e.task + ':' + e.original, e.reason]),
  );
  const selected = useMemo(() => rows.filter((r) => keys.has(keyOf(r))), [rows, keys]);
  const moves = useMemo(
    () =>
      mode === 'Suggest' ? suggest(s, selected, day) : selected.map((row) => ({ row, date, time: row.task.time })),
    [mode, selected, s, day, date],
  );
  const recovered = new Set(recoveryMoves(s.events.filter((e) => e.programme === s.active)).keys());
  const done = [...recovered].filter((k) => s.taskLogs[k] === 'Completed').length;
  return (
    <>
      {recovery && (
        <>
          <Txt>
            Recovered {done} of {recovered.size} moved tasks. Official scores stay unchanged.
          </Txt>
          <Txt variant="small" color={c.sub}>
            The next seven days respect working hours, breaks and existing commitments. High priority goes first. Low
            priority is optional.
          </Txt>
        </>
      )}
      <Txt>
        {selected.length} selected of {rows.length}
      </Txt>
      {recovery && !rows.length && <Txt>No overdue work to recover.</Txt>}
      <View style={styles.wrap}>
        <Button label="Clear" mode="text" onPress={() => set(new Set())} />
        <Button
          label="Select flexible"
          mode="text"
          onPress={() => set(new Set(rows.filter((r) => !r.task.fixed).map(keyOf)))}
        />
      </View>
      <Page
        rows={rows}
        render={(r) => {
          const k = keyOf(r),
            dep = blocked(s, r);
          return (
            <Row
              key={k}
              title={r.task.title}
              icon={keys.has(k) ? 'checkbox' : 'square-outline'}
              body={[
                labelDate(r.date),
                r.task.priority,
                r.task.fixed ? 'Fixed' : '',
                r.task.deadline ? 'Due ' + r.task.deadline : '',
                dep ? 'Waiting for ' + dep : '',
                reasons.get(k),
              ]
                .filter(Boolean)
                .join(' · ')}
              onPress={() => {
                const next = new Set(keys);
                if (next.has(k)) next.delete(k);
                else next.add(k);
                set(next);
              }}
            />
          );
        }}
      />
      {!!selected.length && (
        <>
          <Field label="Reason or obstacle" value={reason} onChangeText={change} />
          <Segments options={['Suggest', 'Move', 'Complete', 'Cancel']} value={mode} select={select} />
          {mode === 'Move' && <Field label="Destination (YYYY-MM-DD)" value={date} onChangeText={pick} />}
          {mode === 'Move' && !validDay(date) ? (
            <Txt>Enter a date</Txt>
          ) : ['Suggest', 'Move'].includes(mode) ? (
            <>
              {moves.length < selected.length && (
                <Txt color={c.bad}>
                  {selected.length - moves.length} stay in place. Check dependencies, locks or capacity.
                </Txt>
              )}
              <MoveReview moves={moves} reason={(recovery ? 'Recovery · ' : '') + reason} />
            </>
          ) : (
            <Form
              fields={[]}
              footer={mode + ' ' + selected.length + ' tasks'}
              done={() =>
                save((s) =>
                  selected.reduce(
                    (state, r) => statusChange(state, r, mode === 'Complete' ? 'Completed' : 'Cancelled', reason),
                    s,
                  ),
                )
              }
            />
          )}
        </>
      )}
    </>
  );
}
export function TaskTools({ row }: { row: Item }) {
  const { data: s, save } = useStore(),
    { show } = useDialog();
  const task = s.tasks.find((t) => t.id === row.task.id)!;
  if (!task) return null;
  const dep = blocked(s, row),
    checked = task.checked?.[row.original] ?? [];
  const history = s.events.filter((e) => e.task === task.id && e.original === row.original).reverse();
  return (
    <>
      {dep && <Txt>Waiting for {dep}</Txt>}
      {task.deadline && <Txt>Due {task.deadline}</Txt>}
      {task.steps?.map((step, i) => (
        <Row
          key={i}
          title={step}
          icon={checked.includes(i) ? 'checkbox' : 'square-outline'}
          onPress={() =>
            void save((s) => ({
              ...s,
              tasks: s.tasks.map((t) =>
                t.id !== task.id
                  ? t
                  : {
                      ...t,
                      checked: {
                        ...t.checked,
                        [row.original]: checked.includes(i) ? checked.filter((x) => x !== i) : [...checked, i],
                      },
                    },
              ),
            }))
          }
        />
      ))}
      <View style={styles.wrap}>
        <Button label="Focus" onPress={() => show('Focus', <Focus row={row} />)} />
        <Button
          label="Split"
          mode="secondary"
          onPress={() =>
            show(
              'Split task',
              <Form
                fields={[number('minutes', 'First part (min)')]}
                done={(v) => save((s) => split(s, row, +v.minutes))}
              >
                <Txt>The remaining minutes become a separate untimed task.</Txt>
              </Form>,
            )
          }
        />
        <Button
          label="Duplicate"
          mode="secondary"
          onPress={() =>
            show(
              'Duplicate task',
              <Form
                fields={[input('day', 'Date'), input('title', 'Task title')]}
                values={{ day: row.date, title: task.title }}
                done={(v) =>
                  save((s) => ({
                    ...s,
                    tasks: [
                      ...s.tasks,
                      {
                        ...task,
                        ...v,
                        id: uid(),
                        time: '',
                        end: '',
                        status: 'Planned',
                        repeat: 'Once',
                        actual: 0,
                        moves: undefined,
                        slots: undefined,
                        checked: undefined,
                      },
                    ],
                  }))
                }
              >
                <Txt>Creates an untimed copy for one day.</Txt>
              </Form>,
            )
          }
        />
        {!!history.length && (
          <Button
            label="History"
            mode="text"
            onPress={() =>
              show(
                'Task history',
                <Page
                  rows={history}
                  render={(e) => (
                    <Row
                      key={e.id}
                      title={e.action + ' · ' + e.day}
                      body={[e.from, e.to, e.reason].filter(Boolean).join(' · ')}
                    />
                  )}
                />,
              )
            }
          />
        )}
      </View>
    </>
  );
}
