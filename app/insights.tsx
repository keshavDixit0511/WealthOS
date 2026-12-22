import { useState } from 'react';
import { View } from 'react-native';
import { useActions } from '../src/actions';
import { modules } from '../src/catalog';
import { addDays, activityKinds, linkedActivities, loggedMinutes, taskStatus, weekday, cashFlow, diffDays, formatMoney, labelDate, netWorth, pillarIds, pillars, scoreLabel, scorePeriod, scoreValue, todayKey, type Pillar } from '../src/domain';
import { exportFile } from '../src/files';
import { Run, useDialog } from '../src/forms';
import { useStore } from '../src/store';
import { csv, escapeHtml } from '../src/transfer';
import { Badge, Button, Card, IconButton, Progress, Row, Screen, Section, Segments, Trend, Txt, styles, useTheme } from '../src/ui';

export default function Insights() {
  const [advanced, setAdvanced] = useState(false);
  const data = useStore(state => state.data);
  const { c } = useTheme();
  const actions = useActions();
  const day = todayKey(data.profile.zone);
  const start = addDays(day, -((weekday(day) + 6) % 7));
  const thisWeek = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const records = data.records.filter(row => row.programme === data.active && row.kind === 'study' && row.day === date);
    return { date, minutes: records.length ? records.reduce((sum, row) => sum + (Number(row.fields.Minutes) || 0), 0) : null };
  });
  const max = Math.max(1, ...thisWeek.map(row => row.minutes ?? 0));
  const recent = data.records.filter(row => row.programme === data.active && row.day <= day && Object.values(activityKinds).some(kind => kind === row.kind))
    .sort((a, b) => b.day.localeCompare(a.day) || b.updated.localeCompare(a.updated)).slice(0, 3);
  if (advanced) return <ProgrammeReports close={() => setAdvanced(false)} />;
  return <Screen title="Progress">
    <Card style={{ backgroundColor: c.muted }}>
      <Section title="Study time" />
      <Txt variant="small" color={c.sub}>This week · {thisWeek.reduce((sum, row) => sum + (row.minutes ?? 0), 0)} min logged</Txt>
      <View style={{ flexDirection: 'row', gap: 4, paddingTop: 5 }}>
        {thisWeek.map(({ date, minutes }) => <View key={date} accessible accessibilityLabel={labelDate(date) + ', ' + (minutes === null ? 'no study logged' : minutes + ' minutes')}
          style={{ flex: 1, alignItems: 'center', gap: 4 }}>
          <View style={{ height: 62, width: '72%', justifyContent: 'flex-end' }}>
            <View style={{ height: Math.max(2, Math.round(62 * ((minutes ?? 0) / max))), backgroundColor: minutes ? c.gold : c.line, borderRadius: 5 }} />
          </View>
          <Txt variant="small" color={c.sub}>{labelDate(date, { weekday: 'narrow' })}</Txt>
          <Txt variant="small">{minutes === null ? '–' : minutes}</Txt>
        </View>)}
      </View>
    </Card>
    <Card><Section title="Recent activity" />
      {!recent.length && <Txt variant="small" color={c.sub}>Study, workout and other time logs will appear here.</Txt>}
      {recent.map(row => {
        const plan = row.plan;
        const task = plan && data.tasks.find(task => task.id === plan.task);
        const status = plan && task ? taskStatus(data, task, plan.occurrence) : undefined;
        const minutes = Number(row.fields.Minutes) || 0;
        const total = plan ? loggedMinutes(linkedActivities(data, plan.task, plan.occurrence)) : minutes;
        const kind = Object.values(activityKinds).find(kind => kind === row.kind)!;
        return <View key={row.id} style={{ paddingBottom: 8 }}>
          <Row title={row.title} body={minutes + ' min logged · ' + labelDate(row.day)}
            icon={kind === 'study' ? 'book-outline' : kind === 'workoutSessions' ? 'barbell-outline' : 'time-outline'}
            end={status && <Badge label={status === 'Partially completed' ? 'Partial' : status} />}
            onPress={() => actions.record(kind, row)} />
          {!!plan?.target && <>
            <Txt variant="small" color={c.sub}>{total} of {plan.target} min for this task</Txt>
            <Progress value={total / plan.target} height={7} />
          </>}
          {!plan && <Txt variant="small" color={c.sub}>{modules[kind].name}</Txt>}
        </View>;
      })}
    </Card>
    <Card><Row title="Programme" icon="analytics-outline" onPress={() => setAdvanced(true)} /></Card>
  </Screen>;
}

