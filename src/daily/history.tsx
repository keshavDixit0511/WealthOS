import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { addDays, labelDate, planOccurrences, taskStatus, validDay } from '../domain';
import { useDialog } from '../forms';
import { PickerField } from '../pickers';
import { useStore } from '../store';
import { Button, Card, IconButton, Row, Screen, Section, Txt, styles, useTheme } from '../ui';
import { Bell } from './more';
import { asOf, done, due, week, weekStats, weekStart } from './plans';
import { Choice, dateText, Hint, Switcher, useToday } from './shared';
import { Timeline } from './timeline';
import { DailyList } from './today';

function Jump({ day, pick }: { day: string; pick: (v: string) => void }) {
  const [date, set] = useState(day);
  const { close } = useDialog();
  return (
    <>
      <PickerField label="Date" kind="date" value={date} onChangeText={set} />
      <Button
        label="Show day"
        disabled={!validDay(date)}
        onPress={() => {
          pick(date);
          close();
        }}
      />
    </>
  );
}

export function History() {
  const { day, visit, calendar } = useLocalSearchParams<{ day?: string; visit?: string; calendar?: string }>();
  return <Report calendar={!!calendar} key={visit} initial={day && validDay(day) ? day : undefined} />;
}
function Report({ initial, calendar }: { initial?: string; calendar: boolean }) {
  const today = useToday();
  const [day, set] = useState(initial ?? today);
  const [tab, select] = useState<'Day' | 'Week' | 'Month' | 'Calendar'>(
    calendar ? 'Calendar' : initial ? 'Day' : 'Week'
  );
  const [edit, toggle] = useState(false);
  const [selected, choose] = useState('');
  const { c } = useTheme();
  const { show, close } = useDialog();
  const s = useStore((x) => x.data);
  const actions = (s.daily?.plans ?? []).flatMap((p) => p.actions.map((a) => ({ p, a })));
  const active =
    actions.find((x) => x.a.id === selected) ??
    actions.find((x) => !x.a.until && x.p.start <= day && (!x.p.end || x.p.end >= day)) ??
    actions[0];
  const month = tab === 'Month';
  const first = day.slice(0, 7) + '-01';
  const next = addDays(first, 32).slice(0, 7) + '-01';
  const dates = month ? Array.from({ length: +addDays(next, -1).slice(-2) }, (_, i) => addDays(first, i)) : week(day);
  const label =
    tab === 'Day'
      ? dateText(day)
      : month
        ? labelDate(day, { month: 'long', year: 'numeric' })
        : labelDate(dates[0]) + ' – ' + dateText(dates[6]);
  const offset = (n: number) =>
    set(month ? (n === 1 ? next : addDays(first, -1)) : addDays(day, n * (tab === 'Week' ? 7 : 1)));
  function pick(d: string) {
    set(d);
    select('Day');
  }

  const taskRows = dates.flatMap((d) => planOccurrences(s, d));
  const completed = taskRows.filter((x) => taskStatus(s, x.task, x.original) === 'Completed').length;
  const report = () => {
    if (!active) return null;
    const { p, a } = active;
    const stats = weekStats(p, a, day);
    const previous = weekStats(p, a, addDays(day, -7));
    const planned = dates.filter((d) => due(p, a, d) && a.logs[d] !== -1);
    const count = planned.filter((d) => done(asOf(a, d), d)).length;
    const previousStart = month ? addDays(first, -1).slice(0, 7) + '-01' : addDays(dates[0], -7);
    const comparable = dates.filter((d, i) => d <= today && addDays(previousStart, i) < dates[0]);
    const daysLogged = (ds: string[]) => ds.filter((d) => done(asOf(a, d), d)).length;
    let streak = 0;
    if (s.prefs?.streaks) {
      let d = done(asOf(a, today), today) ? today : addDays(today, -1);
      while (done(asOf(a, d), d)) {
        streak++;
        d = addDays(d, -1);
      }
    }
    const upcoming = planned.filter((d) => d > today);
    const noTarget = a.mode === 'Count' && !a.target;
    const same =
      !month &&
      stats.goal > 0 &&
      previous.count === stats.count &&
      stats.count > 0 &&
      previous.goal === stats.goal &&
      dates[0] <= today;
    return (
      <>
        <Choice
          title={asOf(a, day).title}
          value={p.title}
          open={() =>
            show(
              'Choose an action',
              <>
                {actions.map((x) => (
                  <Row
                    key={x.a.id}
                    title={x.a.title}
                    body={x.p.title}
                    onPress={() => {
                      choose(x.a.id);
                      close();
                    }}
                  />
                ))}
              </>
            )
          }
        />
        <Section
          title={
            month || noTarget
              ? count + (count === 1 ? ' day' : ' days') + ' logged'
              : stats.count + ' of ' + stats.goal + (stats.goal === 1 ? ' day' : ' days')
          }
        />
        {!a.weekly && month && (
          <Txt variant="small">
            {planned.length} planned{p.end ? ' · Ends ' + dateText(p.end) : ''}
          </Txt>
        )}
        {!!upcoming.length && !month && (
          <Txt variant="small">
            {a.weekly ? 'Flexible days available' : 'Next planned · ' + labelDate(upcoming[0], { weekday: 'long' })}
          </Txt>
        )}
        {comparable.length > 0 && (
          <Txt variant="small">
            First {comparable.length} {comparable.length === 1 ? 'day' : 'days'} · {daysLogged(comparable)} completed vs{' '}
            {daysLogged(comparable.map((_, i) => addDays(previousStart, i)))} last {month ? 'month' : 'week'}
          </Txt>
        )}
        {s.prefs?.streaks && (
          <Txt variant="small">
            Current streak · {streak} consecutive {streak === 1 ? 'day' : 'days'}
          </Txt>
        )}
        {same && <Hint>You matched last week.</Hint>}
      </>
    );
  };
  return (
    <Screen title="History" action={<Bell />}>
      <Switcher options={['Day', 'Week', 'Month', 'Calendar'] as const} value={tab} select={select} />
      {tab === 'Calendar' ? (
        <Timeline calendar day={day} pick={set} />
      ) : (
        <>
          <View style={styles.between}>
            <IconButton name="chevron-back" label={'Previous ' + tab.toLowerCase()} onPress={() => offset(-1)} />
            <View style={{ flex: 1 }}>
              <Button label={label} mode="text" onPress={() => show('Choose a date', <Jump day={day} pick={pick} />)} />
            </View>
            <IconButton name="chevron-forward" label={'Next ' + tab.toLowerCase()} onPress={() => offset(1)} />
          </View>
          {tab === 'Day' ? (
            <>
              {day > today && <Hint>Upcoming · {dateText(day)}</Hint>}
              <Timeline day={day} pick={set} />
              {day <= today && (
                <Button
                  label={edit ? 'Hide daily controls' : 'Edit daily entries'}
                  mode="secondary"
                  onPress={() => toggle(!edit)}
                />
              )}
              {day <= today && edit && <DailyList day={day} history />}
            </>
          ) : (
            <>
              <Card>
                {report()}
                <View style={{ flexDirection: 'row' }}>
                  {week(dates[0]).map((start, i) => (
                    <View key={start} style={{ flex: 1, alignItems: 'center' }}>
                      <Txt variant="small">{'MTWTFSS'[i]}</Txt>
                      {Array.from({ length: month ? 6 : 1 }, (_, j) => {
                        const d = addDays(weekStart(dates[0]), i + j * 7);
                        if (!dates.includes(d)) return <View key={d} style={{ height: 48 }} />;
                        const check = active && done(asOf(active.a, d), d);
                        const expected = active && due(active.p, active.a, d);
                        const skip = active?.a.logs[d] === -1;
                        const status =
                          d > today
                            ? 'Upcoming'
                            : check
                              ? 'Done'
                              : skip
                                ? 'Skipped'
                                : active?.a.logs[d]
                                  ? 'Partial'
                                  : expected
                                    ? 'No entry'
                                    : 'Rest';
                        return (
                          <Pressable
                            key={d}
                            accessibilityLabel={dateText(d) + ' · ' + status}
                            accessibilityRole="button"
                            onPress={() => pick(d)}
                            style={{ minHeight: 48, width: '100%', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <View
                              style={{
                                borderRadius: 24,
                                borderWidth: 1,
                                borderColor: expected && !skip ? c.gold : 'transparent',
                                width: '94%',
                                maxWidth: 40,
                                minHeight: 34,
                                justifyContent: 'center',
                                alignItems: 'center',
                                backgroundColor: check ? c.gold : d === today ? c.tint : 'transparent',
                              }}
                            >
                              <Txt variant="small" color={check ? c.ink : d > today ? c.sub : c.text}>
                                {Number(d.slice(-2))}
                              </Txt>
                            </View>
                            {!month && active && (
                              <Txt variant="small" style={{ fontSize: 10, textAlign: 'center' }}>
                                {status === 'Upcoming' ? (expected ? 'Next' : 'Rest') : status}
                              </Txt>
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
                <Txt variant="small" color={c.sub}>
                  {active ? 'Filled days are done. Outlines show planned days. ' : ''}Tap a date to see your entries.
                </Txt>
              </Card>
              {!!taskRows.length && <Hint>Tasks · {completed} completed</Hint>}
            </>
          )}
          {day !== today && <Button label="Back to today" mode="text" onPress={() => set(today)} />}
        </>
      )}
    </Screen>
  );
}
