import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { addDays, diffDays, timeSchema, validDay } from '../domain';
import { useDialog } from '../forms';
import { PickerField } from '../pickers';
import { useStore } from '../store';
import { Button, Card, Field, Icon, Progress, Row, Screen, Section, Txt, styles, useSheetBack, useTheme } from '../ui';
import { Choice, dateText, Footer, Hills, Hint, range, summary, Switcher, useSubmit, useToday } from './shared';
import {
  finished,
  live,
  newAction,
  newPlan,
  paused,
  repeat,
  revise,
  schedule,
  updatePlan,
  weekStats,
  weekdays,
} from './plans';
import type { Action, Plan } from './schema';
import { Bell } from './more';
import { usePlannerFeedback } from '../planner';
import { requestReminderPermission } from '../notify';
import { inQuietHours } from '../reminder-plan';
import { Toggle } from './alerts';
import { Reminder } from './reminders';

const every = [1, 2, 3, 4, 5, 6, 0];
const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function Frequency({ a, set }: { a: Action; set: (a: Action) => void }) {
  const { c } = useTheme();
  const option = a.weekly ? 'Days per week' : a.days.length === 7 ? 'Every day' : 'Choose days';
  return (
    <>
      <Card style={{ gap: 0, paddingVertical: 2 }}>
        {['Every day', 'Choose days', 'Days per week'].map((o) => (
          <Row
            key={o}
            title={o}
            icon={option === o ? 'radio-button-on' : 'radio-button-off'}
            end={<View />}
            onPress={() => {
              if (option !== o)
                set({ ...a, weekly: o === 'Days per week' ? 3 : undefined, days: o === 'Choose days' ? [] : every });
            }}
          />
        ))}
      </Card>
      {option === 'Choose days' && (
        <>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {every.map((i) => {
              const selected = a.days.includes(i);
              return (
                <Pressable
                  key={i}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={names[i]}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: 48,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderColor: c.line,
                    backgroundColor: selected ? c.gold : c.panel,
                  }}
                  onPress={() => set({ ...a, days: every.filter((j) => (i === j ? !selected : a.days.includes(j))) })}
                >
                  <Txt color={selected ? c.ink : c.text}>{weekdays[i][0]}</Txt>
                </Pressable>
              );
            })}
          </View>
          <Txt variant="small">{a.days.map((i) => names[i]).join(', ') || 'Pick at least one day.'}</Txt>
        </>
      )}
      {!!a.weekly && (
        <View style={styles.between}>
          <Button
            label="−"
            mode="secondary"
            disabled={a.weekly === 1}
            onPress={() => set({ ...a, weekly: a.weekly! - 1 })}
          />
          <Txt>
            {a.weekly} {a.weekly === 1 ? 'day' : 'days'} a week
          </Txt>
          <Button
            label="+"
            mode="secondary"
            disabled={a.weekly === 7}
            onPress={() => set({ ...a, weekly: a.weekly! + 1 })}
          />
        </View>
      )}
    </>
  );
}

