import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import type { State } from './domain';
import { widgetText } from './widget-data';

let last: string | undefined;
export function snapshot(s: State) {
  if (Platform.OS !== 'android') return;
  try {
    const text = widgetText(s);
    if (text === last) return;
    const file = new File(Paths.document, 'wealth-widget.txt');
    if (text) file.write(text);
    else if (file.exists) file.delete();
    last = text;
  } catch {
    console.warn('Widget refresh unavailable.');
  }
}
