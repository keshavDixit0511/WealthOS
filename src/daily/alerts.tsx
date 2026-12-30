import { useEffect, useMemo, useState } from 'react';
import { AppState, Linking, Platform, Switch, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  addDays,
  uid,
  defaultPlanning,
  planOccurrences,
  todayKey,
  actionableTask,
  taskStatus,
  type State,
} from '../domain';
import { displayTime } from '../planner';
import { snoozed } from './agenda';
import { entries, pending } from './plans';
import { queueFor, type Health } from '../alert-actions';
import { useDialog } from '../forms';
import { health, requestReminderPermission } from '../notify';
import { PickerField } from '../pickers';
import { settings, localClock } from '../productivity';
import { inQuietHours } from '../reminder-plan';
import { useStore } from '../store';
import { Button, Card, Field, Row, Section, Txt, styles, useTheme } from '../ui';
import { Choice, dateText, Hint, Switcher, useMinute, useSubmit } from './shared';
import { Nudge } from './reminders';

export function Toggle({ title, on, set }: { title: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <View style={[styles.between, { minHeight: 48 }]}>
      <Txt style={{ flex: 1 }}>{title}</Txt>
      <Switch accessibilityLabel={title} value={on} onValueChange={set} />
    </View>
  );
}
function Preferences() {
  const s = useStore((x) => x.data);
  const [p, edit] = useState(settings(s)),
    [b, bill] = useState(s.planning ?? defaultPlanning);
  const [lead, setLead] = useState(String(p.lead)),
    [minutes, setMinutes] = useState(String(p.snooze));
  const { error, submit } = useSubmit();
  const patch = (item: Partial<typeof p>) => edit({ ...p, ...item });
  const style = p.style ?? 'Balanced';
  return (
    <>
      <Txt>How often should we remind you?</Txt>
      <Switcher
        options={['Minimal', 'Balanced', 'Strict'] as const}
        value={style}
        select={(style) => patch({ style })}
      />
      <Hint>
        {style === 'Minimal'
          ? 'Only at the times you choose.'
          : style === 'Balanced'
            ? 'Timed tasks get a heads-up, a start alert and one follow-up if still open.'
            : 'Balanced plus two more checks, 30 minutes apart. Single-time habits also get two follow-ups.'}
      </Hint>
      <Toggle title="Timed tasks, career reviews and backups" on={p.alerts} set={(alerts) => patch({ alerts })} />
      {style !== 'Minimal' && (
        <Field label="Minutes before tasks (0–180)" keyboardType="number-pad" value={lead} onChangeText={setLead} />
      )}
      <Field label="Snooze minutes" keyboardType="number-pad" value={minutes} onChangeText={setMinutes} />
      <Toggle title="Focus and break timers" on={p.focusAlerts} set={(focusAlerts) => patch({ focusAlerts })} />
      {(['morning', 'evening'] as const).map((key) => (
        <View key={key}>
          <Toggle
            title={key === 'morning' ? 'Morning plan' : 'Evening check-in'}
            on={p[key] !== undefined}
            set={(v) => patch({ [key]: v ? (key === 'morning' ? '08:00' : '20:00') : undefined })}
          />
          {p[key] !== undefined && (
            <PickerField
              label={key === 'morning' ? 'Morning time' : 'Evening time'}
              kind="time"
              value={p[key]}
              onChangeText={(v) => patch({ [key]: v })}
            />
          )}
        </View>
      ))}
      <Toggle title="Payments due" on={b.notify} set={(notify) => bill({ ...b, notify })} />
      {b.notify && (
        <>
          <PickerField
            kind="time"
            label="Payment reminder time"
            value={b.time}
            onChangeText={(time) => bill({ ...b, time })}
          />
          <Toggle title="Also one day before" on={!!p.billLead} set={(billLead) => patch({ billLead })} />
        </>
      )}
      <Toggle title="Hide names and amounts" on={p.privacy} set={(privacy) => patch({ privacy })} />
      <Toggle title="Show streaks in History" on={!!p.streaks} set={(streaks) => patch({ streaks })} />
      {Platform.OS === 'android' && (
        <Toggle title="Today widget with Done button" on={!!p.widget} set={(widget) => patch({ widget })} />
      )}
      <Hint>
        Quiet hours {s.quietStart} – {s.quietEnd}.{' '}
        {s.reminderPermission ? '' : 'Enable notifications in Reminders for delivery.'}{' '}
        {p.privacy || s.profile.lock ? 'Privacy or app lock hides the widget.' : ''}
      </Hint>
      {error}
      <Button
        label="Save preferences"
        onPress={() =>
          submit(async () => {
            if (
              [p.morning, p.evening, b.notify ? b.time : undefined].some(
                (t) => t !== undefined && inQuietHours(t, s.quietStart, s.quietEnd)
              )
            )
              throw Error('Choose a time outside quiet hours.');
            if (
              !lead.trim() ||
              +lead < 0 ||
              +lead > 180 ||
              !Number.isInteger(+lead) ||
              !Number.isInteger(+minutes) ||
              +minutes < 1 ||
              +minutes > 1440
            )
              throw Error('Check the advance notice and snooze minutes.');
            const grant =
              !s.reminderPermission &&
              Platform.OS !== 'web' &&
              (p.alerts || p.focusAlerts || b.notify || !!p.morning || !!p.evening) &&
              (await requestReminderPermission());
            await useStore.getState().save((x) => ({
              ...x,
              reminderPermission: x.reminderPermission || grant,
              prefs: { ...p, lead: +lead, snooze: +minutes },
              planning: { ...(x.planning ?? defaultPlanning), notify: b.notify, time: b.time },
            }));
          })
        }
      />
    </>
  );
}

