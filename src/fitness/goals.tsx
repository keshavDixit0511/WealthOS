import { useState } from 'react';
import { fitnessGoalSchema, uid, type FitnessGoal, type RecordItem } from '../domain';
import { useData, useStore } from '../store';
import { GoalCard } from '../finance';
import { usePlannerFeedback } from '../planner';
import { weekStart } from '../daily/plans';
import { dateText, Hint, useSubmit, useToday } from '../daily/shared';
import { Button, Card, Field, Progress, Row, Sheet, Txt } from '../ui';
import { Choices, DateButton, Group, Step } from './controls';
import { goalPeriod } from './model';

function GoalEditor({ goal, close }: { goal?: FitnessGoal; close: () => void }) {
  const today = useToday();
  const { active } = useData('active');
  const save = useStore((s) => s.save);
  const { announce } = usePlannerFeedback();
  const { submit, error } = useSubmit();
  const [metric, select] = useState<string>(goal?.metric ?? 'Workout days');
  const [frequency, repeat] = useState<string>(goal?.frequency ?? 'Every week');
  const [name, rename] = useState(goal?.title ?? '');
  const [target, set] = useState(String(goal?.target ?? 4));
  const [start, begin] = useState(goal?.start);
  const [end, finish] = useState(goal?.end ?? '');
  const [total, log] = useState(String(goal ? goalPeriod(goal, today, []).value : 0));
  const [confirm, ask] = useState(false);
  const weekly = frequency === 'Every week',
    period = weekly ? 'week' : 'month';
  const first = weekly ? weekStart(today) : today.slice(0, 7) + '-01';
  const manual = metric === 'Custom';
  const track =
    manual &&
    goal?.metric === 'Custom' &&
    goal.frequency === frequency &&
    goal.start === start &&
    goal.start <= today &&
    (!end || end >= today);
  function commit(remove = false) {
    void submit(async () => {
      const id = goal?.id ?? uid();
      const totals = track
        ? { ...goal.totals, [first]: Number(total) }
        : manual && frequency === goal?.frequency
          ? goal.totals
          : undefined;
      const next = remove
        ? undefined
        : fitnessGoalSchema.parse({
            id,
            programme: active,
            metric,
            frequency,
            title: manual ? name : metric,
            target: Number(target),
            start: start ?? first,
            end: end || undefined,
            totals,
          });
      const apply = (before?: FitnessGoal, after?: FitnessGoal) =>
        save((s) => {
          const goals = s.fitnessGoals ?? [];
          if (s.active !== active || JSON.stringify(goals.find((g) => g.id === id)) !== JSON.stringify(before))
            throw Error('This goal changed. Open it again.');
          return { ...s, fitnessGoals: [...(after ? [after] : []), ...goals.filter((g) => g.id !== id)] };
        });
      await apply(goal, next);
      announce({ title: remove ? 'Goal deleted' : 'Goal saved', undo: () => apply(next, goal) });
    }, close);
  }
  return (
    <Sheet
      title="Fitness goal"
      close={close}
      footer={
        <>
          {error}
          <Button icon="checkmark" label={'Save ' + period + 'ly goal'} onPress={() => commit()} />
        </>
      }
    >
      <Group title="What do you want to track?">
        <Choices
          icons={['barbell-outline', 'time-outline', 'create-outline']}
          items={['Workout days', 'Minutes', 'Custom']}
          value={metric}
          select={(v) => {
            if (v !== metric) set(v === 'Minutes' ? '150' : '4');
            select(v);
          }}
        />
      </Group>
      {manual && <Field label="Goal name" value={name} onChangeText={rename} maxLength={120} />}
      <Group title="How often?">
        <Choices items={['Every week', 'Every month']} value={frequency} select={repeat} />
      </Group>
      <Step
        label={(manual ? 'Target' : metric) + ' per ' + period}
        value={target}
        set={set}
        max={metric === 'Workout days' ? (weekly ? 7 : 31) : undefined}
      />
      {track && <Step label={'Completed this ' + period} value={total} set={log} min={0} />}
      <DateButton
        label="Start date"
        value={start ?? first}
        display={!start || start === first ? 'This ' + period : undefined}
        set={begin}
      />
      <DateButton label="End date" value={end} set={finish} optional />
      <Hint>
        {manual
          ? 'Open the goal to update your progress each ' + period + '.'
          : metric === 'Minutes'
            ? 'Minutes from saved workouts count automatically.'
            : 'Each day with a saved workout counts once, even if you log two sessions.'}
      </Hint>
      {goal && (
        <Button
          mode={confirm ? 'danger' : 'text'}
          label={confirm ? 'Confirm delete' : 'Delete goal'}
          onPress={() => (confirm ? commit(true) : ask(true))}
        />
      )}
    </Sheet>
  );
}

export function Goals({ rows, create, close }: { rows: RecordItem[]; create: boolean; close: () => void }) {
  const { fitnessGoals, goals, active } = useData('fitnessGoals', 'goals', 'active');
  const today = useToday();
  const [editing, edit] = useState<FitnessGoal>();
  const list = fitnessGoals?.filter((g) => g.programme === active) ?? [];
  return (
    <>
      {!list.length && <Hint>Use + to set a weekly or monthly goal.</Hint>}
      {list.map((g) => {
        const { start, end, value } = goalPeriod(g, today, rows);
        return (
          <Card key={g.id}>
            <Row
              title={g.title}
              icon="flag-outline"
              body={dateText(start) + ' – ' + dateText(end)}
              onPress={() => edit(g)}
              end={
                <Txt>
                  {value} / {g.target}
                </Txt>
              }
            />
            <Progress value={value / g.target} />
          </Card>
        );
      })}
      {goals
        .filter((g) => g.pillar === 'fitness' && g.programme === active)
        .map((goal) => (
          <GoalCard key={goal.id} goal={goal} />
        ))}
      {(create || editing) && (
        <GoalEditor
          goal={editing}
          close={() => {
            edit(undefined);
            close();
          }}
        />
      )}
    </>
  );
}
