import { useState } from 'react';
import { View } from 'react-native';
import { type RecordItem } from '../domain';
import { Button, Field, Sheet, Txt, styles, useTheme } from '../ui';
import { Selection } from '../finance-fields';
import { Hint } from '../daily/shared';
import { Choices, Group, Step, Extra, Option } from './controls';
import { kg, details, setDefaults, type Fields } from './model';

type TrainingProps = {
  name: string;
  rename: (v: string) => void;
  f: Fields;
  patch: (v: Fields) => void;
  rows: RecordItem[];
};
export function SetFields({ name, rename, f, patch, rows }: TrainingProps) {
  const options = [...new Set(rows.filter((r) => r.kind === 'exercises' || r.kind === 'workouts').map((r) => r.title))];
  const last = rows.find((r) => r.kind === 'workouts' && r.title === name);
  const body = f.Load === 'Bodyweight' || (!f.Load && f[kg] === '0');
  const weighted = body ? 'Bodyweight' : 'Weighted';
  return (
    <>
      <Selection
        label="Exercise"
        icon="barbell-outline"
        value={name}
        options={options}
        custom
        select={(v) => {
          rename(v);
          const exercise = rows.find((r) => r.kind === 'exercises' && r.title === v);
          patch({ 'Muscle group': exercise?.fields.Group ?? '' });
        }}
      />
      {last && (
        <Option
          icon="repeat-outline"
          label={'Last time · ' + details(last)}
          value="Use last"
          onPress={() => patch(setDefaults(rows, name))}
        />
      )}
      <View style={styles.wrap}>
        <Step label="Sets" value={f.Sets ?? '1'} max={100} set={(Sets) => patch({ Sets })} />
        <Step label="Reps per set" value={f.Reps ?? ''} max={500} set={(Reps) => patch({ Reps })} />
      </View>
      <Group title={/dumbbell/i.test(name) ? 'Weight per dumbbell' : 'Weight'}>
        <Choices items={['Weighted', 'Bodyweight']} value={weighted} select={(Load) => patch({ Load })} />
      </Group>
      {!body && (
        <Field label={kg} value={f[kg] ?? ''} keyboardType="decimal-pad" onChangeText={(v) => patch({ [kg]: v })} />
      )}
      <Extra icon="add" label="Rest, effort, pain or notes">
        {['Muscle group', 'Rest seconds', 'RPE', 'Pain', 'Notes'].map((k) => (
          <Field
            key={k}
            label={k === 'RPE' ? 'Effort (1 to 10)' : k === 'Pain' ? 'Pain (0 to 10)' : k}
            value={f[k] ?? ''}
            keyboardType={['Muscle group', 'Notes'].includes(k) ? 'default' : 'number-pad'}
            onChangeText={(v) => patch({ [k]: v })}
          />
        ))}
      </Extra>
    </>
  );
}

function Nutrition({
  name,
  fields,
  apply,
  close,
}: {
  name: string;
  fields: Fields;
  apply: (v: Fields) => void;
  close: () => void;
}) {
  const [f, set] = useState(fields);
  const [custom, toggle] = useState(!!f.Servings && !['0.5', '1', '2'].includes(f.Servings));
  const [error, fail] = useState('');
  const source = f.Values === 'Actual' ? 'Food label' : f.Values === 'Estimated' ? 'Estimate' : '';
  const portions = ['0.5 serving', '1 serving', '2 servings', 'Custom'];
  const current = f.Servings ?? '1';
  return (
    <Sheet
      title="Meal nutrition"
      close={close}
      footer={
        <Button
          label="Apply to meal"
          icon="checkmark"
          onPress={() => {
            if (!(Number(current) > 0 && +current <= 1000)) return fail('Enter the portion eaten.');
            if (
              [f.Calories, f['Protein (g)']].some(
                (v, i) => v && (!Number.isFinite(+v) || +v < 0 || +v > (i ? 1000 : 20000))
              )
            )
              return fail('Check the nutrition values.');
            apply({
              ...f,
              Servings: current,
              Values: f.Calories || f['Protein (g)'] ? f.Values || 'Unknown' : 'Unknown',
            });
            close();
          }}
        />
      }
    >
      {!!name && <Option icon="nutrition-outline" label={name} value="Edit" onPress={close} />}
      <Group title="How much did you eat?">
        <Choices
          items={portions}
          value={custom ? 'Custom' : (portions.find((p) => p.startsWith(current + ' ')) ?? '')}
          select={(v) => {
            toggle(v === 'Custom');
            if (v !== 'Custom') set({ ...f, Servings: v.split(' ')[0] });
          }}
        />
      </Group>
      {custom && (
        <Field
          label="Servings"
          keyboardType="decimal-pad"
          value={current}
          onChangeText={(Servings) => set({ ...f, Servings })}
        />
      )}
      <View style={styles.wrap}>
        {['Calories', 'Protein (g)'].map((k) => (
          <View key={k} style={{ flexBasis: 115, flexGrow: 1 }}>
            <Field
              label={k}
              value={f[k] ?? ''}
              keyboardType="decimal-pad"
              onChangeText={(v) => set({ ...f, [k]: v })}
            />
          </View>
        ))}
      </View>
      <Group title="Source">
        <Choices
          items={['Estimate', 'Food label']}
          value={source}
          select={(v) => set({ ...f, Values: v === source ? 'Unknown' : v === 'Estimate' ? 'Estimated' : 'Actual' })}
        />
      </Group>
      <Hint>Enter totals for the portion eaten. Unknown values stay blank and are excluded from averages.</Hint>
      {!!error && <Txt>{error}</Txt>}
    </Sheet>
  );
}

export function MealFields({ name, rename, f, patch, rows }: TrainingProps) {
  const { c } = useTheme();
  const [nutrition, open] = useState(false);
  const recent = [...new Set(rows.filter((r) => r.kind === 'meals').map((r) => r.title))].slice(0, 3);
  return (
    <>
      <Field label="Food or meal" maxLength={120} value={name} onChangeText={rename} />
      {!!recent.length && (
        <Group title="Recent meals">
          <Choices wrap items={recent} value={name} select={rename} />
        </Group>
      )}
      <Group
        title="Meal type"
        aside={
          <Txt variant="small" color={c.gold}>
            Optional
          </Txt>
        }
      >
        <Choices
          items={['Breakfast', 'Lunch', 'Dinner', 'Snack']}
          value={f.Meal}
          select={(v) => patch({ Meal: v === f.Meal ? '' : v })}
        />
      </Group>
      <Option
        icon="pie-chart-outline"
        color={c.amber}
        label="Calories and protein"
        value={[f.Calories && f.Calories + ' kcal', f['Protein (g)'] && f['Protein (g)'] + ' g']
          .filter(Boolean)
          .join(' · ')}
        onPress={() => open(true)}
      />
      {nutrition && <Nutrition name={name} fields={f} apply={patch} close={() => open(false)} />}
    </>
  );
}
