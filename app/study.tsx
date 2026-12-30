import { useCallback, useMemo, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import Svg, { Path, Circle } from 'react-native-svg';
import { useData, useStore } from '../src/store';
import { addDays, labelDate, type RecordItem as R } from '../src/domain';
import { useActions } from '../src/actions';
import { useDialog, Run } from '../src/forms';
import { Focus } from '../src/focus';
import { Page } from '../src/history';
import { minutes, percent } from '../src/learning';
import { startTimer } from '../src/productivity';
import {
  Button,
  Card,
  Hero,
  IconButton,
  Progress,
  Row,
  Screen,
  Section,
  Trend,
  Txt,
  styles,
  useTheme,
} from '../src/ui';
import { Choice, Hint, Switcher, useSubmit, useToday } from '../src/daily/shared';
import { analytics, spanText, studyData, type Study } from '../src/study';
import { Session, Preferences, NodeForm, Material, PlanForm, Recall, toggleTopic } from '../src/study-forms';

import { Panel } from '../src/daily/visuals';

const tabs = ['Today', 'Subjects', 'Revision', 'Progress'] as const;
type Tab = (typeof tabs)[number];
type Open = (node?: R) => void;
type Schedule = Study['plans'][number];
const date = (day: string) => labelDate(day, { day: 'numeric', month: 'short' });
function Books() {
  const { dark } = useTheme();
  return (
    <Svg width={94} height={86} viewBox="0 0 110 98">
      <Circle cx="55" cy="48" r="42" fill={dark ? '#406853' : '#D6EADD'} />
      <Path d="M8 79Q56 73 103 79Q74 88 8 82Z" fill="#285342" opacity=".17" />
      <Path
        d="M15 28Q31 23 55 36Q79 23 95 28L103 74Q77 69 55 82Q33 69 7 74Z"
        fill="#126554"
        stroke="#0C493F"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <Path d="M16 22Q39 19 55 33V75Q34 62 12 66Z" fill="#FFFCED" />
      <Path d="M94 22Q71 19 55 33V75Q76 62 98 66Z" fill="#F8EBCF" />
      <Path
        d="M23 34Q34 33 46 40M22 43Q34 42 46 49M21 52Q33 51 41 56M64 40L80 34M64 49L87 41M64 58L83 52"
        stroke="#86A998"
        strokeWidth="2.6"
        fill="none"
        strokeLinecap="round"
      />
      <Path d="M75 26L85 23L86 51L81 48L76 53Z" fill="#E88246" />
      <Path d="M54 1L57 10L66 13L57 16L54 25L51 16L42 13L51 10Z" fill="#F7B44A" />
    </Svg>
  );
}
function Controls({ d, node }: { d: Study; node?: R }) {
  const { show } = useDialog(),
    { submit, error } = useSubmit();
  const timer = useStore((s) => s.data.timer);
  function quick() {
    if (timer) return show('Focus', <Focus />);
    submit(
      () =>
        useStore.getState().save((s) => {
          const next = startTimer(s, undefined, 'Stopwatch', 0, 0, node?.title ?? 'Study', 'career');
          return { ...next, timer: { ...next.timer!, studyId: node?.id } };
        }),
      () => show('Focus', <Focus />)
    );
  }
  return (
    <>
      <View style={styles.grid}>
        <View style={{ flexGrow: 1 }}>
          <Button icon="play" label={timer ? 'Open timer' : 'Start now'} onPress={quick} />
        </View>
        <View style={{ flexGrow: 1 }}>
          <Button
            icon="add"
            mode="secondary"
            label="Log study"
            onPress={() => show('Log study', <Session d={d} node={node} manual />)}
          />
        </View>
      </View>
      {!timer && (
        <Button
          label="Timer options"
          icon="options-outline"
          mode="text"
          onPress={() => show('Timer options', <Session d={d} node={node} />)}
        />
      )}
      {error}
    </>
  );
}
function ScheduleView({ d, plan }: { d: Study; plan: Schedule }) {
  const { show } = useDialog();
  const { root, blocks, shortfall } = plan;
  return (
    <>
      <Txt variant="heading">{root.title}</Txt>
      <Txt>
        {date(root.fields.Deadline)} · {spanText(+root.fields.Capacity)} available a day
      </Txt>
      {!!shortfall && <Hint>{spanText(shortfall)} won’t fit. Extend the deadline or add time.</Hint>}
      <Button
        label="Edit schedule"
        mode="secondary"
        onPress={() => show('Study planner', <PlanForm d={d} root={root} />)}
      />
      <Page
        rows={blocks}
        render={(b) => (
          <Row
            key={b.day + b.node.id}
            title={b.node.title}
            body={
              b.until
                ? date(b.day) + ' – ' + date(b.until) + ' · ' + spanText(b.minutes) + '/day'
                : date(b.day) + ' · ' + spanText(b.minutes)
            }
            onPress={() => show('Timer options', <Session d={d} node={b.node} />)}
          />
        )}
      />
      {!blocks.length && !shortfall && <Txt>No scheduled minutes left. Mark finished topics complete in Subjects.</Txt>}
    </>
  );
}
function Exam({ d, plan }: { d: Study; plan: Schedule }) {
  const { show } = useDialog();
  const { root, left, required, complete, count, missed, shortfall } = plan;
  const { c } = useTheme();
  const when =
    left < 0 ? 'Deadline passed' : left === 0 ? 'Due today' : left === 1 ? '1 day left' : left + ' days left';
  return (
    <Card onPress={() => show('Study schedule', <ScheduleView d={d} plan={plan} />)} label={root.title + ' schedule'}>
      <Row icon="calendar-outline" title={root.title} body={date(root.fields.Deadline) + ' · ' + when} />
      <Progress value={complete / count} />
      <Txt variant="small">
        {percent(complete, count)}% complete · {spanText(required)}
        {left < 0 ? ' remaining' : '/day needed'}
      </Txt>
      {missed && (
        <Txt color={c.gold} variant="small">
          Missed yesterday? We spread the remaining work over the days left. Tap to see your new schedule.
        </Txt>
      )}
      {!!shortfall && (
        <Txt color={c.bad} variant="small">
          {spanText(shortfall)} over budget. Adjust schedule
        </Txt>
      )}
    </Card>
  );
}
function ReviewRow({ d, row }: { d: Study; row: R }) {
  const { show } = useDialog();
  const due = row.fields.Due;
  const desc = due < d.today ? 'Overdue' : due === d.today ? 'Today' : date(due);
  const parent = d.byId.get(row.parent ?? '');
  return (
    <Row
      title={row.title}
      icon={row.kind === 'studyCard' ? 'albums-outline' : 'book-outline'}
      body={desc + (parent ? ' · ' + parent.title : '')}
      onPress={() => show('Review', <Recall d={d} row={row} />)}
    />
  );
}
function Today({ d, open, select, add }: { d: Study; open: Open; select: (t: Tab) => void; add: () => void }) {
  const { c } = useTheme();
  const { show } = useDialog();
  const last = d.logs.find((x) => d.byId.has(x.parent ?? ''));
  const next = d.plans.flatMap((p) => p.blocks.filter((b) => b.day === d.today));
  const recent = d.byId.get(last?.parent ?? '');
  const node = recent && !recent.fields.Done ? recent : (next[0]?.node ?? d.pending[0]);
  const continuing = node && node === recent;
  const upcoming = d.reviews.filter((x) => x.fields.Due > d.today);
  return (
    <>
      {node && (
        <Panel background="#1D4276">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={node.title}
            onPress={() => open(node)}
            style={{ gap: 6 }}
          >
            <Txt variant="label" color="#CCDFFF">
              {continuing ? 'CONTINUE' : 'UP NEXT'}
              {node.parent ? ' · ' + d.path(node)[0].title.toUpperCase() : ''}
            </Txt>
            <Txt variant="title" color="white">
              {node.title} ›
            </Txt>
            {continuing && !!last?.fields.Notes && (
              <Txt color="#E0EEFF" lines={2}>
                {last.fields.Notes}
              </Txt>
            )}
          </Pressable>
        </Panel>
      )}
      {node && <Controls d={d} node={node} />}
      <Panel background={node ? '#284760' : '#1D4276'}>
        <View style={styles.between}>
          <View style={{ flex: 1, gap: 4 }}>
            <Txt variant="label" color="#CCDFFF">
              STUDIED TODAY
            </Txt>
            <Txt variant="title" color="white">
              {spanText(d.studied)}
            </Txt>
            <Txt variant="small" color="#DCEAFF">
              {(d.studied >= d.target ? 'Reached · ' : 'Goal · ') + spanText(d.target)}
            </Txt>
          </View>
          {!node && <Books />}
        </View>
        <Progress value={d.studied / d.target} height={7} track="#ffffff36" color="#B5D9FF" />
        <View style={styles.between}>
          <Txt variant="small" color="white">
            {d.pending.length} {d.pending.length === 1 ? 'topic' : 'topics'} left
          </Txt>
          <Txt variant="small" color="white">
            {d.due.length} to review
          </Txt>
        </View>
      </Panel>
      {!node && (
        <Card>
          <Txt variant="heading">Ready to study?</Txt>
          <Controls d={d} />
        </Card>
      )}
      {!d.roots.length && (
        <Card>
          <Choice title="Add a subject" icon="book-outline" open={add} />
          <Txt variant="small" color={c.sub}>
            Organise topics, set an exam date or create flashcards. You can also start without a subject.
          </Txt>
        </Card>
      )}
      {!!next.length && (
        <>
          <Section title="Today’s plan" />
          <Card>
            {next.map((b) => (
              <Row
                key={b.node.id}
                title={b.node.title}
                body={spanText(b.minutes)}
                icon="time-outline"
                onPress={() => open(b.node)}
              />
            ))}
          </Card>
        </>
      )}
      {!!d.reviews.length && (
        <>
          <Section
            title={d.due.length ? 'Review today' : 'Next review'}
            action={<Button label="See all" mode="text" onPress={() => select('Revision')} />}
          />
          <Card>
            {(d.due.length ? d.due : upcoming).slice(0, 3).map((r) => (
              <ReviewRow key={r.id} d={d} row={r} />
            ))}
          </Card>
        </>
      )}
      {!!d.plans.length && <Section title="Exams & deadlines" />}
      {d.plans.map((p) => (
        <Exam key={p.root.id} d={d} plan={p} />
      ))}
      <Button
        mode="text"
        icon="notifications-outline"
        label="Target & reminders"
        onPress={() => show('Target & reminders', <Preferences d={d} />)}
      />
    </>
  );
}
function SubjectRow({ d, r, open }: { d: Study; r: R; open: Open }) {
  const units = d.leaves(r),
    finished = units.filter((x) => x.fields.Done).length;
  return (
    <View style={{ gap: 4 }}>
      <Row
        icon={finished === units.length ? 'checkmark-circle' : 'book-outline'}
        title={r.title}
        body={
          d.children(r).length
            ? finished + ' of ' + units.length + ' complete'
            : r.fields.Done
              ? 'Complete'
              : spanText(d.byTopic.get(r.id) ?? 0) + ' of ' + spanText(+r.fields.Estimate)
        }
        onPress={() => open(r)}
      />
      {!!d.children(r).length && <Progress value={finished / units.length} />}
    </View>
  );
}
function Subject({ d, node, open }: { d: Study; node: R; open: Open }) {
  const { show } = useDialog();
  const parent = d.byId.get(node.parent ?? '');
  const children = d.children(node);
  const suggested = d.leaves(node).find((x) => !x.fields.Done) ?? node;
  const plan = d.plans.find((x) => x.root === node);
  const level = node.fields.Level;
  const levels =
    level === 'Subject'
      ? ['Chapter', 'Topic']
      : level === 'Chapter'
        ? ['Topic']
        : level === 'Topic'
          ? ['Subtopic']
          : [];
  const items = d.rows.filter((r) => r.parent === node.id && ['studyCard', 'mockTest', 'studyNote'].includes(r.kind));
  const materials = { studyNote: 'Note or link', studyCard: 'Flashcard', mockTest: 'Mock test' } as const;
  function edit(kind: keyof typeof materials, old?: R) {
    show(materials[kind], <Material d={d} node={node} kind={kind} old={old} />);
  }
  return (
    <>
      <View style={styles.between}>
        <Button label={parent ? 'Back' : 'All subjects'} icon="arrow-back" mode="text" onPress={() => open(parent)} />
        <Button
          label="Edit"
          icon="pencil-outline"
          mode="text"
          onPress={() =>
            show('Edit ' + level.toLowerCase(), <NodeForm d={d} old={node} level={level} parent={parent} />)
          }
        />
      </View>
      <Card>
        <Txt variant="heading">{node.title}</Txt>
        {parent && <Txt variant="small">{d.label(parent)}</Txt>}
        {suggested !== node && <Txt variant="small">Up next · {suggested.title}</Txt>}
        <Controls d={d} node={suggested} />
        {!children.length && (
          <Run label={node.fields.Done ? 'Reopen' : 'Mark complete'} run={() => toggleTopic(node, d.today)} />
        )}
      </Card>
      {plan ? (
        <Exam d={d} plan={plan} />
      ) : (
        !parent && (
          <Button
            label="Plan by deadline"
            icon="calendar-outline"
            mode="secondary"
            onPress={() => show('Study planner', <PlanForm d={d} root={node} />)}
          />
        )
      )}
      {!!levels.length && (
        <>
          <Section title="Syllabus" />
          <View style={styles.wrap}>
            {levels.map((x) => (
              <Button
                key={x}
                label={'Add ' + x.toLowerCase()}
                mode="secondary"
                icon="add"
                onPress={() => show('New ' + x.toLowerCase(), <NodeForm d={d} parent={node} level={x} />)}
              />
            ))}
          </View>
          {!!children.length && (
            <Card>
              <Page rows={children} render={(r) => <SubjectRow key={r.id} d={d} r={r} open={open} />} />
            </Card>
          )}
        </>
      )}
      <Section title="Study tools" />
      <Card>
        {(Object.keys(materials) as (keyof typeof materials)[]).map((k) => (
          <Choice key={k} title={materials[k]} icon="add" open={() => edit(k)} />
        ))}
      </Card>
      {!!items.length && (
        <>
          <Section title="Saved here" />
          <Card>
            <Page
              rows={items}
              render={(r) => (
                <Row
                  key={r.id}
                  title={r.title}
                  body={
                    r.kind === 'mockTest'
                      ? r.fields.Correct + '/' + r.fields.Total
                      : materials[r.kind as keyof typeof materials]
                  }
                  onPress={() => edit(r.kind as keyof typeof materials, r)}
                />
              )}
            />
          </Card>
        </>
      )}
    </>
  );
}
function Revision({ d, add }: { d: Study; add: () => void }) {
  const { show } = useDialog();
  const upcoming = d.reviews.filter((r) => r.fields.Due > d.today);
  return (
    <>
      <Panel background="#523D83">
        <Txt variant="label" color="#E9E0FF">
          REVISION
        </Txt>
        <Txt variant="title" color="white">
          {d.due.length ? d.due.length + ' to review' : 'All caught up'}
        </Txt>
        {!!upcoming.length && (
          <Txt variant="small" color="#E9E0FF">
            {upcoming.length} coming up
          </Txt>
        )}
      </Panel>
      {!d.due.length && <Hint>Study a topic to review it tomorrow. Flashcards are ready to practise right away.</Hint>}
      {!!d.due.length && (
        <Card>
          <Page rows={d.due} render={(r) => <ReviewRow key={r.id} d={d} row={r} />} />
        </Card>
      )}
      {d.nodes.length ? (
        <Button
          label="New flashcard"
          icon="add"
          onPress={() => show('New flashcard', <Material d={d} kind="studyCard" />)}
        />
      ) : (
        <Button label="Add a subject" icon="add" onPress={add} />
      )}
      {!!upcoming.length && (
        <>
          <Section title="Upcoming" />
          <Card>
            <Page rows={upcoming} render={(r) => <ReviewRow key={r.id} d={d} row={r} />} />
          </Card>
        </>
      )}
    </>
  );
}
function Results({ d, add }: { d: Study; add: () => void }) {
  const sessions = useStore((s) => s.data.sessions);
  const { show } = useDialog(),
    actions = useActions();
  const [period, set] = useState('7 days');
  const n = period === 'Today' ? 1 : parseInt(period);
  const a = useMemo(() => analytics(d, sessions, n), [d, sessions, n]);
  const { c } = useTheme();
  function test(row?: R) {
    show('Mock test', <Material d={d} kind="mockTest" node={d.byId.get(row?.parent ?? '')} old={row} />);
  }
  return (
    <>
      <Switcher options={['Today', '7 days', '30 days']} value={period} select={set} />
      <Hero>
        <Txt variant="metric">{spanText(a.total)}</Txt>
        <Txt>
          {n > 1 && a.active + ' of ' + n + ' days studied · '}
          {a.interruptions.length} {a.interruptions.length === 1 ? 'distraction' : 'distractions'}
        </Txt>
        {n > 1 && !!a.total && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Study time by day"
            onPress={() =>
              show(
                'Study time by day',
                <Page
                  rows={a.trend.map((value, i) => ({ day: addDays(d.today, i - n + 1), value })).reverse()}
                  render={(r) => <Row key={r.day} title={date(r.day)} body={spanText(r.value)} />}
                />
              )
            }
          >
            <Trend values={a.trend} label="Daily study minutes" />
          </Pressable>
        )}
        {a.hours.length > 0 && <Txt variant="small">Most study time from sessions starting at {a.hours[0][0]}.</Txt>}
        {!!a.interruptions.length && (
          <Txt variant="small">
            {Array.from(new Set(a.interruptions))
              .map((t) => t + ' × ' + a.interruptions.filter((x) => x === t).length)
              .join(' · ')}
          </Txt>
        )}
      </Hero>
      {!!a.subjects.length && (
        <>
          <Section title="Time by subject" />
          <Card>
            <Page
              rows={a.subjects}
              render={([name, time]) => (
                <View key={name} style={{ gap: 6 }}>
                  <Txt>
                    {name} · {spanText(time)}
                  </Txt>
                  <Progress value={time / a.total} />
                </View>
              )}
            />
          </Card>
        </>
      )}
      <Section title="Mock tests" />
      <Button
        label={d.nodes.length ? 'Add mock test' : 'Add a subject'}
        icon="add"
        mode="secondary"
        onPress={() => (d.nodes.length ? test() : add())}
      />
      {!!a.tests.length && (
        <Card>
          <Txt color={c.gold} variant="label">
            PRACTISE NEXT
          </Txt>
          {a.weak.slice(0, 3).map((x) => (
            <Txt key={x.name}>
              {x.name} · {x.accuracy}% accuracy
            </Txt>
          ))}
          <Page
            rows={a.tests}
            render={(r) => (
              <Row
                key={r.id}
                title={r.title}
                body={[
                  date(r.day),
                  r.fields.Correct + '/' + r.fields.Total,
                  percent(+r.fields.Correct, +r.fields.Total) + '%',
                  r.fields.Mistakes,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => test(r)}
              />
            )}
          />
        </Card>
      )}
      <Section title="Study history" />
      <Card>
        {a.rows.length ? (
          <Page
            rows={a.rows}
            render={(r) => (
              <Row
                key={r.id}
                title={r.title}
                body={[date(r.day), r.fields.Time, spanText(minutes(r)), r.fields.Notes].filter(Boolean).join(' · ')}
                onPress={r.kind === 'study' && !r.plan ? () => actions.record('study', r) : undefined}
              />
            )}
          />
        ) : (
          <Txt>Start a timer or log minutes to see your history.</Txt>
        )}
      </Card>
    </>
  );
}
export default function StudyScreen() {
  const { item } = useLocalSearchParams<{ item?: string }>();
  const active = useStore((s) => s.data.active);
  return <StudyHome key={active + (item ?? '')} item={item} />;
}
function StudyHome({ item }: { item?: string }) {
  const { records, active } = useData('records', 'active');
  const today = useToday();
  const d = useMemo(() => studyData(records, active, today), [records, active, today]);
  const [tab, set] = useState<Tab>(item ? 'Subjects' : 'Today'),
    [id, choose] = useState(item ?? '');
  const node = d.byId.get(id);
  const { show } = useDialog();
  function select(t: Tab) {
    set(t);
    choose('');
  }
  function open(r?: R) {
    set('Subjects');
    choose(r?.id ?? '');
  }
  useFocusEffect(
    useCallback(() => {
      if (!node) return;
      const handler = BackHandler.addEventListener('hardwareBackPress', () => {
        choose(node.parent ?? '');
        return true;
      });
      return () => handler.remove();
    }, [node])
  );
  const add = () => show('New subject', <NodeForm d={d} level="Subject" />);
  return (
    <Screen
      key={tab + id}
      title="Study"
      action={
        <IconButton
          name="options-outline"
          label="Study settings"
          onPress={() => show('Target & reminders', <Preferences d={d} />)}
        />
      }
    >
      <Switcher options={tabs} value={tab} select={select} />
      {tab === 'Today' ? (
        <Today d={d} open={open} select={select} add={add} />
      ) : tab === 'Subjects' ? (
        node ? (
          <Subject d={d} node={node} open={open} />
        ) : (
          <>
            <Button label="Add a subject" icon="add" onPress={add} />
            {!d.roots.length ? (
              <Hint>Start with a subject, exam or course. Add chapters and topics only if you need them.</Hint>
            ) : (
              <Card>
                <Page rows={d.roots} render={(r) => <SubjectRow key={r.id} d={d} r={r} open={open} />} />
              </Card>
            )}
          </>
        )
      ) : tab === 'Revision' ? (
        <Revision d={d} add={add} />
      ) : (
        <Results d={d} add={add} />
      )}
    </Screen>
  );
}