function ProgrammeReports({ close }: { close: () => void }) {
  const data = useStore(state => state.data);
  const today = todayKey(data.profile.zone);
  const programme = data.programmes.find(row => row.id === data.active)!;
  const [range, setRange] = useState('30 days');
  const [pillar, setPillar] = useState<Pillar | ''>('');
  const { c } = useTheme();
  const { show } = useDialog();
  const start = range === '7 days' ? addDays(today, -6) : range === '30 days' ? addDays(today, -29) : range === '90 days' ? addDays(today, -89) : programme.start;
  const period = scorePeriod(data, start, today, pillar || undefined);
  const scores = data.scores.filter(row => row.programme === data.active && row.day >= start && row.day <= today).sort((a, b) => a.day.localeCompare(b.day));
  const values = scores.map(row => scoreValue(row, pillar || undefined).percentage).filter((row): row is number => row !== null);
  const money = (amount: number) => formatMoney(amount, data.currency);
  const flow = cashFlow(data, start, today);
  const days = Math.min(35, Math.max(0, diffDays(start, today) + 1));
  const history = Array.from({ length: days }, (_, i) => {
    const day = addDays(today, i + 1 - days);
    const saved = scores.find(item => item.day === day);
    return { day, value: saved ? scoreValue(saved, pillar || undefined).percentage : null };
  });
  const missed = scores.flatMap(row => row.components.filter(item => (!pillar || item.pillar === pillar) && item.status === 'Missed').map(item => item.label));
  const frequency = missed.reduce<Record<string, number>>((result, item) => ({ ...result, [item]: (result[item] ?? 0) + 1 }), {});
  const records = (kind: string) => data.records.filter(row => row.programme === data.active && row.kind === kind && row.day >= start && row.day <= today);
  const sum = (kind: string, field: string) => records(kind).reduce((current, row) => current + (Number(row.fields[field]) || 0), 0);
  const snapshots = history.map(row => netWorth(data, row.day));
  const summary = [
    ['Career learning', sum('study', 'Minutes') + ' min'],
    ['DSA solved', records('dsa').filter(row => row.fields.Status === 'Solved').length + ' problems'],
    ['Workout sessions', records('workoutSessions').length + ' sessions'],
    ['Workout set logs', records('workouts').length + ' entries'],
    ['Protein logged', sum('meals', 'Protein (g)') + ' g'],
    ['Leads added', records('leads').length + ' leads'],
    ['Business activity time', (sum('experiments', 'Minutes') + sum('businessSessions', 'Minutes')) + ' min'],
    ['Recreational screen time', sum('screen', 'Recreational minutes') + ' min'],
    ['Deep work', sum('focus', 'Minutes') + ' min'],
  ];
  return <Screen title="Programme" subtitle="Performance and reporting" action={<IconButton label="Back to progress" name="arrow-back" onPress={close} />}>
    <Button label="Export" icon="download-outline" mode="secondary" onPress={() =>
    show('Export report', <>
      <Run label="Performance CSV" run={() => exportFile('wealth-os-performance.csv', csv([['Date', 'Score (%)', 'Reported criteria', 'Applicable criteria'],
        ...scores.map(row => { const result = scoreValue(row, pillar || undefined); return [row.day, result.percentage, result.reported, result.applicable]; })]), 'text/csv')} />
      <Run label="Finance CSV" run={() => exportFile('wealth-os-finance.csv', csv([['Date', 'Description', 'Type', 'Minor units', 'Currency', 'Category'],
        ...data.transactions.filter(row => row.day >= start && row.day <= today).map(row => [row.day, row.title, row.type, row.amount, data.currency, row.category])]), 'text/csv')} />
      <Run label="Readable HTML report" run={() => exportFile('wealth-os-review.html', '<!doctype html><html lang="en"><meta charset="utf-8"><title>WEALTH OS report</title><h1>WEALTH OS</h1><p>' +
        escapeHtml(programme.title + ' · ' + start + ' to ' + today) + '</p><h2>Performance</h2><p>' + (period.average ?? 'Unreported') + ' · ' + period.count + '/' + period.days + ' reported days</p><h2>Activity</h2><dl>' +
        summary.map(([label, value]) => '<dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(value) + '</dd>').join('') + '</dl><h2>Finance</h2><p>Income ' +
        escapeHtml(money(flow.income)) + ' · Expenses ' + escapeHtml(money(flow.expenses)) + '</p></html>', 'text/html')} />
    </>)} />
    <Segments options={['7 days', '30 days', '90 days', 'Programme']} value={range} select={setRange} />
    <Segments options={['All pillars', ...pillarIds.map(id => pillars[id].short)]} value={pillar ? pillars[pillar].short : 'All pillars'}
      select={value => setPillar(pillarIds.find(id => pillars[id].short === value) ?? '')} />
    <Card>
      <Txt variant="label" color={c.gold}>AVERAGE PERFORMANCE</Txt>
      <View style={styles.between}><Txt variant="display">{period.average === null ? '—' : period.average + '%'}</Txt>
        <Badge label={period.average === null ? 'UNREPORTED' : scoreLabel(period.average)} /></View>
      <Txt variant="small" color={c.sub}>{period.count} of {period.days} eligible days reported</Txt>
      <Progress value={period.days ? period.count / period.days : 0} />
      <Trend values={values} label="Reported score history" />
    </Card>
    <Card>
      <Section title="Pillar performance" />
      {pillarIds.map(id => {
        const result = scorePeriod(data, start, today, id);
        return <View key={id} style={{ gap: 5 }}>
          <View style={styles.between}><Txt variant="small">{pillars[id].name}</Txt><Txt variant="small" color={c.sub}>{result.average === null ? '—' : result.average + '%'}</Txt></View>
          <Progress value={(result.average ?? 0) / 100} color={pillars[id].color} />
        </View>;
      })}
    </Card>
    <Card>
      <Section title="Score calendar" />
      <View style={styles.grid}>{history.map(({ day, value }) => <View key={day} accessible accessibilityLabel={labelDate(day) + ', ' + (value === null ? 'unreported' : value + ' percent')}
        style={{ minWidth: 31, flexGrow: 1, flexBasis: '11%', borderRadius: 7, paddingVertical: 8, backgroundColor: value === null ? c.muted : value >= 90 ? c.good + '48' : c.gold + '40', alignItems: 'center' }}>
        <Txt variant="small" color={value === null ? c.sub : c.text}>{day.slice(-2)}</Txt>
      </View>)}</View>
      <Txt variant="small" color={c.sub}>Up to 35 recent days. Muted squares indicate unreported days.</Txt>
    </Card>
    <Card>
      <Section title="Financial position" />
      <Row title="Income" end={<Txt color={c.good}>{money(flow.income)}</Txt>} />
      <Row title="Expenses" end={<Txt>{money(flow.expenses)}</Txt>} />
      <Row title="Net worth, including liabilities" end={<Txt>{money(netWorth(data, today))}</Txt>} />
      <Trend values={data.transactions.length ? snapshots : []} label="Net worth trend" />
      <Txt variant="small" color={c.sub}>Opening estimates affect the series until you verify your accounts.</Txt>
    </Card>
    <Card><Section title="Activity totals" />
      {summary.map(([label, value]) => <Row key={label} title={label} end={<Txt variant="small">{value}</Txt>} />)}
    </Card>
    <Card><Section title="Missed commitments" />
      {missed.length ? Object.entries(frequency).sort((a, b) => b[1] - a[1]).map(([label, count]) =>
        <Row key={label} title={label} end={<Txt variant="small">{count} missed</Txt>} />) :
        <Txt variant="small" color={c.sub}>No missed criteria reported in this period.</Txt>}
      {missed.length > 0 && <Txt variant="small" color={c.sub}>Review what caused the misses and reschedule realistically around sleep, essential spending, and work.</Txt>}
    </Card>
  </Screen>;
}