function Dates({ p, save, back, started }: { p: Plan; save: (p: Plan) => void; back: () => void; started: boolean }) {
  const [start, setStart] = useState(p.start);
  const [mode, setMode] = useState<'No end' | 'Duration' | 'End date'>(p.end ? 'End date' : 'No end');
  const [days, setDays] = useState(String(p.end ? diffDays(p.start, p.end) + 1 : 30));
  const [last, setLast] = useState(p.end ?? '');
  const today = useToday();
  const valid = validDay(start);
  const end =
    mode === 'No end'
      ? undefined
      : mode === 'End date'
        ? last
        : valid && Number.isInteger(+days) && +days > 0 && +days <= 365000
          ? addDays(start, +days - 1)
          : '';
  const error = !valid
    ? 'Pick a start date.'
    : end !== undefined && !validDay(end)
      ? 'Choose a valid duration or end date.'
      : end && end < start
        ? 'Choose this date or later.'
        : end && started && end < today
          ? 'Choose today or later.'
          : '';
  useSheetBack(back);
  return (
    <>
      <Section title="Plan dates" />
      <Txt variant="small">These dates apply to the whole plan.</Txt>
      {started ? (
        <Txt>Started {dateText(start)}</Txt>
      ) : (
        <PickerField label="Start" kind="date" value={start} onChangeText={setStart} />
      )}
      <Txt>How long?</Txt>
      <Switcher
        options={['No end', 'Duration', 'End date'] as const}
        value={mode}
        select={(m) => {
          if (end && validDay(end) && valid) {
            setLast(end);
            setDays(String(diffDays(start, end) + 1));
          }
          setMode(m);
        }}
      />
      {mode === 'Duration' && (
        <Field label="Number of days" keyboardType="number-pad" value={days} onChangeText={setDays} />
      )}
      {mode === 'End date' && <PickerField label="Last day" value={last} onChangeText={setLast} kind="date" />}
      <Hint>
        {error ||
          (end
            ? dateText(start) +
              ' to ' +
              dateText(end) +
              ' · ' +
              (diffDays(start, end) + 1) +
              ' days, including both dates.'
            : dateText(start) + ' onwards')}
      </Hint>
      <Footer label="Use these dates" back={back} disabled={!!error} run={() => save({ ...p, start, end })} />
    </>
  );
}

