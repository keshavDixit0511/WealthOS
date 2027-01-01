import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Circle, G } from 'react-native-svg';
import { modules } from '../catalog';
import { addDays, labelDate, type RecordItem } from '../domain';
import { useData } from '../store';
import { Page } from '../history';
import { dateText, Hint, useToday } from '../daily/shared';
import {
  Card,
  Field,
  Icon,
  IconButton,
  Row,
  Screen,
  Sheet,
  Trend,
  Txt,
  fonts,
  styles,
  useTheme,
  type IconName,
} from '../ui';
import { Choices, Group } from './controls';
import { Entry, type Draft } from './entry';
import { Goals } from './goals';
import { byDate, details, kg, kinds, summary, type Kind } from './model';

const actions: [Kind, string, IconName][] = [
  ['workoutSessions', 'Workout', 'barbell-outline'],
  ['meals', 'Meal', 'nutrition-outline'],
  ['measurements', 'Weight', 'scale-outline'],
  ['recovery', 'Recovery', 'heart-outline'],
];
type ViewName = 'Fitness' | 'Fitness log' | 'Goals' | 'Exercise library' | 'Supplements';
type ListProps = { rows: RecordItem[]; open: (d: Draft) => void };
function Link({ label, press }: { label: string; press?: () => void }) {
  const { c } = useTheme();
  const content = (
    <Txt variant="small" style={{ fontFamily: fonts.bold }} color={c.gold}>
      {label}
    </Txt>
  );
  return press ? (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={10} onPress={press}>
      {content}
    </Pressable>
  ) : (
    content
  );
}

