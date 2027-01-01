import { ActionLine } from './today';
import { done, entries } from './plans';
import { Landscape, Panel } from './visuals';
import { progressFor } from '../productivity';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useActions } from '../actions';
import { modules, studyKinds, type ModuleKey } from '../catalog';
import { addDays, amountMinor, formatMoney, labelDate, type Pillar } from '../domain';
import { useDialog } from '../forms';
import { Page } from '../history';
import { useData } from '../store';
import { Card, Progress, Section, Trend, Icon, Row, Txt, styles, useTheme, type IconName } from '../ui';
import { useToday, dateText } from './shared';

const quick: Record<Exclude<Pillar, 'finance' | 'fitness'>, [string, ModuleKey][]> = {
  career: [
    ['Study', 'study'],
    ['Coding', 'dsa'],
    ['Apply', 'applications'],
    ['Project', 'projects'],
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
export function PillarHome({
  pillar,
  open,
}: {
  pillar: Exclude<Pillar, 'finance' | 'fitness'>;
  open: (kind: ModuleKey) => void;
}) {
  const data = useData('active', 'records', 'prefs', 'currency', 'daily', 'goals', 'tasks', 'taskLogs');
  const { active, records, prefs, currency } = data;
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
  const inks = [c.gold, c.amber, c.info, c.purple];
  const recent = [...rows].sort((a, b) => b.day.localeCompare(a.day));
  function overview() {
    if (pillar === 'business') {
      if (privacy)
        return (
          <Card>
            <Txt>Financial amounts are hidden.</Txt>
          </Card>
        );
      const net = dates.map((day) =>
        rows.reduce((sum, r) => {
          if (r.kind !== 'businessMoney' || r.day !== day) return sum;
          const amount = amountMinor(r.fields.Amount?.trim() || '0', currency);
          return (
            sum +
            (r.fields.Type === 'Expense'
              ? -amount
              : r.fields.Type === 'Revenue' && r.fields.Verification === 'Verified'
                ? amount
                : 0)
          );
        }, 0)
      );
      return (
        <Panel>
          <Txt variant="label" color="#CEF5EB">
            NET INCOME · LAST 7 DAYS
          </Txt>
          <Txt variant="title" color="white">
            {formatMoney(
              net.reduce((a, b) => a + b, 0),
              currency
            )}
          </Txt>
          <Trend values={net} color="#BAF8DD" label="Daily verified revenue less expenses" />
          <View style={styles.between}>
            <Txt variant="small" color="white">
              {labelDate(dates[0])}
            </Txt>
            <Txt variant="small" color="white">
              Today
            </Txt>
          </View>
        </Panel>
      );
    }
    if (pillar === 'career') {
      const goal = data.goals.find(
        (g) => g.programme === active && g.pillar === 'career' && progressFor(data, g) < g.target
      );
      const visible = goal && !(prefs?.privacy && goal.unit === 'money');
      const progress = visible ? progressFor(data, goal) / goal.target : 0;
      return (
        <Panel background="#24496A">
          <Txt variant="label" color="#D2ECFF">
            {visible ? 'CURRENT GOAL' : 'LAST 7 DAYS'}
          </Txt>
          <Txt variant="heading" color="white">
            {visible ? goal.title : activeDays + ' active ' + (activeDays === 1 ? 'day' : 'days')}
          </Txt>
          <Progress value={visible ? progress : activeDays / 7} track="#ffffff33" color="#8BEAD2" />
          {visible && (
            <Txt color="white" variant="small">
              {Math.round(progress * 100)}% · Due {dateText(goal.date)}
            </Txt>
          )}
        </Panel>
      );
    }
    const habits = entries(data.daily?.plans ?? [], today).filter((r) => r.a.logs[today] !== -1);
    const count = habits.filter((r) => done(r.a, today)).length;
    return (
      <>
        <Landscape
          label="TODAY"
          title={habits.length ? count + ' of ' + habits.length + ' done' : 'Build a routine'}
          progress={habits.length ? count / habits.length : undefined}
        />
        {habits.length ? (
          <Card>
            <Section title="Daily habits" />
            {habits.map((row) => (
              <ActionLine key={row.a.id} row={row} history={false} />
            ))}
          </Card>
        ) : (
          <Row title="Make a plan" icon="layers-outline" onPress={() => router.navigate('/plans')} />
        )}
      </>
    );
  }
  const latest = pillar === 'career' ? recent.slice(0, 3) : [];
  return (
    <>
      {overview()}
      <View style={{ ...styles.between, gap: 3 }}>
        {quick[pillar].map(([label, key], i) => (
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
            <View style={{ padding: 10, borderRadius: 14, backgroundColor: inks[i] + '1A' }}>
              <Icon name={modules[key].icon as IconName} color={inks[i]} size={21} />
            </View>
            <Txt variant="small" style={{ textAlign: 'center' }}>
              {label}
            </Txt>
          </Pressable>
        ))}
      </View>
      {!!latest.length && (
        <Card>
          <Section title="Recent milestones" />
          {latest.map((r) => (
            <Row
              key={r.id}
              title={r.title}
              icon={modules[r.kind as ModuleKey].icon as IconName}
              body={dateText(r.day) + ' · ' + modules[r.kind as ModuleKey].name}
              onPress={() => open(r.kind as ModuleKey)}
            />
          ))}
        </Card>
      )}
      <Card>
        <View style={styles.between}>
          <Txt variant="label" color={c.sub}>
            LAST 7 DAYS
          </Txt>
          <Txt>
            {activeDays} active {activeDays === 1 ? 'day' : 'days'}
          </Txt>
        </View>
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
      </Card>
    </>
  );
}
