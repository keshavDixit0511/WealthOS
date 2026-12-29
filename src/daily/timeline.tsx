import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { addDays, todayKey, labelDate, weekday, type RecordItem } from '../domain';
import { useDialog } from '../forms';
import { useStore } from '../store';
import { useActions } from '../actions';
import { Page } from '../history';
import { Card, Row, Section, Txt, Button, IconButton, styles, useTheme, type IconName } from '../ui';
import { modules, type ModuleKey } from '../catalog';
import { Selection } from '../finance-fields';
import { agenda, filters, type Filter, type Item } from './agenda';
import { dateText, useMinute } from './shared';
import { weekStart } from './plans';
import { ActionMenu } from './today';
import { displayTime } from '../planner';

const icons: Record<Item['group'], IconName> = {
  Study: 'book-outline',
  Habits: 'repeat-outline',
  Tasks: 'checkbox-outline',
  Money: 'wallet-outline',
  Activity: 'pulse-outline',
  Bills: 'receipt-outline',
  Reminders: 'notifications-outline',
};
export function Timeline({
  day,
  pick,
  calendar = false,
}: {
  day: string;
  pick: (d: string) => void;
  calendar?: boolean;
}) {
  const s = useStore((x) => x.data),
    now = useMinute(),
    today = todayKey(s.profile.zone, new Date(now)),
    { c } = useTheme();
  const [filter, set] = useState<Filter>('All');
  const start = day.slice(0, 7) + '-01',
    end = addDays(addDays(start, 32).slice(0, 7) + '-01', -1);
  const from = calendar ? start : day,
    to = calendar ? end : day;
  const days = useMemo(() => agenda(s, from, to, new Date(now)), [s, from, to, now]);
  const list = (d: string) => (days.get(d) ?? []).filter((x) => (filter === 'All' ? !x.linked : x.group === filter));
  const rows = list(day);
  function move(n: number) {
    pick(n === 1 ? addDays(end, 1) : addDays(start, -1));
  }
  return (
    <>
      {calendar && (
        <View style={styles.between}>
          <IconButton name="chevron-back" label="Earlier month" onPress={() => move(-1)} />
          <Txt variant="heading">{labelDate(day, { month: 'long', year: 'numeric' })}</Txt>
          <IconButton name="chevron-forward" label="Later month" onPress={() => move(1)} />
        </View>
      )}
      <Card style={{ gap: 4 }}>
        <Selection label="Show" options={filters} value={filter} select={(v) => set(v as Filter)} />
        {calendar && (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {Array.from('MTWTFSS', (w, i) => (
                <View key={i} style={{ width: '14.285%', alignItems: 'center' }}>
                  <Txt variant="small" color={c.sub}>
                    {w}
                  </Txt>
                </View>
              ))}
              {Array.from(
                { length: Math.ceil((((weekday(start) + 6) % 7) + Number(end.slice(-2))) / 7) * 7 },
                (_, i) => {
                  const d = addDays(weekStart(start), i);
                  if (d < start || d > end) return <View key={i} style={{ width: '14.285%' }} />;
                  const items = list(d),
                    active = d === day;
                  return (
                    <Pressable
                      key={d}
                      accessibilityRole="button"
                      accessibilityLabel={dateText(d) + ' · ' + items.length + ' entries'}
                      accessibilityState={{ selected: active }}
                      onPress={() => pick(d)}
                      style={{
                        width: '14.285%',
                        minHeight: 48,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: 14,
                        backgroundColor: active ? c.gold : d === today ? c.tint : 'transparent',
                        gap: 4,
                      }}
                    >
                      <Txt color={active ? c.ink : c.text} variant="small">
                        {Number(d.slice(-2))}
                      </Txt>
                      <View
                        style={{
                          height: 5,
                          width: 5,
                          borderRadius: 3,
                          backgroundColor: items.length ? (active ? c.ink : c.info) : 'transparent',
                        }}
                      />
                    </Pressable>
                  );
                }
              )}
            </View>
            <Section
              title={dateText(day)}
              action={day !== today ? <Button mode="text" label="Today" onPress={() => pick(today)} /> : undefined}
            />
          </>
        )}
        {!rows.length ? (
          <Txt variant="small" color={c.sub}>
            No matching entries on this day.
          </Txt>
        ) : (
          <Page
            key={filter + day}
            rows={rows}
            render={(item) => <EventLine key={item.id} item={item} today={today} />}
          />
        )}
      </Card>
    </>
  );
}
function EventLine({ item: i, today }: { item: Item; today: string }) {
  const { c } = useTheme(),
    { show } = useDialog(),
    actions = useActions(),
    router = useRouter();
  const overdue = i.day < today && i.complete === false && !i.skip;
  const color = i.skip
    ? c.sub
    : i.complete
      ? c.good
      : overdue
        ? c.bad
        : i.group === 'Bills' || i.group === 'Reminders'
          ? c.amber
          : c.info;
  const note = i.complete ? 'Done' : i.skip ? 'Skipped' : overdue ? 'Overdue' : i.detail;
  function view(r: RecordItem) {
    if (['studyCard', 'syllabus', 'studyNote', 'mockTest'].includes(r.kind))
      return router.navigate({ pathname: '/study', params: { item: r.kind === 'syllabus' ? r.id : r.parent } });
    if (['study', 'dailyActivity'].includes(r.kind) && !r.plan) return actions.record(r.kind as ModuleKey, r);
    show(
      r.title,
      <>
        <Txt>
          {modules[r.kind as ModuleKey].name} · {dateText(r.day)}
        </Txt>
        {Object.entries(r.fields)
          .filter(([k, v]) => v && !['Action', 'Local photo'].includes(k))
          .map(([k, v]) => (
            <Row key={k} title={k} body={v} />
          ))}
      </>
    );
  }
  function open() {
    if (i.task)
      return actions.task(
        i.task.original,
        useStore.getState().data.tasks.find((t) => t.id === i.task?.task.id)
      );
    if (i.entry && i.day <= today) return show(i.title, <ActionMenu row={i.entry} />);
    if (i.record) return view(i.record);
    if (i.tx) return actions.transaction(i.tx.type, i.tx);
    if (i.reminder) return router.navigate(i.reminder.data.route as Href);
    if (i.group === 'Bills') return router.navigate('/track?pillar=finance');
    show(i.title, <Txt>{[dateText(i.day), i.time, i.detail].filter(Boolean).join(' · ')}</Txt>);
  }
  return (
    <Row
      icon={i.complete ? 'checkmark-circle' : icons[i.group]}
      color={color}
      title={i.title}
      body={[
        i.time && displayTime(i.time),
        i.group,
        note,
        i.alerts && (i.alerts === 1 ? '1 reminder' : i.alerts + ' reminders'),
      ]
        .filter(Boolean)
        .join(' · ')}
      onPress={open}
    />
  );
}
