import { useState } from 'react';
import { View } from 'react-native';
import { useStore } from './store';
import { type State, type Pillar, pillarIds, uid, timeSchema, labelDate } from './domain';
import { Button, Card, Row, Section, Segments, Txt, styles } from './ui';
import { timeInput, Form, choose, input, Run, useDialog } from './forms';
import { routinePreview } from './productivity';
type Routine = State['routines'][number];
type Block = Routine['blocks'][number];
const block = (title: string, time: string, minutes: number, pillar: Pillar = 'discipline', fixed = false): Block => ({
  title,
  time,
  minutes,
  pillar,
  priority: 'Medium',
  habit: '',
  goal: '',
  fixed,
});
const starter: Record<string, Block[]> = {
  Morning: [block('Plan the day', '07:00', 15), block('Movement', '07:30', 30, 'fitness')],
  Office: [
    block('Commute', '08:00', 45, 'discipline', true),
    block('Priority work', '09:00', 90, 'career'),
    block('Lunch break', '12:30', 45, 'fitness', true),
  ],
  'Work from home': [block('Deep work', '09:00', 50, 'career'), block('Walk', '10:00', 15, 'fitness')],
  Weekend: [block('Money review', '10:00', 30, 'finance'), block('Side project', '11:00', 60, 'business')],
  Interview: [block('Practice', '17:00', 45, 'career'), block('Mock interview', '18:00', 45, 'career', true)],
  Gym: [block('Warm up', '18:00', 10, 'fitness'), block('Strength training', '18:20', 40, 'fitness')],
  Recovery: [block('Easy walk', '08:00', 20, 'fitness'), block('Reset the week', '19:00', 15)],
  Travel: [block('Pack', '07:00', 30), block('Transit', '08:00', 90, 'discipline', true)],
  Custom: [],
};
const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function Routines({ day }: { day: string }) {
  const { data: s, save } = useStore(),
    { show } = useDialog();
  const routines = s.routines.filter((r) => r.programme === s.active);
  const [id, set] = useState('');
  const current = routines.find((r) => r.id === id);
  const [range, rangeSet] = useState('One day'),
    [mode, select] = useState('Skip conflicts');
  const templates = { ...starter };
  const old = s.records.filter((x) => x.programme === s.active && x.kind === 'schedule');
  for (const x of old) {
    const name = x.fields.Repeat === 'Weekdays' ? 'Saved weekdays' : 'Saved schedule';
    (templates[name] ??= []).push({
      ...block(
        x.title,
        timeSchema.safeParse(x.fields.Time).success ? x.fields.Time : '09:00',
        Number(x.fields.Minutes) || 25,
        pillarIds.find((p) => p === x.fields.Pillar?.toLowerCase()) ?? 'discipline',
        x.fields.TimeType === 'Fixed',
      ),
      priority: x.fields.Priority === 'High' || x.fields.Priority === 'Low' ? x.fields.Priority : 'Medium',
      goal: x.fields.Goal || '',
      habit: s.habits.find((h) => h.programme === s.active && h.title === x.fields.Habit)?.id ?? '',
    });
  }
  function edit(r?: Routine, name = 'Custom') {
    const weekend = name === 'Weekend',
      weekdays = ['Office', 'Work from home', 'Saved weekdays'].includes(name);
    show(
      'Edit routine',
      <Form
        fields={[input('title', 'Routine name'), ...days.map((x) => choose(x, ['On', 'Off']))]}
        values={{
          title: r?.title ?? (name === 'Custom' ? '' : name),
          ...Object.fromEntries(
            days.map((x, i) => [
              x,
              (r ? r.days.includes(i) : weekend ? i === 0 || i === 6 : !weekdays || (i > 0 && i < 6)) ? 'On' : 'Off',
            ]),
          ),
        }}
        done={(v) =>
          save((s) => ({
            ...s,
            routines: [
              ...s.routines.filter((x) => x.id !== r?.id),
              {
                id: r?.id ?? uid(),
                programme: s.active,
                title: v.title,
                days: days.map((_, i) => i).filter((i) => v[days[i]] === 'On'),
                blocks: r?.blocks ?? templates[name],
              },
            ],
          }))
        }
        remove={r ? () => save((s) => ({ ...s, routines: s.routines.filter((x) => x.id !== r.id) })) : undefined}
      >
        <Txt>Open the saved routine in Plan to customize its blocks.</Txt>
      </Form>,
    );
  }
  if (!current)
    return (
      <>
        {routines.map((r) => (
          <Row
            key={r.id}
            title={r.title}
            body={r.blocks.length + ' blocks · ' + r.days.map((i) => days[i]).join(' ')}
            onPress={() => set(r.id)}
          />
        ))}
        <Section title="Create from a template" />
        <View style={styles.wrap}>
          {Object.keys(templates).map((x) => (
            <Button key={x} label={x} mode="secondary" onPress={() => edit(undefined, x)} />
          ))}
        </View>
      </>
    );
  const preview = routinePreview(s, current, day, range === 'One day' ? 1 : 7, mode === 'Shift flexible');
  const accepted = preview.filter((x) => !x.issue);
  return (
    <>
      <Section title={current.title} action={<Button label="Edit days" mode="text" onPress={() => edit(current)} />} />
      {current.blocks.map((b, i) => (
        <Row
          key={i}
          title={b.title}
          body={b.time + ' · ' + b.minutes + ' min · ' + b.pillar + ' · ' + b.priority}
          onPress={() => show('Routine block', <EditBlock routine={current} index={i} />)}
        />
      ))}
      <Button
        label="Add block or break"
        mode="secondary"
        onPress={() => show('Routine block', <EditBlock routine={current} index={current.blocks.length} />)}
      />
      <Section title={'Preview from ' + labelDate(day)} />
      <Segments options={['One day', 'Seven days']} value={range} select={rangeSet} />
      <Segments options={['Skip conflicts', 'Shift flexible']} value={mode} select={select} />
      <Card>
        {preview.length ? (
          preview.map(({ task, issue }) => (
            <Row
              key={task.id}
              title={task.title}
              body={labelDate(task.day) + ' · ' + task.time + (issue ? ' · Skip · ' + issue : '')}
            />
          ))
        ) : (
          <Txt>No blocks match the selected days.</Txt>
        )}
      </Card>
      {!!accepted.length && (
        <Run
          label={'Add ' + accepted.length + ' routine tasks'}
          run={() =>
            save((state) => {
              if (state.tasks !== s.tasks || state.taskLogs !== s.taskLogs || state.routines !== s.routines)
                throw new Error('Review the updated plan.');
              return { ...state, tasks: [...state.tasks, ...accepted.map((x) => x.task)] };
            })
          }
        />
      )}
      <Button label="All routines" mode="text" onPress={() => set('')} />
    </>
  );
}
function EditBlock({ routine, index }: { routine: Routine; index: number }) {
  const { data: s, save } = useStore(),
    b = routine.blocks[index];
  const habits = s.habits.filter((h) => h.programme === s.active),
    goals = s.goals.filter((h) => h.programme === s.active);
  const update = (item?: Block) =>
    save((s) => ({
      ...s,
      routines: s.routines.map((r) =>
        r.id !== routine.id
          ? r
          : {
              ...r,
              blocks: [...r.blocks.filter((_, i) => i !== index), ...(item ? [item] : [])].sort((a, b) =>
                a.time.localeCompare(b.time),
              ),
            },
      ),
    }));
  return (
    <Form
      fields={[
        input('title', 'Activity'),
        timeInput('time', 'Start (HH:mm)'),
        input('minutes', 'Duration (min)', { numeric: true }),
        choose('pillar', pillarIds, 'Pillar'),
        choose('priority', ['High', 'Medium', 'Low']),
        choose('fixed', ['Flexible', 'Fixed'], 'Time'),
        choose('habit', ['None', ...habits.map((h) => h.title)], 'Complete habit'),
        choose('goal', ['None', ...goals.map((h) => h.title)], 'Goal'),
      ]}
      values={
        b
          ? {
              ...b,
              minutes: String(b.minutes),
              habit: habits.find((h) => h.id === b.habit)?.title ?? 'None',
              goal: b.goal || 'None',
              fixed: b.fixed ? 'Fixed' : 'Flexible',
            }
          : { priority: 'Medium', minutes: '25' }
      }
      done={(v) =>
        update({
          ...block(v.title, v.time, +v.minutes, v.pillar as Pillar, v.fixed === 'Fixed'),
          priority: v.priority as Block['priority'],
          habit: habits.find((x) => x.title === v.habit)?.id ?? '',
          goal: v.goal === 'None' ? '' : v.goal,
        })
      }
      remove={b ? () => update() : undefined}
    />
  );
}