export function Builder({ original, initial, add = false }: { original?: Plan; initial?: Plan; add?: boolean }) {
  const today = useToday();
  const { c } = useTheme();
  const router = useRouter();
  const { announce } = usePlannerFeedback();
  const { close } = useDialog();
  const { error, submit, fail } = useSubmit();
  const [p, set] = useState(() => original ?? initial ?? newPlan(today));
  const [a, edit] = useState(() => (add ? newAction(today) : live(p)[0]));
  const [step, go] = useState(original && !add ? 3 : 1);
  const [fromReview, returnToReview] = useState(!!original);
  const [dates, showDates] = useState(false);
  const [time, showTime] = useState(false);
  const started = !!original && original.start <= today;
  const back = () => {
    fail('');
    if (step === 1) {
      if (fromReview) go(3);
      else close();
    } else go(step - 1);
  };
  useSheetBack(dates ? undefined : back);
  if (dates)
    return (
      <Dates
        p={p}
        started={started}
        back={() => showDates(false)}
        save={(v) => {
          set(v);
          showDates(false);
        }}
      />
    );
  const planDates = (
    <Choice
      title="Plan dates"
      icon="calendar-outline"
      value={p.start === today && !p.end ? 'Today onwards' : range(p)}
      open={() => showDates(true)}
    />
  );
  const begin = (item: Action) => {
    edit(item);
    showTime(!!item.time);
    returnToReview(true);
    go(1);
    fail('');
  };
  const review = () => {
    const exists = p.actions.some((item) => item.id === a.id);
    const title = p.title === p.actions[0].title && a.id === p.actions[0].id ? '' : p.title;
    set({
      ...p,
      title: title || a.title.trim(),
      actions: exists ? p.actions.map((item) => (item.id === a.id ? a : item)) : [...p.actions, a],
    });
    go(3);
  };
  const start = () =>
    submit(
      async () => {
        if (live(p).some((x) => x.reminder != null && !timeSchema.safeParse(x.reminder).success))
          throw Error('Choose a reminder time or turn the reminder off.');
        const actions = p.actions.map((item) => {
          const old = original?.actions.find((v) => v.id === item.id);
          if (!old || !started) return { ...item, start: started ? today : p.start };
          return old === item ? item : revise(old, item, today);
        });
        const plan = { ...p, actions };
        if (plan.end && !actions.some((x) => !x.until && x.start <= plan.end!)) throw Error('Choose a later end date.');
        const state = useStore.getState().data;
        const changed = live(plan).filter(
          (a) => a.reminder && a.reminder !== original?.actions.find((x) => x.id === a.id)?.reminder
        );
        if (changed.some((a) => inQuietHours(a.reminder!, state.quietStart, state.quietEnd)))
          throw Error('Choose a reminder outside quiet hours (' + state.quietStart + ' – ' + state.quietEnd + ').');
        const granted = changed.length > 0 && Platform.OS !== 'web' && (await requestReminderPermission());
        await useStore
          .getState()
          .save((s) => ({ ...updatePlan(s, plan, original), reminderPermission: s.reminderPermission || granted }));
        if (changed.length && !granted) announce({ title: 'Plan saved. Notifications are off.' });
      },
      () => {
        close();
        router.navigate(p.start > today || paused(p) ? '/plans' : '/');
      }
    );
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {[1, 2, 3].map((i) => (
          <View key={i} style={{ flex: 1, height: 5, borderRadius: 4, backgroundColor: step >= i ? c.gold : c.line }} />
        ))}
      </View>
      <Txt variant="label" color={c.gold}>
        STEP {step} OF 3
      </Txt>
      <Section title={['What will you do?', 'Which days work for you?', 'Reminders & review'][step - 1]} />
      {step === 1 ? (
        <>
          <Field
            label="Action"
            placeholder="Walk after breakfast"
            maxLength={120}
            value={a.title}
            onChangeText={(title) => edit({ ...a, title })}
            onSubmitEditing={() => a.title.trim() && go(2)}
          />

          <Txt>How will you track it?</Txt>
          {(['Tick it off', 'Count', 'Time'] as const).map((mode, i) => (
            <Pressable
              key={mode}
              accessibilityRole="button"
              accessibilityLabel={mode}
              accessibilityState={{ selected: a.mode === mode }}
              style={[
                styles.between,
                {
                  padding: 15,
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: a.mode === mode ? c.gold : c.line,
                  backgroundColor: a.mode === mode ? c.tint : c.panel,
                },
              ]}
              onPress={() =>
                mode !== a.mode &&
                edit({ ...a, mode, unit: mode === 'Time' ? 'min' : 'times', target: mode === 'Time' ? 10 : undefined })
              }
            >
              <Icon
                name={(['checkmark-circle-outline', 'calculator-outline', 'timer-outline'] as const)[i]}
                color={[c.gold, c.info, c.purple][i]}
              />
              <View style={{ flex: 1 }}>
                <Txt>{mode}</Txt>
                <Txt variant="small" color={c.sub}>
                  {['Mark it done once a day.', 'Count pages, glasses or repetitions.', 'Track minutes spent.'][i]}
                </Txt>
              </View>
              <Icon
                name={a.mode === mode ? 'checkmark-circle' : 'ellipse-outline'}
                color={a.mode === mode ? c.gold : c.sub}
              />
            </Pressable>
          ))}
          {a.mode !== 'Tick it off' && (
            <>
              <Field
                label={a.mode === 'Time' ? 'Minutes' : 'Target (optional)'}
                keyboardType="number-pad"
                value={a.target?.toString() ?? ''}
                onChangeText={(v) => edit({ ...a, target: v ? Number(v.replace(/\D/g, '')) : undefined })}
              />
              {a.mode === 'Count' && (
                <Field
                  label="Unit"
                  selectTextOnFocus
                  maxLength={30}
                  placeholder="glasses, pages, laps"
                  value={a.unit}
                  onChangeText={(unit) => edit({ ...a, unit })}
                />
              )}
            </>
          )}
          {original && live(p).length > 1 && p.actions.includes(a) && (
            <Button
              label="Stop this action"
              mode="text"
              onPress={() => {
                const actions = p.actions.flatMap((x) =>
                  x.id !== a.id ? [x] : started ? [{ ...x, until: addDays(today, 1), reminder: undefined }] : []
                );
                set({ ...p, actions });
                edit(actions.find((x) => !x.until)!);
                go(3);
              }}
            />
          )}
          <Footer
            label="Next"
            back={fromReview ? back : undefined}
            disabled={
              !a.title.trim() ||
              !a.unit.trim() ||
              (!a.target && a.mode === 'Time') ||
              (a.target != null && (a.target < 1 || a.target > 1e8))
            }
            run={() => go(2)}
          />
        </>
      ) : step === 2 ? (
        <>
          <Frequency a={a} set={edit} />
          <Card style={{ gap: 0, paddingVertical: 4 }}>
            <Choice title="Time" icon="time-outline" value={a.time || 'Any time'} open={() => showTime(!time)} />
            {time && (
              <PickerField
                label="Time (optional)"
                kind="time"
                value={a.time}
                onChangeText={(v) =>
                  edit({ ...a, time: v, reminder: a.reminder && a.reminder === a.time ? v || undefined : a.reminder })
                }
              />
            )}
            {planDates}
          </Card>
          {a.time && !timeSchema.safeParse(a.time).success && <Txt color={c.bad}>Use HH:mm or choose a time.</Txt>}
          <Footer
            label="Review"
            back={back}
            disabled={!a.days.length || (!!a.time && !timeSchema.safeParse(a.time).success)}
            run={review}
          />
        </>
      ) : (
        <>
          <Field label="Plan name" maxLength={120} value={p.title} onChangeText={(title) => set({ ...p, title })} />
          <Card>
            {live(p).map((item) => {
              const change = (reminder?: string) => {
                const next = {
                  ...item,
                  reminder,
                  ...(!reminder ? { extraTimes: undefined, intervalHours: undefined, untilTime: undefined } : {}),
                };
                set({ ...p, actions: p.actions.map((x) => (x === item ? next : x)) });
                if (item.id === a.id) edit(next);
              };
              return (
                <View key={item.id}>
                  <Row
                    key={item.id}
                    title={item.title}
                    body={summary(item)}
                    end={<Icon name="create-outline" />}
                    onPress={() => begin(item)}
                  />
                  <Toggle
                    title={live(p).length === 1 ? 'Remind me' : 'Remind me · ' + item.title}
                    on={item.reminder != null}
                    set={(on) => change(on ? item.time || '09:00' : undefined)}
                  />
                  {item.reminder != null && (
                    <PickerField label="Reminder time" kind="time" value={item.reminder} onChangeText={change} />
                  )}
                </View>
              );
            })}
            <Button icon="add" label="Add another action" mode="text" onPress={() => begin(newAction(p.start))} />
          </Card>
          {planDates}
          {p.end && p.end < today && <Hint>This plan has finished. Change Plan dates to start it today.</Hint>}
          {started && <Hint>Only future or unlogged actions change. Existing entries stay in History.</Hint>}
          {error}
          <Footer back={back} label={original ? 'Save plan' : 'Start plan'} disabled={!p.title.trim()} run={start} />
        </>
      )}
    </>
  );
}

