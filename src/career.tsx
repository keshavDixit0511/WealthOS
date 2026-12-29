import { Selection } from './finance-fields';
import { adjustLink } from './daily/quick';
import { settings } from './productivity';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Polygon, Line, Circle } from 'react-native-svg';
import {
  type ModuleKey,
  modules,
  offerFactors,
  offerWeights,
  pipeline,
  weighted,
  type Field as Definition,
} from './catalog';
import { addDays, diffDays, todayKey, plannedMinutes, type RecordItem as R, type State } from './domain';
import {
  careerStats,
  children,
  estimate,
  planLearning,
  record,
  saveLearning,
  addRoadmap,
  learningProgress,
  percent,
  fieldDue,
  practiceStats,
  blockers,
  minutes,
} from './learning';
import { useStore } from './store';
import { dateInput, recordInput, choose, Form, input, useDialog } from './forms';
import { Badge, Button, Card, Field, Progress, Row, Section, Segments, Trend, Txt, styles, useTheme } from './ui';
import { Emerald } from './dashboard';
import { AttachmentEditor } from './attachment-editor';
import { Page } from './history';
import { Focus } from './focus';

const addLabels: Record<string, string> = {
  Roadmap: 'Add topic',
  DSA: 'Add problem',
  Courses: 'Add course',
  Skills: 'Add skill',
  Projects: 'Add project',
  Jobs: 'Add application',
  Interviews: 'Add question',
};
const paths: Record<string, ModuleKey> = {
  Roadmap: 'topic',
  DSA: 'dsa',
  Courses: 'courses',
  Skills: 'skills',
  Projects: 'projects',
  Jobs: 'applications',
  Interviews: 'question',
};
const childType: Partial<Record<ModuleKey, ModuleKey>> = {
  topic: 'study',
  chapter: 'study',
  dsa: 'attempt',
  question: 'attempt',
  courses: 'chapter',
  projects: 'ticket',
  skills: 'assessment',
  applications: 'round',
  ticket: 'study',
};
const kindTitle: Partial<Record<ModuleKey, string>> = {
  attempt: 'Log attempt',
  study: 'Log study',
  round: 'Add interview round',
  ticket: 'Add project task',
  assessment: 'Assess skill',
  chapter: 'Add chapter',
};
const number = (key: string, label: string) => input(key, label, { numeric: true });
const hour = (n: number) => +(n / 60).toFixed(1) + ' h';
const localDay = (s: State) => todayKey(s.profile.zone);
export function Career({ importCourses }: { importCourses: () => void }) {
  const s = useStore((x) => x.data),
    day = localDay(s),
    { show } = useDialog(),
    { c } = useTheme();
  const a = useMemo(() => careerStats(s, day), [s, day]);
  const [section, set] = useState('Today');
  const kind = paths[section];
  const [q, search] = useState('');
  const [filter, pick] = useState('All');
  const open = (x: R) => show(x.title, <LearningDetail id={x.id} />);
  const list = a
    .of(kind)
    .filter(
      (x) =>
        [x.title, ...Object.values(x.fields)].join(' ').toLowerCase().includes(q.toLowerCase()) &&
        (filter === 'All' ||
          (filter === 'Due' && fieldDue(x) && fieldDue(x) <= day) ||
          (filter === 'Saved only' && x.fields.Bookmark === 'Yes') ||
          [x.fields.Status, x.fields.Difficulty, x.fields.Stage].includes(filter)),
    );
  if (kind === 'topic') list.sort((a, b) => Number(a.fields.Phase) - Number(b.fields.Phase));
  return (
    <>
      <Emerald>
        <View style={styles.between}>
          <View style={{ flex: 1 }}>
            <Txt color="#F8F6D8" variant="small">
              CAREER READINESS
            </Txt>
            <Txt color="#FFFFFF" variant="metric">
              {a.readiness}%
            </Txt>
          </View>
          <Button
            label="Set target"
            onPress={() => show('Career target', <LearningForm kind="role" existing={a.role} />)}
          />
        </View>
        <Txt variant="heading" color="#FFFFFF">
          {a.role?.title || 'Choose a target role'}
        </Txt>
        <Txt color="#F8F6D8">
          {[!s.prefs?.privacy && a.role?.fields['Target package'], a.role?.fields.Deadline]
            .filter(Boolean)
            .join(' · ') || 'Build evidence as you learn'}
        </Txt>
      </Emerald>
      <Selection label="Career view"
        options={['Today', ...Object.keys(paths)]}
        value={section}
        select={(x) => {
          set(x);
          search('');
          pick('All');
        }}
      />
      {section === 'Today' ? (
        <>
          <Card>
            <Section title="Last 7 days" action={<Badge label={percent(a.recent, a.week) + '%'} />} />
            <Progress value={a.recent / a.week} />
            <Txt>
              {hour(a.recent)} of {hour(a.week)} · {hour(a.learning.reduce((n, r) => n + minutes(r), 0))} overall
            </Txt>
            <Row
              title="How readiness works"
              icon="analytics-outline"
              onPress={() =>
                show(
                  'Readiness',
                  <>
                    <Txt>Weighted evidence from this programme. This estimate is for personal planning.</Txt>
                    {a.factors.map((f, i) => (
                      <Card key={f.name}>
                        <Row
                          title={f.name + ' · ' + Math.round(f.score) + '%'}
                          body={
                            [
                              'Documented ratings against targets',
                              'Solved problems against your target',
                              'Average project completion',
                              'Independent answers weighted by confidence',
                            ][i] +
                            ' · weight ' +
                            f.weight
                          }
                        />
                        <Progress value={f.score / 100} />
                      </Card>
                    ))}
                  </>,
                )
              }
            />
          </Card>
          <View style={styles.grid}>
            {[
              ['DSA', a.solved + ' / ' + a.target, 'Solved'],
              ['Courses', a.courses.filter((x) => learningProgress(s, x).progress === 100).length, 'Completed'],
              [
                'Skills',
                a.skills.filter((x) => x.fields.Evidence && +x.fields.Current >= (+x.fields.Target || 5)).length,
                'At target',
              ],
              ['Projects', a.projects.filter((r) => learningProgress(s, r).progress < 100).length, 'Active projects'],
              [
                'Jobs',
                a.jobs.length + ' · ' + a.jobs.filter((r) => ['Offer', 'Accepted'].includes(r.fields.Status)).length,
                'Applications · offers',
              ],
              ['Interviews', a.due.filter((x) => ['question', 'dsa'].includes(x.kind)).length, 'Revisions due'],
            ].map(([k, n, label]) => (
              <Card
                key={k}
                label={String(label)}
                onPress={() => set(String(k))}
                style={{ flexBasis: '43%', flexGrow: 1 }}
              >
                <Txt variant="heading">{n}</Txt>
                <Txt variant="small" color={c.sub}>
                  {label}
                </Txt>
              </Card>
            ))}
          </View>
          <Card>
            <Section title="Today’s learning" />
            {a.today.map((r) => (
              <Row
                key={r.task.id + r.original}
                title={r.task.title}
                body={(r.task.time || 'Any time') + ' · ' + plannedMinutes(r.task) + ' min'}
                onPress={() => show('Focus', <Focus row={r} />)}
              />
            ))}
            {!a.today.length && <Txt color={c.sub}>Choose a learning item and add it to Plan.</Txt>}
          </Card>
          <Card>
            <Section title="Reviews & deadlines" />
            <Page
              rows={a.rows
                .filter((x) => !!fieldDue(x) && fieldDue(x) <= addDays(day, 14))
                .sort((x, y) => fieldDue(x).localeCompare(fieldDue(y)))}
              render={(x) => (
                <Row
                  key={x.id}
                  title={x.title}
                  body={fieldDue(x) + ' · ' + modules[x.kind as ModuleKey]?.name}
                  onPress={() => open(x)}
                />
              )}
            />
            {!a.due.length && <Txt color={c.sub}>Nothing overdue today.</Txt>}
          </Card>
        </>
      ) : (
        <>
          <Card>
            <Section
              title={section}
              action={
                <Button
                  label={addLabels[section]}
                  mode="text"
                  icon="add"
                  onPress={() => show('New ' + modules[kind].name, <LearningForm kind={kind} />)}
                />
              }
            />
            {kind === 'topic' && !a.of(kind).length && (
              <Button
                label="Build Java backend roadmap"
                onPress={() =>
                  show(
                    '12 learning phases',
                    <Form
                      fields={[dateInput('day', 'Starting date')]}
                      values={{ day }}
                      done={(v) => useStore.getState().save((s) => addRoadmap(s, v.day))}
                    >
                      <Txt>
                        Start with 12 editable phases of four weeks each, from Core Java through mock interviews.
                      </Txt>
                    </Form>,
                  )
                }
              />
            )}
            {kind === 'courses' && <Button label="Import courses CSV" mode="secondary" onPress={importCourses} />}
            {kind === 'dsa' && <Practice />}
            {kind === 'skills' && <Radar rows={a.skills} />}
            {kind === 'projects' && (
              <Button label="Project board" mode="secondary" onPress={() => show('Project board', <Board />)} />
            )}
            {kind === 'applications' && <Jobs rows={a.jobs} />}
            {kind === 'question' && (
              <>
                <Button label="Mock interview" onPress={() => show('Mock interview', <Mock rows={a.questions} />)} />
                <Txt variant="small">
                  {a.questions.filter((r) => r.fields.Status === 'Solved').length} independent answers of{' '}
                  {a.questions.length} · {a.questions.filter((r) => r.fields.Status === 'Attempted').length} to retry
                </Txt>
              </>
            )}
            <Field label={'Search ' + section.toLowerCase()} value={q} onChangeText={search} />
            {['dsa', 'applications', 'courses', 'question'].includes(kind) && (
              <Segments
                options={[
                  'All',
                  ...(kind === 'dsa'
                    ? ['Due', 'Saved only', 'Easy', 'Medium', 'Hard', 'Solved']
                    : kind === 'applications'
                      ? pipeline
                      : kind === 'courses'
                        ? ['In progress', 'Paused', 'Completed', 'Abandoned']
                        : ['Due', 'Attempted', 'Solved']),
                ]}
                value={filter}
                select={pick}
              />
            )}
            {!list.length && <Txt color={c.sub}>No entries here yet. Add one above or adjust your search.</Txt>}
            <Page
              key={kind + q + filter}
              rows={list}
              render={(r) => {
                const p = learningProgress(s, r),
                  f = r.fields;
                const body =
                  kind === 'skills'
                    ? (f.Current || '—') +
                      ' / ' +
                      (f.Target || 5) +
                      ' · gap ' +
                      Math.max(0, (+f.Target || 5) - (+f.Current || 0))
                    : kind === 'topic' || kind === 'courses' || kind === 'projects'
                      ? [
                          f.Phase && 'Phase ' + f.Phase,
                          p.progress + '%',
                          hour(p.actual) + ' logged',
                          f.Status || f.Stage,
                          blockers(s, r).length ? 'Locked' : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : [f.Topic || f.Role, f.Difficulty, f.Status, fieldDue(r)].filter(Boolean).join(' · ');
                return <Row key={r.id} title={r.title} body={body} onPress={() => open(r)} />;
              }}
            />
          </Card>
        </>
      )}
    </>
  );
}
function LearningForm({
  kind,
  existing,
  parent,
  preset,
}: {
  kind: ModuleKey;
  existing?: R;
  parent?: R;
  preset?: R['fields'];
}) {
  const { data: s, save } = useStore(),
    day = localDay(s);
  const [links, set] = useState(existing?.links ?? []);
  const [filter, search] = useState('');
  const candidates = s.records.filter(
    (x) =>
      x.programme === s.active &&
      x.id !== existing?.id &&
      ['courses', 'skills', 'topic', 'projects'].includes(x.kind) &&
      x.title.toLowerCase().includes(filter.toLowerCase()),
  );
  const fields = (modules[kind].fields as Definition[]).map((f) =>
    typeof f === 'string'
      ? recordInput(f, f, /notes|answer|evidence|solution|feedback|achievement/i.test(f))
      : f.options
        ? choose(f.name, f.options)
        : number(f.name, f.name),
  );
  const values = {
    day: existing?.day ?? day,
    title:
      existing?.title ?? (kind === 'role' ? 'Java backend developer' : kind === 'attempt' ? (parent?.title ?? '') : ''),
    'Skill weight': '35',
    'Practice weight': '30',
    'Interview weight': '15',
    'Project weight': '20',
    'Weekly minutes': '600',
    'DSA target': '150',
    'Playback speed': '1',
    Confidence: '3',
    ...existing?.fields,
    ...preset,
  };
  return (
    <Form
      fields={[
        ...(kind === 'attempt' ? [] : [input('title', kind === 'role' ? 'Target role' : 'Title')]),
        dateInput(),
        ...fields,
        ...(kind === 'attempt' ? [choose('Time', ['Match logged time', 'Separate'], 'Same problem, date and minutes')] : []),
      ]}
      values={values}
      done={(v) =>
        save((s) => {
          const { title = parent?.title ?? '', day, ...f } = v;
          const row = existing ?? record(s, kind, title, day, {}, parent?.id);
          const next = saveLearning(s, {
            ...row,
            title,
            day,
            fields: { ...row.fields, ...f },
            links,
            updated: new Date().toISOString(),
          });
          return existing ? adjustLink(next,existing,next.records.find(x=>x.id===row.id)) : next;
        })
      }
      remove={
        existing ? () => save((s) => ({ ...adjustLink(s,existing), records: s.records.filter((x) => x.id !== existing.id) })) : undefined
      }
    >
      {parent && <Txt>{parent.title}</Txt>}
      {kind === 'attempt' && (
        <Txt>
          Independent with confidence 3 or higher advances the interval. Retry and assisted answers return tomorrow.
        </Txt>
      )}
      {['topic', 'ticket', 'projects', 'courses', 'assessment', 'study', 'chapter'].includes(kind) && (
        <>
          <Field label="Link course, skill, project or prerequisite topic" value={filter} onChangeText={search} />
          {candidates
            .filter((x) => links.includes(x.id) || filter)
            .slice(0, 15)
            .map((x) => (
              <Row
                key={x.id}
                title={x.title}
                body={modules[x.kind as ModuleKey].name}
                icon={links.includes(x.id) ? 'checkbox' : 'square-outline'}
                onPress={() => set(links.includes(x.id) ? links.filter((id) => id !== x.id) : [...links, x.id])}
              />
            ))}
        </>
      )}
    </Form>
  );
}
export function LearningDetail({ id }: { id: string }) {
  const { data: s, save } = useStore(),
    { show } = useDialog();
  const r = s.records.find((x) => x.id === id);
  if (!r) return null;
  const f = r.fields,
    kind = r.kind as ModuleKey,
    child = childType[kind],
    day = localDay(s);
  const p = learningProgress(s, r),
    a = careerStats(s, day),
    due = fieldDue(r);
  const finish = addDays(day, Math.min(36500, Math.ceil((p.left * 7) / a.week)));
  const pending = blockers(s, r);
  const plan = (date: string) =>
    show(
      'Schedule learning',
      <Form
        fields={[dateInput('date', 'Plan date'), number('minutes', 'Planned minutes')]}
        values={{ date, minutes: String(Math.min(60, p.left || 25)) }}
        done={(v) => save((s) => planLearning(s, r, v.date, +v.minutes))}
      >
        <Txt>{r.title} · added as a flexible career task</Txt>
      </Form>,
    );
  const kids = children(s, id);
  return (
    <>
      <Card>
        <Section title={modules[kind].name} />
        <Txt>{[f.Stage, f.Status, f.Topic, f.Role, due && 'Due ' + due].filter(Boolean).join(' · ') || r.day}</Txt>
        {['projects', 'courses', 'topic', 'ticket', 'chapter'].includes(kind) && (
          <>
            <Progress value={p.progress / 100} />
            <Txt>
              {p.progress}% · {hour(p.actual)} logged · {hour(p.left)} remaining
            </Txt>
            {!!p.left && (
              <Txt variant="small">
                At {hour(a.week)} per week, estimated finish {finish}
                {due && finish > due ? ' · ' + diffDays(due, finish) + ' days late' : ''}
              </Txt>
            )}
            {!!p.left && !!due && finish > due && (
              <Txt>To catch up · {Math.ceil(p.left / Math.max(1, diffDays(day, due) + 1))} min per day</Txt>
            )}
            {p.next && (
              <Button
                label={'Resume · ' + p.next.title}
                mode="secondary"
                onPress={() => show(p.next!.title, <LearningDetail id={p.next!.id} />)}
              />
            )}
          </>
        )}
        {pending.length > 0 && <Txt>Complete first · {pending.map((x) => x.title).join(', ')}</Txt>}
        {r.links?.map((link) => (
          <Txt key={link} variant="small">
            Linked · {s.records.find((x) => x.id === link)?.title}
          </Txt>
        ))}
        <View style={styles.wrap}>
          {child && (
            <Button
              label={kindTitle[child]!}
              onPress={() => show(kindTitle[child]!, <LearningForm kind={child} parent={r} />)}
            />
          )}
          {!r.plan && !['attempt', 'assessment', 'study'].includes(kind) && (
            <Button label="Add to plan" mode="secondary" disabled={!!pending.length} onPress={() => plan(day)} />
          )}
          {!['attempt', 'assessment'].includes(kind) && (
            <Button
              label="Edit details"
              mode="text"
              onPress={() => show('Edit ' + r.title, <LearningForm kind={kind} existing={r} />)}
            />
          )}
        </View>
        {['courses', 'certifications'].includes(kind) && (
          <>
            <Txt>Certificate</Txt>
            <AttachmentEditor
              photoOnly={false}
              name={r.attachment ?? ''}
              update={(name) =>
                save((s) => ({
                  ...s,
                  records: s.records.map((x) => (x.id === id ? { ...x, attachment: name || undefined } : x)),
                }))
              }
            />
          </>
        )}
      </Card>
      {kind === 'skills' && (
        <Card>
          <Txt>
            {+f.Current >= (+f.Target || 5)
              ? 'Maintain with a monthly assessment'
              : 'Next step · ' +
                (!f.Evidence
                  ? 'Attach evidence to an assessment'
                  : 'Use a project to practise ' + r.title + ' and reassess')}
          </Txt>
          <Txt>
            Monthly ratings · {f.Current || '—'} / {f.Target || 5}
          </Txt>
          <Trend
            label="Skill assessments"
            values={Array.from(
              new Map(
                kids
                  .filter((x) => x.kind === 'assessment')
                  .sort((a, b) => a.day.localeCompare(b.day))
                  .map((x) => [x.day.slice(0, 7), +x.fields.Rating]),
              ).values(),
            )}
          />
        </Card>
      )}
      {kind === 'projects' && <Board parent={r} />}
      {kind === 'applications' && <Offer row={r} />}
      {kids.length > 0 && (
        <Card>
          <Section title="History & progress" />
          <Page
            rows={kids}
            render={(x) => (
              <Row
                key={x.id}
                title={x.title}
                body={[
                  x.day,
                  x.fields.Module,
                  x.fields.Result,
                  x.fields.Rating,
                  x.fields.Status,
                  minutes(x) ? minutes(x) + ' min' : '',
                  estimate(x) ? estimate(x) + ' min planned' : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => show(x.title, <LearningDetail id={x.id} />)}
              />
            )}
          />
        </Card>
      )}
      <Card>
        {Object.entries(f)
          .filter(
            ([key, v]) =>
              v && (!s.prefs?.privacy || !/(pay|compensation|equity|bonus|fixed|relocation|offer)/i.test(key)),
          )
          .map(([k, v]) => (
            <Row key={k} title={k} body={v} />
          ))}
      </Card>
    </>
  );
}
function Practice() {
  const s = useStore((x) => x.data),
    day = localDay(s),
    { c } = useTheme(),
    { show } = useDialog();
  const p = practiceStats(s, day);
  const [selected, set] = useState(day);
  return (
    <>
      <Txt variant="small">
        12 weeks · {p.current} day streak · best {p.best}
      </Txt>
      {Array.from({ length: 6 }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 3 }}>
          {Array.from({ length: 14 }, (_, j) => {
            const d = addDays(day, i * 14 + j - 83),
              n = p.dates.get(d) ?? 0;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={d + ' · ' + n}
                onPress={() => set(d)}
                style={{
                  backgroundColor: n ? c.gold : c.line,
                  opacity: n ? Math.min(1, 0.35 + n * 0.2) : 1,
                  flex: 1,
                  aspectRatio: 1,
                  borderRadius: 3,
                }}
              />
            );
          })}
        </View>
      ))}
      <Txt variant="small">
        {selected} · {p.dates.get(selected) ?? 0} attempts
      </Txt>
      <Button
        label="Practice report"
        mode="secondary"
        onPress={() =>
          show(
            'Practice report',
            <>
              <Txt>
                {p.average} min average · {p.first == null ? '—' : p.first + '%'} first try ·{' '}
                {p.retention == null ? '—' : p.retention + '%'} retained
              </Txt>
              {['Easy', 'Medium', 'Hard'].map((k) => (
                <Row
                  key={k}
                  title={k}
                  body={
                    s.records.filter((x) => x.programme === s.active && x.kind === 'dsa' && x.fields.Difficulty === k)
                      .length + ' problems'
                  }
                />
              ))}
              <Section title="Patterns to revisit" />
              <Txt variant="small">Mastery requires an independent solution with confidence of at least 4.</Txt>
              {p.patterns.map((x) => (
                <View key={x.name}>
                  <Txt>
                    {x.name} · {x.mastered}/{x.total}
                  </Txt>
                  <Progress value={x.mastered / x.total} />
                </View>
              ))}
            </>,
          )
        }
      />
    </>
  );
}
function Radar({ rows }: { rows: R[] }) {
  const { c } = useTheme();
  const top = [...rows]
    .sort(
      (a, b) =>
        (+a.fields.Current || 0) - (+a.fields.Target || 5) - ((+b.fields.Current || 0) - (+b.fields.Target || 5)),
    )
    .slice(0, 6);
  if (top.length < 3) return <Txt>Add three skills to compare targets.</Txt>;
  const xy = (i: number, n: number) => [
    100 + Math.sin((i * 2 * Math.PI) / top.length) * n * 17,
    100 - Math.cos((i * 2 * Math.PI) / top.length) * n * 17,
  ];
  const points = (key: string) =>
    top.map((r, i) => xy(i, +r.fields[key] || (key === 'Target' ? 5 : 0)).join(',')).join(' ');
  return (
    <>
      <Txt>Largest skill gaps · current vs target</Txt>
      <Svg viewBox="0 0 200 200" height={185} width="100%">
        {[1, 2, 3, 4, 5].map((n) => (
          <Circle key={n} cx={100} cy={100} r={n * 17} stroke={c.line} fill="none" />
        ))}
        {top.map((x, i) => (
          <Line key={x.id} x1={100} y1={100} x2={xy(i, 5)[0]} y2={xy(i, 5)[1]} stroke={c.line} />
        ))}
        <Polygon fill="none" points={points('Target')} stroke={c.sub} />
        <Polygon points={points('Current')} fill={c.tint} strokeWidth={2} stroke={c.gold} />
      </Svg>
      <Txt variant="small">Clockwise from top · {top.map((x) => x.title).join(' · ')}</Txt>
    </>
  );
}
function Board({ parent }: { parent?: R }) {
  const { data: s, save } = useStore(),
    { show } = useDialog();
  const items = s.records.filter(
    (x) => x.programme === s.active && x.kind === 'ticket' && (!parent || x.parent === parent.id),
  );
  const stages = ['Backlog', 'Doing', 'Testing', 'Done'];
  return (
    <>
      {!items.length && <Txt>Add a project task to start the board.</Txt>}
      {stages.map((stage) => (
        <Card key={stage}>
          <Section title={stage + ' · ' + items.filter((x) => x.fields.Stage === stage).length} />
          {items
            .filter((x) => x.fields.Stage === stage)
            .map((x) => (
              <View key={x.id}>
                <Row title={x.title} body={x.fields.Type} onPress={() => show(x.title, <LearningDetail id={x.id} />)} />
                <Segments
                  options={stages}
                  value={stage}
                  select={(Stage) =>
                    void save((s) => ({
                      ...s,
                      records: s.records.map((r) => (r.id === x.id ? { ...r, fields: { ...r.fields, Stage } } : r)),
                    }))
                  }
                />
              </View>
            ))}
        </Card>
      ))}
    </>
  );
}
function Offer({ row }: { row: R }) {
  const hidden = useStore((s) => s.data.prefs?.privacy),
    f = row.fields;
  const weights = useStore((s) => s.data.prefs?.offerWeights) ?? offerWeights;
  const score = weighted(
    offerFactors.map((k) => f[k]),
    weights,
  );
  return (
    <Card>
      <Row title={row.title} body={f.Role} end={<Badge label={score === null ? 'Rate offer' : score + ' / 100'} />} />
      {!hidden && (
        <Txt>
          {['Annual fixed', 'Variable pay', 'Joining bonus', 'Equity', 'Monthly take-home', 'Relocation cost']
            .filter((k) => f[k])
            .map((k) => k + ' ' + f[k])
            .join(' · ')}
        </Txt>
      )}
      <Txt variant="small">
        {[...offerFactors, 'Remote flexibility', 'Job stability'].map((k) => k + ' ' + (f[k] || '—')).join(' · ')}
      </Txt>
    </Card>
  );
}
function Jobs({ rows }: { rows: R[] }) {
  const { show } = useDialog();
  const { data, save } = useStore();
  const weights = settings(data).offerWeights ?? offerWeights;
  const interviews = rows.filter((r) =>
    ['Interview', 'Technical rounds', 'HR', 'Offer', 'Accepted'].includes(r.fields.Status),
  );
  const offers = rows.filter((x) => ['Offer', 'Accepted'].includes(x.fields.Status));
  return (
    <>
      <Txt>
        {rows.length} roles · {interviews.length} interview or later · {offers.length} offers
      </Txt>
      <Txt variant="small">
        {percent(offers.length, rows.filter((x) => !['Researching', 'Saved'].includes(x.fields.Status)).length)}%
        application to offer
      </Txt>
      <Button
        mode="text"
        label="Offer weights"
        onPress={() =>
          show(
            'Offer weights',
            <Form
              fields={offerFactors.map((k) => number(k, k + ' (%)'))}
              values={Object.fromEntries(offerFactors.map((k, i) => [k, String(weights[i])]))}
              done={(v) =>
                save((s) => ({ ...s, prefs: { ...settings(s), offerWeights: offerFactors.map((k) => Number(v[k])) } }))
              }
            >
              <Txt>Allocate 100 points across the five ratings.</Txt>
            </Form>,
          )
        }
      />
      <Button
        mode="secondary"
        label="Compare offers"
        onPress={() =>
          show(
            'Compare offers',
            <>
              {offers.length ? (
                offers.map((x) => <Offer key={x.id} row={x} />)
              ) : (
                <Txt>Move an application to Offer or Accepted to compare it here.</Txt>
              )}
            </>,
          )
        }
      />
    </>
  );
}
function Mock({ rows }: { rows: R[] }) {
  const { show } = useDialog();
  const [start, restart] = useState(Date.now),
    [now, set] = useState(Date.now),
    [reveal, toggle] = useState(false),
    [i, pick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const r = rows[i];
  if (!r) return <Txt>Add a question and answer to begin.</Txt>;
  const seconds = Math.floor((now - start) / 1000);
  return (
    <>
      <Txt variant="metric">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </Txt>
      <Txt>
        {r.fields.Topic} · {i + 1} / {rows.length}
      </Txt>
      <Txt variant="heading">{r.title}</Txt>
      {reveal ? (
        <>
          <Txt>{r.fields.Answer}</Txt>
          <Button
            label="Rate answer"
            onPress={() =>
              show(
                'Log attempt',
                <LearningForm
                  parent={r}
                  kind="attempt"
                  preset={{ Minutes: String(Math.max(1, Math.round(seconds / 60))) }}
                />,
              )
            }
          />
        </>
      ) : (
        <Button label="Reveal answer" onPress={() => toggle(true)} />
      )}
      <Button
        label="Next question"
        mode="secondary"
        onPress={() => {
          toggle(false);
          restart(Date.now());
          set(Date.now());
          pick((i + 1) % rows.length);
        }}
      />
    </>
  );
}
