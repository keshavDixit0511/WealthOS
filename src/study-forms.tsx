import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { AttachmentEditor } from './attachment-editor';
import { addDays, timeSchema, validDay, type RecordItem as R } from './domain';
import { Form, Run, input, dateInput, timeInput, choose, useDialog } from './forms';
import { startTimer } from './productivity';
import { requestReminderPermission } from './notify';
import { inQuietHours } from './reminder-plan';
import { useStore } from './store';
import { Button, Card, Txt, styles, useTheme } from './ui';
import { Hint, useSubmit, useToday } from './daily/shared';
import { addStudy } from './study-log';
import { saveSubject, studyData, changeStudy, confidence, putStudy, removeStudy, review, type Study } from './study';

const num = (key: string, label: string) => input(key, label, { numeric: true });
const save = useStore.getState().save;
function topics(d: Study, node?: R, optional = false) {
  const options = d.nodes.map(d.label);
  if (optional) options.push(options.includes('No subject') ? 'No subject (unlinked)' : 'No subject');
  const index = node ? d.nodes.indexOf(node) : optional ? options.length - 1 : 0;
  return {
    field: { ...choose('topic', options, 'Subject or topic'), compact: true },
    value: options[index],
    find: (v: string) => d.nodes[options.indexOf(v)],
  };
}
export function QuickStudy() {
  const today = useToday();
  const { records, active } = useStore.getState().data;
  const d = studyData(records, active, today);
  return <Session d={d} node={d.byId.get(d.logs[0]?.parent ?? '') ?? d.pending[0]} manual />;
}
export function Session({ d, node, manual = false }: { d: Study; node?: R; manual?: boolean }) {
  const pick = topics(d, node, true);
  return (
    <Form
      fields={[
        ...(d.nodes.length ? [pick.field] : []),
        ...(manual
          ? [
              num('Minutes', 'Minutes'),
              { ...dateInput(), extra: true },
              { ...timeInput('Time', 'Start time (optional)'), extra: true },
              input('Notes', 'Where did you stop?', { multiline: true, extra: true }),
            ]
          : [
              choose('mode', ['Stopwatch', 'Pomodoro', 'Countdown'], 'Timer'),
              num('work', 'Minutes'),
              num('rounds', '25 min study + 5 min break · Cycles (1–12)'),
            ]),
      ]}
      values={{ topic: pick.value, day: d.today, work: '25', rounds: '1' }}
      visible={(f, v) => (f.key === 'rounds' ? v.mode === 'Pomodoro' : f.key !== 'work' || v.mode === 'Countdown')}
      footer={manual ? 'Save session' : 'Start timer'}
      done={(v) =>
        save((s) => {
          const selected = pick.find(v.topic);
          if (manual) return addStudy(s, selected?.id, v.day, +v.Minutes, v.Time, v.Notes);
          const pomo = v.mode === 'Pomodoro',
            work = pomo ? 25 : v.mode === 'Stopwatch' ? 0 : +v.work;
          if (!Number.isInteger(work) || work < 0) throw Error('Enter whole minutes.');
          const next = startTimer(
            s,
            undefined,
            v.mode,
            work,
            pomo ? 5 : 0,
            selected?.title ?? 'Study',
            'career',
            Date.now(),
            +v.rounds
          );
          return { ...next, timer: { ...next.timer!, studyId: selected?.id } };
        })
      }
    />
  );
}
export function Preferences({ d }: { d: Study }) {
  const old = d.prefs;
  const { quietStart, quietEnd } = useStore.getState().data;
  return (
    <Form
      values={{ Target: String(d.target), ...old?.fields }}
      fields={[
        num('Target', 'Daily target in minutes'),
        timeInput('Session', 'Study reminder'),
        timeInput('Revision', 'When reviews are due'),
        timeInput('Exam', 'Exam alerts · 7 days, 1 day and exam day'),
      ]}
      done={async (fields) => {
        const times = [fields.Session, fields.Revision, fields.Exam].filter(Boolean);
        for (const t of times) {
          timeSchema.parse(t);
          if (inQuietHours(t, quietStart, quietEnd))
            throw Error('Choose a time outside quiet hours (' + quietStart + ' – ' + quietEnd + ').');
        }
        const enabled = times.length > 0 && Platform.OS !== 'web';
        if (enabled && !(await requestReminderPermission()))
          throw Error('Allow notifications in device settings or clear the times.');
        await save((s) => ({
          ...putStudy(s, 'studyPrefs', 'Study settings', d.today, fields, undefined, old),
          reminderPermission: enabled || s.reminderPermission,
        }));
      }}
    >
      <Hint>
        Leave any time blank to turn that alert off.{' '}
        {Platform.OS === 'web' ? 'Notifications work in the mobile app.' : 'Quiet hours apply.'}
      </Hint>
    </Form>
  );
}
export function NodeForm({ d, parent, level, old }: { d: Study; parent?: R; level: string; old?: R }) {
  const links =
    useStore((s) => s.data.daily?.plans)?.flatMap((p) =>
      p.actions
        .filter((a) => !a.until && a.mode === 'Time')
        .map((a) => ({ id: a.id, label: p.title + ' · ' + a.title }))
    ) ?? [];
  const create = 'Create a daily plan';
  const options = ['No linked plan', create, ...links.map((x) => x.label)];
  return (
    <Form
      fields={[
        input('title', level === 'Subject' ? 'Subject, course or exam' : level + ' name'),
        { ...num('Estimate', 'Estimated minutes'), extra: !old },
        ...(level === 'Subject'
          ? [
              { ...choose('plan', options, 'Add minutes to Plans on scheduled days'), compact: true, extra: !old },
              num('target', 'Daily plan in minutes'),
            ]
          : []),
      ]}
      values={{
        title: old?.title ?? '',
        Estimate: old?.fields.Estimate ?? '30',
        target: '30',
        plan: links.find((x) => x.id === old?.fields.Action)?.label ?? options[0],
      }}
      visible={(f, v) => f.key !== 'target' || v.plan === create}
      remove={old ? () => save((s) => removeStudy(s, old)) : undefined}
      done={(v) =>
        save((s) => {
          const fields = { ...old?.fields, Level: level, Estimate: v.Estimate };
          if (parent) return putStudy(s, 'syllabus', v.title, old?.day ?? d.today, fields, parent.id, old);
          return saveSubject(
            s,
            v.title,
            d.today,
            { ...fields, Action: links.find((x) => x.label === v.plan)?.id ?? '' },
            old,
            v.plan === create ? +v.target : undefined
          );
        })
      }
    >
      {parent && <Txt>{d.label(parent)}</Txt>}
    </Form>
  );
}
export function PlanForm({ d, root }: { d: Study; root: R }) {
  const { close } = useDialog();
  const f = root.fields;
  return (
    <Form
      fields={[
        dateInput('Deadline', 'Exam date or deadline'),
        input('hours', 'Hours available per day', { placeholder: '1.5' }),
      ]}
      values={{ Deadline: f.Deadline ?? '', hours: String(+(Number(f.Capacity || 60) / 60).toFixed(3)) }}
      footer="Plan my study"
      done={(v) =>
        save((s) => {
          const cap = Math.round(Number(v.hours.replace(',', '.')) * 60);
          if (!validDay(v.Deadline) || v.Deadline < d.today) throw Error('Choose today or a future deadline.');
          if (!Number.isInteger(cap) || cap < 1 || cap > 1440) throw Error('Enter up to 24 hours a day.');
          return putStudy(
            s,
            'syllabus',
            root.title,
            d.today,
            { ...f, Deadline: v.Deadline, Capacity: String(cap) },
            undefined,
            root
          );
        })
      }
    >
      <Hint>
        {root.title} · We spread unfinished topics across the days left, including the deadline. Adjust each topic’s
        estimate in Edit.
      </Hint>
      {f.Deadline && (
        <Run
          label="Clear schedule"
          danger
          run={async () => {
            await save((s) => changeStudy(s, root, { ...f, Deadline: '', Capacity: '' }));
            close();
          }}
        />
      )}
    </Form>
  );
}
export function Material({
  d,
  node,
  kind,
  old,
}: {
  d: Study;
  node?: R;
  kind: 'studyNote' | 'studyCard' | 'mockTest';
  old?: R;
}) {
  const [file, setFile] = useState(old?.attachment ?? '');
  const pick = topics(d, node);
  const test = kind === 'mockTest',
    card = kind === 'studyCard';
  const fields = test
    ? [
        num('Correct', 'Correct answers'),
        num('Total', 'Questions attempted'),
        input('Mistakes', 'What to practise (optional)', { multiline: true }),
        { ...dateInput(), extra: true },
      ]
    : card
      ? [input('Answer', 'Answer', { multiline: true })]
      : [
          input('Notes', 'Notes (optional)', { multiline: true }),
          input('Link', 'Website, YouTube or bookmark (optional)', { placeholder: 'https://' }),
        ];
  return (
    <Form
      fields={[pick.field, input('title', test ? 'Test name' : card ? 'Question' : 'Title'), ...fields]}
      values={{ topic: pick.value, title: old?.title ?? '', day: old?.day ?? d.today, ...old?.fields }}
      remove={old ? () => save((s) => removeStudy(s, old)) : undefined}
      done={({ topic, title, day, ...f }) =>
        save((s) => {
          if (day && day > d.today) throw Error('Choose today or earlier.');
          if (card) {
            f.Due = old?.fields.Due ?? d.today;
            if (old?.fields.Stage) f.Stage = old.fields.Stage;
          }
          if (f.Link) f.Link = f.Link.trim();
          return putStudy(s, kind, title, day ?? old?.day ?? d.today, f, pick.find(topic)?.id, old, file || undefined);
        })
      }
    >
      {kind === 'studyNote' && (
        <>
          {old?.fields.Link && <Run label="Open link" run={() => Linking.openURL(old.fields.Link)} />}
          <AttachmentEditor study name={file} photoOnly={false} update={async (v) => setFile(v)} />
        </>
      )}
    </Form>
  );
}
export function Recall({ d, row }: { d: Study; row: R }) {
  const [revealed, reveal] = useState(false);
  const { show } = useDialog();
  const { submit, error } = useSubmit();
  const card = row.kind === 'studyCard',
    node = card ? d.byId.get(row.parent!) : row;
  const { c } = useTheme();
  return (
    <>
      <Txt variant="small" color={c.sub}>
        {node && d.label(node)}
      </Txt>
      <Card>
        <Txt variant="heading">{card ? row.title : 'What can you remember?'}</Txt>
        {!revealed ? (
          <Button label={card ? 'Show answer' : 'Check my recall'} onPress={() => reveal(true)} />
        ) : (
          <>
            {card && <Txt>{row.fields.Answer}</Txt>}
            {!card &&
              d.rows
                .filter((r) => r.kind === 'studyNote' && r.parent === row.id && r.fields.Notes)
                .map((r) => <Txt key={r.id}>{r.fields.Notes}</Txt>)}
            <Txt variant="small">How did it go? Your choice sets the next review.</Txt>
            <View style={styles.wrap}>
              {confidence.map((a) => (
                <Button
                  label={a}
                  key={a}
                  mode={a === 'Good' ? 'gold' : 'secondary'}
                  onPress={() => submit(() => save((s) => changeStudy(s, row, review(row, d.today, a))))}
                />
              ))}
            </View>
            {error}
          </>
        )}
      </Card>
      {card && (
        <Button
          mode="text"
          label="Edit flashcard"
          onPress={() => show('Edit flashcard', <Material d={d} node={node} kind="studyCard" old={row} />)}
        />
      )}
    </>
  );
}
export function toggleTopic(row: R, day: string) {
  const done = !row.fields.Done;
  return save((s) =>
    changeStudy(s, row, {
      ...row.fields,
      Done: done ? day : '',
      Due: done ? row.fields.Due || addDays(day, 1) : '',
      Stage: done ? row.fields.Stage || '0' : '0',
    })
  );
}