function Home({ rows, open, go }: { go: (v: ViewName) => void } & ListProps) {
  const today = useToday();
  const { c } = useTheme();
  const inks = [c.gold, c.amber, c.info, c.purple];
  const [more, show] = useState(false);
  const { width } = useWindowDimensions();
  const size = width < 365 ? 94 : 126;
  const { progress, trained, calories, protein } = summary(rows, today);
  const recent = actions.slice(0, 2).flatMap(([k]) => rows.find((r) => r.kind === k && r.day <= today) ?? []);
  const days = more
    ? Array.from({ length: 7 }, (_, i) => {
        const day = addDays(today, i - 6);
        const entries = rows.filter((r) => r.day === day);
        return { day, entries, minutes: summary(entries, day).trained };
      })
    : [];
  return (
    <>
      <Card>
        <View style={styles.between}>
          <Txt variant="label" color={c.sub}>
            LAST 7 DAYS
          </Txt>
          <Link label="Details" press={() => show(true)} />
        </View>
        <View style={[styles.between, { flexWrap: 'wrap' }]}>
          <View style={{ justifyContent: 'center', alignItems: 'center' }}>
            <Svg viewBox="0 0 128 128" width={size} height={size}>
              {progress.map((days, i) => {
                const radius = 57 - i * 14,
                  length = 2 * Math.PI * radius;
                const ring = { cx: 64, cy: 64, r: radius, fill: 'none', stroke: inks[i], strokeWidth: 9 };
                return (
                  <G key={i}>
                    <Circle {...ring} opacity={0.16} />
                    {days > 0 && (
                      <Circle
                        {...ring}
                        strokeLinecap="round"
                        strokeDasharray={[(days / 7) * length, length]}
                        rotation={-90}
                        origin="64,64"
                      />
                    )}
                  </G>
                );
              })}
            </Svg>{' '}
            <View style={{ position: 'absolute' }}>
              <Icon name="pulse-outline" color={c.gold} size={size / 5} />
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 135, gap: 7 }}>
            {['Workout days', 'Meal log days', 'Active days'].map((label, i) => (
              <View key={label} style={[styles.between, { gap: 5 }]}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: inks[i] }} />
                <Txt variant="small" style={{ flex: 1 }}>
                  {label}
                </Txt>
                <Txt variant="small" style={{ fontFamily: fonts.bold }}>
                  {progress[i]} / 7
                </Txt>
              </View>
            ))}
            <Txt style={{ fontFamily: fonts.heavy }}>{trained} min trained</Txt>
          </View>
        </View>
      </Card>
      <View style={[styles.between, { gap: 1 }]}>
        {actions.map(([kind, label, icon], i) => (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={() => open({ kind })}
            style={{ flex: 1, alignItems: 'center', gap: 6 }}
          >
            <View
              style={{
                height: 46,
                width: 46,
                borderRadius: 15,
                justifyContent: 'center',
                alignItems: 'center',
                backgroundColor: inks[i] + '1A',
              }}
            >
              <Icon name={icon} color={inks[i]} />
            </View>
            <Txt variant="small" style={{ fontFamily: fonts.bold, textAlign: 'center' }}>
              {label}
            </Txt>
          </Pressable>
        ))}
      </View>
      {!!recent.length && (
        <Group title="Log again">
          <Card style={{ gap: 0, paddingVertical: 3 }}>
            {recent.map((r) => (
              <Row
                key={r.id}
                icon={r.kind === 'meals' ? 'nutrition-outline' : 'footsteps-outline'}
                color={r.kind === 'meals' ? c.amber : c.gold}
                title={r.title}
                body={details(r)}
                end={<Link label="Repeat" />}
                hint="Review and repeat"
                onPress={() => open({ kind: r.kind as Kind, repeat: r })}
              />
            ))}
          </Card>
        </Group>
      )}
      <Group title="My records" aside={<Link label="Goals" press={() => go('Goals')} />}>
        <Card style={{ gap: 0, paddingVertical: 3 }}>
          <Row
            title="Fitness log"
            body="Sessions, meals and measurements"
            icon="time-outline"
            color={c.info}
            onPress={() => go('Fitness log')}
          />
          <Row title="Exercise library" icon="book-outline" onPress={() => go('Exercise library')} />
          <Row title="Supplements" icon="cube-outline" color={c.purple} onPress={() => go('Supplements')} />
        </Card>
      </Group>
      {more && (
        <Sheet title="Last 7 days" close={() => show(false)}>
          <Group title="Minutes trained">
            <Trend label="Minutes trained" values={days.map((d) => d.minutes)} />
          </Group>
          {days
            .slice()
            .reverse()
            .map(({ day, entries, minutes }) => (
              <View key={day} style={[styles.between, { flexWrap: 'wrap' }]}>
                <Txt variant="small">{dateText(day)}</Txt>
                <Txt variant="small">
                  {minutes} min · {entries.filter((r) => r.kind === 'meals').length} meals · {entries.length}{' '}
                  {entries.length === 1 ? 'entry' : 'entries'}
                </Txt>
              </View>
            ))}
          <Txt variant="heading">Average per meal</Txt>
          <Txt>
            {calories ?? '—'} kcal · {protein ?? '—'} g protein
          </Txt>
          <Hint>Only meals with a value count towards that average.</Hint>
          {(
            [
              ['measurements', kg, 'Body weight (kg)'],
              ['meals', 'Protein (g)', 'Protein per meal (g)'],
              ['workouts', kg, 'Exercise load (kg)'],
            ] as const
          ).map(([kind, key, label]) => {
            const values = rows
              .filter((r) => r.kind === kind && r.fields[key]?.trim() && r.day <= today)
              .slice(0, 30)
              .reverse()
              .map((r) => Number(r.fields[key]))
              .filter(Number.isFinite);
            return (
              values.length > 1 && (
                <Group key={kind} title={label}>
                  <Txt variant="small">
                    Last {values.length} values · {values[0]} to {values[values.length - 1]}
                  </Txt>
                  <Trend values={values} label={label} />
                </Group>
              )
            );
          })}
        </Sheet>
      )}
    </>
  );
}
function Library({ rows, open }: ListProps) {
  const { c } = useTheme();
  const [search, set] = useState('');
  const [filter, toggle] = useState(false);
  const [group, select] = useState('All');
  const list = rows.filter((r) => r.kind === 'exercises');
  const groups = [...new Set(list.map((r) => r.fields.Group).filter(Boolean))];
  const matches = (name: string, g: string) =>
    [name, g].join(' ').toLowerCase().includes(search.trim().toLowerCase()) && (group === 'All' || g === group);
  const names = new Set<string>();
  const recent = rows
    .filter(
      (r) =>
        r.kind === 'workouts' && matches(r.title, r.fields['Muscle group']) && !names.has(r.title) && names.add(r.title)
    )
    .slice(0, 3);
  const others = list.filter((r) => matches(r.title, r.fields.Group));
  return (
    <>
      <Field label="Find an exercise or muscle group" value={search} onChangeText={set} />
      {!!recent.length && (
        <Group title="Recently used">
          <Card>
            {recent.map((r) => (
              <Row
                key={r.id}
                icon="barbell-outline"
                title={r.title}
                body={[r.fields['Muscle group'], details(r)].filter(Boolean).join(' · ')}
                end={<Link label="Log sets" />}
                onPress={() => open({ kind: 'workouts', exercise: r.title })}
              />
            ))}
          </Card>
        </Group>
      )}
      <Card>
        <Row
          title="New exercise"
          body="A name is enough to save it."
          icon="add"
          onPress={() => open({ kind: 'exercises' })}
        />
      </Card>
      <Group
        title="Other exercises"
        aside={
          !!groups.length && (
            <Link
              label={filter ? 'Clear' : 'Filter'}
              press={() => {
                select('All');
                toggle(!filter);
              }}
            />
          )
        }
      >
        {filter && <Choices items={['All', ...groups]} value={group} select={select} wrap />}
        {!!others.length && (
          <Card>
            <Page
              key={group + search}
              rows={others}
              render={(r) => (
                <Row
                  key={r.id}
                  title={r.title}
                  body={details(r)}
                  color={c.info}
                  icon="fitness-outline"
                  onPress={() => open({ kind: 'exercises', existing: r })}
                  endAction={<Link label="Log sets" press={() => open({ kind: 'workouts', exercise: r.title })} />}
                />
              )}
            />
          </Card>
        )}
      </Group>
    </>
  );
}