function Schedule({ history, mode }: { history?: Health['history']; mode?: string }) {
  const s = useStore((x) => x.data);
  const router = useRouter();
  const { close, show } = useDialog();
  const now = useMinute();
  const [limit, more] = useState(12);
  const [missed, filter] = useState(mode === 'Missed');
  const rows = useMemo(
    () =>
      history
        ? history
            .slice()
            .reverse()
            .filter((r) => !missed || ['Missed', 'Blocked', 'Dismissed'].includes(r.status))
        : queueFor(s, new Date(now), Platform.OS === 'android' ? 256 : 54).rows.filter(
            (r) => !mode || !!snoozed(s, r) === (mode === 'Snoozed')
          ),
    [s, history, missed, mode, now]
  );
  const today = todayKey(s.profile.zone);
  const { c } = useTheme();
  function open(data: (typeof rows)[number]['data']) {
    if (data.date === today && s.reminderPermission) {
      const row = entries(s.daily?.plans ?? [], today).find((r) => r.a.id === data.daily);
      if (row && pending(row.p, row.a, today)) return show('Plan reminder', <Nudge row={row} />);
      const task = planOccurrences(s, today).find((r) => r.task.id === data.task && r.original === data.original);
      if (task && actionableTask(taskStatus(s, task.task, task.original)))
        return show('Task reminder', <Nudge task={task} />);
    }
    close();
    if (data.daily || data.task) router.navigate({ pathname: '/history', params: { day: data.date, visit: uid() } });
    else router.navigate(data.route as Href);
  }
  return (
    <>
      {!mode &&
        (history ? (
          <Toggle title="Missed, blocked or dismissed only" on={missed} set={filter} />
        ) : (
          <Hint>
            Preview in {s.profile.zone}. Reopen WealthOS regularly to refill the schedule. Quiet hours are excluded.
          </Hint>
        ))}
      {!rows.length && (
        <Txt>
          {mode === 'Snoozed' ? 'Nothing snoozed.' : history ? 'No matching reminders.' : 'No upcoming reminders.'}
        </Txt>
      )}
      {rows.slice(0, limit).map((r, i) => {
        const day = r.data.date;
        const time = displayTime(localClock(s.profile.zone, new Date(r.at)));
        const title = s.profile.lock || s.prefs?.privacy ? 'WealthOS reminder' : r.title;
        const status = 'status' in r && typeof r.status === 'string' ? r.status : '';
        if (!mode)
          return (
            <Row
              key={r.key}
              title={title}
              body={dateText(day) + ' · ' + time + (status ? ' · ' + status : '')}
              onPress={() => open(r.data)}
            />
          );
        return (
          <View key={r.key} style={{ gap: 5 }}>
            {(!i || rows[i - 1].data.date !== day) && (
              <Section
                title={
                  day === today
                    ? 'Today'
                    : day === addDays(today, 1)
                      ? 'Tomorrow'
                      : day === addDays(today, -1)
                        ? 'Yesterday'
                        : dateText(day)
                }
              />
            )}
            <Card style={{ paddingVertical: 4 }}>
              <Row
                title={title}
                body={status || undefined}
                icon={
                  r.data.daily ? 'repeat-outline' : r.data.task ? 'checkmark-circle-outline' : 'notifications-outline'
                }
                color={status ? c.amber : r.data.daily ? c.purple : c.gold}
                end={
                  <Txt variant="small" color={c.sub}>
                    {time}
                  </Txt>
                }
                onPress={() => open(r.data)}
              />
            </Card>
          </View>
        );
      })}
      {rows.length > limit && <Button label="Show more" mode="secondary" onPress={() => more(limit + 12)} />}
    </>
  );
}
export function AlertCenter({ enabled }: { enabled: State['reminderPermission'] }) {
  const { show } = useDialog();
  const [h, set] = useState<Health>();
  const [error, fail] = useState('');
  useEffect(() => {
    const check = () =>
      void health()
        .then(set)
        .catch(() => fail('Unable to read notification status.'));
    check();
    const sub = AppState.addEventListener('change', (v) => {
      if (v === 'active') check();
    });
    return () => sub.remove();
  }, [enabled]);
  const settingsLink = () => Linking.openSettings().catch(() => fail('Open WealthOS in phone settings.'));
  return (
    <>
      {h && Platform.OS !== 'web' && (
        <Card>
          <Txt>
            {!enabled ? 'Reminders off' : h.granted && !h.muted ? h.count + ' scheduled' : 'Notifications blocked'}
          </Txt>
          {h.exact === false && (
            <>
              <Txt variant="small">Android may delay alerts. Precise timing is optional.</Txt>
              <Button
                label="Alarms & reminders"
                mode="secondary"
                onPress={() => Linking.sendIntent('android.settings.REQUEST_SCHEDULE_EXACT_ALARM').catch(settingsLink)}
              />
            </>
          )}
          {(h.restricted || h.optimized) && (
            <Txt variant="small">
              {h.restricted ? 'Background activity restricted.' : 'Battery optimisation may delay alerts.'}
            </Txt>
          )}
          <Button label="Open phone settings" mode="text" onPress={settingsLink} />
        </Card>
      )}
      {!!error && <Txt>{error}</Txt>}
      <Choice
        title="Reminder preferences"
        value="Tasks, habits, bills"
        open={() => show('Reminder preferences', <Preferences />)}
      />
      <Choice title="Upcoming reminders" open={() => show('Upcoming reminders', <Schedule />)} />
      {h?.exact !== undefined && (
        <Choice
          title="Reminder history"
          value="Last 100"
          open={() => show('Reminder history', <Schedule history={h.history} />)}
        />
      )}
    </>
  );
}

