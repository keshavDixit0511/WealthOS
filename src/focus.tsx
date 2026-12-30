import { Page } from './history';
import { useEffect, useState } from 'react';
import { View, Pressable } from 'react-native';
import { pillarIds, type State, type TaskOccurrence, todayKey } from './domain';
import { correctSession, duration, elapsed, startTimer, finishTimer, settings } from './productivity';
import { Button, Card, Row, Txt, useTheme, styles, Progress, Ring } from './ui';
import { Form, choose, input, Run, readable, useDialog } from './forms';
import { useStore } from './store';

function useClock() {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const poll = setInterval(() => set(Date.now()), 500);
    return () => clearInterval(poll);
  }, []);
  return now;
}
function display(t: NonNullable<State['timer']>, now: number) {
  const seconds = Math.max(0, Math.ceil((duration(t) ? duration(t) - elapsed(t, now) : elapsed(t, now)) / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}
export function TimerBar() {
  const timer = useStore((s) => s.data.timer);
  return timer ? <Running key={timer.id} t={timer} /> : null;
}
function Running({ t }: { t: NonNullable<State['timer']> }) {
  const now = useClock(),
    { show } = useDialog(),
    { c } = useTheme();
  const [error, set] = useState('');
  const due = !!duration(t) && elapsed(t, now) >= duration(t);
  useEffect(() => {
    if (due)
      void useStore
        .getState()
        .save((s) => (s.timer?.since === t.since ? finishTimer(s, t.id) : s))
        .catch((e) => set(readable(e)));
  }, [due, t.id, t.since]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Active focus"
      style={[styles.between, { width: '100%', maxWidth: 600, backgroundColor: c.tint, padding: 10 }]}
      onPress={() => show('Focus', <Focus />)}
    >
      <View style={{ flex: 1 }}>
        <Txt variant="small">
          {error || (!t.since ? 'Paused · ' : '') + (t.phase === 'Break' ? 'Break' : t.title.slice(0, 32))}
        </Txt>
      </View>
      <Txt color={c.gold}>{display(t, now)} ›</Txt>
    </Pressable>
  );
}
export function Focus({ row }: { row?: TaskOccurrence }) {
  const { data: s, save } = useStore();
  const { close } = useDialog(),
    { c } = useTheme();
  const t = s.timer,
    now = useClock();
  const [confirm, set] = useState(false);
  if (!t)
    return (
      <Form
        fields={[
          choose('mode', ['Pomodoro', 'Deep work', 'Stopwatch', 'Custom'], '25/5 · 50/10 · open ended · custom'),
          input('rounds', 'Cycles (1–12)', { numeric: true }),
          input('long', 'Long break every 4 cycles (min)', { numeric: true }),
          input('work', 'Work minutes', { numeric: true }),
          input('rest', 'Break minutes', { numeric: true }),
          input('title', 'Focus topic'),
          choose('pillar', pillarIds, 'Pillar'),
        ]}
        values={{ title: 'Focus session', pillar: 'discipline', work: '25', rest: '5', rounds: '1', long: '15' }}
        visible={(f, v) =>
          ['title', 'pillar'].includes(f.key)
            ? !row
            : ['rounds', 'long'].includes(f.key)
              ? v.mode === 'Pomodoro'
              : f.key === 'mode' || v.mode === 'Custom'
        }
        footer="Start focus"
        done={(v) =>
          save((s) =>
            startTimer(
              s,
              row,
              v.mode,
              v.mode === 'Stopwatch' ? 0 : v.mode === 'Pomodoro' ? 25 : v.mode === 'Deep work' ? 50 : +v.work,
              v.mode === 'Stopwatch' ? 0 : v.mode === 'Pomodoro' ? 5 : v.mode === 'Deep work' ? 10 : +v.rest,
              v.title,
              v.pillar as (typeof pillarIds)[number],
              Date.now(),
              +v.rounds,
              +v.long
            )
          )
        }
      >
        {row && <Row title={row.task.title} body="Time goes straight to this task and pillar." />}
        <Txt color={c.sub} variant="small">
          Timed sessions save automatically. Stopwatches save when you finish. Time follows your device clock.
        </Txt>
      </Form>
    );
  const update = (change: (t: typeof s.timer & object) => State['timer']) =>
    save((s) => (s.timer?.id === t.id ? { ...s, timer: change(s.timer) } : s));
  return (
    <>
      <Card style={{ alignItems: 'center' }}>
        <Txt variant="heading">{t.title}</Txt>
        <Ring
          size={204}
          progress={duration(t) ? elapsed(t, now) / duration(t) : 0}
          center={display(t, now)}
          label={t.since ? t.phase.toUpperCase() : 'PAUSED'}
        />
        <Txt>
          {t.mode} {t.rounds && ' · ' + t.cycle + '/' + t.rounds}
        </Txt>
      </Card>
      <Run
        label={t.since ? 'Pause' : 'Resume'}
        run={() => update((t) => ({ ...t, elapsed: elapsed(t, Date.now()), since: t.since ? 0 : Date.now() }))}
      />
      <Run
        label={t.phase === 'Break' ? 'End break' : 'Finish and log'}
        run={async () => {
          await save((s) => finishTimer(s, t.id));
          close();
        }}
      />
      {t.phase === 'Work' && (
        <>
          <Txt>Distractions · {t.distractions.length}</Txt>
          <View style={styles.wrap}>
            {['Phone', 'Noise', 'Interruption', 'Fatigue', 'Other'].map((x) => (
              <Run key={x} label={x} run={() => update((t) => ({ ...t, distractions: [...t.distractions, x] }))} />
            ))}
          </View>
        </>
      )}
      {confirm ? (
        <Run
          label="Confirm discard"
          danger
          run={async () => {
            await update(() => undefined);
            close();
          }}
        />
      ) : (
        <Button label="Discard session" mode="text" onPress={() => set(true)} />
      )}
    </>
  );
}
export function FocusCard() {
  const { show } = useDialog();
  const s = useStore((s) => s.data),
    day = todayKey(s.profile.zone);
  const minutes = s.sessions
    .filter((x) => x.programme === s.active && x.day === day)
    .reduce((a, b) => a + b.minutes, 0);
  return (
    <Card>
      <Row
        title="Focus timer"
        body={minutes + ' / ' + settings(s).target + ' min today'}
        icon="timer-outline"
        onPress={() => show('Focus', <Focus />)}
      />
      <Progress value={Math.min(1, minutes / settings(s).target)} />
      <Button mode="text" label="Focus history & targets" onPress={() => show('Focus history', <History />)} />
    </Card>
  );
}
function History() {
  const { data: s, save } = useStore(),
    { show } = useDialog(),
    today = todayKey(s.profile.zone);
  const rows = s.sessions.filter((x) => x.programme === s.active).reverse();
  return (
    <>
      {pillarIds.map((k) => (
        <Txt key={k}>
          {k} · {rows.filter((x) => x.day === today && x.pillar === k).reduce((n, x) => n + x.minutes, 0)} /{' '}
          {s.prefs?.targets?.[k] ?? '—'} min today
        </Txt>
      ))}
      <Txt>Tap a session to correct time. Set targets in Daily preferences.</Txt>
      {!rows.length && <Txt>Finish a session to see it here.</Txt>}
      <Page
        rows={rows}
        render={(r) => (
          <Row
            key={r.id}
            title={r.title}
            body={r.day + ' · ' + r.minutes + ' min · ' + r.mode + ' · ' + r.distractions.length + ' distractions'}
            onPress={() =>
              show(
                'Correct session',
                <Form
                  fields={[input('minutes', 'Actual minutes', { numeric: true })]}
                  values={{ minutes: String(r.minutes) }}
                  done={(v) => save((s) => correctSession(s, r.id, +v.minutes))}
                >
                  <Txt>
                    {r.record || r.task
                      ? 'Also updates linked activity time.'
                      : 'Legacy session only. Check independent activity separately.'}
                  </Txt>
                </Form>
              )
            }
          />
        )}
      />
    </>
  );
}
