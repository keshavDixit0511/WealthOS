import { Menu } from '../src/daily/more';
import { Settings } from '../src/settings';
import { useDialog } from '../src/forms';
import { IconButton, Screen } from '../src/ui';

export default function More() {
  const { show } = useDialog();
  return (
    <Screen
      title="More"
      action={
        <IconButton name="settings-outline" label="Settings" onPress={() => show('Settings & privacy', <Settings />)} />
      }
    >
      <Menu />
    </Screen>
  );
}