export function Inbox({ manage }: { manage: () => void }) {
  const [mode, set] = useState('Upcoming');
  const [log, update] = useState<Health['history']>([]);
  const enabled = useStore((s) => s.data.reminderPermission);
  const [available, supported] = useState(Platform.OS === 'android');
  useEffect(() => {
    let alive = true;
    const check = () =>
      void health()
        .then((h) => {
          if (alive) {
            update(h.history);
            supported(h.exact !== undefined || h.history.length > 0);
          }
        })
        .catch(() => {
          if (alive) supported(false);
        });
    check();
    const sub = AppState.addEventListener('change', (x) => {
      if (x === 'active') check();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return (
    <>
      <Switcher options={['Upcoming', 'Missed', 'Snoozed']} value={mode} select={set} />
      <Choice
        title="Reminder settings"
        icon="settings-outline"
        value={enabled && Platform.OS !== 'web' ? 'On' : 'Off'}
        open={manage}
      />
      {mode === 'Missed' && !available ? (
        <Hint>Missed, blocked and dismissed alerts appear here on supported Android devices.</Hint>
      ) : (
        <>
          {mode === 'Upcoming' && (!enabled || Platform.OS === 'web') && (
            <Hint>Schedule preview only. Enable notifications on your phone for delivery.</Hint>
          )}
          <Schedule key={mode} history={mode === 'Missed' ? log : undefined} mode={mode} />
        </>
      )}
    </>
  );
}
