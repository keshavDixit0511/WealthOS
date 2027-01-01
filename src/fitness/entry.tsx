import { useState } from 'react';
import { Platform, View } from 'react-native';
import { recordSchema, uid, type RecordItem } from '../domain';
import { useData, useStore } from '../store';
import { usePlannerFeedback } from '../planner';
import { dateText, Hint, useSubmit, useToday } from '../daily/shared';
import { Button, Field, Row, Sheet, Txt, styles, useTheme } from '../ui';
import { AttachmentEditor } from '../attachment-editor';
import { Choices, DateButton, Extra, Group, Option, Pain, Step, WeightPad } from './controls';
import {
  bodyKeys,
  setDefaults,
  count,
  details,
  kg,
  replaceEntries,
  validateEntry,
  type Fields,
  type Kind,
} from './model';
import { MealFields, SetFields } from './training';

const activities = ['Walk', 'Run', 'Cycle', 'Strength', 'Yoga', 'Custom'];
const durations = ['15', '30', '45', '60'];
const areas = ['Knee', 'Back', 'Shoulder', 'Hip', 'Other'];
const labels = {
  workoutSessions: 'workout',
  workouts: 'sets',
  measurements: 'weight',
  meals: 'meal',
  recovery: 'recovery',
  exercises: 'exercise',
  supplements: 'supplement',
};
export type Draft = { kind: Kind; existing?: RecordItem; repeat?: RecordItem; exercise?: string; body?: boolean };
type Props = Draft & { close: () => void; rows: RecordItem[]; stage?: (row: RecordItem) => void };

