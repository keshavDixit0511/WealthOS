import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useActions } from '../src/actions';
import {
  addDays, balances, cashFlow, checkInKinds, diffDays, formatMoney, labelDate, netWorth, pillarIds, pillars,
  scorePeriod, scoreStreaks, scoreValue, taskOccurs, taskStatus, todayKey,
} from '../src/domain';
import { useStore } from '../src/store';
import { Badge, Button, Card, Hero, Icon, IconButton, Motion, Progress, Ring, Row, Screen, Section, Txt, fonts, styles, useTheme, useWide } from '../src/ui';

export default function Home() {
  const router = useRouter();
  const actions = useActions();
  const data = useStore(state => state.data);
  const { c, dark } = useTheme();
  const wide = useWide();
  const programme = data.programmes.find(item => item.id === data.active)!;
  const today = todayKey(data.profile.zone);
  const total = diffDays(programme.start, programme.end) + 1;
  const elapsed = Math.min(total, Math.max(0, diffDays(programme.start, today)));
  const prep = today < programme.start;
  const ended = today > programme.end;
  const day = prep ? String(diffDays(today, programme.start)) : String(Math.min(total, elapsed + 1)).padStart(2, '0');
  const current = data.scores.find(item => item.day === today && item.programme === data.active);
  const score = current ? scoreValue(current).percentage : null;
  const week = scorePeriod(data, addDays(today, -6), today);
  const month = scorePeriod(data, today.slice(0, 7) + '-01', today);
  const year = scorePeriod(data, programme.start, today);
  const streak = scoreStreaks(data, today);
  const priorities = data.tasks.filter(item => item.programme === data.active && taskOccurs(item, today) && !['Completed', 'Cancelled', 'Excused'].includes(taskStatus(data, item, today)))
    .sort((a, b) => ['High', 'Medium', 'Low'].indexOf(a.priority) - ['High', 'Medium', 'Low'].indexOf(b.priority)).slice(0, 3);
  const overdue = data.tasks.filter(item => item.programme === data.active && item.repeat === 'Once' && item.day < today &&
    ['Planned', 'In progress', 'Deferred', 'Missed', 'Partially completed'].includes(taskStatus(data, item, item.day))).length;
  const upcoming = data.tasks.filter(item => item.programme === data.active && item.day > today && item.status !== 'Cancelled').length;
  const habits = data.habits.filter(item => item.programme === data.active);
  const checked = data.habitLogs.filter(row => row.day === today && row.status === 'Complete' && habits.some(item => item.id === row.habit)).length;
  const ledger = balances(data, today);
  const money = (amount: number) => formatMoney(amount, data.currency);
  const records = (kind: string) => data.records.filter(row => row.programme === data.active && row.kind === kind);
  const sum = (kind: string, field: string) => records(kind).filter(row => row.day === today).reduce((value, row) => value + (Number(row.fields[field]) || 0), 0);
  const lastWeight = [...records('measurements')].filter(row => row.fields['Weight (kg)']).sort((a, b) => b.day.localeCompare(a.day))[0]?.fields['Weight (kg)'];
  const outstanding = data.accounts.filter(account => account.type === 'Loan' || account.type === 'Credit card').reduce((value, account) => value - Math.min(ledger[account.id], 0), 0);
  const flow = cashFlow(data, today.slice(0, 7) + '-01', today);
  const subtitles = {
    career: [sum('study', 'Minutes') + ' min studied today', records('dsa').filter(item => item.fields.Status === 'Solved').length + ' DSA solved'],
    finance: [money(netWorth(data, today)) + ' net worth', money(outstanding) + ' debt & cards'],
    fitness: [lastWeight ? lastWeight + ' kg latest weight' : 'No weigh-in logged', sum('meals', 'Protein (g)') + ' g protein today'],
    business: [records('leads').length + ' leads', records('experiments').length + ' experiments'],
    discipline: [checked + ' habits done today', sum('focus', 'Minutes') + ' min deep work'],
  };

  return <Screen title="Command centre" compactTitle subtitle={labelDate(today, { weekday: 'long', month: 'long', day: 'numeric' })}
    action={<IconButton name="person-outline" label="Profile and settings" onPress={() => router.navigate('/more')} />}>
    <Motion>
      <View style={wide ? { flexDirection: 'row', gap: 13 } : { gap: 12 }}>
        <View style={wide ? { flex: 1.52 } : undefined}>
          <Hero>
            <View style={styles.between}>
              <View style={{ flex: 1, gap: 7 }}>
                <Badge label={prep ? 'PREPARATION MODE' : ended ? 'PROGRAMME CLOSED' : 'PROGRAMME ACTIVE'} />
                <Txt variant="heading" style={{ fontSize: 17 }}>{programme.title}</Txt>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                  <Txt variant="display">{day}</Txt>
                  <Txt variant="body" color={c.sub}>{prep ? 'days until start' : '/ ' + total + ' days'}</Txt>
                </View>
                <Txt variant="small" color={c.sub}>{prep ? 'Starts ' + labelDate(programme.start, { day: 'numeric', month: 'long', year: 'numeric' }) : elapsed + ' days completed'}</Txt>
              </View>
              <Ring progress={score === null ? 0 : score / 100} center={score === null ? '—' : score + '%'} label={prep ? 'OFFICIAL SCORE' : 'TODAY’S SCORE'} size={124} />
            </View>
            <View style={{ gap: 7, marginTop: 6 }}>
              <View style={styles.between}><Txt variant="small" color={c.sub}>Programme progress</Txt><Txt variant="small" color={c.gold}>{Math.round(elapsed / total * 100)}%</Txt></View>
              <Progress value={elapsed / total} />
              <View style={styles.between}><Txt variant="small" color={c.sub}>{total - elapsed} days remaining</Txt><Txt variant="small" color={c.sub}>{programme.target}% annual target</Txt></View>
            </View>
          </Hero>
        </View>
        <View style={wide ? { flex: 1, justifyContent: 'space-between', gap: 9 } : { gap: 9 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[['Weekly avg.', week.average], ['Monthly avg.', month.average], ['Annual avg.', year.average]].map(([label, value]) =>
              <Card key={label} style={{ flex: 1, padding: 10, gap: 3 }}>
                <Txt variant="small" color={c.sub}>{label}</Txt><Txt variant="metric">{value === null ? '—' : value + '%'}</Txt>
              </Card>)}
          </View>
          {prep && wide && <Card label="Review opening balances" onPress={() => router.navigate({ pathname: '/track', params: { pillar: 'finance' } })}>
            <Row title="Verify opening balances" body="Review provisional accounts before the programme starts." icon="wallet-outline" />
          </Card>}
          <Card style={{ gap: 8 }}>
            <View style={styles.between}>
              <View style={[styles.row, { minHeight: 34 }]}><Icon name="flame-outline" color={c.gold} size={18} /><Txt variant="small" color={c.sub}>Current streak</Txt></View>
              <Txt variant="heading">{streak.current} days</Txt>
            </View>
            <View style={styles.between}><Txt variant="small" color={c.sub}>Longest {streak.best} days</Txt><Txt variant="small" color={c.sub}>{year.count}/{year.days} score days reported</Txt></View>
          </Card>
          {!prep && !ended && <Button label="Record today’s score" icon="analytics-outline" onPress={() => actions.score(today)} />}
        </View>
      </View>
    </Motion>
    <Motion delay={55}>
      <View style={{ gap: 9 }}>
        <Section title="Transformation pillars" action={<Button label="View trackers" mode="text" onPress={() => router.navigate('/track')} />} />
        <View style={styles.grid}>
          {pillarIds.map(id => {
            const pillar = pillars[id];
            const color = dark ? pillar.color : ({ career: '#365AA0', finance: '#167348', fitness: '#95451D', business: '#7046A8', discipline: '#8A5D0F' })[id];
            const points = Object.entries(data.weights).filter(([key]) => key.startsWith(id)).reduce((sum, [, value]) => sum + value, 0);
            return <Card key={id} label={pillar.name} style={{ width: '47%', flexGrow: 1, flexBasis: wide ? '18%' : '43%', gap: 8 }}
              onPress={() => router.navigate({ pathname: '/track', params: { pillar: id } })}>
              <View style={styles.between}><View style={[styles.tileIcon, { backgroundColor: color + '24' }]}><Icon name={pillar.icon} size={19} color={color} /></View>
                <Txt variant="label" color={color}>{points} PTS</Txt></View>
              <Txt style={{ fontFamily: fonts.heavy }}>{pillar.short}</Txt>
              {subtitles[id].map(text => <Txt key={text} variant="small" color={c.sub} style={{ lineHeight: 17 }}>{text}</Txt>)}
            </Card>;
          })}
        </View>
      </View>
    </Motion>
    <View style={wide ? { flexDirection: 'row', gap: 13, alignItems: 'flex-start' } : { gap: 14 }}>
      <View style={{ flex: 1, gap: 8 }}>
        <Section title="Today’s priorities" action={<Button label="Open plan" mode="text" onPress={() => router.navigate('/plan')} />} />
        <Card>
          {priorities.length ? priorities.map(item => <Row key={item.id} title={item.title} body={pillars[item.pillar].short + (item.time ? ' · ' + item.time : '')}
            icon="checkbox-outline" onPress={() => actions.task(today, item)} />) :
            <Row title="No tasks planned today" body="Add a priority to your schedule." icon="calendar-outline" onPress={() => actions.task(today)} />}
          <View style={[styles.between, { borderTopWidth: 1, borderColor: c.line, paddingTop: 9 }]}>
            <Txt variant="small" color={c.sub}>{upcoming} upcoming</Txt><Txt variant="small" color={overdue ? c.bad : c.sub}>{overdue} overdue</Txt>
          </View>
        </Card>
      </View>
      <View style={{ flex: 1, gap: 8 }}>
        <Section title="Daily accountability" />
        <Card>{checkInKinds.slice(0, 3).map((kind, i) => {
          const logged = data.checkIns.some(row => row.day === today && row.kind === kind && row.programme === data.active);
          return <Row key={kind} title={kind} body={['08:15', '14:00', '23:30'][i]} icon={['sunny-outline', 'time-outline', 'moon-outline'][i] as 'time-outline'}
            onPress={() => actions.checkIn(today, kind)} end={<Icon name={logged ? 'checkmark-circle' : 'chevron-forward'} color={logged ? c.good : c.sub} size={17} />} />;
        })}</Card>
      </View>
    </View>
    <Pressable accessibilityRole="button" onPress={() => router.navigate({ pathname: '/track', params: { pillar: 'finance' } })}>
      <Txt variant="small" color={c.sub}>This month’s logged spending · {money(flow.expenses)}</Txt>
    </Pressable>
  </Screen>;
}
