import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useActions } from '../actions';
import { modules, studyKinds, type ModuleKey } from '../catalog';
import { addDays, labelDate, type Pillar } from '../domain';
import { useDialog } from '../forms';
import { Page } from '../history';
import { useData } from '../store';
import { Card, Hero, Icon, Row, Txt, styles, useTheme, type IconName } from '../ui';
import { useToday, dateText } from './shared';

const quick: Record<Exclude<Pillar, 'finance'>, [string, ModuleKey][]> = {
  career: [
    ['Study', 'study'],
    ['Course', 'courses'],
    ['Project', 'projects'],
  ],
  fitness: [
    ['Workout', 'workoutSessions'],
    ['Meal', 'meals'],
    ['Weight', 'measurements'],
  ],
  business: [
    ['Lead', 'leads'],
    ['Payment', 'businessMoney'],
    ['Work time', 'businessSessions'],
  ],
  discipline: [
    ['Focus', 'focus'],
    ['Sleep', 'sleep'],
    ['Journal', 'journal'],
  ],
};
export function PillarHome({ pillar, open }: { pillar: Exclude<Pillar, 'finance'>; open: (kind: ModuleKey) => void }) {
  const { active, records, prefs } = useData('active', 'records', 'prefs');
  const today = useToday(),
    { c } = useTheme(),
    { show, close } = useDialog(),
    actions = useActions(),
    router = useRouter();
  const privacy = prefs?.privacy && pillar === 'business';
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const rows = records.filter(
    (r) =>
      r.programme === active &&
      r.day >= dates[0] &&
      r.day <= today &&
      !studyKinds.includes(r.kind) &&
      modules[r.kind as ModuleKey]?.pillar === pillar
  );
  const counts = dates.map((d) => rows.filter((r) => r.day === d).length);
  const max = Math.max(1, ...counts);
  const activeDays = counts.filter(Boolean).length;
  function detail(d: string) {
    const subset = rows.filter((r) => r.day === d);
    show(
      dateText(d),
      subset.length ? (
        <Page
          rows={subset}
          render={(r) => (
            <Row
              key={r.id}
              title={privacy ? 'Private record' : r.title}
              body={modules[r.kind as ModuleKey].name}
              onPress={
                privacy
                  ? undefined
                  : () => {
                      close();
                      open(r.kind as ModuleKey);
                    }
              }
            />
          )}
        />
      ) : (
        <Txt>No entries this day.</Txt>
      )
    );
  }
  return (
    <>
      <Hero>
        <Txt variant="label" color={c.gold}>
          LAST 7 DAYS
        </Txt>
        <Txt variant="metric">
          {activeDays} active {activeDays === 1 ? 'day' : 'days'}
        </Txt>
        <View style={{ flexDirection: 'row' }}>
          {dates.map((day, i) => (
            <Pressable
              key={day}
              accessibilityRole="button"
              accessibilityLabel={dateText(day) + ' · ' + counts[i] + ' records'}
              style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, minHeight: 64 }}
              onPress={() => detail(day)}
            >
              <View
                style={{
                  width: '65%',
                  borderRadius: 6,
                  backgroundColor: counts[i] ? c.gold : c.line,
                  height: 5 + (32 * counts[i]) / max,
                }}
              />
              <Txt variant="small" color={c.sub}>
                {labelDate(day, { weekday: 'short' })}
              </Txt>
            </Pressable>
          ))}
        </View>
      </Hero>
      <Card style={{ ...styles.between, gap: 3 }}>
        {quick[pillar].map(([label, key]) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              minHeight: 52,
              gap: 6,
              opacity: pressed ? 0.6 : 1,
            })}
            onPress={() => (key === 'study' ? router.navigate('/study') : actions.record(key))}
          >
            <Icon name={modules[key].icon as IconName} color={c.gold} size={24} />
            <Txt variant="small" style={{ textAlign: 'center' }}>
              {label}
            </Txt>
          </Pressable>
        ))}
      </Card>
    </>
  );
}
