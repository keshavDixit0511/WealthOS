import { useDeferredValue, useMemo, useState } from 'react';
import { useStore } from './store';
import { addDays, cashFlow, formatMoney, todayKey } from './domain';
import { modules, type ModuleKey } from './catalog';
import { careerStats, learningKinds, fieldDue } from './learning';
import { LearningDetail } from './career';
import { useDialog } from './forms';
import { useActions } from './actions';
import { Button, Card, Field, Row, Section, Txt } from './ui';
import { MoneyTools } from './financial-tools';
import { Week } from './organize';
import { Focus } from './focus';
export function Compass() {
  const s = useStore((x) => x.data);
  const [q, set] = useState(''),
    text = useDeferredValue(q.toLowerCase().trim());
  const { show } = useDialog(),
    actions = useActions();
  const index = useMemo(() => {
    const rows: { title: string; body: string; search: string; open: () => void }[] = [];
    const put = (title: string, body: string, details: string, open: () => void) =>
      rows.push({ title, body, search: [title, body, details].join(' ').toLowerCase(), open });
    for (const t of s.tasks)
      put(
        t.title,
        (t.template ? 'Template' : t.day) + ' · ' + t.pillar,
        [t.notes, t.goal, t.tags?.join(' '), t.priority, t.steps?.join(' ')].join(' '),
        () => actions.task(t.day, t),
      );
    for (const r of s.records) {
      const k = r.kind as ModuleKey;
      if (
        !modules[k] ||
        (s.prefs?.privacy &&
          ['finance', 'business', 'applications', 'role'].includes(
            k === 'applications' || k === 'role' ? k : modules[k].pillar,
          ))
      )
        continue;
      put(r.title, modules[k].name + ' · ' + r.day, s.prefs?.privacy ? '' : Object.values(r.fields).join(' '), () =>
        learningKinds.includes(k) || ['courses', 'projects', 'skills', 'applications', 'dsa'].includes(k)
          ? show(r.title, <LearningDetail id={r.id} />)
          : actions.record(k, r),
      );
    }
    for (const h of s.habits) put(h.title, 'Habit · ' + h.pillar, '', () => actions.habit(h.start, h));
    for (const g of s.goals)
      if (!s.prefs?.privacy || g.unit !== 'money') put(g.title, 'Goal · ' + g.pillar, g.notes, () => actions.goal(g));
    if (!s.prefs?.privacy)
      for (const t of s.transactions)
        put(
          t.title,
          t.day + ' · ' + t.type,
          [t.notes, t.category, t.split?.map((x) => x.category).join(' ')].join(' '),
          () => actions.transaction(undefined, t),
        );
    return rows;
  }, [s, actions, show]);
  const results = text ? index.filter((x) => x.search.includes(text)) : [];
  return (
    <>
      <Field
        label="Search WealthOS"
        value={q}
        onChangeText={set}
        placeholder="Tasks, tags, learning, habits, goals, transactions"
      />
      <Txt>{text ? results.length + ' matches · first 40' : 'Search across programmes.'}</Txt>
      {results.slice(0, 40).map((x, i) => (
        <Row key={i} title={x.title} body={x.body} onPress={x.open} />
      ))}
    </>
  );
}
export function Coach() {
  const s = useStore((x) => x.data),
    { show } = useDialog(),
    [open, set] = useState(false);
  const day = todayKey(s.profile.zone);
  const a = useMemo(() => careerStats(s, day), [s, day]);
  const month = day.slice(0, 7),
    start = month + '-01',
    prev = addDays(start, -1),
    prevStart = prev.slice(0, 7) + '-01';
  const end = addDays(prevStart, Number(day.slice(-2)) - 1);
  const diff = open ? cashFlow(s, start, day).expenses - cashFlow(s, prevStart, end > prev ? prev : end).expenses : 0;
  const recent = s.sessions.filter((x) => x.programme === s.active && x.day >= addDays(day, -6) && x.day <= day);
  const interruptions = recent.flatMap((x) => x.distractions);
  const counts = new Map<string, number>();
  for (const i of interruptions) counts.set(i, (counts.get(i) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1])[0];
  const first = a.due[0];
  return (
    <Card>
      <Section
        title="Offline coach"
        action={<Button label={open ? 'Collapse' : 'Explore'} mode="text" onPress={() => set(!open)} />}
      />
      <Row
        title={
          first
            ? first.title + ' · due ' + fieldDue(first)
            : a.recent >= a.week
              ? 'Weekly target reached'
              : a.week - a.recent + ' min to weekly target'
        }
        body={a.recent + ' / ' + a.week + ' career min in 7 days · ' + a.due.length + ' due'}
        onPress={() =>
          first ? show(first.title, <LearningDetail id={first.id} />) : show('Plan week', <Week day={day} />)
        }
      />
      {open && (
        <>
          {!s.prefs?.privacy && (
            <Row
              title={
                'Spending ' +
                formatMoney(Math.abs(diff), s.currency) +
                (diff > 0 ? ' higher' : diff < 0 ? ' lower' : ' change')
              }
              body={'Month to date vs ' + prevStart + ' through ' + (end > prev ? prev : end) + ' · review categories'}
              onPress={() => show('Money tools', <MoneyTools month={month} />)}
            />
          )}
          <Row
            title={top ? top[0] + ' · ' + top[1] + ' interruptions' : 'Try a focused block'}
            body={recent.length + ' sessions in 7 days · ' + interruptions.length + ' distractions. Start focus.'}
            onPress={() => show('Focus', <Focus />)}
          />
          <Button mode="secondary" label="Review this week" onPress={() => show('Plan week', <Week day={day} />)} />
        </>
      )}
    </Card>
  );
}
