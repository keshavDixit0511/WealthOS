import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { actionableTask, planOccurrences, taskStatus, todayKey, type State } from './domain';
import { fieldDue } from './learning';
export function snapshot(s: State) {
  if (Platform.OS !== 'android') return;
  try {
    const file = new File(Paths.document, 'wealth-widget.txt');
    if (!s.prefs?.widget || s.profile.lock || s.prefs.privacy) {
      if (file.exists) file.delete();
      return;
    }
    const day = todayKey(s.profile.zone);
    const tasks = planOccurrences(s, day).filter((r) => actionableTask(taskStatus(s, r.task, r.original))).length;
    const focus = s.sessions
      .filter((r) => r.day === day && r.programme === s.active)
      .reduce((n, x) => n + x.minutes, 0);
    const reviews = s.records.filter(
      (x) => x.programme === s.active && ['dsa', 'question'].includes(x.kind) && fieldDue(x) && fieldDue(x) <= day,
    ).length;
    file.write(
      [s.profile.zone, day, tasks + ' open tasks   ·   ' + focus + ' min focus   ·   ' + reviews + ' reviews due'].join(
        '\n',
      ),
    );
  } catch {
    console.warn('Widget refresh unavailable.');
  }
}