export function Manage({ plan }: { plan: Plan }) {
  const { show } = useDialog();
  const today = useToday();
  const p = useStore((s) => s.data.daily?.plans.find((x) => x.id === plan.id)) ?? plan;
  const { submit, error } = useSubmit();
  const [duration, setDays] = useState('');
  const [confirm, ask] = useState('');
  const [from, setFrom] = useState(today),
    [to, setTo] = useState(today);
  const template = (
    <Button
      label="Save as template"
      mode="text"
      onPress={() =>
        submit(() =>
          useStore.getState().save((s) => ({
            ...s,
            daily: { ...s.daily!, templates: [...(s.daily?.templates ?? []), repeat(p, today)] },
          }))
        )
      }
    />
  );
  const save = (next: Plan) => submit(() => useStore.getState().save((s) => updatePlan(s, next, p)));
  const copy = () => show('Make a plan', <Builder initial={repeat(p, today)} />);
  if (finished(p, today) && !paused(p))
    return (
      <>
        <Hills />
        <Section title="Plan complete" />
        <Txt>{range(p)}</Txt>
        {p.actions.map((a) => {
          const total = Object.values(a.logs).filter((n) => n > 0).length;
          return (
            <Txt key={a.id}>
              {a.title} · {total} {total === 1 ? 'day' : 'days'} logged
            </Txt>
          );
        })}
        <Hint>Your entries are in History. Plan reminders have stopped.</Hint>
        <Button label="Repeat with new dates" onPress={copy} />
        {template}
        {error}
      </>
    );
  return (
    <>
      <Txt>{range(p)}</Txt>
      {live(p).map((a) => (
        <Choice
          key={a.id}
          icon="notifications-outline"
          title={a.title}
          value={a.reminder || 'Reminder off'}
          open={() => show('Reminder', <Reminder p={p} a={a} />)}
        />
      ))}
      <Button label="Edit plan" onPress={() => show('Edit plan', <Builder original={p} />)} />
      <Button label="Add action" mode="secondary" onPress={() => show('Edit plan', <Builder original={p} add />)} />
      {paused(p) ? (
        <>
          <Hint>Paused days stay empty. Resume with the original dates or extend the plan.</Hint>
          {p.end && (
            <Field
              label="Extend by days (optional)"
              keyboardType="number-pad"
              value={duration}
              onChangeText={setDays}
            />
          )}
          <Button
            label="Resume plan"
            disabled={!/^\d*$/.test(duration) || +duration > 365000}
            onPress={() => {
              if (!Number.isInteger(+duration) || +duration < 0 || +duration > 365000) return;
              const end = p.end && addDays(p.end, +duration);
              if (end && end < today) {
                ask('Extend the plan through today to resume.');
                return;
              }
              save({ ...p, end, pauses: p.pauses.map((b) => (b.resume ? b : { ...b, resume: today })) });
            }}
          />
          {!!confirm && <Txt>{confirm}</Txt>}
        </>
      ) : confirm === 'pause' ? (
        <>
          <Hint>This pauses every action and its reminders. Your past entries and end date stay the same.</Hint>
          <Button label="Confirm pause" onPress={() => save({ ...p, pauses: [...p.pauses, { start: today }] })} />
        </>
      ) : (
        <Button label="Pause plan" mode="secondary" onPress={() => ask('pause')} />
      )}
      {!paused(p) && (
        <>
          {p.pauses
            .filter((b) => b.resume && b.resume > today)
            .map((b, i) => (
              <Choice
                key={i}
                title={'Rest ' + dateText(b.start) + ' – ' + dateText(addDays(b.resume!, -1))}
                value="Cancel"
                open={() => save({ ...p, pauses: p.pauses.filter((x) => x !== b) })}
              />
            ))}
          {confirm === 'break' ? (
            <>
              <PickerField kind="date" label="First rest day" value={from} onChangeText={setFrom} />
              <PickerField kind="date" label="Last rest day" value={to} onChangeText={setTo} />
              <Hint>Entries stay in History. Reminders resume automatically after your break.</Hint>
              <Button
                label="Save break"
                disabled={
                  !validDay(from) ||
                  !validDay(to) ||
                  from < today ||
                  from < p.start ||
                  to < from ||
                  !!(p.end && to > p.end)
                }
                onPress={() => save({ ...p, pauses: [...p.pauses, { start: from, resume: addDays(to, 1) }] })}
              />
            </>
          ) : (
            <Button label="Plan rest days" mode="text" onPress={() => ask('break')} />
          )}
        </>
      )}
      {template}
      <Button label="Copy with new dates" mode="text" onPress={copy} />
      {error}
    </>
  );
}

