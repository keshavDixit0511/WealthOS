import type { State } from './domain';
export const requestReminderPermission = async () => false;
export const refreshReminders = async (_state: Pick<State,'profile'|'reminders'|'reminderPermission'|'quietStart'|'quietEnd'>) => {};
export const snooze = async (_id: string, _title: string, _route: string) => { throw new Error('Local notifications are available in the mobile app.'); };
export const onReminderOpen = (_callback: (route: string) => void) => () => {};
