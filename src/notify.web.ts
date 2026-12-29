import type { Health, AlertData } from './alert-actions';
import type { NotificationState } from './reminder-plan';
export const requestReminderPermission = async () => false;
export const refreshReminders = async (_state: NotificationState) => {};
export const snooze = async (_id: string, _title: string, _route: string, _minutes = 15) => {
  throw new Error('Local notifications are available in the mobile app.');
};
export const onReminderOpen = (_callback: (data: AlertData, action: string) => void) => () => {};

export const health = async (): Promise<Health> => ({ history: [], granted: false, count: 0 });
export const diagnostics = async () => 'Web preview · mobile delivery only';
