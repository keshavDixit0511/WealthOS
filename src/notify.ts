import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';
import type { NotificationState } from './reminder-plan';
import { reminderPlan, withBillReminders } from './reminder-plan';

Notifications.setNotificationHandler({ handleNotification: async () => ({
  shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
}) });

export async function requestReminderPermission() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('wealth-reminders', {
      name: 'Programme reminders', importance: AndroidImportance.DEFAULT,
    });
  }
  const result = await Notifications.requestPermissionsAsync();
  return result.granted;
}
let pending = Promise.resolve();
export function refreshReminders(state: NotificationState) {
  pending = pending.catch(() => {}).then(async () => {
    const now=new Date();
    const desired = state.reminderPermission && (await Notifications.getPermissionsAsync()).granted ? reminderPlan(withBillReminders(state,now),now) : [];
    const identifiers = new Map(desired.map(row => [row.reminder.id + ':' + row.day + ':' + row.at,row]));
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const keep = new Set<string>();
    for (const row of scheduled) {
      if (row.identifier.startsWith('snooze:') && state.reminderPermission) continue;
      const current = identifiers.get(row.identifier);
      if (!identifiers.has(row.identifier) || current?.reminder.title !== row.content.title || current?.reminder.route !== row.content.data?.route) {
        await Notifications.cancelScheduledNotificationAsync(row.identifier);
      } else keep.add(row.identifier);
    }
    for (const { reminder, day, at } of desired) {
      const identifier = reminder.id + ':' + day + ':' + at;
      if (keep.has(identifier)) continue;
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title: reminder.title, body: 'Open your WEALTH OS programme.', data: { route: reminder.route } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(at), channelId: 'wealth-reminders' },
      });
    }
  });
  return pending;
}
export const snooze = (id: string, title: string, route: string) => Notifications.scheduleNotificationAsync({
  identifier: 'snooze:' + id,
  content: { title, body: 'Snoozed programme reminder', data: { route } },
  trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 600, channelId: 'wealth-reminders' },
});
export function onReminderOpen(callback: (route: string) => void) {
  const read = (response: Notifications.NotificationResponse | null) => {
    const route = response?.notification.request.content.data?.route;
    if (typeof route === 'string') callback(route);
  };
  read(Notifications.getLastNotificationResponse());
  const subscription = Notifications.addNotificationResponseReceivedListener(read);
  return () => subscription.remove();
}
