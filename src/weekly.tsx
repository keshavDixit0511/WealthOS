import { useState } from 'react';
import { View } from 'react-native';
import { addDays, labelDate, habitHistory, pillarIds, pillars } from './domain';
import { dayReport, weekReport } from './review';
import { localClock, settings } from './productivity';
import { useActions } from './actions';
import { useStore } from './store';
import { Button, Card, Row, Section, Trend, Progress, Txt, styles, useTheme } from './ui';
const rate = (n: number, d: number) => (d ? Math.round((n / d) * 100) + '% · ' + n + '/' + d : '—');
function counts(rows: string[]) {
  const m = new Map<string, number>();
  rows.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1));
  return (
    [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([x, n]) => x + ' × ' + n)
      .join(', ') || 'None recorded'
  );
}
export function Weekly({ today }: { today: string }) {
  const s = useStore((x) => x.data),
    { c } = useTheme(),
    actions = useActions();
  const [end, set] = useState(today);
  const week = weekReport(s, end),
    days = Array.from({ length: 84 }, (_, i) => dayReport(s, addDays(end, i - 83)));
  const max = Math.max(1, ...week.days.flatMap((x) => [x.planned, x.actual]));
  const sessions = days.slice(-30).flatMap((d) => d.sessions);
  const hours = Array(24).fill(0) as number[];
  sessions.forEach((t) => {
    const time = new Date(Date.parse(t.finished) - t.minutes * 60000);
    if (Number.isFinite(+time)) hours[+localClock(s.profile.zone, time).slice(0, 2)] += t.minutes;
  });
  const peak = Math.max(...hours);
  const target = days.slice(-7).filter((d) => d.focus >= settings(s).target).length;
  const compared = week.days.filter((d) => d.planned && d.actual);
  const estimate = compared.reduce((n, d) => n + Math.abs(d.actual - d.planned), 0);
  return (
    <>
      <View style={styles.between}>
        <Button label="Earlier" mode="text" onPress={() => set(addDays(end, -7))} />
        <Txt>
          {labelDate(week.days[0].day)} – {labelDate(end)}
        </Txt>
        <Button label="Later" mode="text" disabled={end >= today} onPress={() => set(addDays(end, 7))} />
      </View>
      <Card>
        <Txt variant="metric">{(week.focus / 60).toFixed(1)} h focus</Txt>
        <Row title="Completion" body={rate(week.done, week.total)} />
        <Row
          title="Schedule adherence"
          body={rate(week.adherent, week.scheduled) + ' · timed tasks completed without moving'}
        />
        <Row title="Habits" body={rate(week.kept, week.habits)} />
        <Row title="Recovery" body={rate(week.recovered, week.recovery) + ' · completed from this week’s moves'} />
        <Txt>
          {week.moves} moves · {week.distractions.length}{' '}
          {week.distractions.length === 1 ? 'distraction' : 'distractions'}
        </Txt>
        <Txt variant="small">{counts(week.distractions)}</Txt>
        <Row title="Missed reasons" body={counts(week.reasons)} />
      </Card>
      <Card>
        <Section title="Time in minutes" />
        <Txt color={c.sub}>
          Planned {week.planned} · Logged {week.actual}
        </Txt>
        {week.days.map((d) => (
          <View key={d.day} style={styles.between}>
            <Txt variant="small">{labelDate(d.day, { weekday: 'short' })}</Txt>
            <View style={{ flex: 1, gap: 4 }}>
              <Progress value={d.planned / max} color={c.sub} />
              <Progress value={d.actual / max} />
            </View>
            <Txt variant="small">
              {d.planned} / {d.actual}
            </Txt>
          </View>
        ))}
        <Section title="Time by pillar" />
        {pillarIds.map((p) => {
          const n = week.days.reduce((a, b) => a + b.minutes[p], 0);
          return (
            <View key={p}>
              <Txt variant="small">
                {pillars[p].short} · {n} min
              </Txt>
              <Progress value={n / (week.actual || 1)} color={pillars[p].color} />
            </View>
          );
        })}
      </Card>
      <Card>
        <Section title="Focus · 30 days" />
        <Trend label="Focus minutes" values={days.slice(-30).map((x) => x.focus)} />
        <Txt>Estimated start hour · 00 to 23</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
          {hours.map((n, i) => (
            <View
              key={i}
              accessible
              accessibilityLabel={i + ' h · ' + n + ' min'}
              style={{ flex: 1, height: Math.max(3, (n / (peak || 1)) * 55), backgroundColor: n ? c.gold : c.line }}
            />
          ))}
        </View>
        <Txt variant="small">
          {sessions.length >= 5
            ? 'Most focus time around ' + hours.indexOf(peak) + ':00 · ' + peak + ' min'
            : 'Log five sessions to compare peak hours.'}
        </Txt>
        <Section title="Activity · 12 weeks" />
        {Array.from({ length: 4 }, (_, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 3 }}>
            {days.slice(i * 21, i * 21 + 21).map((d) => (
              <View
                key={d.day}
                accessible
                accessibilityLabel={d.day + ' · ' + d.actual + ' min'}
                style={{
                  flex: 1,
                  aspectRatio: 1,
                  borderRadius: 3,
                  backgroundColor: d.actual ? c.gold : c.line,
                  opacity: d.actual ? Math.min(1, 0.3 + d.actual / 120) : 1,
                }}
              />
            ))}
          </View>
        ))}
        <Txt variant="small" color={c.sub}>
          Stronger colors show more logged time. Each row spans three weeks.
        </Txt>
      </Card>
      <Card>
        <Section title="Habits · 28 days" />
        {s.habits
          .filter((h) => h.programme === s.active)
          .map((h) => (
            <View key={h.id}>
              <Txt variant="small">{h.title}</Txt>
              <View style={{ flexDirection: 'row', gap: 2 }}>
                {habitHistory(s, h, end).history.map((d) => (
                  <View
                    key={d.day}
                    accessible
                    accessibilityLabel={d.day + ' ' + d.status}
                    style={{
                      flex: 1,
                      height: 9,
                      borderRadius: 2,
                      backgroundColor: d.status === 'Complete' ? c.good : d.status === 'Missed' ? c.bad : c.line,
                    }}
                  />
                ))}
              </View>
            </View>
          ))}
      </Card>
      <Card>
        <Section title="Weekly review" />
        {compared.length >= 3 ? (
          <Txt>
            Logged and planned time differed by {Math.round(estimate / compared.length)} minutes per day on average
            across {compared.length} days. Adjust your estimates before adding more tasks.
          </Txt>
        ) : (
          <Txt>Plan and log time on three days to compare estimates.</Txt>
        )}
        {week.overload > 0 && (
          <Txt>{week.overload} days exceeded capacity. Move a low priority block before adding another.</Txt>
        )}
        {week.focus > 0 && <Txt>Daily focus target reached on {target} of 7 days.</Txt>}
        {week.recovery > 0 && week.recovered < week.recovery && (
          <Txt>Review {week.recovery - week.recovered} unfinished recovery tasks before scheduling the next week.</Txt>
        )}
        <Button label="Write weekly review" onPress={() => actions.checkIn(end, 'Weekly review')} />
      </Card>
    </>
  );
}