export function Entry({ kind, existing, repeat, exercise, body, close, rows, stage }: Props) {
  const { active, currency } = useData('active', 'currency');
  const save = useStore((s) => s.save);
  const { submit, error } = useSubmit();
  const { announce } = usePlannerFeedback();
  const { c } = useTheme();
  const today = useToday();
  const [day, setDay] = useState(existing?.day ?? today);
  const [name, rename] = useState(existing?.title ?? repeat?.title ?? exercise ?? '');
  const [f, set] = useState<Fields>(
    () => existing?.fields ?? repeat?.fields ?? (exercise ? setDefaults(rows, exercise) : {})
  );
  const patch = (values: Fields) => set((prev) => ({ ...prev, ...values }));
  const [custom, showCustom] = useState(!!name && (name === 'Custom' || !activities.includes(name)));
  const [manual, type] = useState(!!f.Minutes && !durations.includes(f.Minutes));
  const [other, showOther] = useState(!!f.Area && (f.Area === 'Other' || !areas.includes(f.Area)));
  const [both, keep] = useState(false);
  const [selected, choose] = useState(() => bodyKeys.filter((k) => f[k + ' (cm)']));
  const [measures, showMeasures] = useState(!!body || !!selected.length);
  const [adding, add] = useState(false);
  const [drafts, update] = useState<RecordItem[]>(() =>
    repeat && kind === 'workoutSessions'
      ? rows
          .filter((r) => r.kind === 'workouts' && r.parent === repeat.id)
          .map((r) =>
            recordSchema.parse({
              programme: active,
              id: uid(),
              kind: r.kind,
              day,
              title: r.title,
              fields: r.fields,
              updated: new Date().toISOString(),
            })
          )
      : []
  );
  const [confirm, ask] = useState(false);
  const [editName, edit] = useState(!existing);
  const linked =
    existing && kind === 'workoutSessions' ? rows.filter((r) => r.kind === 'workouts' && r.parent === existing.id) : [];
  const weights =
    kind === 'measurements'
      ? rows.filter((r) => r.kind === 'measurements' && r.fields[kg] && r.id !== existing?.id && r.day <= day)
      : [];
  const duplicate = !existing && f[kg] ? weights.find((r) => r.day === day) : undefined;
  const original = existing ?? (both ? undefined : duplicate);
  const item =
    kind === 'measurements' && measures ? 'measurements' : kind === 'supplements' && existing ? 'stock' : labels[kind];
  const title =
    item === 'measurements'
      ? 'Body measurements'
      : item === 'stock'
        ? 'Update stock'
        : (existing ? 'Edit ' : ['exercises', 'supplements'].includes(kind) ? 'New ' : 'Log ') + item;
  const saveLabel =
    duplicate && !both
      ? day === today
        ? 'Update today’s weight'
        : 'Update weight'
      : kind === 'workoutSessions' && !custom && name && f.Minutes
        ? 'Save ' + name.toLowerCase() + ' · ' + f.Minutes + ' min'
        : kind === 'workouts' && +f.Sets > 1
          ? 'Save ' + f.Sets + ' sets'
          : 'Save ' + item;

  function commit(remove = false) {
    void submit(async () => {
      const before = original ? [original, ...linked] : [];
      const after: RecordItem[] = [];
      let message = 'Entry deleted';
      if (!remove) {
        const fields = { ...original?.fields, ...f };
        if (kind === 'measurements')
          for (const key of bodyKeys)
            if (!selected.includes(key) && f[key + ' (cm)'] !== undefined) delete fields[key + ' (cm)'];
        let title = name.trim();
        if (kind === 'workouts') {
          fields.Sets ??= '1';
          fields.Load ||= fields[kg] === '0' ? 'Bodyweight' : 'Weighted';
          if (fields.Load === 'Bodyweight') fields[kg] = '0';
        }
        if (kind === 'measurements') title = original?.title || (fields[kg] ? 'Weight' : 'Body measurements');
        if (kind === 'recovery') {
          if (fields.Pain === '0') fields.Area = '';
          if (fields.Area?.length > 108) throw Error('Use a shorter name for the area.');
          title = fields.Pain === '0' ? 'Recovery' : fields.Area + ' · ' + fields.Pain + '/10';
        }
        validateEntry(kind, title, fields, currency);
        const updated = new Date().toISOString();
        const row = recordSchema.parse({
          ...original,
          id: original?.id ?? uid(),
          programme: active,
          kind,
          day,
          title,
          fields,
          updated,
        });
        if (stage) return stage(row);
        after.push(row, ...[...linked, ...drafts].map((r) => recordSchema.parse({ ...r, day, parent: row.id })));
        message = title + (original ? ' updated' : ' saved') + (kind === 'workoutSessions' ? ' · ' + details(row) : '');
      }
      await save((s) => replaceEntries(s, before, after));
      announce({ title: message, undo: () => save((s) => replaceEntries(s, after, before)) });
    }, close);
  }
  const field = (k: string, numeric = false, label = k) => (
    <Field
      key={k}
      label={label}
      value={f[k] ?? ''}
      keyboardType={numeric ? 'decimal-pad' : 'default'}
      onChangeText={(v) => patch({ [k]: v })}
    />
  );
  const titleField = (label: string) => <Field label={label} value={name} onChangeText={rename} maxLength={120} />;
  const note = (
    <Extra icon="create-outline" label="Add a note" color={c.info} initial={!!f.Notes}>
      {field('Notes')}
    </Extra>
  );
  const extraCost = (
    <>
      {field('Cost', true, 'Cost (' + currency + ')')}
      {field('Notes')}
    </>
  );
  return (
    <Sheet
      title={title}
      close={close}
      footer={
        <>
          {error}
          <Button label={saveLabel} icon="checkmark" onPress={() => commit()} />
        </>
      }
    >
      {!stage &&
        (existing?.plan || (existing?.parent && kind === 'workouts') ? (
          <Hint>{dateText(day)} · Linked activity</Hint>
        ) : (
          !['exercises', 'supplements'].includes(kind) && (
            <DateButton
              value={day}
              set={(v) => {
                setDay(v);
                keep(false);
              }}
            />
          )
        ))}
      {kind === 'workoutSessions' && (
        <>
          <Group title="Activity">
            <Choices
              items={activities}
              icons={[
                'footsteps-outline',
                'pulse-outline',
                'bicycle-outline',
                'barbell-outline',
                'body-outline',
                'add',
              ]}
              value={custom ? 'Custom' : name}
              select={(v) => {
                showCustom(v === 'Custom');
                rename(v === 'Custom' ? (custom ? name : '') : v);
              }}
            />
          </Group>
          {custom && titleField('Workout')}
          <Group title="Duration">
            <Choices
              items={durations.map((n) => n + ' min')}
              value={manual ? '' : f.Minutes + ' min'}
              select={(v) => {
                patch({ Minutes: v.split(' ')[0] });
                type(false);
              }}
            />
            <Option icon="time-outline" label="Custom duration" onPress={() => type(true)} />
            {manual && field('Minutes', true)}
          </Group>
          {note}
          {[...linked, ...drafts].map((r) => (
            <Row
              key={r.id}
              title={r.title}
              body={details(r)}
              end={
                drafts.includes(r) ? (
                  <Button label="Remove" mode="text" onPress={() => update(drafts.filter((x) => x !== r))} />
                ) : undefined
              }
            />
          ))}
          <Option icon="barbell-outline" label="Add exercise sets" onPress={() => add(true)} />
          {adding && (
            <Entry kind="workouts" rows={rows} stage={(r) => update([...drafts, r])} close={() => add(false)} />
          )}
        </>
      )}
      {kind === 'workouts' && <SetFields {...{ name, rename, f, patch, rows }} />}
      {kind === 'meals' && (
        <>
          <MealFields {...{ name, rename, f, patch, rows }} />
          <Extra icon="create-outline" label="Cost or notes" color={c.info}>
            {extraCost}
          </Extra>
        </>
      )}
      {kind === 'measurements' && (
        <>
          {measures ? (
            <>
              <Option
                icon="scale-outline"
                label="Weight"
                value={f[kg] ? f[kg] + ' kg · Edit' : 'Add weight'}
                onPress={() => showMeasures(false)}
              />
              <Group title="Add a measurement">
                <Choices
                  items={bodyKeys}
                  value={selected}
                  wrap
                  select={(v) => {
                    if (!selected.includes(v)) return choose([...selected, v]);
                    choose(selected.filter((k) => k !== v));
                  }}
                />
              </Group>
              {selected.map((v) => field(v + ' (cm)', true))}
              {Platform.OS !== 'web' && (
                <Extra icon="camera-outline" label="Add a private photo" color={c.info}>
                  <AttachmentEditor
                    name={f['Local photo'] ?? ''}
                    photoOnly
                    update={async (n) => patch({ 'Local photo': n })}
                  />
                </Extra>
              )}
              {note}
            </>
          ) : (
            <>
              <WeightPad
                value={f[kg] ?? ''}
                change={(v) => patch({ [kg]: v })}
                last={
                  weights[0]
                    ? 'Earlier entry · ' + weights[0].fields[kg] + ' kg on ' + dateText(weights[0].day)
                    : undefined
                }
              />
              <Option
                icon="resize-outline"
                label="Other measurements"
                color={c.info}
                value={selected.join(', ')}
                onPress={() => showMeasures(true)}
              />
            </>
          )}
          {duplicate && (
            <View style={[styles.between, { backgroundColor: c.tint, paddingHorizontal: 10, borderRadius: 14 }]}>
              <Txt variant="small" style={{ flex: 1 }}>
                Already logged {day === today ? 'today' : 'that day'} · {duplicate.fields[kg]} kg
              </Txt>
              <Button mode="text" label={both ? 'Update instead' : 'Save both'} onPress={() => keep(!both)} />
            </View>
          )}
        </>
      )}
      {kind === 'recovery' && (
        <>
          <Group title="Any pain today?">
            <Choices
              items={['No pain', 'Some pain']}
              value={f.Pain === '0' ? 'No pain' : +f.Pain ? 'Some pain' : ''}
              select={(v) => patch({ Pain: v === 'No pain' ? '0' : +f.Pain ? f.Pain : '3' })}
            />
          </Group>
          {+f.Pain > 0 && (
            <>
              <Group title="Where?">
                <Choices
                  items={areas}
                  value={other ? 'Other' : f.Area}
                  select={(v) => {
                    showOther(v === 'Other');
                    patch({ Area: v === 'Other' ? '' : v });
                  }}
                />
              </Group>
              {other && field('Area')}
              <Pain value={+f.Pain} set={(v) => patch({ Pain: String(v) })} />
            </>
          )}
          <Extra icon="pulse-outline" label="Activity or changes" color={c.purple}>
            {field('Activity')}
            {field('Modification')}
          </Extra>
          <Extra icon="create-outline" label="Recovery notes" color={c.info}>
            {field('Recovery notes')}
          </Extra>
        </>
      )}
      {kind === 'exercises' && (
        <>
          {titleField('Exercise name')}
          <Extra label="Muscle group and suitability" icon="body-outline">
            {field('Group', false, 'Muscle group')}
            <Choices
              items={['Provisional', 'Reviewed']}
              value={f.Suitability}
              select={(v) => patch({ Suitability: v === f.Suitability ? '' : v })}
            />
          </Extra>
          <Extra label="Instructions and modifications" icon="create-outline">
            {field('Instructions')}
            {field('Modifications')}
          </Extra>
        </>
      )}
      {kind === 'supplements' && (
        <>
          {editName ? (
            <>
              {titleField('Supplement name')}
              {field('Unit', false, 'Unit (optional)')}
            </>
          ) : (
            <Option label={name} icon="cube-outline" color={c.purple} value="Edit item" onPress={() => edit(true)} />
          )}
          <Step label="Remaining" value={f[count] ?? ''} set={(v) => patch({ [count]: v })} min={0} unit={f.Unit} />
          {!!existing?.fields[count] && (
            <Hint>
              Previously {existing.fields[count]} {existing.fields.Unit} · Tap the number to type.
            </Hint>
          )}
          <DateButton
            label="Expiry date"
            optional
            value={f.Expiry ?? ''}
            display={f.Expiry ? '' : 'Optional'}
            set={(Expiry) => patch({ Expiry })}
          />
          <Extra icon="pricetag-outline" label="Brand and serving size">
            {field('Brand')}
            {field('Serving size')}
          </Extra>
          <Extra icon="add" label="More details">
            {field('Daily intake')}
            <DateButton
              label="Replacement date"
              optional
              value={f['Replacement date'] ?? ''}
              display={f['Replacement date'] ? '' : 'Optional'}
              set={(v) => patch({ 'Replacement date': v })}
            />
            {extraCost}
          </Extra>
        </>
      )}
      {existing &&
        (confirm ? (
          <>
            <Txt>Delete this entry{linked.length ? ' and its linked sets' : ''}?</Txt>
            <Button mode="danger" label="Confirm delete" onPress={() => commit(true)} />
            <Button mode="text" label="Cancel" onPress={() => ask(false)} />
          </>
        ) : (
          <Button mode="text" label="Delete entry" onPress={() => ask(true)} />
        ))}
    </Sheet>
  );
}