function Example({ p }: { p: Plan }) {
  const { show } = useDialog();
  return (
    <>
      <Hills />
      <Section title={p.title} />
      <Txt>Make any changes before you start.</Txt>
      {p.actions.map((a) => (
        <Row key={a.id} title={a.title} body={summary(a)} />
      ))}
      <Hint>Nothing is added until you tap Start plan.</Hint>
      <Button label="Edit this example" onPress={() => show('Make a plan', <Builder initial={p} />)} />
    </>
  );
}
export function Plans() {
  const { show } = useDialog();
  const today = useToday();
  const { c } = useTheme();
  const plans = useStore((s) => s.data.daily?.plans) ?? [];
  const templates = useStore((s) => s.data.daily?.templates);
  const { error, submit } = useSubmit();
  const [tab, select] = useState<'My plans' | 'Examples'>('My plans');
  const [archive, toggle] = useState(false);
  const examples = [
    {
      ...newPlan(today, {
        ...newAction(today, 'Read'),
        mode: 'Time' as const,
        target: 10,
        unit: 'min',
        days: every.slice(0, 5),
      }),
      title: 'Read more',
    },
    { ...newPlan(today, { ...newAction(today, 'Walk'), weekly: 3 }), title: 'Move more' },
    {
      ...newPlan(today),
      title: 'A calmer morning',
      actions: ['Stretch', 'Drink water'].map((t) => newAction(today, t)),
    },
  ];
  const archived = (p: Plan) => paused(p) || finished(p, today);
  const list = plans.filter((p) => !archived(p));
  const render = (p: Plan, index: number) => {
    const colour = [c.gold, c.info, c.purple, c.amber][index % 4];
    const stats = live(p).map((a) => weekStats(p, a, today));
    const total = stats.reduce((sum, x) => sum + x.goal, 0);
    const completed = stats.reduce((sum, x) => sum + Math.min(x.goal, x.count), 0);
    return (
      <Card key={p.id}>
        <Row
          icon="layers-outline"
          title={p.title}
          body={
            (paused(p) ? 'Paused · ' : finished(p, today) ? 'Finished · ' : p.start > today ? 'Starts · ' : '') +
            range(p)
          }
          onPress={() => show(p.title, <Manage plan={p} />)}
        />
        {live(p).map((a) => (
          <Txt key={a.id} variant="small">
            {a.title} · {schedule(a)}
          </Txt>
        ))}
        {!archived(p) && !!total && (
          <>
            <Progress value={completed / total} color={colour} />
            <View style={styles.between}>
              <Txt variant="small" color={c.sub}>
                {completed} of {total} this week
              </Txt>
              <Txt color={colour}>{Math.round((100 * completed) / total)}%</Txt>
            </View>
          </>
        )}
        {!archived(p) && (
          <View style={styles.wrap}>
            <Button
              label="Add action"
              icon="add"
              mode="text"
              onPress={() => show('Edit plan', <Builder original={p} add />)}
            />
            <Button label="Edit plan" mode="secondary" onPress={() => show('Edit plan', <Builder original={p} />)} />
            <Button label="Manage" mode="text" onPress={() => show(p.title, <Manage plan={p} />)} />
          </View>
        )}
      </Card>
    );
  };
  return (
    <Screen title="Plans" action={<Bell />}>
      <Switcher options={['My plans', 'Examples'] as const} value={tab} select={select} />
      {tab === 'Examples' ? (
        <>
          {!!templates?.length && (
            <>
              <Section title="My templates" />
              <Hint>Start a fresh copy with no entries or reminders.</Hint>
              {templates.map((p) => (
                <Card key={p.id}>
                  <Choice
                    title={p.title}
                    value="Use template"
                    open={() => show('Make a plan', <Builder initial={repeat(p, today)} />)}
                  />
                  <Button
                    mode="text"
                    label="Remove template"
                    onPress={() =>
                      submit(
                        () =>
                          useStore.getState().save((s) => ({
                            ...s,
                            daily: { ...s.daily!, templates: s.daily?.templates?.filter((x) => x.id !== p.id) },
                          })),
                        () => {}
                      )
                    }
                  />
                </Card>
              ))}
              {error}
            </>
          )}
          <Section title="Choose an example" />
          <Txt>Preview first. Change anything you like.</Txt>
          <Card>
            {examples.map((p) => (
              <Row
                key={p.title}
                title={p.title}
                body={p.actions.map((a) => a.title + ' · ' + summary(a)).join(', ')}
                icon="leaf-outline"
                onPress={() => show('Preview example', <Example p={p} />)}
              />
            ))}
          </Card>
        </>
      ) : (
        <>
          {list.length ? (
            list.map(render)
          ) : (
            <>
              <Hills />
              <Section title="What would you like to repeat?" />
              <Txt>Start with one thing. Choose your own days.</Txt>
            </>
          )}
          {plans.some(archived) && (
            <>
              <Choice title="Paused and finished" open={() => toggle(!archive)} />
              {archive && plans.filter(archived).map(render)}
            </>
          )}
        </>
      )}
      <Button
        label={tab === 'Examples' ? 'Make my own' : 'Make a plan'}
        icon="add"
        onPress={() => show('Make a plan', <Builder />)}
      />
    </Screen>
  );
}
