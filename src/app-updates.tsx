import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, NativeModules, Platform } from 'react-native';
import { expo } from '../app.json';
import { useDialog } from './forms';
import { Button, Card, Icon, Row, Txt, useTheme } from './ui';
import { checkUpdate, watchUpdates, downloads, type Release } from './updates';

const updater = Platform.OS === 'android' && NativeModules.WealthUpdater;
const version: string = updater?.version || expo.version;
const versionCode: number = updater?.versionCode || expo.android.versionCode;

export function UpdateButton() {
  const { show } = useDialog();
  if (Platform.OS === 'ios') return null;
  return (
    <Row
      title="Check for updates"
      icon="cloud-download-outline"
      body={'WealthOS ' + version}
      onPress={() => show('App updates', <Updates />)}
    />
  );
}

export function UpdateNotice() {
  const { show } = useDialog();
  const [next, setNext] = useState<Release | null>(null);
  useEffect(() => {
    if (!updater) return;
    const watch = watchUpdates(versionCode, setNext);
    const subscription = AppState.addEventListener('change', (state) => watch.active(state === 'active'));
    watch.active(AppState.currentState !== 'background');
    return () => {
      subscription.remove();
      watch.active(false);
    };
  }, []);
  return (
    next && (
      <Button
        label={'Update to WealthOS ' + next.version}
        icon="cloud-download-outline"
        mode="secondary"
        onPress={() => show('App updates', <Updates available={next} />)}
      />
    )
  );
}

function Updates({ available }: { available?: Release }) {
  const { c } = useTheme();
  const [release, set] = useState<Release | null>(available ?? null);
  const [status, change] = useState(available ? 'WealthOS ' + available.version + ' is available' : 'Checking GitHub…');
  const [busy, wait] = useState(!available);
  const [attempt, retry] = useState(0);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    if (available && !attempt)
      return () => {
        active.current = false;
      };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    async function check() {
      try {
        const next = await checkUpdate(versionCode, controller.signal);
        if (!active.current) return;
        set(next);
        change(next ? 'WealthOS ' + next.version + ' is available' : 'You’re up to date');
      } catch {
        if (active.current) change('Unable to check for updates. Check your connection and try again.');
      } finally {
        clearTimeout(timeout);
        if (active.current) wait(false);
      }
    }
    void check();
    return () => {
      active.current = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [available, attempt]);

  async function update(r: Release) {
    wait(true);
    try {
      if (!updater) {
        await Linking.openURL(downloads + '/WealthOS-v' + r.version + '-android.apk');
        return;
      }
      if (!(await updater.allowInstall())) {
        change('Allow updates from WealthOS in Android settings, then return here and tap Update again.');
        return;
      }
      change('Downloading and verifying WealthOS ' + r.version + '…');
      await updater.download(r.version, r.versionCode, r.bytes, r.sha256);
      if (!active.current) return;
      await updater.install();
      change('Tap Update in the Android installer. If you cancelled, you can try again.');
    } catch (e) {
      const code = (e as { code?: string }).code;
      change(
        code === 'verification'
          ? 'The update failed verification. Your installed app is unchanged.'
          : code === 'permission' || code === 'install'
            ? 'Android could not open the installer. Check your install permissions.'
            : 'Update unavailable. Check your connection and free space, then try again.'
      );
    } finally {
      if (active.current) wait(false);
    }
  }
  return (
    <>
      <Card style={{ alignItems: 'center' }}>
        <Icon name="cloud-download-outline" color={c.gold} size={32} />
        <Txt variant="small" color={c.sub}>
          Current version · {version}
        </Txt>
        <Txt variant="heading" style={{ textAlign: 'center' }}>
          {status}
        </Txt>
      </Card>
      {release && (
        <>
          <Txt>
            Keep WealthOS installed so your entries and settings stay on this phone. Android will ask you to confirm the
            update.
          </Txt>
          <Button
            disabled={busy}
            icon="download-outline"
            label={(updater ? 'Update' : 'Download Android APK') + ' · ' + (release.bytes / 1048576).toFixed(1) + ' MB'}
            onPress={() => void update(release)}
          />
        </>
      )}
      {!busy && (
        <Button
          label="Check again"
          icon="refresh-outline"
          mode="secondary"
          onPress={() => {
            wait(true);
            set(null);
            change('Checking GitHub…');
            retry(attempt + 1);
          }}
        />
      )}
      <Txt variant="small" color={c.sub}>
        Updates come from GitHub. Your personal records stay on your device.
      </Txt>
    </>
  );
}
