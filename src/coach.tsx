import { lazy, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useStore } from './store';
import { addDays, cashFlow, formatMoney, todayKey } from './domain';
import { useRouter } from 'expo-router';
import { studyKinds, type ModuleKey } from './catalog';
import { Page } from './history';
import { indexSearchBatch, search } from './search';
import { learningSummary, learningKinds, fieldDue } from './learning';
import { useDialog } from './forms';
import { useActions } from './actions';
import { Button, Card, Field, Row, Section, Txt } from './ui';
import { Week } from './organize';
import { Focus } from './focus';
const LearningDetail = lazy(() => import('./career').then(m => ({ default: m.LearningDetail })));
const MoneyTools = lazy(() => import('./financial-tools').then(m => ({ default: m.MoneyTools })));
const Manage = lazy(() => import('./daily/builder').then(m => ({ default: m.Manage })));
export function Compass({tools={}}:{tools?:Record<string,()=>void>}) {
  const s = useStore((x) => x.data);
  const [q, set] = useState(''),
    text = useDeferredValue(q.toLowerCase().trim());
  const router = useRouter();
  const { show, close } = useDialog(),
    actions = useActions();
  useEffect(() => {
    function warm() {
      if (!indexSearchBatch(s)) timer = setTimeout(warm, 8);
    }
    let timer = setTimeout(warm, 16);
    return () => clearTimeout(timer);
  }, [s]);
  const results = useMemo(() => search(s, text), [s, text]);
  const matches = text ? Object.entries(tools).filter(([name])=>name.toLowerCase().includes(text)) : [];
  const plans = text ? (s.daily?.plans??[]).filter(p=>[p.title,...p.actions.map(a=>a.title)].some(t=>t.toLowerCase().includes(text))) : [];
  function open(hit: typeof results[number]) {
    switch (hit.group) {
      case 'tasks': return actions.task(hit.row.day, hit.row);
      case 'habits': return actions.habit(hit.row.start, hit.row);
      case 'goals': return actions.goal(hit.row);
      case 'transactions': return actions.transaction(undefined, hit.row);
      case 'records': {
        const r = hit.row, k = r.kind as ModuleKey;
        if (studyKinds.includes(k)) {
          close();
          return router.navigate({ pathname: '/study', params: { item: k === 'syllabus' ? r.id : r.parent } });
        }
        return learningKinds.includes(k) || ['courses', 'projects', 'skills', 'applications', 'dsa'].includes(k)
          ? show(r.title, <LearningDetail id={r.id} />) : actions.record(k, r);
      }
    }
  }
  return (
    <>
      <Field
        label="Search WealthOS"
        value={q}
        onChangeText={set}
        placeholder="Tasks, tags, learning, habits, goals, transactions"
      />
      <Txt>{text ? results.length + matches.length + plans.length + ' matches' : 'Search across programmes.'}</Txt>
      {matches.map(([title,go])=><Row key={title} title={title} body="Tool" onPress={go}/>)}
      {plans.map(p=><Row key={p.id} title={p.title} body="Plan" onPress={()=>show(p.title,<Manage plan={p}/>)}/>)}
      <Page key={text} rows={results} render={hit =>
        <Row key={hit.group + hit.row.id} title={hit.row.title} body={hit.body} onPress={() => open(hit)} />
      } />
    </>
  );
}
export function Coach() {
  const s = useStore((x) => x.data),
    { show } = useDialog(),
    [open, set] = useState(false);
  const day = todayKey(s.profile.zone);
  const a = useMemo(() => learningSummary(s.records.filter(r => r.programme === s.active), day), [s.records, s.active, day]);
  const month = day.slice(0, 7),
    start = month + '-01',
    prev = addDays(start, -1),
    prevStart = prev.slice(0, 7) + '-01';
  const end = addDays(prevStart, Number(day.slice(-2)) - 1);
  const diff = open ? cashFlow(s, start, day).expenses - cashFlow(s, prevStart, end > prev ? prev : end).expenses : 0;
  const startWeek = addDays(day, -6);
  const recent = open ? s.sessions.filter((x) => x.programme === s.active && x.day >= startWeek && x.day <= day) : [];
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
