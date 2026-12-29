import { AppState, NativeModules, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';
import type { AlertState } from './reminder-plan';
import { queueFor, type AlertData, type Health } from './alert-actions';
const device = NativeModules.WealthDevice;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function requestReminderPermission() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('wealth-reminders', {
      name: 'Programme reminders',
      importance: AndroidImportance.DEFAULT,
    });
  }
  const result = await Notifications.requestPermissionsAsync();
  return result.granted;
}
let pending = Promise.resolve();
let revision = 0;
let previousPrivacy: boolean | undefined;
export function refreshReminders(state: AlertState) {
  const id = ++revision;
  pending = pending
    .catch(() => {})
    .then(async () => {
      if (id !== revision) return;
      const enabled = state.reminderPermission && (await Notifications.getPermissionsAsync()).granted;
      const privacy = !!(state.prefs?.privacy || state.profile.lock);
      const clear = !state.reminderPermission || (privacy && !previousPrivacy);
      const { rows, active } = enabled ? queueFor(state, new Date(), device ? 256 : 54) : { rows: [], active: [] };
      if (device) await device.sync(JSON.stringify(rows), !state.reminderPermission, JSON.stringify(active), privacy);
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      const desired = new Map((device ? [] : rows).map((r) => [r.key, r]));
      for (const row of scheduled) {
        if (enabled && row.identifier === 'snooze:device-test') continue;
        const current = desired.get(row.identifier);
        if (
          current &&
          current.title === row.content.title &&
          current.body === row.content.body &&
          current.data.route === row.content.data?.route
        )
          desired.delete(row.identifier);
        else await Notifications.cancelScheduledNotificationAsync(row.identifier);
      }
      if (clear && (!device || !state.reminderPermission || previousPrivacy === false))
        await Notifications.dismissAllNotificationsAsync();
      previousPrivacy = privacy;
      if (device) return;
      const categories = new Set<string>();
      for (const row of desired.values()) {
        const category = row.data.task ? 'wealthTask' : row.data.daily ? 'wealthPlan' : undefined;
        if (category && !categories.has(category)) {
          await Notifications.setNotificationCategoryAsync(
            category,
            row.buttons.map((b) => ({ identifier: b.action, buttonTitle: b.label, options: { opensAppToForeground: true } }))
          );
          categories.add(category);
        }
        await Notifications.scheduleNotificationAsync({
          identifier: row.key,
          content: { title: row.title, body: row.body, categoryIdentifier: category, data: row.data },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(row.at),
            channelId: 'wealth-reminders',
          },
        });
      }
    });
  return pending;
}
export const snooze = (id: string, title: string, route: string, minutes = 15) =>
  Notifications.scheduleNotificationAsync({
    identifier: 'snooze:' + id,
    content: { title, body: 'Snoozed programme reminder', data: { route } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: minutes * 60,
      channelId: 'wealth-reminders',
    },
  });

export function onReminderOpen(callback: (data: AlertData, choice: string) => void) {
  let live = true;
  const consume = async () => {
    if (!device || !live) return;
    const raw = await device.consume();
    if (raw && live) {
      const tap = JSON.parse(raw);
      callback(tap.data, tap.choice);
    }
  };
  const read = (response: Notifications.NotificationResponse | null) => {
    const data = response?.notification.request.content.data;
    if (response && typeof data?.route === 'string') {
      Notifications.clearLastNotificationResponse();
      callback(data as AlertData, response.actionIdentifier);
    }
  };
  const check = () => void consume().catch(() => console.warn('Reminder could not be opened.'));
  check();
  read(Notifications.getLastNotificationResponse());
  const sub = Notifications.addNotificationResponseReceivedListener(read);
  const resume = AppState.addEventListener('change', (v) => {
    if (v === 'active') check();
  });
  return () => {
    live = false;
    sub.remove();
    resume.remove();
  };
}
export async function health(): Promise<Health> {
  await pending.catch(() => {});
  const granted = (await Notifications.getPermissionsAsync()).granted;
  return device
    ? { ...JSON.parse(await device.health()), granted }
    : { granted, history: [], count: (await Notifications.getAllScheduledNotificationsAsync()).length };
}
export async function diagnostics() {
  const h = await health();
  return (h.granted && !h.muted ? 'Permission granted' : 'Notifications blocked') + ' · ' + h.count + ' scheduled';
}