function Log({ rows, open }: ListProps) {
  const today = useToday();
  const { c } = useTheme();
  const [filter, set] = useState('All');
  const [more, choose] = useState('All records');
  const [query, search] = useState('');
  const filters: Record<string, string[]> = {
    Workouts: ['workoutSessions', 'workouts'],
    Meals: ['meals'],
    Body: ['measurements'],
    Recovery: ['recovery'],
    Sets: ['workouts'],
    Exercises: ['exercises'],
    Supplements: ['supplements'],
  };
  const terms = filter === 'More' ? query.trim().toLowerCase() : '';
  const kinds = filters[filter === 'More' ? more : filter];
  const list = rows.filter(
    (r) =>
      (!kinds || kinds.includes(r.kind)) &&
      (!terms || [r.title, r.day, ...Object.values(r.fields)].join(' ').toLowerCase().includes(terms))
  );
  const groups = new Map<string, RecordItem[]>();
  for (const r of list) {
    if (!groups.has(r.day)) groups.set(r.day, []);
    groups.get(r.day)!.push(r);
  }
  return (
    <>
      <Choices items={['All', 'Workouts', 'Meals', 'Body', 'More']} value={filter} select={set} />
      {filter === 'More' && (
        <>
          <Field label="Search records" value={query} onChangeText={search} />
          <Choices
            wrap
            items={['All records', 'Recovery', 'Sets', 'Exercises', 'Supplements']}
            value={more}
            select={choose}
          />
        </>
      )}
      {!list.length && <Hint>{terms ? 'No matching entries.' : 'Use + to add your first entry here.'}</Hint>}
      <Page
        key={filter + more + terms}
        rows={[...groups]}
        render={([day, items]) => (
          <Group
            key={day}
            title={day === today ? 'Today' : day === addDays(today, -1) ? 'Yesterday' : dateText(day)}
            aside={
              day >= addDays(today, -1) &&
              day <= today && <Link label={labelDate(day, { day: 'numeric', month: 'short' })} />
            }
          >
            <Card style={{ gap: 0, paddingVertical: 3 }}>
              {items.map((r) => {
                const i = actions.findIndex(([kind]) => r.kind === kind);
                return (
                  <Row
                    key={r.id}
                    title={r.title}
                    body={r.kind === 'recovery' && r.title === details(r) ? 'Recovery' : details(r)}
                    icon={actions[i]?.[2] ?? (modules[r.kind as Kind].icon as IconName)}
                    color={[c.gold, c.amber, c.info, c.purple][i]}
                    end={<Link label="Edit" />}
                    onPress={() => open({ kind: r.kind as Kind, existing: r })}
                  />
                );
              })}
            </Card>
          </Group>
        )}
      />
    </>
  );
}

export function Fitness({ picker }: { picker: ReactNode }) {
  const { active, records } = useData('active', 'records');
  const rows = useMemo(
    () => records.filter((r) => r.programme === active && kinds.some((k) => k === r.kind)).sort(byDate),
    [records, active]
  );
  const [view, go] = useState<ViewName>('Fitness');
  const [draft, open] = useState<Draft>();
  const [adding, add] = useState(false);
  const home = view === 'Fitness';
  useFocusEffect(
    useCallback(() => {
      if (home) return;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        go('Fitness');
        return true;
      });
      return () => back.remove();
    }, [home])
  );
  const create = () =>
    view === 'Exercise library'
      ? open({ kind: 'exercises' })
      : view === 'Supplements'
        ? open({ kind: 'supplements' })
        : add(true);
  const stock = rows.filter((r) => r.kind === 'supplements');
  return (
    <Screen key={view} title={home ? 'Fitness' : ''} action={picker}>
      {home ? (
        <Home {...{ go, rows, open }} />
      ) : (
        <View style={styles.between}>
          <IconButton name="chevron-back" label="Back to Fitness" onPress={() => go('Fitness')} />
          <Txt variant="heading" style={{ flex: 1 }}>
            {view}
          </Txt>
          <IconButton name="add" label="Add entry" onPress={create} />
        </View>
      )}
      {view === 'Exercise library' && <Library {...{ rows, open }} />}
      {view === 'Goals' && <Goals rows={rows} create={adding} close={() => add(false)} />}
      {view === 'Supplements' &&
        (stock.length ? (
          <Card>
            <Page
              rows={stock}
              render={(r) => (
                <Row
                  key={r.id}
                  title={r.title}
                  icon="cube-outline"
                  body={details(r)}
                  onPress={() => open({ kind: 'supplements', existing: r })}
                />
              )}
            />
          </Card>
        ) : (
          <Hint>Use + to add a supplement. A name is enough.</Hint>
        ))}
      {view === 'Fitness log' && (
        <>
          <Log {...{ rows, open }} />
          {adding && (
            <Sheet title="Add entry" close={() => add(false)}>
              {kinds.map((kind) => (
                <Row
                  key={kind}
                  icon={modules[kind].icon as IconName}
                  title={modules[kind].name}
                  onPress={() => {
                    add(false);
                    open({ kind, body: kind === 'measurements' });
                  }}
                />
              ))}
            </Sheet>
          )}
        </>
      )}
      {draft && <Entry {...draft} rows={rows} close={() => open(undefined)} />}
    </Screen>
  );
}
