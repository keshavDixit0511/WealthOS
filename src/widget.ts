import { File, Paths } from 'expo-file-system';
import { NativeModules, Platform } from 'react-native';
import { actionableTask, planOccurrences, taskStatus, type State } from './domain';
import { widgetText } from './widget-data';

let last: string | undefined;
export function snapshot(s: State) {
  if (Platform.OS !== 'android') return;
  try {
    let text = widgetText(s);
    if (text) {
      const date = text.split('\n')[1];
      const row = planOccurrences(s, date).find((r) => actionableTask(taskStatus(s, r.task, r.original)));
      if (row)
        text +=
          '\n' + JSON.stringify({ title: row.task.title, data: { route: '/', date, original: row.original, task: row.task.id } });
    }
    if (text === last) return;
    const file = new File(Paths.document, 'wealth-widget.txt');
    if (text) file.write(text);
    else if (file.exists) file.delete();
    NativeModules.WealthDevice?.refreshWidget();
    last = text;
  } catch {
    console.warn('Widget refresh unavailable.');
  }
}
